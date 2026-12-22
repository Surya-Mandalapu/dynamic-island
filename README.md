# Island — Frosted Monochrome Dynamic Island

A minimalist, spring-physics **Dynamic Island** desktop overlay for Windows 11 with a **frosted monochrome glass** aesthetic, showing **Calendar** and **Tasks** in a calm, view-only dual-column layout.

## Running the App

```bash
cd island
npm start
```

Or to launch without rebuilding the frontend:

```bash
cd island
npx electron .
```

## Controls

| Action | Trigger |
| --- | --- |
| **Auto-peek** | Hover the razor-thin notch at the top-center of your screen |
| **Toggle expand / collapse** | `Ctrl + \` globally (default safe typing mode), or click the peek pill |
| **Double-tap `\` mode** | Switchable anytime from the **system tray menu** |
| **Collapse** | `Esc`, click outside, or click the chevron icon |
| **Add / edit / delete** | Click the sliders icon (`SlidersHorizontal`) in the top-right of the expanded view |

## Features & Architecture

- **3-State Spring-Physics Morphing** ([DynamicIsland.tsx](src/components/DynamicIsland.tsx)):
  - `resting` (`112 × 8 px` razor handle; native window shrinks to `180 × 32 px` so the rest of your screen stays clickable)
  - `peek` (`392 × 42 px` compact pill with live clock, next event countdown, and pending task count)
  - `expanded` (`748 × 404 px` dual-column view-only panel with staggered entrance animations)
- **Frosted Monochrome Glass** ([index.css](src/index.css)): Layered dark charcoal smoke surface, specular top-edge gradient border, subtle film grain, `tabular-nums` typography, and strict 4-tier contrast hierarchy.
- **Calendar (left) & Tasks (right)** ([CalendarPanel.tsx](src/components/CalendarPanel.tsx), [TasksPanel.tsx](src/components/TasksPanel.tsx)): Week strip with today inversion, live active event indicator, SVG completion progress ring, and monochrome priority hierarchy.
- **Local-First Storage** ([localStore.ts](src/store/localStore.ts)): Persists to `%APPDATA%\island\data.json` via the `IslandDataProvider` interface (`types.ts`), designed so Google Calendar / Google Tasks sync can plug in cleanly later.
- **Desktop Host**: Runs on the code-signed **Electron** shell ([electron/main.cjs](electron/main.cjs)). The **Tauri v2** backend is also preserved in `src-tauri/` if you ever compile it on a machine without Smart App Control restrictions.
