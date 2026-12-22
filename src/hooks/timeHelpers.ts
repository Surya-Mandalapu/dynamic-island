import type { CalendarEvent } from '../types'
import { addDays, formatISODate } from '../store/localStore'

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

export function formatTime12h(hhmm: string): string {
  const [hRaw, mRaw] = hhmm.split(':').map(Number)
  const h = hRaw ?? 0
  const m = mRaw ?? 0
  const period = h >= 12 ? 'PM' : 'AM'
  const hour12 = h % 12 === 0 ? 12 : h % 12
  return `${hour12}:${String(m).padStart(2, '0')} ${period}`
}

export function formatClock(date: Date): { time: string; period: string } {
  const h = date.getHours()
  const m = String(date.getMinutes()).padStart(2, '0')
  const period = h >= 12 ? 'PM' : 'AM'
  const hour12 = h % 12 === 0 ? 12 : h % 12
  return { time: `${hour12}:${m}`, period }
}

export type EventStatus = 'past' | 'current' | 'upcoming'

export function getEventStatus(event: CalendarEvent, now: Date): EventStatus {
  const todayISO = formatISODate(now)
  if (event.date < todayISO) return 'past'
  if (event.date > todayISO) return 'upcoming'

  const nowMin = now.getHours() * 60 + now.getMinutes()
  const startMin = toMinutes(event.startTime)
  const endMin = toMinutes(event.endTime)

  if (nowMin >= endMin) return 'past'
  if (nowMin >= startMin && nowMin < endMin) return 'current'
  return 'upcoming'
}

export function getCountdownLabel(event: CalendarEvent, now: Date): string {
  const todayISO = formatISODate(now)
  if (event.date > todayISO) {
    const [y, m, d] = event.date.split('-').map(Number)
    const target = new Date(y, m - 1, d)
    const diffDays = Math.round(
      (target.getTime() - new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()) /
        86400000
    )
    return diffDays === 1 ? 'tmrw' : `in ${diffDays}d`
  }

  const nowMin = now.getHours() * 60 + now.getMinutes()
  const startMin = toMinutes(event.startTime)
  const endMin = toMinutes(event.endTime)

  if (nowMin >= startMin && nowMin < endMin) {
    const left = endMin - nowMin
    return left < 60 ? `${left}m left` : `${Math.floor(left / 60)}h ${left % 60}m left`
  }

  const diff = startMin - nowMin
  if (diff <= 0) return 'now'
  if (diff < 60) return `in ${diff}m`
  const h = Math.floor(diff / 60)
  const m = diff % 60
  return m === 0 ? `in ${h}h` : `in ${h}h ${m}m`
}

export interface WeekDay {
  iso: string
  short: string
  dayNum: number
  isToday: boolean
}

export function getWeekStrip(now: Date): WeekDay[] {
  const todayISO = formatISODate(now)
  const dayOfWeek = now.getDay() // 0 Sun .. 6 Sat
  // Start week on Monday
  const offsetToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek
  const monday = addDays(now, offsetToMonday)
  const labels = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

  return labels.map((short, idx) => {
    const d = addDays(monday, idx)
    const iso = formatISODate(d)
    return {
      iso,
      short,
      dayNum: d.getDate(),
      isToday: iso === todayISO,
    }
  })
}

export function getNextOrCurrentEvent(events: CalendarEvent[], now: Date): CalendarEvent | null {
  const sorted = [...events].sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date)
    return a.startTime.localeCompare(b.startTime)
  })
  const current = sorted.find((e) => getEventStatus(e, now) === 'current')
  if (current) return current
  return sorted.find((e) => getEventStatus(e, now) === 'upcoming') ?? null
}
