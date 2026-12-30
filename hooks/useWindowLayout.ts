import { useCallback, useEffect, useState } from 'react';
import {
  PANEL_BOUNDS,
  PANEL_IDS,
  clampLayout,
  clearStoredLayout,
  createDefaultLayout,
  layoutsEqual,
  loadStoredLayout,
  moveWindowState,
  reconcileLayout,
  resizeWindowState,
  saveStoredLayout,
  type CanvasSize,
  type PanelId,
  type WindowLayout,
  type WindowState,
} from '../lib/windowLayout';

export interface WindowLayoutController {
  layout: WindowLayout | null;
  order: PanelId[];
  focusPanel: (id: PanelId) => void;
  movePanel: (id: PanelId, x: number, y: number) => void;
  resizePanel: (id: PanelId, w: number, h: number) => void;
  toggleCollapsed: (id: PanelId) => void;
  toggleMaximized: (id: PanelId) => void;
  resetLayout: () => void;
}

const PERSIST_DEBOUNCE_MS = 180;

/**
 * Owns the free-form window arrangement: restores the persisted layout once the canvas is
 * measured, keeps every window reachable when the canvas resizes, and persists changes.
 */
export function useWindowLayout(size: CanvasSize): WindowLayoutController {
  const [layout, setLayout] = useState<WindowLayout | null>(null);
  const [order, setOrder] = useState<PanelId[]>(() => [...PANEL_IDS]);

  useEffect(() => {
    if (size.width <= 0 || size.height <= 0) return;
    setLayout((prev) => {
      if (!prev) return reconcileLayout(loadStoredLayout(), size);
      const clamped = clampLayout(prev, size);
      return layoutsEqual(prev, clamped) ? prev : clamped;
    });
  }, [size.width, size.height]);

  useEffect(() => {
    if (!layout) return;
    const timer = window.setTimeout(() => saveStoredLayout(layout), PERSIST_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [layout]);

  const focusPanel = useCallback((id: PanelId) => {
    setOrder((prev) => (prev[prev.length - 1] === id ? prev : [...prev.filter((p) => p !== id), id]));
  }, []);

  const updateState = useCallback(
    (id: PanelId, updater: (state: WindowState) => WindowState) => {
      setLayout((prev) => {
        if (!prev) return prev;
        const next = updater(prev[id]);
        if (next === prev[id]) return prev;
        return { ...prev, [id]: next };
      });
    },
    []
  );

  const movePanel = useCallback(
    (id: PanelId, x: number, y: number) => {
      updateState(id, (state) => moveWindowState({ ...state, x, y }, size));
    },
    [size, updateState]
  );

  const resizePanel = useCallback(
    (id: PanelId, w: number, h: number) => {
      updateState(id, (state) => resizeWindowState({ ...state, w, h }, PANEL_BOUNDS[id], size));
    },
    [size, updateState]
  );

  const toggleCollapsed = useCallback(
    (id: PanelId) => {
      focusPanel(id);
      updateState(id, (state) => ({ ...state, collapsed: !state.collapsed }));
    },
    [focusPanel, updateState]
  );

  const toggleMaximized = useCallback(
    (id: PanelId) => {
      focusPanel(id);
      updateState(id, (state) => ({
        ...state,
        maximized: !state.maximized,
        collapsed: state.maximized ? state.collapsed : false,
      }));
    },
    [focusPanel, updateState]
  );

  const resetLayout = useCallback(() => {
    clearStoredLayout();
    if (size.width <= 0 || size.height <= 0) return;
    setLayout(createDefaultLayout(size));
    setOrder([...PANEL_IDS]);
  }, [size]);

  return {
    layout,
    order,
    focusPanel,
    movePanel,
    resizePanel,
    toggleCollapsed,
    toggleMaximized,
    resetLayout,
  };
}
