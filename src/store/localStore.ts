import type { IslandData, IslandDataProvider } from '../types'

const STORAGE_KEY = 'island.monochrome.data.v2'

export function formatISODate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function addDays(base: Date, days: number): Date {
  const next = new Date(base)
  next.setDate(next.getDate() + days)
  return next
}

function clampHour(h: number): string {
  return String(Math.max(6, Math.min(22, h))).padStart(2, '0')
}

export function createSeedData(): IslandData {
  const now = new Date()
  const today = formatISODate(now)
  const tomorrow = formatISODate(addDays(now, 1))
  const inTwoDays = formatISODate(addDays(now, 2))
  const yesterday = formatISODate(addDays(now, -1))

  const h = Math.max(8, Math.min(18, now.getHours()))

  return {
    events: [
      {
        id: 'evt-y1',
        title: 'Weekly Kickoff',
        date: yesterday,
        startTime: '09:30',
        endTime: '10:30',
        location: 'Room 02',
        tag: 'WORK',
      },
      {
        id: 'evt-y2',
        title: 'Sprint Planning',
        date: yesterday,
        startTime: '14:00',
        endTime: '15:30',
        location: 'Meet',
        tag: 'TEAM',
      },
      {
        id: 'evt-1',
        title: 'Design System Sync',
        date: today,
        startTime: `${clampHour(h - 2)}:00`,
        endTime: `${clampHour(h - 1)}:00`,
        location: 'Room 04',
        tag: 'WORK',
      },
      {
        id: 'evt-2',
        title: 'Deep Focus Block',
        date: today,
        startTime: `${clampHour(h)}:00`,
        endTime: `${clampHour(h + 2)}:00`,
        location: 'Desk',
        tag: 'FOCUS',
        description: 'Zero meetings — ship calendar timeline & task subtasks.',
      },
      {
        id: 'evt-3',
        title: 'Architecture Review',
        date: today,
        startTime: `${clampHour(h + 1)}:30`,
        endTime: `${clampHour(h + 2)}:30`,
        location: 'Meet',
        tag: 'TEAM',
      },
      {
        id: 'evt-4',
        title: 'Evening Run',
        date: today,
        startTime: `${clampHour(Math.max(h + 3, 18))}:30`,
        endTime: `${clampHour(Math.max(h + 4, 19))}:30`,
        location: 'Park Loop',
        tag: 'LIFE',
      },
      {
        id: 'evt-5',
        title: 'Product Roadmap Check-in',
        date: tomorrow,
        startTime: '10:00',
        endTime: '11:30',
        location: 'Zoom',
        tag: 'WORK',
      },
      {
        id: 'evt-6',
        title: 'Lunch with Maya',
        date: tomorrow,
        startTime: '12:30',
        endTime: '13:30',
        location: 'Cafe Nero',
        tag: 'PERSONAL',
      },
      {
        id: 'evt-7',
        title: 'Coffee with Alex',
        date: inTwoDays,
        startTime: '14:00',
        endTime: '15:15',
        location: 'Blue Bottle',
        tag: 'PERSONAL',
      },
      {
        id: 'evt-8',
        title: 'Demo Rehearsal',
        date: inTwoDays,
        startTime: '16:00',
        endTime: '17:00',
        location: 'Studio B',
        tag: 'TEAM',
      },
    ],
    tasks: [
      {
        id: 'tsk-1',
        title: 'Polish Dynamic Island release',
        notes: 'Verify 120fps morph smoothness, hide scrollbars, and test .exe launcher.',
        dueDate: today,
        dueTime: `${clampHour(h + 1)}:00`,
        priority: 'high',
        completed: false,
        starred: true,
        listName: 'Work',
        category: 'UI',
        repeat: 'none',
        subtasks: [
          { id: 'st-1a', title: 'Google Calendar hour blocks', completed: true },
          { id: 'st-1b', title: 'One-click task completion & subtasks', completed: false },
          { id: 'st-1c', title: 'Package standalone Island.exe', completed: false },
        ],
      },
      {
        id: 'tsk-2',
        title: 'Send weekly engineering digest',
        notes: 'Include velocity chart and next sprint priorities.',
        dueDate: today,
        dueTime: `${clampHour(Math.max(h + 2, 17))}:00`,
        priority: 'high',
        completed: false,
        starred: false,
        listName: 'Work',
        category: 'TEAM',
        repeat: 'weekly',
        subtasks: [
          { id: 'st-2a', title: 'Collect highlights from Slack', completed: true },
          { id: 'st-2b', title: 'Draft summary bullets', completed: false },
        ],
      },
      {
        id: 'tsk-3',
        title: 'Review pull request #412',
        dueDate: today,
        priority: 'medium',
        completed: false,
        starred: false,
        listName: 'Work',
        category: 'CODE',
        repeat: 'none',
      },
      {
        id: 'tsk-4',
        title: 'Morning mobility & hydration',
        dueDate: today,
        dueTime: '08:30',
        priority: 'low',
        completed: false,
        starred: false,
        listName: 'Personal',
        category: 'HEALTH',
        repeat: 'daily',
      },
      {
        id: 'tsk-5',
        title: 'Refill desk lamp battery',
        dueDate: tomorrow,
        priority: 'low',
        completed: false,
        starred: false,
        listName: 'Personal',
        category: 'HOME',
        repeat: 'none',
      },
      {
        id: 'tsk-6',
        title: 'Archive Q4 planning notes',
        dueDate: today,
        priority: 'low',
        completed: true,
        starred: false,
        listName: 'Work',
        category: 'ADMIN',
        repeat: 'none',
      },
    ],
    updatedAt: new Date().toISOString(),
  }
}

function normalizeData(data: Partial<IslandData>): IslandData {
  const seed = createSeedData()
  return {
    events: Array.isArray(data.events) ? data.events : seed.events,
    tasks: Array.isArray(data.tasks)
      ? data.tasks.map((t) => ({
          ...t,
          listName: t.listName ?? 'My Tasks',
          starred: Boolean(t.starred),
          repeat: t.repeat ?? 'none',
          subtasks: Array.isArray(t.subtasks) ? t.subtasks : [],
        }))
      : seed.tasks,
    updatedAt: data.updatedAt ?? new Date().toISOString(),
  }
}

export const localStorageProvider: IslandDataProvider = {
  id: 'local',
  name: 'Local Storage',
  async load(): Promise<IslandData> {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (!raw) {
        const seed = createSeedData()
        localStorage.setItem(STORAGE_KEY, JSON.stringify(seed))
        return seed
      }
      return normalizeData(JSON.parse(raw) as Partial<IslandData>)
    } catch {
      return createSeedData()
    }
  },
  async save(data: IslandData): Promise<void> {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
    } catch {
      // ignore quota failures gracefully
    }
  },
}

export async function loadIslandData(): Promise<IslandData> {
  if (typeof window !== 'undefined' && window.islandAPI?.isElectron) {
    try {
      const raw = await window.islandAPI.loadData()
      if (raw) {
        const parsed = normalizeData(JSON.parse(raw) as Partial<IslandData>)
        return parsed
      }
      const seed = createSeedData()
      await window.islandAPI.saveData(JSON.stringify(seed, null, 2))
      return seed
    } catch {
      return localStorageProvider.load()
    }
  }
  const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
  if (isTauri) {
    try {
      const { invoke } = await import('@tauri-apps/api/core')
      const raw = await invoke<string | null>('load_data')
      if (raw) return normalizeData(JSON.parse(raw) as Partial<IslandData>)
      const seed = createSeedData()
      await invoke('save_data', { payload: JSON.stringify(seed, null, 2) })
      return seed
    } catch {
      return localStorageProvider.load()
    }
  }
  return localStorageProvider.load()
}

export async function saveIslandData(data: IslandData): Promise<void> {
  const payload: IslandData = { ...data, updatedAt: new Date().toISOString() }
  if (typeof window !== 'undefined' && window.islandAPI?.isElectron) {
    try {
      await window.islandAPI.saveData(JSON.stringify(payload, null, 2))
      return
    } catch {
      // fallback below
    }
  }
  const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window
  if (isTauri) {
    try {
      const { invoke } = await import('@tauri-apps/api/core')
      await invoke('save_data', { payload: JSON.stringify(payload, null, 2) })
      return
    } catch {
      // fallback below
    }
  }
  await localStorageProvider.save(payload)
}
