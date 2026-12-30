import { useLayoutEffect, useState, type RefCallback } from 'react';

export interface ElementSize {
  width: number;
  height: number;
}

/**
 * Tracks the rendered size of an element (used to keep the free-form workspace on-canvas).
 * Returns a callback ref, so it also works for elements that mount later (e.g. after the
 * splash screen) or unmount and remount.
 */
export function useElementSize<T extends HTMLElement>(): [RefCallback<T>, ElementSize] {
  const [node, setNode] = useState<T | null>(null);
  const [size, setSize] = useState<ElementSize>({ width: 0, height: 0 });

  useLayoutEffect(() => {
    if (!node) return;

    const measure = (): void => {
      const rect = node.getBoundingClientRect();
      const width = Math.round(rect.width);
      const height = Math.round(rect.height);
      setSize((prev) => (prev.width === width && prev.height === height ? prev : { width, height }));
    };

    measure();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }

    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [node]);

  return [setNode, size];
}
