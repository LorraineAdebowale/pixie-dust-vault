import { useCallback, useEffect, useState } from 'react';

export type TraySection = 'favourites' | 'all' | 'spaces' | 'recent' | 'join';

const ORDER_KEY = 'home-tray-order';
const HIDDEN_KEY = 'home-tray-hidden';
const OPEN_KEY = 'home-tray-default-open';

const DEFAULT_ORDER: TraySection[] = ['favourites', 'spaces', 'all', 'recent', 'join'];

const readJSON = <T,>(key: string, fallback: T): T => {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

/**
 * Tiny local store for the Home Tray — section order, hidden sections, and
 * whether the tray opens by default on load. Survives reloads via
 * localStorage; no server state needed.
 */
export const useHomeTray = () => {
  const [order, setOrder] = useState<TraySection[]>(() =>
    readJSON<TraySection[]>(ORDER_KEY, DEFAULT_ORDER)
  );
  const [hidden, setHidden] = useState<TraySection[]>(() =>
    readJSON<TraySection[]>(HIDDEN_KEY, [])
  );
  const [defaultOpen, setDefaultOpen] = useState<boolean>(() =>
    readJSON<boolean>(OPEN_KEY, false)
  );

  useEffect(() => {
    window.localStorage.setItem(ORDER_KEY, JSON.stringify(order));
  }, [order]);
  useEffect(() => {
    window.localStorage.setItem(HIDDEN_KEY, JSON.stringify(hidden));
  }, [hidden]);
  useEffect(() => {
    window.localStorage.setItem(OPEN_KEY, JSON.stringify(defaultOpen));
  }, [defaultOpen]);

  const toggleHidden = useCallback((s: TraySection) => {
    setHidden((h) => (h.includes(s) ? h.filter((x) => x !== s) : [...h, s]));
  }, []);

  const move = useCallback((s: TraySection, dir: -1 | 1) => {
    setOrder((curr) => {
      const i = curr.indexOf(s);
      if (i < 0) return curr;
      const j = i + dir;
      if (j < 0 || j >= curr.length) return curr;
      const next = [...curr];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  }, []);

  const visibleOrder = order.filter((s) => !hidden.includes(s));

  return {
    order,
    hidden,
    visibleOrder,
    defaultOpen,
    setDefaultOpen,
    toggleHidden,
    move,
  };
};
