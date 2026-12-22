import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Check, Cloud, LogOut, Plus, RefreshCw, Star, Trash2, X } from 'lucide-react'
import type {
  CalendarEvent,
  GoogleAuthStatus,
  IslandData,
  TaskItem,
  TaskPriority,
  TaskRepeat,
} from '../types'
import { formatISODate } from '../store/localStore'

interface ManagerModalProps {
  open: boolean
  data: IslandData
  googleStatus: GoogleAuthStatus
  syncing: boolean
  onClose: () => void
  onChange: (next: IslandData) => void
  onGoogleStatusChange: (status: GoogleAuthStatus) => void
  onGoogleSync: () => Promise<void>
}

type Tab = 'events' | 'tasks' | 'google'

export function ManagerModal({
  open,
  data,
  googleStatus,
  syncing,
  onClose,
  onChange,
  onGoogleStatusChange,
  onGoogleSync,
}: ManagerModalProps) {
  const [tab, setTab] = useState<Tab>('events')
  const [clientId, setClientId] = useState(googleStatus.clientId || '')
  const [clientSecret, setClientSecret] = useState('')
  const [googleBusy, setGoogleBusy] = useState(false)
  const [googleMsg, setGoogleMsg] = useState<string | null>(null)

  useEffect(() => {
    if (googleStatus.clientId && !clientId) {
      setClientId(googleStatus.clientId)
    }
  }, [googleStatus.clientId, clientId])

  const handleGoogleConnect = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!window.islandAPI?.googleConnect) {
      setGoogleMsg('Google sync is available inside Island.exe.')
      return
    }
    setGoogleBusy(true)
    setGoogleMsg('Opening your browser to sign in with Google…')
    try {
      const next = await window.islandAPI.googleConnect({ clientId, clientSecret })
      onGoogleStatusChange(next)
      setClientSecret('')
      setGoogleMsg('Connected! Syncing Calendar & Tasks…')
      await onGoogleSync()
      setGoogleMsg('Synced successfully.')
    } catch (err) {
      setGoogleMsg(err instanceof Error ? err.message : 'Connection failed.')
    } finally {
      setGoogleBusy(false)
    }
  }

  const handleGoogleDisconnect = async () => {
    if (!window.islandAPI?.googleDisconnect) return
    setGoogleBusy(true)
    try {
      const next = await window.islandAPI.googleDisconnect()
      onGoogleStatusChange(next)
      setGoogleMsg('Disconnected. Local storage remains intact.')
    } finally {
      setGoogleBusy(false)
    }
  }

  // Event form state
  const [evTitle, setEvTitle] = useState('')
  const [evDate, setEvDate] = useState(formatISODate(new Date()))
  const [evStart, setEvStart] = useState('12:00')
  const [evEnd, setEvEnd] = useState('13:00')
  const [evLocation, setEvLocation] = useState('')
  const [evTag, setEvTag] = useState('WORK')

  // Task form state
  const [tkTitle, setTkTitle] = useState('')
  const [tkNotes, setTkNotes] = useState('')
  const [tkDate, setTkDate] = useState(formatISODate(new Date()))
  const [tkTime, setTkTime] = useState('')
  const [tkPriority, setTkPriority] = useState<TaskPriority>('medium')
  const [tkList, setTkList] = useState('Work')
  const [tkRepeat, setTkRepeat] = useState<TaskRepeat>('none')
  const [tkStarred, setTkStarred] = useState(false)

  const handleAddEvent = (e: React.FormEvent) => {
    e.preventDefault()
    const title = evTitle.trim()
    if (!title) return
    const nextEvent: CalendarEvent = {
      id: `evt-${Date.now()}`,
      title,
      date: evDate,
      startTime: evStart,
      endTime: evEnd,
      location: evLocation.trim() || undefined,
      tag: evTag.trim().toUpperCase() || undefined,
    }
    onChange({
      ...data,
      events: [...data.events, nextEvent],
      updatedAt: new Date().toISOString(),
    })
    setEvTitle('')
    setEvLocation('')
  }

  const handleDeleteEvent = (id: string) => {
    onChange({
      ...data,
      events: data.events.filter((ev) => ev.id !== id),
      updatedAt: new Date().toISOString(),
    })
  }

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault()
    const title = tkTitle.trim()
    if (!title) return
    const nextTask: TaskItem = {
      id: `tsk-${Date.now()}`,
      title,
      notes: tkNotes.trim() || undefined,
      dueDate: tkDate || undefined,
      dueTime: tkTime || undefined,
      priority: tkPriority,
      completed: false,
      starred: tkStarred,
      listName: tkList.trim() || 'My Tasks',
      repeat: tkRepeat,
      subtasks: [],
    }
    onChange({
      ...data,
      tasks: [nextTask, ...data.tasks],
      updatedAt: new Date().toISOString(),
    })
    setTkTitle('')
    setTkNotes('')
    setTkStarred(false)
    setTkRepeat('none')
  }

  const handleToggleTask = (id: string) => {
    onChange({
      ...data,
      tasks: data.tasks.map((t) => (t.id === id ? { ...t, completed: !t.completed } : t)),
      updatedAt: new Date().toISOString(),
    })
  }

  const handleDeleteTask = (id: string) => {
    onChange({
      ...data,
      tasks: data.tasks.filter((t) => t.id !== id),
      updatedAt: new Date().toISOString(),
    })
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          key="manager-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          className="absolute inset-0 z-30 flex items-center justify-center rounded-[28px] bg-black/65 backdrop-blur-md p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 4 }}
            transition={{ type: 'spring', stiffness: 460, damping: 36 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[600px] max-h-[390px] flex flex-col rounded-[22px] bg-[#121215]/96 border border-white/[0.14] shadow-[0_24px_60px_rgba(0,0,0,0.85)] overflow-hidden"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/[0.08]">
              <div className="flex items-center gap-1 p-0.5 rounded-full bg-white/[0.06] border border-white/[0.07]">
                {(['events', 'tasks', 'google'] as Tab[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTab(t)}
                    className={`relative px-3 py-1 rounded-full text-[11px] font-medium capitalize transition-colors cursor-pointer ${
                      tab === t ? 'text-[#0A0A0C]' : 'text-white/55 hover:text-white/85'
                    }`}
                  >
                    {tab === t && (
                      <motion.span
                        layoutId="manager-tab-pill"
                        transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                        className="absolute inset-0 rounded-full bg-white"
                      />
                    )}
                    <span className="relative z-10">
                      {t === 'google' ? 'Google Sync' : t}
                    </span>
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[10px] text-white/35 tracking-wide">Local storage</span>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close manager"
                  className="w-6 h-6 rounded-full flex items-center justify-center text-white/55 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div className="flex-1 min-h-0 flex flex-col p-4 gap-3 overflow-hidden">
              {tab === 'events' ? (
                <>
                  <form onSubmit={handleAddEvent} className="grid grid-cols-12 gap-2">
                    <input
                      type="text"
                      placeholder="New event title..."
                      value={evTitle}
                      onChange={(e) => setEvTitle(e.target.value)}
                      className="col-span-6 px-3 py-1.5 rounded-xl bg-white/[0.05] border border-white/[0.1] text-[12px] text-white placeholder:text-white/30 outline-none focus:border-white/30"
                    />
                    <input
                      type="date"
                      value={evDate}
                      onChange={(e) => setEvDate(e.target.value)}
                      className="col-span-3 px-2 py-1.5 rounded-xl bg-white/[0.05] border border-white/[0.1] text-[11px] text-white/85 outline-none focus:border-white/30 tabular-nums"
                    />
                    <input
                      type="text"
                      placeholder="Tag"
                      value={evTag}
                      onChange={(e) => setEvTag(e.target.value)}
                      className="col-span-3 px-2.5 py-1.5 rounded-xl bg-white/[0.05] border border-white/[0.1] text-[11px] text-white/85 placeholder:text-white/30 outline-none focus:border-white/30 uppercase"
                    />
                    <input
                      type="time"
                      value={evStart}
                      onChange={(e) => setEvStart(e.target.value)}
                      className="col-span-3 px-2 py-1.5 rounded-xl bg-white/[0.05] border border-white/[0.1] text-[11px] text-white/85 outline-none focus:border-white/30 tabular-nums"
                    />
                    <input
                      type="time"
                      value={evEnd}
                      onChange={(e) => setEvEnd(e.target.value)}
                      className="col-span-3 px-2 py-1.5 rounded-xl bg-white/[0.05] border border-white/[0.1] text-[11px] text-white/85 outline-none focus:border-white/30 tabular-nums"
                    />
                    <input
                      type="text"
                      placeholder="Location (optional)"
                      value={evLocation}
                      onChange={(e) => setEvLocation(e.target.value)}
                      className="col-span-4 px-2.5 py-1.5 rounded-xl bg-white/[0.05] border border-white/[0.1] text-[11px] text-white/85 placeholder:text-white/30 outline-none focus:border-white/30"
                    />
                    <button
                      type="submit"
                      className="col-span-2 flex items-center justify-center gap-1 rounded-xl bg-white text-[#0A0A0C] text-[11px] font-semibold hover:bg-white/90 transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add
                    </button>
                  </form>

                  <div className="flex-1 min-h-0 overflow-y-auto island-scroll space-y-1.5">
                    {data.events.map((ev) => (
                      <div
                        key={ev.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/[0.035] border border-white/[0.06]"
                      >
                        <div className="min-w-0">
                          <p className="text-[12px] text-white truncate">{ev.title}</p>
                          <p className="text-[10px] text-white/45 tabular-nums">
                            {ev.date} · {ev.startTime}–{ev.endTime}
                            {ev.location ? ` · ${ev.location}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteEvent(ev.id)}
                          aria-label={`Delete ${ev.title}`}
                          className="p-1.5 rounded-lg text-white/35 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              ) : tab === 'tasks' ? (
                <>
                  <form onSubmit={handleAddTask} className="grid grid-cols-12 gap-2">
                    <input
                      type="text"
                      placeholder="New task title..."
                      value={tkTitle}
                      onChange={(e) => setTkTitle(e.target.value)}
                      className="col-span-7 px-3 py-1.5 rounded-xl bg-white/[0.05] border border-white/[0.1] text-[12px] text-white placeholder:text-white/30 outline-none focus:border-white/30"
                    />
                    <input
                      type="text"
                      placeholder="List (e.g. Work)"
                      value={tkList}
                      onChange={(e) => setTkList(e.target.value)}
                      className="col-span-3 px-2.5 py-1.5 rounded-xl bg-white/[0.05] border border-white/[0.1] text-[11px] text-white/85 placeholder:text-white/30 outline-none focus:border-white/30"
                    />
                    <button
                      type="button"
                      onClick={() => setTkStarred((p) => !p)}
                      title="Star task"
                      className={`col-span-2 flex items-center justify-center gap-1 rounded-xl border text-[11px] transition-colors cursor-pointer ${
                        tkStarred
                          ? 'bg-white text-[#0A0A0C] border-white font-semibold'
                          : 'bg-white/[0.05] text-white/55 border-white/[0.1] hover:text-white'
                      }`}
                    >
                      <Star className="w-3 h-3" fill={tkStarred ? 'currentColor' : 'none'} />
                      Star
                    </button>

                    <input
                      type="text"
                      placeholder="Details / notes (optional)"
                      value={tkNotes}
                      onChange={(e) => setTkNotes(e.target.value)}
                      className="col-span-12 px-3 py-1.5 rounded-xl bg-white/[0.05] border border-white/[0.1] text-[11px] text-white/85 placeholder:text-white/30 outline-none focus:border-white/30"
                    />

                    <input
                      type="date"
                      value={tkDate}
                      onChange={(e) => setTkDate(e.target.value)}
                      className="col-span-3 px-2 py-1.5 rounded-xl bg-white/[0.05] border border-white/[0.1] text-[11px] text-white/85 outline-none focus:border-white/30 tabular-nums"
                    />
                    <input
                      type="time"
                      value={tkTime}
                      onChange={(e) => setTkTime(e.target.value)}
                      className="col-span-3 px-2 py-1.5 rounded-xl bg-white/[0.05] border border-white/[0.1] text-[11px] text-white/85 outline-none focus:border-white/30 tabular-nums"
                    />
                    <select
                      value={tkPriority}
                      onChange={(e) => setTkPriority(e.target.value as TaskPriority)}
                      className="col-span-2 px-2 py-1.5 rounded-xl bg-[#1C1C20] border border-white/[0.1] text-[11px] text-white/90 outline-none focus:border-white/30"
                    >
                      <option value="high">High</option>
                      <option value="medium">Med</option>
                      <option value="low">Low</option>
                    </select>
                    <select
                      value={tkRepeat}
                      onChange={(e) => setTkRepeat(e.target.value as TaskRepeat)}
                      className="col-span-2 px-2 py-1.5 rounded-xl bg-[#1C1C20] border border-white/[0.1] text-[11px] text-white/90 outline-none focus:border-white/30"
                    >
                      <option value="none">Once</option>
                      <option value="daily">Daily</option>
                      <option value="weekdays">Wkdays</option>
                      <option value="weekly">Weekly</option>
                    </select>
                    <button
                      type="submit"
                      className="col-span-2 flex items-center justify-center gap-1 rounded-xl bg-white text-[#0A0A0C] text-[11px] font-semibold hover:bg-white/90 transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add
                    </button>
                  </form>

                  <div className="flex-1 min-h-0 overflow-y-auto island-scroll space-y-1.5">
                    {data.tasks.map((tk) => (
                      <div
                        key={tk.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/[0.035] border border-white/[0.06]"
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleTask(tk.id)}
                          className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <span
                            className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 transition-colors ${
                              tk.completed
                                ? 'bg-white border-white text-[#0A0A0C]'
                                : 'border-white/35 hover:border-white/70'
                            }`}
                          >
                            {tk.completed && <Check className="w-2.5 h-2.5" strokeWidth={3} />}
                          </span>
                          <div className="min-w-0">
                            <p
                              className={`text-[12px] truncate ${
                                tk.completed ? 'line-through text-white/40' : 'text-white'
                              }`}
                            >
                              {tk.title}
                            </p>
                            <p className="text-[9.5px] text-white/38 truncate">
                              {tk.listName ?? 'My Tasks'}
                              {(tk.subtasks?.length ?? 0) > 0
                                ? ` · ${tk.subtasks!.length} subtasks`
                                : ''}
                            </p>
                          </div>
                        </button>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-[9px] uppercase tracking-wider text-white/40">
                            {tk.priority}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleDeleteTask(tk.id)}
                            aria-label={`Delete ${tk.title}`}
                            className="p-1.5 rounded-lg text-white/35 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <div className="flex-1 min-h-0 flex flex-col justify-between gap-3">
                  {googleStatus.connected ? (
                    <div className="rounded-2xl p-4 bg-white/[0.04] border border-white/[0.1] space-y-3">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-8 h-8 rounded-full bg-white/[0.08] border border-white/[0.15] flex items-center justify-center shrink-0">
                            <Cloud className="w-4 h-4 text-white" />
                          </span>
                          <div className="min-w-0">
                            <p className="text-[12.5px] font-medium text-white truncate">
                              {googleStatus.email}
                            </p>
                            <p className="text-[10.5px] text-white/45">
                              2-way sync · refreshes every 5 min
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={syncing || googleBusy}
                            onClick={() => void onGoogleSync()}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white text-[#0A0A0C] text-[11px] font-semibold hover:bg-white/90 disabled:opacity-50 transition-colors cursor-pointer"
                          >
                            <RefreshCw className={`w-3 h-3 ${syncing ? 'animate-spin' : ''}`} />
                            {syncing ? 'Syncing…' : 'Sync now'}
                          </button>

                          <button
                            type="button"
                            disabled={googleBusy}
                            onClick={() => void handleGoogleDisconnect()}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white/[0.06] border border-white/[0.1] text-white/70 hover:text-white text-[11px] transition-colors cursor-pointer"
                          >
                            <LogOut className="w-3 h-3" />
                            Disconnect
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <form onSubmit={handleGoogleConnect} className="space-y-2.5">
                      <p className="text-[11px] text-white/55 leading-relaxed">
                        Paste your Google Cloud <span className="text-white/85 font-medium">Desktop OAuth</span> Client ID &amp; Secret. Credentials are encrypted on-device with Windows DPAPI.
                      </p>

                      <input
                        type="text"
                        placeholder="Google OAuth Client ID (....apps.googleusercontent.com)"
                        value={clientId}
                        onChange={(e) => setClientId(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white/[0.05] border border-white/[0.1] text-[11.5px] text-white placeholder:text-white/30 outline-none focus:border-white/30"
                      />

                      <input
                        type="password"
                        placeholder="Google OAuth Client Secret"
                        value={clientSecret}
                        onChange={(e) => setClientSecret(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl bg-white/[0.05] border border-white/[0.1] text-[11.5px] text-white placeholder:text-white/30 outline-none focus:border-white/30"
                      />

                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="text-[10px] text-white/40 truncate">
                          Scopes: Calendar (read-only) + Tasks (read/write)
                        </span>
                        <button
                          type="submit"
                          disabled={googleBusy || !clientId.trim() || !clientSecret.trim()}
                          className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-white text-[#0A0A0C] text-[11px] font-semibold hover:bg-white/90 disabled:opacity-45 transition-colors cursor-pointer shrink-0"
                        >
                          <Cloud className="w-3.5 h-3.5" />
                          {googleBusy ? 'Connecting…' : 'Connect Google'}
                        </button>
                      </div>
                    </form>
                  )}

                  {googleMsg && (
                    <p className="text-[10.5px] text-white/60 bg-white/[0.04] border border-white/[0.08] rounded-xl px-3 py-2">
                      {googleMsg}
                    </p>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
