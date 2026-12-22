import { useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Calendar as CalendarIcon, MapPin } from 'lucide-react'
import type { CalendarEvent } from '../types'
import { formatISODate } from '../store/localStore'
import {
  formatTime12h,
  getEventStatus,
  getWeekStrip,
  toMinutes,
} from '../hooks/timeHelpers'

interface CalendarPanelProps {
  events: CalendarEvent[]
  now: Date
}

const START_HOUR = 6
const END_HOUR = 23
const HOUR_HEIGHT = 48 // px per hour
const TOTAL_HOURS = END_HOUR - START_HOUR + 1

interface PositionedEvent {
  event: CalendarEvent
  top: number
  height: number
  column: number
  totalColumns: number
}

/**
 * Simple Google Calendar–style overlap layout:
 * assigns colliding events into side-by-side columns so nothing covers anything else.
 */
function layoutDayEvents(dayEvents: CalendarEvent[]): PositionedEvent[] {
  const sorted = [...dayEvents].sort((a, b) => {
    const startDiff = toMinutes(a.startTime) - toMinutes(b.startTime)
    if (startDiff !== 0) return startDiff
    return toMinutes(b.endTime) - toMinutes(a.endTime)
  })

  const positioned: PositionedEvent[] = []
  let cluster: CalendarEvent[] = []
  let clusterEnd = -1

  const flushCluster = () => {
    if (cluster.length === 0) return
    const colEnds: number[] = []
    const assignments: { event: CalendarEvent; col: number }[] = []

    for (const ev of cluster) {
      const start = toMinutes(ev.startTime)
      const end = Math.max(start + 20, toMinutes(ev.endTime))
      let placed = -1
      for (let i = 0; i < colEnds.length; i++) {
        if (colEnds[i] <= start) {
          colEnds[i] = end
          placed = i
          break
        }
      }
      if (placed === -1) {
        placed = colEnds.length
        colEnds.push(end)
      }
      assignments.push({ event: ev, col: placed })
    }

    const totalCols = Math.max(1, colEnds.length)
    for (const { event, col } of assignments) {
      const startRaw = toMinutes(event.startTime)
      const endRaw = Math.max(startRaw + 20, toMinutes(event.endTime))
      const clampedStart = Math.max(START_HOUR * 60, startRaw)
      const clampedEnd = Math.min((END_HOUR + 1) * 60, endRaw)
      if (clampedEnd <= clampedStart) continue

      const top = ((clampedStart - START_HOUR * 60) / 60) * HOUR_HEIGHT
      const height = Math.max(24, ((clampedEnd - clampedStart) / 60) * HOUR_HEIGHT - 2)
      positioned.push({ event, top, height, column: col, totalColumns: totalCols })
    }

    cluster = []
    clusterEnd = -1
  }

  for (const ev of sorted) {
    const start = toMinutes(ev.startTime)
    const end = Math.max(start + 20, toMinutes(ev.endTime))
    if (cluster.length === 0 || start < clusterEnd) {
      cluster.push(ev)
      clusterEnd = Math.max(clusterEnd, end)
    } else {
      flushCluster()
      cluster.push(ev)
      clusterEnd = end
    }
  }
  flushCluster()

  return positioned
}

function formatHourLabel(hour: number): string {
  if (hour === 0) return '12 AM'
  if (hour === 12) return '12 PM'
  return hour > 12 ? `${hour - 12} PM` : `${hour} AM`
}

export function CalendarPanel({ events, now }: CalendarPanelProps) {
  const todayISO = formatISODate(now)
  const [selectedISO, setSelectedISO] = useState<string>(todayISO)
  const scrollRef = useRef<HTMLDivElement>(null)

  const weekStrip = useMemo(() => getWeekStrip(now), [now])
  const eventDates = useMemo(() => new Set(events.map((e) => e.date)), [events])

  const dayEvents = useMemo(
    () => events.filter((e) => e.date === selectedISO),
    [events, selectedISO]
  )

  const positioned = useMemo(() => layoutDayEvents(dayEvents), [dayEvents])

  const selectedDateObj = useMemo(() => {
    const [y, m, d] = selectedISO.split('-').map(Number)
    return new Date(y, m - 1, d)
  }, [selectedISO])

  const monthLabel = selectedDateObj.toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
  })

  const isViewingToday = selectedISO === todayISO

  // Current time indicator vertical offset
  const nowMinutes = now.getHours() * 60 + now.getMinutes()
  const showNowLine =
    isViewingToday && nowMinutes >= START_HOUR * 60 && nowMinutes <= (END_HOUR + 1) * 60
  const nowTop = ((nowMinutes - START_HOUR * 60) / 60) * HOUR_HEIGHT

  // Smooth auto-scroll to current time (or first event of another day)
  useEffect(() => {
    const el = scrollRef.current
    if (!el) return
    let targetPx = 0
    if (isViewingToday && showNowLine) {
      targetPx = Math.max(0, nowTop - 92)
    } else if (positioned.length > 0) {
      targetPx = Math.max(0, positioned[0].top - 36)
    } else {
      // default to ~9 AM
      targetPx = (9 - START_HOUR) * HOUR_HEIGHT
    }
    el.scrollTo({ top: targetPx, behavior: 'smooth' })
  }, [selectedISO, isViewingToday, showNowLine, positioned.length > 0 ? positioned[0]?.top : 0])

  const hours = useMemo(
    () => Array.from({ length: TOTAL_HOURS }, (_, idx) => START_HOUR + idx),
    []
  )

  return (
    <motion.section
      initial={{ opacity: 0, x: -10 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -6, transition: { duration: 0.08 } }}
      transition={{ type: 'spring', stiffness: 360, damping: 32, delay: 0.03 }}
      className="flex flex-col h-full min-h-0 pr-4"
    >
      {/* Column Header */}
      <div className="flex items-center justify-between mb-2.5">
        <div className="flex items-center gap-2">
          <CalendarIcon className="w-3.5 h-3.5 text-white/60" strokeWidth={1.75} />
          <h2 className="text-[11px] font-semibold tracking-[0.12em] uppercase text-white/75">
            Calendar
          </h2>
          {!isViewingToday && (
            <button
              type="button"
              onClick={() => setSelectedISO(todayISO)}
              className="text-[9px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-white text-[#0A0A0C] hover:bg-white/90 transition-colors cursor-pointer"
            >
              Today
            </button>
          )}
        </div>
        <span className="text-[11px] text-white/45 tabular-nums">
          {monthLabel} · {dayEvents.length} {dayEvents.length === 1 ? 'event' : 'events'}
        </span>
      </div>

      {/* Clickable Monochrome Week Strip */}
      <div className="grid grid-cols-7 gap-1 mb-3 p-1 rounded-2xl bg-white/[0.03] border border-white/[0.06]">
        {weekStrip.map((day) => {
          const isSelected = day.iso === selectedISO
          const hasEvent = eventDates.has(day.iso)
          return (
            <button
              key={day.iso}
              type="button"
              onClick={() => setSelectedISO(day.iso)}
              className={`relative flex flex-col items-center justify-center py-1.5 rounded-xl transition-colors cursor-pointer ${
                isSelected
                  ? 'text-[#0A0A0C]'
                  : day.isToday
                  ? 'text-white hover:bg-white/[0.08]'
                  : 'text-white/55 hover:text-white/85 hover:bg-white/[0.05]'
              }`}
            >
              {isSelected && (
                <motion.span
                  layoutId="calendar-day-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                  className="absolute inset-0 rounded-xl bg-white shadow-[0_2px_10px_rgba(255,255,255,0.2)]"
                />
              )}
              <span
                className={`relative z-10 text-[9px] font-semibold tracking-wider uppercase ${
                  isSelected
                    ? 'text-[#0A0A0C]/65'
                    : day.isToday
                    ? 'text-white/80'
                    : 'text-white/35'
                }`}
              >
                {day.short}
              </span>
              <span className="relative z-10 text-[12px] font-semibold leading-tight mt-0.5 tabular-nums">
                {day.dayNum}
              </span>
              <span
                className={`relative z-10 w-1 h-1 rounded-full mt-1 ${
                  hasEvent
                    ? isSelected
                      ? 'bg-[#0A0A0C]'
                      : day.isToday
                      ? 'bg-white'
                      : 'bg-white/45'
                    : 'bg-transparent'
                }`}
              />
            </button>
          )
        })}
      </div>

      {/* Google Calendar Hour-by-Hour Timeline (scrollbar hidden) */}
      <div
        ref={scrollRef}
        className="flex-1 min-h-0 overflow-y-auto island-scroll relative rounded-2xl bg-white/[0.015] border border-white/[0.05] px-2 py-2"
      >
        <div className="relative" style={{ height: `${TOTAL_HOURS * HOUR_HEIGHT}px` }}>
          {/* Hour Gridlines */}
          {hours.map((hour, idx) => (
            <div
              key={hour}
              className="absolute left-0 right-0 flex items-start pointer-events-none"
              style={{ top: `${idx * HOUR_HEIGHT}px`, height: `${HOUR_HEIGHT}px` }}
            >
              <span className="w-[42px] pr-2 text-right text-[9px] font-medium text-white/34 tabular-nums -mt-[6px] shrink-0 select-none">
                {formatHourLabel(hour)}
              </span>
              <div className="flex-1 border-t border-white/[0.065] h-full relative">
                <div className="absolute left-0 right-0 top-1/2 border-t border-dashed border-white/[0.03]" />
              </div>
            </div>
          ))}

          {/* Live Current-Time Line — blood red, thin, sits behind event cards so text is never covered */}
          {showNowLine && (
            <div
              className="absolute left-[38px] right-0 z-[5] flex items-center pointer-events-none"
              style={{ top: `${nowTop}px`, transform: 'translateY(-50%)' }}
            >
              <span className="w-2 h-2 rounded-full bg-[#B91C1C] shadow-[0_0_6px_rgba(185,28,28,0.65)] shrink-0 z-30" />
              <div className="flex-1 h-[1px] bg-[#B91C1C]/75" />
            </div>
          )}

          {/* Proportional Event Blocks */}
          <div className="absolute top-0 bottom-0 left-[44px] right-1 z-10">
            <AnimatePresence mode="popLayout">
              {positioned.map(({ event, top, height, column, totalColumns }) => {
                const status = getEventStatus(event, now)
                const isCurrent = status === 'current'
                const isPast = status === 'past'
                const widthPct = 100 / totalColumns
                const leftPct = column * widthPct
                const isCompact = height < 40

                return (
                  <motion.article
                    key={`${selectedISO}-${event.id}`}
                    initial={{ opacity: 0, scale: 0.96, y: 4 }}
                    animate={{ opacity: isPast ? 0.48 : 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.97, transition: { duration: 0.1 } }}
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    style={{
                      top: `${top}px`,
                      height: `${height}px`,
                      left: `calc(${leftPct}% + ${column > 0 ? 2 : 0}px)`,
                      width: `calc(${widthPct}% - ${totalColumns > 1 ? 2 : 0}px)`,
                    }}
                    className={`absolute rounded-xl px-2.5 py-1.5 overflow-hidden border transition-colors ${
                      isCurrent
                        ? 'bg-[#1f1f24]/95 border-white/35 shadow-[inset_0_2px_0_0_#ffffff,0_6px_18px_-6px_rgba(0,0,0,0.65)]'
                        : 'bg-[#19191d]/92 border-white/[0.12] hover:bg-[#222228]/95 hover:border-white/[0.2] shadow-[inset_2px_0_0_0_rgba(255,255,255,0.45)]'
                    }`}
                    title={`${event.title} (${formatTime12h(event.startTime)} – ${formatTime12h(event.endTime)})`}
                  >
                    {isCompact ? (
                      <div className="flex items-center justify-between gap-1.5 h-full">
                        <span className="text-[11px] font-medium text-white truncate">
                          {event.title}
                        </span>
                        <span className="text-[9px] text-white/50 tabular-nums shrink-0">
                          {formatTime12h(event.startTime).replace(' AM', 'a').replace(' PM', 'p')}
                        </span>
                      </div>
                    ) : (
                      <div className="flex flex-col h-full justify-between">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            {isCurrent && (
                              <span className="w-1.5 h-1.5 rounded-full bg-white shrink-0" />
                            )}
                            <h3 className="text-[12px] font-medium text-white truncate leading-tight">
                              {event.title}
                            </h3>
                          </div>
                          <p className="text-[10px] text-white/55 tabular-nums mt-0.5 truncate">
                            {formatTime12h(event.startTime)} – {formatTime12h(event.endTime)}
                          </p>
                        </div>

                        {height >= 64 && (event.location || event.tag) && (
                          <div className="flex items-center justify-between gap-1.5 mt-1">
                            {event.location ? (
                              <span className="inline-flex items-center gap-0.5 text-[9px] text-white/45 truncate">
                                <MapPin className="w-2.5 h-2.5 shrink-0" />
                                {event.location}
                              </span>
                            ) : (
                              <span />
                            )}
                            {event.tag && (
                              <span className="text-[8px] font-semibold tracking-[0.08em] uppercase px-1.5 py-0.5 rounded bg-white/[0.08] text-white/55 shrink-0">
                                {event.tag}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </motion.article>
                )
              })}
            </AnimatePresence>

            {positioned.length === 0 && (
              <div className="absolute inset-x-0 top-[144px] flex flex-col items-center justify-center text-center pointer-events-none">
                <span className="text-[12px] text-white/38">No events scheduled</span>
                <span className="text-[10px] text-white/24 mt-0.5">
                  Click the edit icon to add one
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </motion.section>
  )
}
