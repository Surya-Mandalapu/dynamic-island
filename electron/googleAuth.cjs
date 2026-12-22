const crypto = require('crypto')
const fs = require('fs')
const http = require('http')
const path = require('path')
const { app, safeStorage, shell } = require('electron')

const AUTH_SCOPES = [
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/tasks',
  'https://www.googleapis.com/auth/userinfo.email',
].join(' ')

function getAuthFilePath() {
  const dir = app.getPath('userData')
  fs.mkdirSync(dir, { recursive: true })
  return path.join(dir, 'google-auth.bin')
}

function readAuthStore() {
  try {
    const filePath = getAuthFilePath()
    if (!fs.existsSync(filePath)) return null
    const raw = fs.readFileSync(filePath)
    if (safeStorage.isEncryptionAvailable()) {
      return JSON.parse(safeStorage.decryptString(raw))
    }
    return JSON.parse(raw.toString('utf-8'))
  } catch {
    return null
  }
}

function writeAuthStore(data) {
  const filePath = getAuthFilePath()
  const json = JSON.stringify(data)
  if (safeStorage.isEncryptionAvailable()) {
    fs.writeFileSync(filePath, safeStorage.encryptString(json))
  } else {
    fs.writeFileSync(filePath, json, 'utf-8')
  }
}

function getStatus() {
  const store = readAuthStore()
  if (!store || !store.refreshToken) {
    return {
      connected: false,
      email: null,
      hasClientConfig: Boolean(store?.clientId && store?.clientSecret),
      clientId: store?.clientId || '',
    }
  }
  return {
    connected: true,
    email: store.email || 'Google Account',
    hasClientConfig: true,
    clientId: store.clientId || '',
  }
}

function disconnect() {
  const filePath = getAuthFilePath()
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath)
  }
  return getStatus()
}

function base64Url(buf) {
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function connectGoogle({ clientId, clientSecret }) {
  const trimmedId = String(clientId || '').trim()
  const trimmedSecret = String(clientSecret || '').trim()
  if (!trimmedId || !trimmedSecret) {
    throw new Error('Both Client ID and Client Secret are required.')
  }

  const codeVerifier = base64Url(crypto.randomBytes(32))
  const codeChallenge = base64Url(crypto.createHash('sha256').update(codeVerifier).digest())
  const stateToken = base64Url(crypto.randomBytes(16))

  return new Promise((resolve, reject) => {
    let settled = false
    const server = http.createServer(async (req, res) => {
      try {
        const reqUrl = new URL(req.url || '/', 'http://127.0.0.1')
        if (reqUrl.pathname !== '/oauth/callback') {
          res.writeHead(404)
          res.end('Not found')
          return
        }

        const err = reqUrl.searchParams.get('error')
        const code = reqUrl.searchParams.get('code')
        const returnedState = reqUrl.searchParams.get('state')

        if (err) {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' })
          res.end(callbackHtml('Sign-in cancelled', `Google returned: ${err}`))
          finish(() => reject(new Error(`Google sign-in cancelled: ${err}`)))
          return
        }

        if (!code || returnedState !== stateToken) {
          res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' })
          res.end(callbackHtml('Invalid callback', 'State mismatch or missing authorization code.'))
          finish(() => reject(new Error('Invalid OAuth callback state.')))
          return
        }

        const address = server.address()
        const redirectUri = `http://127.0.0.1:${address.port}/oauth/callback`

        const tokenResp = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_id: trimmedId,
            client_secret: trimmedSecret,
            code,
            code_verifier: codeVerifier,
            grant_type: 'authorization_code',
            redirect_uri: redirectUri,
          }),
        })

        const tokens = await tokenResp.json()
        if (!tokenResp.ok || !tokens.access_token) {
          throw new Error(tokens.error_description || tokens.error || 'Token exchange failed.')
        }

        // Fetch account email for display
        let email = null
        try {
          const infoResp = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
            headers: { Authorization: `Bearer ${tokens.access_token}` },
          })
          if (infoResp.ok) {
            const info = await infoResp.json()
            email = info.email || null
          }
        } catch {
          // non-fatal
        }

        const existing = readAuthStore() || {}
        writeAuthStore({
          clientId: trimmedId,
          clientSecret: trimmedSecret,
          accessToken: tokens.access_token,
          refreshToken: tokens.refresh_token || existing.refreshToken,
          expiryDate: Date.now() + (tokens.expires_in || 3600) * 1000,
          email: email || existing.email || 'Google Account',
        })

        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
        res.end(callbackHtml('Connected to Island', 'You can safely close this browser tab.'))
        finish(() => resolve(getStatus()))
      } catch (e) {
        res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' })
        res.end(callbackHtml('Connection failed', String(e.message || e)))
        finish(() => reject(e))
      }
    })

    const timeout = setTimeout(() => {
      finish(() => reject(new Error('Google sign-in timed out after 3 minutes.')))
    }, 180000)

    function finish(cb) {
      if (settled) return
      settled = true
      clearTimeout(timeout)
      server.close()
      cb()
    }

    server.listen(0, '127.0.0.1', () => {
      const address = server.address()
      const redirectUri = `http://127.0.0.1:${address.port}/oauth/callback`
      const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth')
      authUrl.searchParams.set('client_id', trimmedId)
      authUrl.searchParams.set('redirect_uri', redirectUri)
      authUrl.searchParams.set('response_type', 'code')
      authUrl.searchParams.set('scope', AUTH_SCOPES)
      authUrl.searchParams.set('access_type', 'offline')
      authUrl.searchParams.set('prompt', 'consent')
      authUrl.searchParams.set('state', stateToken)
      authUrl.searchParams.set('code_challenge', codeChallenge)
      authUrl.searchParams.set('code_challenge_method', 'S256')

      shell.openExternal(authUrl.toString())
    })

    server.on('error', (err) => {
      finish(() => reject(err))
    })
  })
}

function callbackHtml(title, subtitle) {
  return `<!doctype html>
<html>
<head><meta charset="utf-8"><title>${title}</title></head>
<body style="margin:0;height:100vh;display:flex;align-items:center;justify-content:center;background:#0a0a0c;color:#fff;font-family:system-ui,-apple-system,sans-serif;">
  <div style="text-align:center;padding:32px 40px;border-radius:24px;background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.14);">
    <div style="width:36px;height:6px;border-radius:99px;background:#fff;margin:0 auto 18px;opacity:0.85;"></div>
    <h1 style="margin:0 0 8px;font-size:18px;font-weight:600;letter-spacing:-0.02em;">${title}</h1>
    <p style="margin:0;font-size:13px;color:rgba(255,255,255,0.58);">${subtitle}</p>
  </div>
</body>
</html>`
}

async function getValidAccessToken() {
  const store = readAuthStore()
  if (!store || !store.refreshToken) {
    throw new Error('Google account not connected.')
  }

  if (store.accessToken && store.expiryDate && Date.now() < store.expiryDate - 120000) {
    return store.accessToken
  }

  const resp = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: store.clientId,
      client_secret: store.clientSecret,
      refresh_token: store.refreshToken,
      grant_type: 'refresh_token',
    }),
  })

  const tokens = await resp.json()
  if (!resp.ok || !tokens.access_token) {
    throw new Error(tokens.error_description || tokens.error || 'Failed to refresh Google token.')
  }

  const updated = {
    ...store,
    accessToken: tokens.access_token,
    expiryDate: Date.now() + (tokens.expires_in || 3600) * 1000,
  }
  writeAuthStore(updated)
  return updated.accessToken
}

async function googleFetch(url, options = {}) {
  const token = await getValidAccessToken()
  const resp = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
  })
  if (!resp.ok) {
    const text = await resp.text()
    throw new Error(`Google API ${resp.status}: ${text.slice(0, 200)}`)
  }
  if (resp.status === 204) return null
  return resp.json()
}

function toISODateLocal(date) {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function toHHMMLocal(date) {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

async function syncAll() {
  const now = new Date()
  const timeMin = new Date(now)
  timeMin.setDate(now.getDate() - 7)
  timeMin.setHours(0, 0, 0, 0)

  const timeMax = new Date(now)
  timeMax.setDate(now.getDate() + 14)
  timeMax.setHours(23, 59, 59, 999)

  // 1. Fetch primary calendar events
  const calUrl = new URL('https://www.googleapis.com/calendar/v3/calendars/primary/events')
  calUrl.searchParams.set('singleEvents', 'true')
  calUrl.searchParams.set('orderBy', 'startTime')
  calUrl.searchParams.set('timeMin', timeMin.toISOString())
  calUrl.searchParams.set('timeMax', timeMax.toISOString())
  calUrl.searchParams.set('maxResults', '100')

  const [calJson, listsJson] = await Promise.all([
    googleFetch(calUrl.toString()),
    googleFetch('https://tasks.googleapis.com/tasks/v1/users/@me/lists?maxResults=20'),
  ])

  const events = (calJson.items || [])
    .filter((ev) => ev.status !== 'cancelled' && (ev.start?.dateTime || ev.start?.date))
    .map((ev) => {
      if (ev.start.dateTime && ev.end?.dateTime) {
        const s = new Date(ev.start.dateTime)
        const e = new Date(ev.end.dateTime)
        return {
          id: ev.id,
          title: ev.summary || '(No title)',
          date: toISODateLocal(s),
          startTime: toHHMMLocal(s),
          endTime: toHHMMLocal(e),
          location: ev.location || undefined,
          description: ev.description || undefined,
          tag: 'GCAL',
        }
      }
      // All-day event mapped to morning slot
      return {
        id: ev.id,
        title: ev.summary || '(All day)',
        date: ev.start.date,
        startTime: '06:00',
        endTime: '07:00',
        location: ev.location || undefined,
        description: ev.description || undefined,
        tag: 'ALL DAY',
      }
    })

  // 2. Fetch Google Tasks across all lists and rebuild parent -> subtasks hierarchy
  const lists = listsJson.items || []
  const tasks = []

  for (const list of lists) {
    const tUrl = new URL(`https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(list.id)}/tasks`)
    tUrl.searchParams.set('showCompleted', 'true')
    tUrl.searchParams.set('showHidden', 'false')
    tUrl.searchParams.set('maxResults', '100')

    const tJson = await googleFetch(tUrl.toString())
    const items = tJson.items || []

    const childrenByParent = new Map()
    const parents = []

    for (const item of items) {
      if (!item.title) continue
      if (item.parent) {
        if (!childrenByParent.has(item.parent)) childrenByParent.set(item.parent, [])
        childrenByParent.get(item.parent).push({
          id: item.id,
          title: item.title,
          completed: item.status === 'completed',
          googleTaskId: item.id,
          googleTaskListId: list.id,
        })
      } else {
        parents.push(item)
      }
    }

    for (const item of parents) {
      let dueDate
      if (item.due) {
        dueDate = item.due.slice(0, 10)
      }
      tasks.push({
        id: item.id,
        title: item.title,
        notes: item.notes || undefined,
        dueDate,
        priority: 'medium',
        completed: item.status === 'completed',
        starred: false,
        listName: list.title || 'My Tasks',
        repeat: 'none',
        subtasks: childrenByParent.get(item.id) || [],
        googleTaskId: item.id,
        googleTaskListId: list.id,
      })
    }
  }

  return {
    events,
    tasks,
    updatedAt: new Date().toISOString(),
  }
}

async function toggleGoogleTask({ listId, taskId, completed }) {
  if (!listId || !taskId) return null
  return googleFetch(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(listId)}/tasks/${encodeURIComponent(taskId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        status: completed ? 'completed' : 'needsAction',
        completed: completed ? new Date().toISOString() : null,
      }),
    }
  )
}

async function addGoogleSubtask({ listId, parentTaskId, title }) {
  if (!listId || !parentTaskId || !title) return null
  return googleFetch(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(listId)}/tasks?parent=${encodeURIComponent(parentTaskId)}`,
    {
      method: 'POST',
      body: JSON.stringify({ title }),
    }
  )
}

module.exports = {
  getStatus,
  connectGoogle,
  disconnect,
  syncAll,
  toggleGoogleTask,
  addGoogleSubtask,
}
