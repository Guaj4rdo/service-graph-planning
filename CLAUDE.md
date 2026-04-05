# CLAUDE.md — Noted

## What is this project?

Noted is a personal note-taking and project management app built with Next.js and PocketBase. It features a freehand drawing canvas, a kanban board, sprint/backlog views, and a DAG dependency graph. The UI language is **Spanish**.

## Tech stack

- **Framework:** Next.js 16 (App Router) + React 19, fully client-rendered (`'use client'` on all pages)
- **Language:** TypeScript 5 (strict mode)
- **Styling:** Tailwind CSS v4 with CSS custom properties for theming (`src/lib/palette.json` defines all tokens)
- **State:** Zustand 5 stores (`src/store/`) — no persist middleware, manual IndexedDB sync via `idb-keyval`
- **Backend:** PocketBase (self-hosted, single `notas` collection). Folders and kanban data live only in IndexedDB
- **Drawing:** HTML5 Canvas + `perfect-freehand` for pressure-sensitive strokes
- **Export:** `fflate` for ZIP compression in-browser
- **Fonts:** Geist Sans + Geist Mono via `next/font`

## Commands

```bash
npm run dev        # Dev server (localhost:3000)
npm run build      # Production build
npm run start      # Start production server
npm run lint       # ESLint check
docker compose up  # Start app + PocketBase together
```

## Environment variables

| Variable | Purpose | Default |
|---|---|---|
| `NEXT_PUBLIC_POCKETBASE_URL` | PocketBase server URL | `http://localhost:8090` |
| `NEXT_PUBLIC_ACCESS_TOKEN` | Shared auth token (empty = open access) | — |
| `NEXT_PUBLIC_DEMO_MODE` | `"true"` = offline-only, no PocketBase calls | — |

Create a `.env.local` from these. Never commit `.env*` files (they are gitignored).

## Project structure

```
src/
├── app/
│   ├── (app)/              # Authenticated routes (auth guard in layout.tsx)
│   │   ├── page.tsx        # Home — redirects to first note
│   │   ├── nota/[id]/      # Drawing canvas page
│   │   ├── board/          # Kanban board
│   │   ├── backlog/        # Sprint/backlog view
│   │   ├── dag/            # DAG dependency graph
│   │   └── settings/       # Theme + export/import
│   ├── (auth)/
│   │   └── login/          # Token-based login
│   ├── layout.tsx          # Root layout (fonts, ThemeInit)
│   └── globals.css         # Tailwind + CSS variables
├── components/             # Shared UI components (PascalCase files)
├── lib/                    # Utilities: auth, cache, themes, pocketbase, export
├── store/                  # Zustand stores (camelCase files)
└── types/                  # TypeScript interfaces and type aliases
```

## Architecture decisions

- **No server components/actions.** Every page is `'use client'`. The app is an SPA that talks to PocketBase via its JS SDK.
- **Offline-first.** All PocketBase reads are mirrored to IndexedDB. On failure, the app falls back to cache and shows `syncStatus: 'offline'`.
- **Demo mode** (`NEXT_PUBLIC_DEMO_MODE=true`) disables all PocketBase calls and runs fully on IndexedDB.
- **Single auth token.** No user accounts — a shared `NEXT_PUBLIC_ACCESS_TOKEN` gates access. The token is compared against `localStorage.getItem('noted:auth')`.
- **Kanban/folders are client-only.** Only the `notas` collection exists in PocketBase. All kanban cards, projects, sprints, columns, and folders are stored in IndexedDB.
- **Canvas uses `next/dynamic` with `ssr: false`** because the Canvas API isn't available server-side.
- **`DrawingCanvas` exposes undo/redo via `useImperativeHandle`** — the parent page calls `canvasRef.current.undo()`.

## Shell layout

```
┌─ TopBar ─────────────────────────────────────┐
│ ActivityBar │ Sidebar / ProjectSidebar │ main │
└──────────────────────────────────────────────┘
```

- `ActivityBar` — vertical icon rail (left edge)
- `Sidebar` — note/folder tree (for note views)
- `ProjectSidebar` — project list (for `/board`, `/backlog`, `/dag`)

The switch is determined by `PROJECT_ROUTES` in `(app)/layout.tsx`.

## Naming conventions

| What | Convention | Example |
|---|---|---|
| Component files | PascalCase | `DrawingCanvas.tsx` |
| Lib/store/type files | camelCase | `notesStore.ts` |
| Zustand hooks | `use{Domain}Store` | `useNotesStore` |
| State interfaces | `{Domain}State` | `KanbanState` |
| Types (shapes) | `interface` | `Note`, `KanbanCard` |
| Types (unions) | `type` | `SyncStatus`, `DrawingTool` |
| CSS variables | kebab-case semantic | `--content-bg`, `--sidebar-text-active` |
| Constants | SCREAMING_SNAKE_CASE | `DEFAULT_COLUMNS`, `COMPLEXITY_COLORS` |
| IDs | `{type}_{timestamp}_{random}` | `card_1700000000_a1b2` |
| IndexedDB keys | `{domain}:{subkey}` | `note:abc123`, `kanban:cards` |
| UI strings | Spanish | `Nueva nota`, `Eliminar` |
| PocketBase fields | Spanish | `nombre`, `notas` |

## Theming

Themes are defined in `src/lib/palette.json` (includes a `_docs` block explaining every token). Three built-in themes: `lilac` (default, dark purple), `midnight` (dark blue), `sunset` (warm light). Theme selection is stored in `themeStore` and applied via CSS custom properties in `globals.css`.

## PocketBase schema

Single collection `notas`:
- `user` — relation to users (required, cascade delete)
- `nombre` — text (1–255 chars, required)
- `canvas_snapshot` — JSON (up to 10 MB)
- `updated_at` — date

Row-level security: all operations require `@request.auth.id = user`.

Migrations live in `pb_migrations/`.

## Docker

- `Dockerfile` — 3-stage Node 20 Alpine build (deps → build → standalone runner)
- `Dockerfile.pocketbase` — Downloads PocketBase binary into Alpine
- `docker-compose.yml` — Orchestrates both services. PocketBase on 8090, app on 3000. PocketBase has a health check; the app waits for it.

## Guidelines for contributors

- Keep the UI language in **Spanish** for all user-facing strings.
- Do not introduce server components or server actions — the app is fully client-rendered.
- All new state should go through Zustand stores with manual IndexedDB persistence (no Zustand persist middleware).
- New PocketBase collections need a migration file in `pb_migrations/`.
- Components go in `src/components/`, one per file, PascalCase.
- Path alias `@/*` maps to `src/*`.
- Run `npm run lint` before committing.
