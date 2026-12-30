import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { FloatingWindow } from './FloatingWindow';
import type { WindowState } from '../lib/windowLayout';

const state: WindowState = { x: 100, y: 80, w: 320, h: 240, collapsed: false, maximized: false };

function setup(overrides: Partial<React.ComponentProps<typeof FloatingWindow>> = {}) {
  const props: React.ComponentProps<typeof FloatingWindow> = {
    id: 'loops',
    title: 'LOOP_LIBRARY',
    icon: <span />,
    accentClass: 'text-[#b026ff]',
    badge: '(0)',
    state,
    floating: true,
    active: true,
    zIndex: 3,
    bodyClassName: 'p-3',
    flowHeightClass: 'h-[240px]',
    onFocus: vi.fn(),
    onMove: vi.fn(),
    onResize: vi.fn(),
    onToggleCollapsed: vi.fn(),
    onToggleMaximized: vi.fn(),
    children: <div>window body</div>,
    ...overrides,
  };
  const view = render(<FloatingWindow {...props} />);
  return { props, ...view };
}

const titleBar = () => screen.getByRole('group', { name: /LOOP_LIBRARY window/i });

describe('FloatingWindow', () => {
  it('renders its title, badge and content', () => {
    setup();
    expect(screen.getByText('LOOP_LIBRARY')).toBeDefined();
    expect(screen.getByText('(0)')).toBeDefined();
    expect(screen.getByText('window body')).toBeDefined();
  });

  it('moves the window when the title bar is dragged', () => {
    const { props } = setup();

    fireEvent.pointerDown(titleBar(), { pointerId: 1, button: 0, pointerType: 'mouse', clientX: 100, clientY: 50 });
    expect(props.onFocus).toHaveBeenCalledWith('loops');

    fireEvent.pointerMove(titleBar(), { pointerId: 1, clientX: 140, clientY: 90 });
    expect(props.onMove).toHaveBeenLastCalledWith('loops', state.x + 40, state.y + 40);

    fireEvent.pointerMove(titleBar(), { pointerId: 1, clientX: 60, clientY: 30 });
    expect(props.onMove).toHaveBeenLastCalledWith('loops', state.x - 40, state.y - 20);

    fireEvent.pointerUp(titleBar(), { pointerId: 1 });
    fireEvent.pointerMove(titleBar(), { pointerId: 1, clientX: 500, clientY: 500 });
    expect(props.onMove).toHaveBeenCalledTimes(2);
  });

  it('does not start a drag from the window control buttons', () => {
    const { props } = setup();
    fireEvent.pointerDown(screen.getByRole('button', { name: /Collapse LOOP_LIBRARY/i }), {
      pointerId: 1,
      button: 0,
      pointerType: 'mouse',
      clientX: 100,
      clientY: 50,
    });
    fireEvent.pointerMove(titleBar(), { pointerId: 1, clientX: 300, clientY: 300 });
    expect(props.onMove).not.toHaveBeenCalled();
  });

  it('resizes the window from the corner grip', () => {
    const { props, container } = setup();
    const grip = container.querySelector('.window-grip');
    expect(grip).toBeTruthy();

    fireEvent.pointerDown(grip as Element, { pointerId: 2, button: 0, pointerType: 'mouse', clientX: 10, clientY: 10 });
    fireEvent.pointerMove(grip as Element, { pointerId: 2, clientX: 74, clientY: 50 });
    expect(props.onResize).toHaveBeenLastCalledWith('loops', state.w + 64, state.h + 40);
    fireEvent.pointerUp(grip as Element, { pointerId: 2 });
    expect(props.onResize).toHaveBeenCalledTimes(1);
  });

  it('supports keyboard move and resize on the title bar', () => {
    const { props } = setup();
    fireEvent.keyDown(titleBar(), { key: 'ArrowRight' });
    expect(props.onMove).toHaveBeenLastCalledWith('loops', state.x + 16, state.y);
    fireEvent.keyDown(titleBar(), { key: 'ArrowUp' });
    expect(props.onMove).toHaveBeenLastCalledWith('loops', state.x, state.y - 16);

    fireEvent.keyDown(titleBar(), { key: 'ArrowDown', shiftKey: true });
    expect(props.onResize).toHaveBeenLastCalledWith('loops', state.w, state.h + 8);
    fireEvent.keyDown(titleBar(), { key: 'ArrowLeft', shiftKey: true });
    expect(props.onResize).toHaveBeenLastCalledWith('loops', state.w - 8, state.h);

    fireEvent.keyDown(titleBar(), { key: 'Enter' });
    expect(props.onToggleMaximized).toHaveBeenCalledWith('loops');
  });

  it('collapses and maximizes through the window controls', () => {
    const { props } = setup();
    fireEvent.click(screen.getByRole('button', { name: /Collapse LOOP_LIBRARY/i }));
    expect(props.onToggleCollapsed).toHaveBeenCalledWith('loops');
    fireEvent.click(screen.getByRole('button', { name: /Maximize LOOP_LIBRARY/i }));
    expect(props.onToggleMaximized).toHaveBeenCalledWith('loops');
  });

  it('hides the body and the resize grip while collapsed', () => {
    const { container } = setup({ state: { ...state, collapsed: true } });
    expect(screen.queryByText('window body')).toBeNull();
    expect(container.querySelector('.window-grip')).toBeNull();
  });

  it('renders static chrome when the workspace is stacked (no drag or maximize)', () => {
    const { props, container } = setup({ floating: false });
    expect(container.querySelector('.window-grip')).toBeNull();
    expect(screen.queryByRole('button', { name: /Maximize LOOP_LIBRARY/i })).toBeNull();

    fireEvent.pointerDown(titleBar(), { pointerId: 1, button: 0, pointerType: 'mouse', clientX: 100, clientY: 50 });
    fireEvent.pointerMove(titleBar(), { pointerId: 1, clientX: 200, clientY: 120 });
    expect(props.onMove).not.toHaveBeenCalled();
  });
});
