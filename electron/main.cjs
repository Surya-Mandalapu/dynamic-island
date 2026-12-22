const { app, BrowserWindow, globalShortcut, ipcMain, Menu, screen, Tray, nativeImage } = require('electron')
const fs = require('fs')
const path = require('path')
const googleAuth = require('./googleAuth.cjs')

// Keep single instance
if (!app.requestSingleInstanceLock()) {
  app.quit()
  process.exit(0)
}

let mainWindow = null
let tray = null
let hotkeyMode = 'ctrl-backslash' // 'ctrl-backslash' | 'bare-double'
let lastBackslashAt = 0

function getDataPath() {
  const dir = app.getPath('userData')
  fs.mkdirSync(dir, { recursive: true })
  return path.join(dir, 'data.json')
}

function positionTopCenter(width, height) {
  if (!mainWindow || mainWindow.isDestroyed()) return
  const primary = screen.getPrimaryDisplay()
  const { x, y, width: screenW } = primary.bounds
  const targetX = Math.round(x + (screenW - width) / 2)
  mainWindow.setBounds({ x: targetX, y, width: Math.round(width), height: Math.round(height) })
}

function emitToggle() {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createWindow()
    mainWindow.webContents.once('did-finish-load', () => {
      mainWindow.show()
      mainWindow.focus()
      mainWindow.webContents.send('toggle-island')
    })
    return
  }
  if (!mainWindow.isVisible()) mainWindow.show()
  mainWindow.webContents.send('toggle-island')
}

app.on('second-instance', () => {
  emitToggle()
})

function registerHotkeys() {
  globalShortcut.unregisterAll()

  // Always safe: Ctrl+\ works globally without interfering with typing paths/code
  globalShortcut.register('CommandOrControl+\\', () => {
    emitToggle()
  })

  // Optional bare double-tap \ mode (captures \ globally; toggleable in tray)
  if (hotkeyMode === 'bare-double') {
    globalShortcut.register('\\', () => {
      const now = Date.now()
      if (now - lastBackslashAt <= 340) {
        lastBackslashAt = 0
        emitToggle()
      } else {
        lastBackslashAt = now
      }
    })
  }
}

function buildTrayMenu() {
  return Menu.buildFromTemplate([
    {
      label: 'Toggle Island (Ctrl+\\)',
      click: () => emitToggle(),
    },
    { type: 'separator' },
    {
      label: 'Global hotkey: Ctrl+\\ (safe typing)',
      type: 'radio',
      checked: hotkeyMode === 'ctrl-backslash',
      click: () => {
        hotkeyMode = 'ctrl-backslash'
        registerHotkeys()
        tray.setContextMenu(buildTrayMenu())
      },
    },
    {
      label: 'Global hotkey: Double-tap \\ (captures \\)',
      type: 'radio',
      checked: hotkeyMode === 'bare-double',
      click: () => {
        hotkeyMode = 'bare-double'
        registerHotkeys()
        tray.setContextMenu(buildTrayMenu())
      },
    },
    { type: 'separator' },
    {
      label: 'Open Data Folder',
      click: () => {
        const { shell } = require('electron')
        shell.openPath(app.getPath('userData'))
      },
    },
    {
      label: 'Quit Island',
      click: () => app.quit(),
    },
  ])
}

function createWindow() {
  const startW = 180
  const startH = 32
  const primary = screen.getPrimaryDisplay()
  const { x, y, width: screenW } = primary.bounds

  mainWindow = new BrowserWindow({
    x: Math.round(x + (screenW - startW) / 2),
    y,
    width: startW,
    height: startH,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    hasShadow: false,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  // Keep above fullscreen apps & taskbar cleanly
  mainWindow.setAlwaysOnTop(true, 'screen-saver')
  mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })

  const distIndex = path.join(__dirname, '..', 'dist', 'index.html')
  if (fs.existsSync(distIndex)) {
    mainWindow.loadFile(distIndex)
  } else {
    mainWindow.loadURL('http://localhost:1420')
  }

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

ipcMain.handle('load-data', async () => {
  try {
    const filePath = getDataPath()
    if (!fs.existsSync(filePath)) return null
    return fs.readFileSync(filePath, 'utf-8')
  } catch {
    return null
  }
})

ipcMain.handle('save-data', async (_event, payload) => {
  const filePath = getDataPath()
  fs.writeFileSync(filePath, payload, 'utf-8')
})

ipcMain.handle('set-island-bounds', async (_event, { width, height }) => {
  positionTopCenter(width, height)
})

// Google Calendar & Tasks IPC handlers
ipcMain.handle('google-status', async () => googleAuth.getStatus())
ipcMain.handle('google-connect', async (_event, creds) => googleAuth.connectGoogle(creds))
ipcMain.handle('google-disconnect', async () => googleAuth.disconnect())
ipcMain.handle('google-sync', async () => googleAuth.syncAll())
ipcMain.handle('google-toggle-task', async (_event, payload) => googleAuth.toggleGoogleTask(payload))
ipcMain.handle('google-add-subtask', async (_event, payload) => googleAuth.addGoogleSubtask(payload))

app.whenReady().then(() => {
  createWindow()

  const iconPath = path.join(__dirname, '..', 'src-tauri', 'icons', '32x32.png')
  const trayIcon = fs.existsSync(iconPath)
    ? nativeImage.createFromPath(iconPath)
    : nativeImage.createEmpty()

  tray = new Tray(trayIcon)
  tray.setToolTip('Island — Ctrl+\\ to toggle')
  tray.setContextMenu(buildTrayMenu())
  tray.on('click', () => emitToggle())

  registerHotkeys()
})

app.on('will-quit', () => {
  globalShortcut.unregisterAll()
})

app.on('window-all-closed', () => {
  // Keep running quietly unless explicitly quit from tray
})
