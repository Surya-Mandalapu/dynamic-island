import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronUp, RefreshCw, SlidersHorizontal } from 'lucide-react'
import type { GoogleAuthStatus, IslandData, IslandState } from '../types'
import { formatClock, getCountdownLabel, getNextOrCurrentEvent } from '../hooks/timeHelpers'
import { CalendarPanel } from './CalendarPanel'
import { TasksPanel } from './TasksPanel'
import { ManagerModal } from './ManagerModal'

interface DynamicIslandProps {
  data: IslandData
  now: Date
  onDataChange: (next: IslandData) => void
}

// Tuned for locked 60/120fps on integrated GPUs (no expensive blur filters mid-morph)
const SHELL_METRICS: Record<
  IslandState,
  { width: number; height: number; borderRadius: number; marginTop: number }
> = {
  resting: { width: 112, height: 8, borderRadius: 999, marginTop: 6 },
  peek: { width: 404, height: 42, borderRadius: 999, marginTop: 10 },
  expanded: { width: 800, height: 456, borderRadius: 28, marginTop: 12 },
}

const EXPAND_SPRING = { type: 'spring' as const, stiffness: 420, damping: 36, mass: 0.8 }
const COLLAPSE_SPRING = { type: 'spring' as const, stiffness: 500, damping: 42, mass: 0.7 }

const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
const isElectron = typeof window !== 'undefined' && Boolean(window.islandAPI?.isElectron)
const isDesktop = isTauri || isElectron

export function DynamicIsland({ data, now, onDataChange }: DynamicIslandProps) {
  const [state, setState] = useState<IslandState>('resting')
  const [managerOpen, setManagerOpen] = useState(false)
  const [googleStatus, setGoogleStatus] = useState<GoogleAuthStatus>({
    connected: false,
    email: null,
    hasClientConfig: false,
    clientId: '',
  })
  const [syncing, setSyncing] = useState(false)
  const shellRef = useRef<HTMLDivElement>(null)
  const lastBackslashRef = useRef<number>(0)

  const handleGoogleSync = useCallback(async () => {
    if (!window.islandAPI?.googleSync) return
    setSyncing(true)
    try {
      const synced = await window.islandAPI.googleSync()
      onDataChange(synced)
    } catch {
      // keep existing local cache silently on offline/network error
    } finally {
      setSyncing(false)
    }
  }, [onDataChange])

  // Check Google connection status on mount & poll every 5 minutes when connected
  useEffect(() => {
    if (!isElectron || !window.islandAPI?.googleStatus) return
    let mounted = true
    void window.islandAPI.googleStatus().then((status) => {
      if (!mounted) return
      setGoogleStatus(status)
      if (status.connected) {
        void handleGoogleSync()
      }
    })
    return () => {
      mounted = false
    }
  }, [])

  useEffect(() => {
    if (!googleStatus.connected || !isElectron) return
    const interval = setInterval(() => {
      void handleGoogleSync()
    }, 5 * 60 * 1000)
    return () => clearInterval(interval)
  }, [googleStatus.connected, handleGoogleSync])

  const toggleExpanded = useCallback(() => {
    setManagerOpen(false)
    setState((prev) => (prev === 'expanded' ? 'resting' : 'expanded'))
  }, [])

  const collapseToResting = useCallback(() => {
    setManagerOpen(false)
    setState('resting')
  }, [])

  // Task quick-action handlers (wired directly inside the island + 2-way Google Tasks sync)
  const handleToggleTask = useCallback(
    (taskId: string) => {
      const target = data.tasks.find((t) => t.id === taskId)
      const nextCompleted = target ? !target.completed : true
      onDataChange({
        ...data,
        tasks: data.tasks.map((t) =>
          t.id === taskId ? { ...t, completed: nextCompleted } : t
        ),
        updatedAt: new Date().toISOString(),
      })
      if (
        isElectron &&
        googleStatus.connected &&
        target?.googleTaskId &&
        target.googleTaskListId
      ) {
        void window.islandAPI?.googleToggleTask({
          listId: target.googleTaskListId,
          taskId: target.googleTaskId,
          completed: nextCompleted,
        })
      }
    },
    [data, onDataChange, googleStatus.connected]
  )

  const handleToggleSubtask = useCallback(
    (taskId: string, subtaskId: string) => {
      const parent = data.tasks.find((t) => t.id === taskId)
      const sub = parent?.subtasks?.find((st) => st.id === subtaskId)
      const nextCompleted = sub ? !sub.completed : true
      onDataChange({
        ...data,
        tasks: data.tasks.map((t) => {
          if (t.id !== taskId) return t
          return {
            ...t,
            subtasks: (t.subtasks ?? []).map((st) =>
              st.id === subtaskId ? { ...st, completed: nextCompleted } : st
            ),
          }
        }),
        updatedAt: new Date().toISOString(),
      })
      if (
        isElectron &&
        googleStatus.connected &&
        sub?.googleTaskId &&
        sub.googleTaskListId
      ) {
        void window.islandAPI?.googleToggleTask({
          listId: sub.googleTaskListId,
          taskId: sub.googleTaskId,
          completed: nextCompleted,
        })
      }
    },
    [data, onDataChange, googleStatus.connected]
  )

  const handleToggleStar = useCallback(
    (taskId: string) => {
      onDataChange({
        ...data,
        tasks: data.tasks.map((t) =>
          t.id === taskId ? { ...t, starred: !t.starred } : t
        ),
        updatedAt: new Date().toISOString(),
      })
    },
    [data, onDataChange]
  )

  const handleAddSubtask = useCallback(
    (taskId: string, title: string) => {
      const parent = data.tasks.find((t) => t.id === taskId)
      onDataChange({
        ...data,
        tasks: data.tasks.map((t) => {
          if (t.id !== taskId) return t
          return {
            ...t,
            subtasks: [
              ...(t.subtasks ?? []),
              { id: `st-${Date.now()}`, title, completed: false },
            ],
          }
        }),
        updatedAt: new Date().toISOString(),
      })
      if (
        isElectron &&
        googleStatus.connected &&
        parent?.googleTaskId &&
        parent.googleTaskListId
      ) {
        void window.islandAPI
          ?.googleAddSubtask({
            listId: parent.googleTaskListId,
            parentTaskId: parent.googleTaskId,
            title,
          })
          .then(() => handleGoogleSync())
      }
    },
    [data, onDataChange, googleStatus.connected, handleGoogleSync]
  )

  // Listen to global toggle event from Electron or Tauri backend
  useEffect(() => {
    if (isElectron && window.islandAPI) {
      return window.islandAPI.onToggleIsland(() => {
        toggleExpanded()
      })
    }
    if (!isTauri) return
    let unlisten: (() => void) | undefined
    ;(async () => {
      try {
        const { listen } = await import('@tauri-apps/api/event')
        unlisten = await listen('toggle-island', () => {
          toggleExpanded()
        })
      } catch {
        // ignore if event API unavailable
      }
    })()
    return () => {
      unlisten?.()
    }
  }, [toggleExpanded])

  // Resize native desktop overlay window tightly around active state
  useEffect(() => {
    if (!isDesktop) return
    const resize = (w: number, h: number) => {
      if (isElectron && window.islandAPI) {
        void window.islandAPI.setIslandBounds(w, h).catch(() => {})
        return
      }
      if (isTauri) {
        void import('@tauri-apps/api/core').then(({ invoke }) =>
          invoke('set_island_bounds', { width: w, height: h }).catch(() => {})
        )
      }
    }

    if (state === 'expanded') {
      resize(860, 504)
      return
    }
    if (state === 'peek') {
      resize(468, 84)
      return
    }
    const t = setTimeout(() => resize(180, 32), 290)
    return () => clearTimeout(t)
  }, [state])

  // In-window double-tap `\` and Escape handling
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable

      if (e.key === 'Escape') {
        if (managerOpen) {
          setManagerOpen(false)
        } else if (state !== 'resting') {
          setState('resting')
        }
        return
      }

      if (!isTyping && e.key === '\\') {
        const ts = Date.now()
        if (ts - lastBackslashRef.current <= 320) {
          e.preventDefault()
          lastBackslashRef.current = 0
          toggleExpanded()
        } else {
          lastBackslashRef.current = ts
        }
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [managerOpen, state, toggleExpanded])

  const handleMouseEnterShell = () => {
    if (state === 'resting') {
      setState('peek')
    }
  }

  const handleMouseLeaveShell = () => {
    if (state === 'peek') {
      setState('resting')
    }
  }

  const metrics = SHELL_METRICS[state]
  const transition = state === 'resting' ? COLLAPSE_SPRING : EXPAND_SPRING
  const { time, period } = formatClock(now)
  const nextEvent = getNextOrCurrentEvent(data.events, now)
  const pendingTasks = data.tasks.filter((t) => !t.completed).length
  const dateHeader = now.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })

  return (
    <div
      className={`fixed inset-0 flex flex-col items-center pointer-events-none ${
        isDesktop
          ? ''
          : 'bg-[radial-gradient(ellipse_at_top,#1f1f24_0%,#0b0b0e_58%,#060608_100%)]'
      }`}
      onClick={() => {
        if (state === 'expanded' && !managerOpen) {
          collapseToResting()
        }
      }}
      style={{ pointerEvents: state === 'expanded' ? 'auto' : 'none' }}
    >
      {/* Invisible expanded hover catch pad at top-center */}
      {state === 'resting' && (
        <div
          onMouseEnter={handleMouseEnterShell}
          className="fixed top-0 left-1/2 -translate-x-1/2 w-[180px] h-[22px] pointer-events-auto z-50 cursor-pointer"
          aria-hidden="true"
        />
      )}

      {/* Morphing Dynamic Island Shell */}
      <motion.div
        ref={shellRef}
        onMouseEnter={handleMouseEnterShell}
        onMouseLeave={handleMouseLeaveShell}
        onClick={(e) => {
          e.stopPropagation()
          if (state === 'peek' || state === 'resting') {
            setState('expanded')
          }
        }}
        initial={false}
        animate={{
          width: metrics.width,
          height: metrics.height,
          borderRadius: metrics.borderRadius,
          marginTop: metrics.marginTop,
        }}
        transition={transition}
        className={`island-glass gpu-layer pointer-events-auto relative overflow-hidden z-40 ${
          state === 'expanded' ? 'cursor-default' : 'cursor-pointer'
        }`}
      >
        <AnimatePresence mode="wait" initial={false}>
          {/* 1. RESTING: Razor-thin monochrome notch handle */}
          {state === 'resting' && (
            <motion.div
              key="resting"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.06 } }}
              transition={{ duration: 0.14 }}
              className="relative z-10 w-full h-full flex items-center justify-center"
            >
              <span className="w-8 h-[2px] rounded-full bg-white/30" />
            </motion.div>
          )}

          {/* 2. PEEK: Compact at-a-glance pill */}
          {state === 'peek' && (
            <motion.div
              key="peek"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.07 } }}
              transition={{ type: 'spring', stiffness: 460, damping: 36, delay: 0.02 }}
              className="relative z-10 w-full h-full px-4 flex items-center justify-between gap-3"
            >
              <div className="flex items-baseline gap-1 shrink-0">
                <span className="text-[13px] font-semibold text-white tabular-nums tracking-[-0.01em]">
                  {time}
                </span>
                <span className="text-[9px] font-medium text-white/45 tracking-wider">
                  {period}
                </span>
              </div>

              <div className="flex items-center gap-2 min-w-0 flex-1 justify-center">
                {nextEvent ? (
                  <>
                    <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0" />
                    <span className="text-[12px] text-white/85 truncate max-w-[150px]">
                      {nextEvent.title}
                    </span>
                    <span className="text-[10px] text-white/45 tabular-nums shrink-0">
                      {getCountdownLabel(nextEvent, now)}
                    </span>
                  </>
                ) : (
                  <span className="text-[11px] text-white/45">No upcoming events</span>
                )}
              </div>

              <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-white/[0.09] border border-white/[0.12] shrink-0">
                <span className="text-[10px] font-semibold text-white tabular-nums">
                  {pendingTasks}
                </span>
                <span className="text-[9px] text-white/55 uppercase tracking-wider">tasks</span>
              </div>
            </motion.div>
          )}

          {/* 3. EXPANDED: Google Calendar timeline (left) + Google Tasks (right) */}
          {state === 'expanded' && (
            <motion.div
              key="expanded"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.07 } }}
              transition={{ duration: 0.12 }}
              className="relative z-10 w-full h-full flex flex-col px-5 pt-4 pb-4"
            >
              {/* Top Control Bar */}
              <motion.header
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ type: 'spring', stiffness: 440, damping: 34, delay: 0.02 }}
                className="flex items-center justify-between pb-3 mb-3 border-b border-white/[0.08]"
              >
                <div className="flex items-baseline gap-2.5">
                  <span className="text-[16px] font-semibold text-white tabular-nums tracking-[-0.02em]">
                    {time}
                  </span>
                  <span className="text-[10px] font-medium text-white/45 tracking-wider">
                    {period}
                  </span>
                  <span className="text-white/18">·</span>
                  <span className="text-[12px] text-white/60">{dateHeader}</span>
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md bg-white/[0.05] border border-white/[0.08] text-[9px] font-mono text-white/38 tracking-wider mr-1">
                    {isElectron ? 'Ctrl+\\ toggle' : '\\\\ toggle'}
                  </span>

                  {googleStatus.connected && (
                    <button
                      type="button"
                      onClick={() => void handleGoogleSync()}
                      title={`Sync ${googleStatus.email ?? 'Google'}`}
                      aria-label="Sync Google Calendar and Tasks"
                      className="w-7 h-7 rounded-full flex items-center justify-center text-white/50 hover:text-white hover:bg-white/[0.09] transition-colors cursor-pointer"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`}
                        strokeWidth={1.75}
                      />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => setManagerOpen(true)}
                    title="Manage events & tasks"
                    aria-label="Manage events and tasks"
                    className="w-7 h-7 rounded-full flex items-center justify-center text-white/50 hover:text-white hover:bg-white/[0.09] transition-colors cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.75} />
                  </button>

                  <button
                    type="button"
                    onClick={collapseToResting}
                    title="Collapse (Esc)"
                    aria-label="Collapse"
                    className="w-7 h-7 rounded-full flex items-center justify-center text-white/50 hover:text-white hover:bg-white/[0.09] transition-colors cursor-pointer"
                  >
                    <ChevronUp className="w-4 h-4" strokeWidth={1.75} />
                  </button>
                </div>
              </motion.header>

              {/* Dual-Column Content */}
              <div className="flex-1 min-h-0 grid grid-cols-2 divide-x divide-white/[0.08]">
                <CalendarPanel events={data.events} now={now} />
                <TasksPanel
                  tasks={data.tasks}
                  now={now}
                  onToggleTask={handleToggleTask}
                  onToggleSubtask={handleToggleSubtask}
                  onToggleStar={handleToggleStar}
                  onAddSubtask={handleAddSubtask}
                />
              </div>

              {/* Minimal separate Edit/Manager modal */}
              <ManagerModal
                open={managerOpen}
                data={data}
                googleStatus={googleStatus}
                syncing={syncing}
                onClose={() => setManagerOpen(false)}
                onChange={onDataChange}
                onGoogleStatusChange={setGoogleStatus}
                onGoogleSync={handleGoogleSync}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  )
}
