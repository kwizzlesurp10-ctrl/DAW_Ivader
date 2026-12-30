import React, { useEffect, useRef, useState } from 'react';
import { GripVertical, Maximize2, Minimize2, Minus, Plus } from 'lucide-react';
import { GRID_STEP, TITLE_BAR_HEIGHT, type PanelId, type WindowState } from '../lib/windowLayout';

export interface FloatingWindowProps {
  id: PanelId;
  title: string;
  icon: React.ReactNode;
  accentClass: string;
  badge?: React.ReactNode;
  state: WindowState;
  floating: boolean;
  active: boolean;
  zIndex: number;
  bodyClassName: string;
  flowHeightClass: string;
  onFocus: (id: PanelId) => void;
  onMove: (id: PanelId, x: number, y: number) => void;
  onResize: (id: PanelId, w: number, h: number) => void;
  onToggleCollapsed: (id: PanelId) => void;
  onToggleMaximized: (id: PanelId) => void;
  children: React.ReactNode;
}

interface PointerDrag {
  mode: 'move' | 'resize';
  pointerId: number;
  startX: number;
  startY: number;
  originX: number;
  originY: number;
  originW: number;
  originH: number;
}

const INTERACTIVE_SELECTOR = 'button, a, input, select, textarea, [data-window-control]';
const KEYBOARD_MOVE_STEP = 16;

/**
 * One free-form window in the DAW workspace: drag the title bar to move, drag the corner
 * to resize, double-click (or Enter) to maximize, minimize button to collapse.
 */
export const FloatingWindow: React.FC<FloatingWindowProps> = ({
  id,
  title,
  icon,
  accentClass,
  badge,
  state,
  floating,
  active,
  zIndex,
  bodyClassName,
  flowHeightClass,
  onFocus,
  onMove,
  onResize,
  onToggleCollapsed,
  onToggleMaximized,
  children,
}) => {
  const dragRef = useRef<PointerDrag | null>(null);
  const [interacting, setInteracting] = useState(false);

  const canDrag = floating && !state.maximized;

  useEffect(() => {
    if (!interacting) return;
    const previous = document.body.style.userSelect;
    document.body.style.userSelect = 'none';
    return () => {
      document.body.style.userSelect = previous;
    };
  }, [interacting]);

  const beginDrag = (mode: PointerDrag['mode']) => (e: React.PointerEvent<HTMLElement>) => {
    if (!canDrag) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (mode === 'move' && (e.target as HTMLElement).closest(INTERACTIVE_SELECTOR)) return;

    onFocus(id);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Synthetic or already-released pointers cannot be captured; dragging still tracks
      // while the pointer remains over the handle.
    }
    dragRef.current = {
      mode,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originX: state.x,
      originY: state.y,
      originW: state.w,
      originH: state.h,
    };
    setInteracting(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (drag.mode === 'move') {
      onMove(id, drag.originX + dx, drag.originY + dy);
    } else {
      onResize(id, drag.originW + dx, drag.originH + dy);
    }
  };

  const endDrag = (e: React.PointerEvent<HTMLElement>) => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setInteracting(false);
    try {
      if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Pointer capture was never acquired.
    }
  };

  const handleBarKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' && floating) {
      e.preventDefault();
      onToggleMaximized(id);
      return;
    }
    if (!canDrag) return;

    const fine = e.shiftKey ? GRID_STEP : KEYBOARD_MOVE_STEP;
    switch (e.key) {
      case 'ArrowLeft':
        e.preventDefault();
        if (e.shiftKey) onResize(id, state.w - fine, state.h);
        else onMove(id, state.x - fine, state.y);
        break;
      case 'ArrowRight':
        e.preventDefault();
        if (e.shiftKey) onResize(id, state.w + fine, state.h);
        else onMove(id, state.x + fine, state.y);
        break;
      case 'ArrowUp':
        e.preventDefault();
        if (e.shiftKey) onResize(id, state.w, state.h - fine);
        else onMove(id, state.x, state.y - fine);
        break;
      case 'ArrowDown':
        e.preventDefault();
        if (e.shiftKey) onResize(id, state.w, state.h + fine);
        else onMove(id, state.x, state.y + fine);
        break;
      default:
        break;
    }
  };

  const windowStyle: React.CSSProperties | undefined = floating
    ? state.maximized
      ? { left: 0, top: 0, width: '100%', height: state.collapsed ? TITLE_BAR_HEIGHT : '100%', zIndex }
      : {
          left: 0,
          top: 0,
          width: state.w,
          height: state.collapsed ? TITLE_BAR_HEIGHT : state.h,
          transform: `translate3d(${state.x}px, ${state.y}px, 0)`,
          zIndex,
        }
    : undefined;

  const bodyHeightClass = state.collapsed ? 'hidden' : floating ? 'flex-1' : flowHeightClass;

  return (
    <section
      data-panel={id}
      data-state={state.maximized ? 'maximized' : state.collapsed ? 'collapsed' : 'open'}
      aria-label={title}
      style={windowStyle}
      onPointerDown={() => onFocus(id)}
      className={[
        'cyber-panel cyber-window',
        floating ? 'cyber-window--floating' : 'relative w-full shrink-0',
        active ? 'cyber-window--active' : '',
        interacting ? 'cyber-window--interacting' : '',
      ].join(' ')}
    >
      <div
        role="group"
        aria-roledescription="window title bar"
        aria-label={`${title} window. Drag to move. Arrow keys move, Shift plus arrows resize, Enter maximizes or restores.`}
        tabIndex={floating ? 0 : -1}
        onPointerDown={beginDrag('move')}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onDoubleClick={() => onToggleMaximized(id)}
        onKeyDown={handleBarKeyDown}
        className={[
          'window-bar flex h-8 shrink-0 items-center justify-between gap-2 border-b border-gray-800 bg-black/75 pl-1 pr-0.5',
          canDrag ? 'cursor-grab active:cursor-grabbing' : '',
        ].join(' ')}
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <GripVertical size={12} className="shrink-0 text-gray-600" aria-hidden />
          <span className={`shrink-0 ${accentClass}`} aria-hidden>
            {icon}
          </span>
          <span className={`truncate text-[10px] font-bold tracking-widest ${accentClass}`}>{title}</span>
          {badge ? <span className="shrink-0 text-[10px] text-gray-500">{badge}</span> : null}
        </div>

        <div className="flex shrink-0 items-center gap-0.5" data-window-control>
          {floating && (
            <button
              type="button"
              onClick={() => onToggleMaximized(id)}
              className="window-btn"
              aria-label={state.maximized ? `Restore ${title}` : `Maximize ${title}`}
              title={state.maximized ? 'Restore' : 'Maximize'}
            >
              {state.maximized ? <Minimize2 size={11} /> : <Maximize2 size={11} />}
            </button>
          )}
          <button
            type="button"
            onClick={() => onToggleCollapsed(id)}
            className="window-btn"
            aria-label={state.collapsed ? `Expand ${title}` : `Collapse ${title}`}
            aria-expanded={!state.collapsed}
            title={state.collapsed ? 'Expand' : 'Collapse'}
          >
            {state.collapsed ? <Plus size={11} /> : <Minus size={11} />}
          </button>
        </div>
      </div>

      <div
        className={`flex min-h-0 flex-col overflow-hidden ${bodyHeightClass} ${state.collapsed ? '' : bodyClassName}`}
      >
        {!state.collapsed && children}
      </div>

      {canDrag && !state.collapsed && (
        <div
          className="window-grip"
          aria-hidden="true"
          onPointerDown={beginDrag('resize')}
          onPointerMove={handlePointerMove}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        />
      )}
    </section>
  );
};
