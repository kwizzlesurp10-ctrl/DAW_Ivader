import { describe, it, expect } from 'vitest';
import {
  PANEL_IDS,
  PANEL_BOUNDS,
  TITLE_BAR_HEIGHT,
  WINDOW_GAP,
  createDefaultLayout,
  clampWindowState,
  clampLayout,
  moveWindowState,
  resizeWindowState,
  parseStoredLayout,
  reconcileLayout,
  serializeLayout,
  layoutsEqual,
  type CanvasSize,
  type WindowLayout,
  type WindowState,
} from './windowLayout';

const SIZE: CanvasSize = { width: 1404, height: 732 };

function rectsOverlap(a: WindowState, b: WindowState): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

describe('createDefaultLayout', () => {
  it('places every window inside the canvas', () => {
    const layout = createDefaultLayout(SIZE);
    for (const id of PANEL_IDS) {
      const r = layout[id];
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.y).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(SIZE.width);
      expect(r.y + r.h).toBeLessThanOrEqual(SIZE.height);
    }
  });

  it('tiles windows without overlapping at common desktop sizes', () => {
    const sizes: CanvasSize[] = [
      { width: 1404, height: 732 },
      { width: 1248, height: 548 },
      { width: 1864, height: 928 },
    ];
    for (const size of sizes) {
      const layout = createDefaultLayout(size);
      for (let i = 0; i < PANEL_IDS.length; i += 1) {
        for (let j = i + 1; j < PANEL_IDS.length; j += 1) {
          expect(rectsOverlap(layout[PANEL_IDS[i]], layout[PANEL_IDS[j]])).toBe(false);
        }
      }
    }
  });

  it('keeps an 8px gutter between neighbouring windows', () => {
    const layout = createDefaultLayout(SIZE);
    expect(layout.sampler.x).toBe(layout.sequencer.x + layout.sequencer.w + WINDOW_GAP);
    expect(layout.hf.x).toBe(layout.sampler.x + layout.sampler.w + WINDOW_GAP);
    expect(layout.drumpads.y).toBe(layout.sequencer.y + layout.sequencer.h + WINDOW_GAP);
    expect(layout.synth.y).toBe(layout.sampler.y + layout.sampler.h + WINDOW_GAP);
    expect(layout.loops.y).toBe(layout.synth.y + layout.synth.h + WINDOW_GAP);
  });

  it('scales down to smaller canvases without violating minimum sizes', () => {
    const small: CanvasSize = { width: 900, height: 500 };
    const layout = createDefaultLayout(small);
    for (const id of PANEL_IDS) {
      expect(layout[id].w).toBeGreaterThanOrEqual(Math.min(PANEL_BOUNDS[id].minW, small.width));
      expect(layout[id].h).toBeGreaterThanOrEqual(Math.min(PANEL_BOUNDS[id].minH, small.height));
    }
  });
});

describe('moveWindowState', () => {
  it('snaps to the 8px grid and clamps inside the canvas', () => {
    const base = createDefaultLayout(SIZE).sequencer;
    const moved = moveWindowState({ ...base, x: 333, y: 101 }, SIZE);
    expect(moved.x % 8).toBe(0);
    expect(moved.y % 8).toBe(0);

    const farTopLeft = moveWindowState({ ...base, x: -500, y: -100 }, SIZE);
    expect(farTopLeft.x).toBe(0);
    expect(farTopLeft.y).toBe(0);

    const farBottomRight = moveWindowState({ ...base, x: 5000, y: 5000 }, SIZE);
    expect(farBottomRight.x).toBe(SIZE.width - base.w);
    expect(farBottomRight.y).toBe(SIZE.height - TITLE_BAR_HEIGHT);
  });

  it('keeps the window size while moving', () => {
    const base = createDefaultLayout(SIZE).synth;
    const moved = moveWindowState({ ...base, x: 12, y: 4 }, SIZE);
    expect(moved.w).toBe(base.w);
    expect(moved.h).toBe(base.h);
  });
});

describe('resizeWindowState', () => {
  it('enforces per-panel minimum sizes', () => {
    const base = createDefaultLayout(SIZE).sequencer;
    const resized = resizeWindowState({ ...base, w: 10, h: 10 }, PANEL_BOUNDS.sequencer, SIZE);
    expect(resized.w).toBe(PANEL_BOUNDS.sequencer.minW);
    expect(resized.h).toBe(PANEL_BOUNDS.sequencer.minH);
  });

  it('never grows past the canvas edge', () => {
    const base = createDefaultLayout(SIZE).loops;
    const resized = resizeWindowState({ ...base, w: 5000, h: 5000 }, PANEL_BOUNDS.loops, SIZE);
    expect(resized.x + resized.w).toBeLessThanOrEqual(SIZE.width);
    expect(resized.y + resized.h).toBeLessThanOrEqual(SIZE.height);
  });

  it('snaps resized dimensions to the grid', () => {
    const base = createDefaultLayout(SIZE).sampler;
    const resized = resizeWindowState({ ...base, w: 333, h: 211 }, PANEL_BOUNDS.sampler, SIZE);
    expect(resized.w % 8).toBe(0);
    expect(resized.h % 8).toBe(0);
  });
});

describe('clampWindowState', () => {
  it('pulls a window back inside after the canvas shrinks', () => {
    const base = createDefaultLayout(SIZE).loops;
    const clamped = clampWindowState(base, PANEL_BOUNDS.loops, { width: 700, height: 500 });
    expect(clamped.w).toBeLessThanOrEqual(700);
    expect(clamped.h).toBeLessThanOrEqual(500);
    expect(clamped.x + clamped.w).toBeLessThanOrEqual(700);
    expect(clamped.y).toBeLessThanOrEqual(500 - TITLE_BAR_HEIGHT);
  });
});

describe('parseStoredLayout / reconcileLayout', () => {
  it('round-trips a serialized layout', () => {
    const layout = createDefaultLayout(SIZE);
    layout.loops = { ...layout.loops, x: 40, y: 80, collapsed: true };
    const stored = parseStoredLayout(serializeLayout(layout));
    expect(stored).not.toBeNull();
    expect(stored?.loops?.x).toBe(40);
    expect(stored?.loops?.collapsed).toBe(true);
  });

  it('rejects malformed payloads', () => {
    expect(parseStoredLayout(null)).toBeNull();
    expect(parseStoredLayout('not json')).toBeNull();
    expect(parseStoredLayout('{"loops":{"x":"nope"}}')).toBeNull();
    expect(parseStoredLayout('[]')).toBeNull();
  });

  it('drops unknown panel ids and fills missing windows from defaults', () => {
    const stored = parseStoredLayout(
      JSON.stringify({ unknown_panel: { x: 0, y: 0, w: 100, h: 100 }, loops: { x: 16, y: 24, w: 320, h: 240 } })
    );
    expect(stored).toBeTruthy();
    expect(stored && 'unknown_panel' in stored).toBe(false);

    const layout = reconcileLayout(stored, SIZE);
    expect(layout.loops.x).toBe(16);
    expect(layout.loops.w).toBe(320);
    expect(layout.hf.collapsed).toBe(false);
    expect(layout.sequencer.w).toBe(createDefaultLayout(SIZE).sequencer.w);
  });

  it('returns defaults when nothing is stored', () => {
    const layout = reconcileLayout(null, SIZE);
    expect(layoutsEqual(layout, createDefaultLayout(SIZE))).toBe(true);
  });

  it('clamps a stored layout taken from a larger screen', () => {
    const big = createDefaultLayout({ width: 2400, height: 1400 });
    const reconciled = reconcileLayout(big, SIZE);
    for (const id of PANEL_IDS) {
      const r = reconciled[id];
      expect(r.x + r.w).toBeLessThanOrEqual(SIZE.width);
      expect(r.y).toBeLessThanOrEqual(SIZE.height - TITLE_BAR_HEIGHT);
    }
  });

  it('clampLayout keeps every window on-canvas', () => {
    const stray = createDefaultLayout(SIZE);
    stray.visualizer = { ...stray.visualizer, x: 9000, y: -400 };
    const clamped: WindowLayout = clampLayout(stray, SIZE);
    expect(clamped.visualizer.x).toBeLessThanOrEqual(SIZE.width);
    expect(clamped.visualizer.y).toBeGreaterThanOrEqual(0);
  });
});
