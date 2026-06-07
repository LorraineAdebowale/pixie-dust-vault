import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Persistent, drag-resizable width for a panel.
 * Returns `[width, startDrag, isDragging]`. Call `startDrag(e, dir)` from a
 * pointerdown handler on your drag handle. `dir` is +1 when dragging right
 * grows the panel (left-anchored panel like a sidebar) or -1 when dragging
 * left grows the panel (right-anchored panel like the tray).
 */
export const useResizableWidth = (
  storageKey: string,
  defaultWidth: number,
  min: number,
  max: number,
) => {
  const [width, setWidth] = useState<number>(() => {
    if (typeof window === 'undefined') return defaultWidth;
    const raw = window.localStorage.getItem(storageKey);
    const n = raw ? parseInt(raw, 10) : NaN;
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : defaultWidth;
  });
  const [dragging, setDragging] = useState(false);
  const stateRef = useRef({ startX: 0, startW: 0, dir: 1 });

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, String(width));
    } catch {}
  }, [storageKey, width]);

  const startDrag = useCallback(
    (e: React.PointerEvent, dir: 1 | -1 = 1) => {
      e.preventDefault();
      stateRef.current = { startX: e.clientX, startW: width, dir };
      setDragging(true);

      const onMove = (ev: PointerEvent) => {
        const { startX, startW, dir } = stateRef.current;
        const upper = Math.min(max, window.innerWidth - 80);
        const next = Math.min(upper, Math.max(min, startW + (ev.clientX - startX) * dir));
        setWidth(next);
      };
      const onUp = () => {
        setDragging(false);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        document.body.style.userSelect = '';
        document.body.style.cursor = '';
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      document.body.style.userSelect = 'none';
      document.body.style.cursor = 'col-resize';
    },
    [width, min, max],
  );

  return [width, startDrag, dragging] as const;
};
