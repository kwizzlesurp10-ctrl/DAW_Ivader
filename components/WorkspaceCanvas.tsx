import React from 'react';
import { FloatingWindow } from './FloatingWindow';
import { PANEL_META } from './panelMeta';
import { PANEL_IDS, type CanvasSize, type PanelId, type WindowLayout } from '../lib/windowLayout';

const MAXIMIZED_Z_BASE = 1000;

export interface WorkspaceCanvasProps {
  canvasRef: React.Ref<HTMLDivElement>;
  canvasSize: CanvasSize;
  layout: WindowLayout | null;
  order: PanelId[];
  /** true on desktop: windows are free-form and absolute. False: panels stack in flow. */
  floating: boolean;
  badges?: Partial<Record<PanelId, React.ReactNode>>;
  panels: Record<PanelId, React.ReactNode>;
  onFocusPanel: (id: PanelId) => void;
  onMovePanel: (id: PanelId, x: number, y: number) => void;
  onResizePanel: (id: PanelId, w: number, h: number) => void;
  onToggleCollapsed: (id: PanelId) => void;
  onToggleMaximized: (id: PanelId) => void;
}

export const WorkspaceCanvas: React.FC<WorkspaceCanvasProps> = ({
  canvasRef,
  canvasSize,
  layout,
  order,
  floating,
  badges,
  panels,
  onFocusPanel,
  onMovePanel,
  onResizePanel,
  onToggleCollapsed,
  onToggleMaximized,
}) => {
  const activeId = order[order.length - 1];

  return (
    <div
      ref={canvasRef}
      data-testid="workspace-canvas"
      data-layout-mode={floating ? 'floating' : 'stacked'}
      className={
        floating
          ? 'relative mx-auto min-h-0 w-full max-w-[1600px] flex-1 overflow-hidden'
          : 'mx-auto flex w-full max-w-[1600px] flex-col gap-4'
      }
    >
      {layout &&
        PANEL_IDS.map((id) => {
          const meta = PANEL_META[id];
          const stackIndex = order.indexOf(id) + 1;
          const zIndex = layout[id].maximized ? MAXIMIZED_Z_BASE + stackIndex : stackIndex;
          return (
            <FloatingWindow
              key={id}
              id={id}
              title={meta.title}
              icon={meta.icon}
              accentClass={meta.accentClass}
              badge={badges?.[id]}
              state={layout[id]}
              floating={floating}
              active={activeId === id}
              zIndex={zIndex}
              bodyClassName={meta.bodyClassName}
              flowHeightClass={meta.flowHeightClass}
              onFocus={onFocusPanel}
              onMove={onMovePanel}
              onResize={onResizePanel}
              onToggleCollapsed={onToggleCollapsed}
              onToggleMaximized={onToggleMaximized}
            >
              {panels[id]}
            </FloatingWindow>
          );
        })}
    </div>
  );
};
