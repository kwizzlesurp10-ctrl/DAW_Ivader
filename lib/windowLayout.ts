import { z } from 'zod';

/** Every free-form window in the workspace. Order here is also the initial stacking order. */
export const PANEL_IDS = [
  'visualizer',
  'sequencer',
  'drumpads',
  'sampler',
  'synth',
  'loops',
  'hf',
] as const;

export type PanelId = (typeof PANEL_IDS)[number];

export interface CanvasSize {
  width: number;
  height: number;
}

export interface PanelBounds {
  minW: number;
  minH: number;
}

export interface WindowRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface WindowState extends WindowRect {
  collapsed: boolean;
  maximized: boolean;
}

export type WindowLayout = Record<PanelId, WindowState>;

export const LAYOUT_STORAGE_KEY = 'daw_window_layout_v1';
export const GRID_STEP = 8;
export const WINDOW_GAP = 8;
/** Kept in sync with the `h-8` title bar in FloatingWindow. */
export const TITLE_BAR_HEIGHT = 32;

export const PANEL_BOUNDS: Record<PanelId, PanelBounds> = {
  visualizer: { minW: 240, minH: 88 },
  sequencer: { minW: 360, minH: 160 },
  drumpads: { minW: 300, minH: 150 },
  sampler: { minW: 200, minH: 170 },
  synth: { minW: 240, minH: 160 },
  loops: { minW: 200, minH: 140 },
  hf: { minW: 180, minH: 150 },
};

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

const snap = (value: number): number => Math.round(value / GRID_STEP) * GRID_STEP;

const isPanelId = (value: string): value is PanelId =>
  (PANEL_IDS as readonly string[]).includes(value);

const floor8 = (value: number): number => Math.floor(value / GRID_STEP) * GRID_STEP;

/**
 * Default tiling: a wide work column (visualizer / sequencer / pads) beside a device column
 * (sampler + creative engine, synth, loop library). Everything is grid-aligned and scaled to
 * the canvas, so nothing overlaps on first launch.
 */
export function createDefaultLayout(size: CanvasSize): WindowLayout {
  const W = Math.max(size.width, 640);
  const H = Math.max(size.height, 420);

  const usableW = W - WINDOW_GAP * 2;
  const leftW = floor8(usableW * 0.55);
  const rightX = leftW + WINDOW_GAP;
  const rightW = floor8(usableW - leftW);
  const samplerW = Math.max(PANEL_BOUNDS.sampler.minW, floor8((rightW - WINDOW_GAP) * 0.4));
  const hfX = rightX + samplerW + WINDOW_GAP;
  const hfW = Math.max(PANEL_BOUNDS.hf.minW, rightW - samplerW - WINDOW_GAP);

  const usableH = H - WINDOW_GAP * 2;
  const visH = floor8(usableH * 0.21);
  const seqH = floor8(usableH * 0.46);
  const padsH = floor8(usableH - visH - seqH);
  const rowRH = floor8(usableH * 0.34);
  const loopsH = floor8(usableH - rowRH * 2);

  const win = (x: number, y: number, w: number, h: number): WindowState => ({
    x,
    y,
    w,
    h,
    collapsed: false,
    maximized: false,
  });

  const layout: WindowLayout = {
    visualizer: win(0, 0, leftW, visH),
    sequencer: win(0, visH + WINDOW_GAP, leftW, seqH),
    drumpads: win(0, visH + seqH + WINDOW_GAP * 2, leftW, padsH),
    sampler: win(rightX, 0, samplerW, rowRH),
    hf: win(hfX, 0, hfW, rowRH),
    synth: win(rightX, rowRH + WINDOW_GAP, rightW, rowRH),
    loops: win(rightX, rowRH * 2 + WINDOW_GAP * 2, rightW, loopsH),
  };

  return clampLayout(layout, size);
}

/** Fit a window inside the canvas: full window visible horizontally, title bar always reachable. */
export function clampWindowState(
  state: WindowState,
  bounds: PanelBounds,
  size: CanvasSize
): WindowState {
  const W = Math.floor(size.width);
  const H = Math.floor(size.height);
  if (W <= 0 || H <= 0) return state;

  const minW = Math.min(bounds.minW, W);
  const minH = Math.min(bounds.minH, H);
  const w = clamp(snap(state.w), minW, W);
  const h = clamp(snap(state.h), minH, H);
  const x = clamp(snap(state.x), 0, Math.max(0, W - w));
  const y = clamp(snap(state.y), 0, Math.max(0, H - TITLE_BAR_HEIGHT));
  return { ...state, x, y, w, h };
}

export function clampLayout(layout: WindowLayout, size: CanvasSize): WindowLayout {
  const next = {} as WindowLayout;
  for (const id of PANEL_IDS) {
    next[id] = clampWindowState(layout[id], PANEL_BOUNDS[id], size);
  }
  return next;
}

export function moveWindowState(
  state: WindowState,
  size: CanvasSize
): WindowState {
  const W = Math.floor(size.width);
  const H = Math.floor(size.height);
  if (W <= 0 || H <= 0) return state;
  const x = clamp(snap(state.x), 0, Math.max(0, W - state.w));
  const y = clamp(snap(state.y), 0, Math.max(0, H - TITLE_BAR_HEIGHT));
  return { ...state, x, y };
}

export function resizeWindowState(
  state: WindowState,
  bounds: PanelBounds,
  size: CanvasSize
): WindowState {
  const W = Math.floor(size.width);
  const H = Math.floor(size.height);
  if (W <= 0 || H <= 0) return state;
  const minW = Math.min(bounds.minW, W);
  const minH = Math.min(bounds.minH, H);
  const maxW = Math.max(minW, W - state.x);
  const maxH = Math.max(minH, H - state.y);
  const w = clamp(snap(state.w), minW, maxW);
  const h = clamp(snap(state.h), minH, maxH);
  return { ...state, w, h };
}

export function layoutsEqual(a: WindowLayout, b: WindowLayout): boolean {
  return PANEL_IDS.every(
    (id) =>
      a[id].x === b[id].x &&
      a[id].y === b[id].y &&
      a[id].w === b[id].w &&
      a[id].h === b[id].h &&
      a[id].collapsed === b[id].collapsed &&
      a[id].maximized === b[id].maximized
  );
}

const windowStateSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
  w: z.number().positive().finite(),
  h: z.number().positive().finite(),
  collapsed: z.boolean().optional().default(false),
  maximized: z.boolean().optional().default(false),
});

const storedLayoutSchema = z.record(z.string(), windowStateSchema);

export type StoredLayout = Partial<WindowLayout>;

export function parseStoredLayout(raw: string | null): StoredLayout | null {
  if (!raw) return null;
  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return null;
  }
  const parsed = storedLayoutSchema.safeParse(json);
  if (!parsed.success) return null;

  const result: StoredLayout = {};
  for (const [key, value] of Object.entries(parsed.data)) {
    if (!isPanelId(key)) continue;
    result[key] = {
      x: value.x,
      y: value.y,
      w: value.w,
      h: value.h,
      collapsed: value.collapsed,
      maximized: value.maximized,
    };
  }
  return Object.keys(result).length > 0 ? result : null;
}

/** Merge a stored layout with current defaults, clamping it to the canvas size. */
export function reconcileLayout(stored: StoredLayout | null, size: CanvasSize): WindowLayout {
  const defaults = createDefaultLayout(size);
  if (!stored) return defaults;
  const next = { ...defaults };
  for (const id of PANEL_IDS) {
    const saved = stored[id];
    if (!saved) continue;
    next[id] = clampWindowState({ ...defaults[id], ...saved }, PANEL_BOUNDS[id], size);
  }
  return next;
}

export function serializeLayout(layout: WindowLayout): string {
  return JSON.stringify(layout);
}

export function loadStoredLayout(): StoredLayout | null {
  try {
    return parseStoredLayout(window.localStorage.getItem(LAYOUT_STORAGE_KEY));
  } catch {
    return null;
  }
}

export function saveStoredLayout(layout: WindowLayout): void {
  try {
    window.localStorage.setItem(LAYOUT_STORAGE_KEY, serializeLayout(layout));
  } catch {
    // Storage may be unavailable (private mode, quota) — layout still works in memory.
  }
}

export function clearStoredLayout(): void {
  try {
    window.localStorage.removeItem(LAYOUT_STORAGE_KEY);
  } catch {
    // ignore
  }
}
