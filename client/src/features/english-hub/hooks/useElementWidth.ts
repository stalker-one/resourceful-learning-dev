import { useCallback, useLayoutEffect, useState } from 'react';

/**
 * Live content width of an element. Returns a callback ref, so measuring starts whenever the
 * element mounts — including after a loading screen, where a plain ref would still be empty when
 * an effect first ran. Width is 0 until measured, or where ResizeObserver is missing (jsdom).
 */
export function useElementWidth<T extends HTMLElement>(): {
  ref: (node: T | null) => void;
  element: T | null;
  width: number;
} {
  const [element, setElement] = useState<T | null>(null);
  const [width, setWidth] = useState(0);
  const ref = useCallback((node: T | null) => setElement(node), []);

  useLayoutEffect(() => {
    if (!element) return;
    setWidth(element.getBoundingClientRect().width);
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);

  return { ref, element, width };
}
