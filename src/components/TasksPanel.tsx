import { useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Check,
  CheckSquare,
  ChevronDown,
  Clock,
  Plus,
  Repeat,
  Star,
} from 'lucide-react'
import type { TaskItem, TaskPriority } from '../types'
import { formatISODate } from '../store/localStore'
import { formatTime12h } from '../hooks/timeHelpers'

interface TasksPanelProps {
  tasks: TaskItem[]
  now: Date
  onToggleTask: (taskId: string) => void
  onToggleSubtask: (taskId: string, subtaskId: string) => void
  onToggleStar: (taskId: string) => void
  onAddSubtask: (taskId: string, title: string) => void
}

const priorityOrder: Record<TaskPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
}

// Tasteful micro-confetti particles reserved strictly for completion celebration
const CONFETTI_PARTICLES = [
  { x: -16, y: -14, r: -45, color: '#34D399' },
  { x: 14, y: -16, r: 52, color: '#60A5FA' },
  { x: -20, y: 2, r: -110, color: '#FBBF24' },
  { x: 20, y: -2, r: 95, color: '#F472B6' },
  { x: -8, y: -20, r: 30, color: '#A78BFA' },
  { x: 10, y: 12, r: -65, color: '#4ADE80' },
  { x: -12, y: 14, r: 78, color: '#38BDF8' },
  { x: 4, y: -22, r: 120, color: '#FB923C' },
]

function MicroConfetti({ active }: { active: boolean }) {
  if (!active) return null
  return (
    <span className="pointer-events-none absolute inset-0 flex items-center justify-center z-30">
      {CONFETTI_PARTICLES.map((p, i) => (
        <motion.span
          key={i}
          initial={{ opacity: 1, x: 0, y: 0, scale: 0.9, rotate: 0 }}
          animate={{ opacity: 0, x: p.x, y: p.y, scale: 0.45, rotate: p.r }}
          transition={{ duration: 0.52, ease: [0.22, 1, 0.36, 1] }}
          style={{ backgroundColor: p.color }}
          className="absolute w-[3.5px] h-[3.5px] rounded-[1px]"
        />
      ))}
    </span>
  )
}

export function TasksPanel({
  tasks,
  now,
  onToggleTask,
  onToggleSubtask,
  onToggleStar,
  onAddSubtask,
}: TasksPanelProps) {
  const todayISO = formatISODate(now)
  const [selectedList, setSelectedList] = useState<string>('All')
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({})
  const [showCompleted, setShowCompleted] = useState(false)
  const [subtaskDrafts, setSubtaskDrafts] = useState<Record<string, string>>({})
  const [addingSubtaskFor, setAddingSubtaskFor] = useState<string | null>(null)

  // Brief celebration state before moving task to Completed
  const [completingTasks, setCompletingTasks] = useState<Record<string, boolean>>({})
  const [burstSubtasks, setBurstSubtasks] = useState<Record<string, boolean>>({})
  const timersRef = useRef<Record<string, ReturnType<typeof setTimeout>>>({})

  const triggerTaskComplete = (taskId: string) => {
    if (completingTasks[taskId]) return
    setCompletingTasks((prev) => ({ ...prev, [taskId]: true }))
    timersRef.current[taskId] = setTimeout(() => {
      onToggleTask(taskId)
      setCompletingTasks((prev) => {
        const next = { ...prev }
        delete next[taskId]
        return next
      })
      delete timersRef.current[taskId]
    }, 520)
  }

  const triggerSubtaskToggle = (taskId: string, subtaskId: string, currentlyDone: boolean) => {
    if (!currentlyDone) {
      setBurstSubtasks((prev) => ({ ...prev, [subtaskId]: true }))
      setTimeout(() => {
        setBurstSubtasks((prev) => {
          const next = { ...prev }
          delete next[subtaskId]
          return next
        })
      }, 540)
    }
    onToggleSubtask(taskId, subtaskId)
  }

  const listNames = useMemo(() => {
    const unique = new Set<string>()
    tasks.forEach((t) => {
      if (t.listName) unique.add(t.listName)
    })
    return ['All', 'Starred', ...Array.from(unique)]
  }, [tasks])

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (selectedList === 'All') return true
      if (selectedList === 'Starred') return Boolean(t.starred)
      return t.listName === selectedList
    })
  }, [tasks, selectedList])

  const activeTasks = useMemo(() => {
    return [...filteredTasks]
      .filter((t) => !t.completed)
      .sort((a, b) => {
        if (Boolean(a.starred) !== Boolean(b.starred)) return a.starred ? -1 : 1
        if (priorityOrder[a.priority] !== priorityOrder[b.priority]) {
          return priorityOrder[a.priority] - priorityOrder[b.priority]
        }
        return (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999')
      })
  }, [filteredTasks])

  const completedTasks = useMemo(
    () => filteredTasks.filter((t) => t.completed),
    [filteredTasks]
  )

  const total = filteredTasks.length
  const completedCount = completedTasks.length
  const allDone = total > 0 && completedCount === total
  const progress = total === 0 ? 0 : completedCount / total

  const radius = 8
  const circumference = 2 * Math.PI * radius
  const strokeOffset = circumference * (1 - progress)

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  const handleCreateSubtask = (taskId: string) => {
    const text = (subtaskDrafts[taskId] ?? '').trim()
    if (!text) return
    onAddSubtask(taskId, text)
    setSubtaskDrafts((prev) => ({ ...prev, [taskId]: '' }))
    setAddingSubtaskFor(null)
    setExpandedIds((prev) => ({ ...prev, [taskId]: true }))
  }

  const formatDueLabel = (task: TaskItem) => {
    if (!task.dueDate && !task.dueTime) return null
    if (task.dueDate === todayISO) {
      return task.dueTime ? `Today · ${formatTime12h(task.dueTime)}` : 'Today'
    }
    const datePart = task.dueDate ? task.dueDate.slice(5) : ''
    if (task.dueTime) return `${datePart} · ${formatTime12h(task.dueTime)}`
    return datePart
  }

  return (
    <motion.section
      initial={{ opacity: 0, x: 10 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 6, transition: { duration: 0.08 } }}
      transition={{ type: 'spring', stiffness: 360, damping: 32, delay: 0.05 }}
      className="flex flex-col h-full min-h-0 pl-4"
    >
      {/* Column Header */}
      <div className="flex items-center justify-between mb-2.5">
        <div className="flex items-center gap-2">
          <CheckSquare className="w-3.5 h-3.5 text-white/60" strokeWidth={1.75} />
          <h2 className="text-[11px] font-semibold tracking-[0.12em] uppercase text-white/75">
            Tasks
          </h2>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`text-[11px] tabular-nums transition-colors duration-300 ${
              allDone ? 'text-[#22C55E] font-medium' : 'text-white/50'
            }`}
          >
            {completedCount}/{total} done
          </span>
          <svg
            width="20"
            height="20"
            viewBox="0 0 20 20"
            className="-rotate-90"
            style={
              allDone
                ? { filter: 'drop-shadow(0 0 6px rgba(34, 197, 94, 0.55))' }
                : undefined
            }
          >
            <circle
              cx="10"
              cy="10"
              r={radius}
              fill="none"
              stroke={allDone ? 'rgba(34, 197, 94, 0.22)' : 'rgba(255,255,255,0.12)'}
              strokeWidth="2"
            />
            <motion.circle
              cx="10"
              cy="10"
              r={radius}
              fill="none"
              stroke={allDone ? '#22C55E' : '#ffffff'}
              strokeWidth="2"
              strokeLinecap="round"
              strokeDasharray={circumference}
              animate={{
                strokeDashoffset: strokeOffset,
                stroke: allDone ? '#22C55E' : '#ffffff',
              }}
              transition={{ type: 'spring', stiffness: 200, damping: 26 }}
            />
          </svg>
        </div>
      </div>

      {/* Google Tasks List Switcher Pills */}
      <div className="flex items-center gap-1 mb-3 overflow-x-auto island-scroll pb-0.5">
        {listNames.map((list) => {
          const active = selectedList === list
          return (
            <button
              key={list}
              type="button"
              onClick={() => setSelectedList(list)}
              className={`relative px-2.5 py-1 rounded-full text-[10px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                active ? 'text-[#0A0A0C]' : 'text-white/50 hover:text-white/85 bg-white/[0.04]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="tasks-list-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  className="absolute inset-0 rounded-full bg-white"
                />
              )}
              <span className="relative z-10">{list}</span>
            </button>
          )
        })}
      </div>

      {/* Scrollable Tasks List (scrollbar hidden) */}
      <div className="flex-1 min-h-0 overflow-y-auto island-scroll space-y-2 pb-1">
        <AnimatePresence initial={false}>
          {activeTasks.length === 0 && completedTasks.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-8">
              <span className="text-[12px] text-white/40">No tasks in {selectedList}</span>
              <span className="text-[10px] text-white/25 mt-0.5">
                Click the edit icon above to add tasks
              </span>
            </div>
          ) : activeTasks.length === 0 && allDone ? (
            <motion.div
              key="all-done-banner"
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              className="rounded-2xl px-4 py-6 text-center bg-white/[0.03] border border-[#22C55E]/25"
            >
              <div className="w-7 h-7 mx-auto mb-2 rounded-full bg-[#22C55E]/15 border border-[#22C55E]/50 flex items-center justify-center">
                <Check className="w-3.5 h-3.5 text-[#22C55E]" strokeWidth={2.75} />
              </div>
              <p className="text-[12px] font-medium text-white">All tasks completed</p>
              <p className="text-[10px] text-white/40 mt-0.5">Clean slate for the day</p>
            </motion.div>
          ) : (
            activeTasks.map((task) => {
              const subtasks = task.subtasks ?? []
              const hasSubtasks = subtasks.length > 0
              const subDone = subtasks.filter((s) => s.completed).length
              const isExpanded = expandedIds[task.id] ?? (hasSubtasks && task.starred)
              const isCelebrating = Boolean(completingTasks[task.id])
              const dueLabel = formatDueLabel(task)

              return (
                <motion.article
                  key={task.id}
                  layout="position"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: isCelebrating ? 0.65 : 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, transition: { duration: 0.16 } }}
                  transition={{ type: 'spring', stiffness: 400, damping: 32 }}
                  className="island-card rounded-2xl px-3 py-2.5"
                >
                  <div className="flex items-start gap-2.5">
                    {/* One-click Completion Circle with animated checkmark + micro-confetti */}
                    <div className="relative mt-0.5 shrink-0">
                      <MicroConfetti active={isCelebrating} />
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.82 }}
                        onClick={() => triggerTaskComplete(task.id)}
                        aria-label={`Mark "${task.title}" done`}
                        className={`relative z-10 w-4 h-4 rounded-full border flex items-center justify-center transition-colors cursor-pointer ${
                          isCelebrating
                            ? 'bg-white border-white text-[#0A0A0C]'
                            : task.priority === 'high'
                            ? 'border-white/85 hover:bg-white/20'
                            : task.priority === 'medium'
                            ? 'border-white/50 hover:border-white/80 hover:bg-white/15'
                            : 'border-white/28 hover:border-white/65 hover:bg-white/10'
                        }`}
                      >
                        {isCelebrating && (
                          <svg width="10" height="10" viewBox="0 0 12 12" fill="none">
                            <motion.path
                              d="M2.5 6.2L5 8.7L9.5 3.5"
                              stroke="#0A0A0C"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              initial={{ pathLength: 0 }}
                              animate={{ pathLength: 1 }}
                              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                            />
                          </svg>
                        )}
                      </motion.button>
                    </div>

                    {/* Main Task Body */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => toggleExpand(task.id)}
                          className="text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <span className="relative inline-block max-w-full">
                            <span
                              className={`text-[12.5px] font-medium leading-snug tracking-[-0.01em] transition-colors ${
                                isCelebrating ? 'text-white/50' : 'text-white'
                              }`}
                            >
                              {task.title}
                            </span>
                            {/* Animated strikethrough sweep */}
                            <motion.span
                              initial={false}
                              animate={{ scaleX: isCelebrating ? 1 : 0 }}
                              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                              style={{ transformOrigin: 'left center' }}
                              className="absolute left-0 right-0 top-[52%] h-[1.5px] bg-white/75 rounded-full pointer-events-none"
                            />
                          </span>
                          {task.notes && (
                            <p className="text-[10.5px] text-white/44 leading-snug mt-0.5 line-clamp-2">
                              {task.notes}
                            </p>
                          )}
                        </button>

                        {/* Star Toggle + Expand Chevron */}
                        <div className="flex items-center gap-0.5 shrink-0">
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.82 }}
                            onClick={() => onToggleStar(task.id)}
                            aria-label={task.starred ? 'Unstar task' : 'Star task'}
                            className={`p-1 rounded-lg transition-colors cursor-pointer ${
                              task.starred
                                ? 'text-white'
                                : 'text-white/25 hover:text-white/65'
                            }`}
                          >
                            <Star
                              className="w-3 h-3"
                              fill={task.starred ? 'currentColor' : 'none'}
                              strokeWidth={1.75}
                            />
                          </motion.button>

                          {(hasSubtasks || task.notes) && (
                            <button
                              type="button"
                              onClick={() => toggleExpand(task.id)}
                              aria-label="Toggle subtasks"
                              className="p-1 rounded-lg text-white/35 hover:text-white/80 transition-colors cursor-pointer"
                            >
                              <ChevronDown
                                className={`w-3 h-3 transition-transform duration-200 ${
                                  isExpanded ? 'rotate-180' : ''
                                }`}
                              />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Metadata Row (Google Tasks chips) */}
                      <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                        {dueLabel && (
                          <span className="inline-flex items-center gap-1 text-[9.5px] text-white/55 bg-white/[0.06] border border-white/[0.08] px-1.5 py-0.5 rounded-full tabular-nums">
                            <Clock className="w-2.5 h-2.5" />
                            {dueLabel}
                          </span>
                        )}

                        {task.repeat && task.repeat !== 'none' && (
                          <span className="inline-flex items-center gap-1 text-[9.5px] text-white/48 bg-white/[0.05] px-1.5 py-0.5 rounded-full capitalize">
                            <Repeat className="w-2.5 h-2.5" />
                            {task.repeat}
                          </span>
                        )}

                        {hasSubtasks && (
                          <button
                            type="button"
                            onClick={() => toggleExpand(task.id)}
                            className="text-[9.5px] font-medium text-white/55 bg-white/[0.05] px-1.5 py-0.5 rounded-full tabular-nums hover:bg-white/[0.1] transition-colors cursor-pointer"
                          >
                            {subDone}/{subtasks.length} subtasks
                          </button>
                        )}

                        {task.category && (
                          <span className="text-[8.5px] font-semibold tracking-[0.08em] uppercase text-white/35 px-1">
                            {task.category}
                          </span>
                        )}
                      </div>

                      {/* Nested Subtasks (Expandable) */}
                      <AnimatePresence initial={false}>
                        {isExpanded && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                            className="overflow-hidden"
                          >
                            <div className="mt-2 pt-2 border-t border-white/[0.06] pl-2 border-l border-l-white/[0.1] space-y-1.5">
                              {subtasks.map((st) => {
                                const isBursting = Boolean(burstSubtasks[st.id])
                                return (
                                  <button
                                    key={st.id}
                                    type="button"
                                    onClick={() =>
                                      triggerSubtaskToggle(task.id, st.id, st.completed)
                                    }
                                    className="w-full flex items-center gap-2 text-left group cursor-pointer"
                                  >
                                    <span className="relative shrink-0">
                                      <MicroConfetti active={isBursting} />
                                      <span
                                        className={`relative z-10 w-3.5 h-3.5 rounded-full border flex items-center justify-center transition-colors ${
                                          st.completed
                                            ? 'bg-white border-white text-[#0A0A0C]'
                                            : 'border-white/35 group-hover:border-white/75'
                                        }`}
                                      >
                                        {st.completed && (
                                          <svg width="8" height="8" viewBox="0 0 12 12" fill="none">
                                            <motion.path
                                              d="M2.5 6.2L5 8.7L9.5 3.5"
                                              stroke="#0A0A0C"
                                              strokeWidth="2.2"
                                              strokeLinecap="round"
                                              strokeLinejoin="round"
                                              initial={{ pathLength: 0 }}
                                              animate={{ pathLength: 1 }}
                                              transition={{ duration: 0.2 }}
                                            />
                                          </svg>
                                        )}
                                      </span>
                                    </span>
                                    <span className="relative inline-block max-w-full">
                                      <span
                                        className={`text-[11px] leading-snug transition-colors ${
                                          st.completed
                                            ? 'text-white/35'
                                            : 'text-white/78 group-hover:text-white'
                                        }`}
                                      >
                                        {st.title}
                                      </span>
                                      <motion.span
                                        initial={false}
                                        animate={{ scaleX: st.completed ? 1 : 0 }}
                                        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                                        style={{ transformOrigin: 'left center' }}
                                        className="absolute left-0 right-0 top-[54%] h-[1px] bg-white/45 rounded-full pointer-events-none"
                                      />
                                    </span>
                                  </button>
                                )
                              })}

                              {/* Inline Quick Add Subtask */}
                              {addingSubtaskFor === task.id ? (
                                <form
                                  onSubmit={(e) => {
                                    e.preventDefault()
                                    handleCreateSubtask(task.id)
                                  }}
                                  className="flex items-center gap-1.5 pt-0.5"
                                >
                                  <input
                                    autoFocus
                                    type="text"
                                    placeholder="Subtask title..."
                                    value={subtaskDrafts[task.id] ?? ''}
                                    onChange={(e) =>
                                      setSubtaskDrafts((prev) => ({
                                        ...prev,
                                        [task.id]: e.target.value,
                                      }))
                                    }
                                    onBlur={() => {
                                      if (!(subtaskDrafts[task.id] ?? '').trim()) {
                                        setAddingSubtaskFor(null)
                                      }
                                    }}
                                    className="flex-1 px-2 py-1 rounded-lg bg-white/[0.06] border border-white/[0.14] text-[10.5px] text-white placeholder:text-white/30 outline-none focus:border-white/35"
                                  />
                                  <button
                                    type="submit"
                                    className="px-2 py-1 rounded-lg bg-white text-[#0A0A0C] text-[10px] font-semibold cursor-pointer"
                                  >
                                    Add
                                  </button>
                                </form>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setAddingSubtaskFor(task.id)}
                                  className="inline-flex items-center gap-1 text-[10px] text-white/38 hover:text-white/75 pt-0.5 transition-colors cursor-pointer"
                                >
                                  <Plus className="w-2.5 h-2.5" />
                                  Add subtask
                                </button>
                              )}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>
                </motion.article>
              )
            })
          )}
        </AnimatePresence>

        {/* Collapsible Completed Section (Google Tasks style) */}
        {completedTasks.length > 0 && (
          <div className="pt-1">
            <button
              type="button"
              onClick={() => setShowCompleted((prev) => !prev)}
              className="w-full flex items-center justify-between px-2 py-1.5 rounded-xl text-[10.5px] text-white/45 hover:text-white/75 hover:bg-white/[0.04] transition-colors cursor-pointer"
            >
              <span className="tabular-nums">Completed ({completedTasks.length})</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-200 ${
                  showCompleted ? 'rotate-180' : ''
                }`}
              />
            </button>

            <AnimatePresence initial={false}>
              {showCompleted && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.18 }}
                  className="overflow-hidden space-y-1.5 mt-1.5"
                >
                  {completedTasks.map((task) => (
                    <div
                      key={task.id}
                      className="rounded-xl px-3 py-2 bg-white/[0.025] border border-white/[0.05] flex items-center gap-2.5 opacity-60 hover:opacity-90 transition-opacity"
                    >
                      <button
                        type="button"
                        onClick={() => onToggleTask(task.id)}
                        aria-label={`Mark "${task.title}" incomplete`}
                        className="w-4 h-4 rounded-full bg-white text-[#0A0A0C] flex items-center justify-center shrink-0 cursor-pointer"
                      >
                        <Check className="w-2.5 h-2.5" strokeWidth={3} />
                      </button>
                      <span className="text-[12px] line-through text-white/60 truncate">
                        {task.title}
                      </span>
                    </div>
                  ))}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </div>
    </motion.section>
  )
}
