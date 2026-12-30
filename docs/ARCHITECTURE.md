# Architecture

**Intent blueprint:** For intent graph, extension points, and dev-acceleration metrics see [docs/INTENT_BLUEPRINT.md](INTENT_BLUEPRINT.md). Validate with `pnpm run validate:blueprint` (or `validate:blueprint:coverage`).

## Stack

- **React 19** + **Vite 6** + **TypeScript 5.8** (strict)
- **Zod** for runtime validation of external input (e.g. API, import)
- **Result&lt;T, E&gt;** pattern for explicit error handling (no thrown exceptions in core logic)
- **Web Audio API** for synthesis and scheduling

## Data flow

1. **Song state** lives in `App` via `useUndoRedo(SongData)`. All edits go through `setState`, which pushes to history. **Song mutations** are pure functions in `lib/songMutations.ts` (addTrack, removeTrack, toggleStep, setBpm, etc.); App delegates to them so business logic is testable and isolated.
2. **Audio engine** is a singleton (`services/audioEngine.ts`). `setSongData(song)` syncs the current song; playback uses `stepsPerPattern`, `swing`, `bpm`, and per-track `muted`/`solo`/`volume`/`pan`.
3. **Step editing**: Sequencer calls `onStepToggle(step)`; App adds or removes a `NoteEvent` for that step (default note by track type).
4. **Persistence**: `storageService` loads/saves JSON to localStorage and parses with `parseSongResponse` (Zod). Export/import use the same schema.
5. **Music generation**: User types prompt → Generate → `textToAudioService.generateAudioFromText()` → POST `/api/generate-audio` → Replicate Stable Audio 2.5 → `createGeneratedAudioTrack()` → new audio track appended.

## Free-form workspace (window manager)

The DAW workspace is a set of floating windows rather than a fixed grid, so panels never fight for space.

- **Model** (`lib/windowLayout.ts`): `PANEL_IDS` lists every window; each has a `WindowState` (`x`, `y`, `w`, `h`, `collapsed`, `maximized`) and per-panel `PANEL_BOUNDS` minimum sizes. Pure helpers tile the default layout (`createDefaultLayout`), snap to an 8px grid, and clamp windows inside the canvas (`moveWindowState`, `resizeWindowState`, `clampWindowState`). Layouts are persisted to `localStorage` under `daw_window_layout_v1` and re-validated with Zod on load (`parseStoredLayout`, `reconcileLayout`).
- **State** (`hooks/useWindowLayout.ts`): owns the layout + stacking order, restores the stored arrangement once the canvas is measured, re-clamps on viewport changes, debounces persistence, and exposes `movePanel`, `resizePanel`, `toggleCollapsed`, `toggleMaximized`, `focusPanel`, `resetLayout`.
- **Rendering** (`components/WorkspaceCanvas.tsx`, `components/FloatingWindow.tsx`, `components/panelMeta.tsx`): `App` builds a `panels: Record<PanelId, ReactNode>` map; `WorkspaceCanvas` renders one `FloatingWindow` per id with its title, icon and accent. `FloatingWindow` handles pointer drag/resize (with pointer capture and try/catch fallback), keyboard move/resize (arrows, Shift+arrows, Enter), double-click maximize, z-order (last focused on top, maximized above all) and a stacked, non-draggable fallback for screens under 1024px.
- **Panel views** are content-only (no outer `cyber-panel` or duplicate title); the window chrome supplies the frame and title bar.

## Music generation (text-to-audio)

End-to-end flow:

1. **Frontend** (`App.tsx`): User enters prompt, clicks Generate. Calls `generateAudioFromText(prompt, duration, modelVersion)`.
2. **Client service** (`services/textToAudioService.ts`): Validates input, POSTs to `/api/generate-audio`, returns `Result<{ url }, Error>`. Detects Vercel infrastructure error pages and shows a user-friendly retry message.
3. **API** (`api/generate-audio.ts`): Vercel serverless (`maxDuration: 300s`). Validates body with `parseGenerateAudioRequest`, calls Replicate Stable Audio 2.5 (params: `prompt`, `duration`, `cfg_scale`, `steps`). A 250s hard timeout fires before Vercel's 300s limit, returning a proper 502 instead of `FUNCTION_INVOCATION_FAILED`. Returns `{ url }` or `{ error }`.
4. **Track creation** (`lib/createGeneratedAudioTrack.ts`): Pure function. Builds `Track` with `type: 'audio'` and `audioUrl` for the DAW.
5. **Audio engine**: Preloads and plays audio tracks from `audioUrl` at step 0 each loop.

**Schemas** (`schemas/generateAudioSchema.ts`): Shared request/response validation. Duration 10–15s, default 12. Prompt max 2000 chars.

## Types (core)

- **SongData**: `title`, `bpm`, `stepsPerPattern` (8|16|32), `swing` (0–100), `tracks[]`
- **Track**: `id`, `name`, `type` (synth|bass|drums|**audio**), `notes[]`, `params`, `muted`, `solo`, `volume`, `pan`, `audioUrl?` (for type `audio`)
- **NoteEvent**: `note` (e.g. "C4", "kick"), `startStep`, `durationSteps`

## Tests

- **Unit**: `lib/result`, `lib/createGeneratedAudioTrack`, `lib/songMutations`, `schemas/songSchema`, `schemas/generateAudioSchema`, `services/storageService`, `services/geminiService` (mocked), `hooks/useUndoRedo` (jsdom)
- **Integration**: `api/generate-audio` (mocked Replicate), `services/textToAudioService` (mocked fetch)
- **Vitest** with `environment: 'jsdom'` for DOM/localStorage-dependent tests
- Run: `npm run test`

## Conventions

- No `any`; explicit return types on public APIs
- External input (API, file import) validated with Zod; parse result wrapped in `Result<SongData, Error>`
- New features that mutate song state go through `setState` from `useUndoRedo` so undo/redo stays consistent
