export type IslandState = 'resting' | 'peek' | 'expanded'

export type TaskPriority = 'high' | 'medium' | 'low'

export type TaskRepeat = 'none' | 'daily' | 'weekdays' | 'weekly'

export interface SubTask {
  id: string
  title: string
  completed: boolean
  googleTaskId?: string
  googleTaskListId?: string
}

export interface CalendarEvent {
  id: string
  title: string
  date: string // YYYY-MM-DD
  startTime: string // HH:mm (24h)
  endTime: string // HH:mm (24h)
  location?: string
  tag?: string
  description?: string
}

export interface TaskItem {
  id: string
  title: string
  notes?: string
  dueDate?: string // YYYY-MM-DD
  dueTime?: string // HH:mm
  priority: TaskPriority
  completed: boolean
  starred?: boolean
  listName?: string // e.g. "My Tasks", "Work", "Personal"
  category?: string
  repeat?: TaskRepeat
  subtasks?: SubTask[]
  googleTaskId?: string
  googleTaskListId?: string
}

export interface GoogleAuthStatus {
  connected: boolean
  email: string | null
  hasClientConfig: boolean
  clientId: string
}

export interface IslandData {
  events: CalendarEvent[]
  tasks: TaskItem[]
  updatedAt: string
}

/**
 * Clean adapter contract so Google Calendar / Google Tasks sync
 * can plug in later without modifying UI components.
 */
export interface IslandDataProvider {
  id: string
  name: string
  load(): Promise<IslandData>
  save(data: IslandData): Promise<void>
}

declare global {
  interface Window {
    islandAPI?: {
      isElectron: boolean
      loadData: () => Promise<string | null>
      saveData: (payload: string) => Promise<void>
      setIslandBounds: (width: number, height: number) => Promise<void>
      onToggleIsland: (callback: () => void) => () => void
      googleStatus: () => Promise<GoogleAuthStatus>
      googleConnect: (creds: { clientId: string; clientSecret: string }) => Promise<GoogleAuthStatus>
      googleDisconnect: () => Promise<GoogleAuthStatus>
      googleSync: () => Promise<IslandData>
      googleToggleTask: (payload: { listId: string; taskId: string; completed: boolean }) => Promise<unknown>
      googleAddSubtask: (payload: { listId: string; parentTaskId: string; title: string }) => Promise<unknown>
    }
  }
}
