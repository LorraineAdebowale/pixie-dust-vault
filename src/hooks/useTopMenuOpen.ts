import { useSyncExternalStore } from 'react';

/**
 * Global open-state for the top navbar menu (action cluster + nav items).
 * Toggled by the hamburger button and the Mod+\ shortcut. Persisted.
 */
const STORAGE_KEY = 'topmenu-open';

const initial = (): boolean => {
  if (typeof window === 'undefined') return true;
  const raw = window.localStorage.getItem(STORAGE_KEY);
  return raw === null ? true : raw === '1';
};

let open: boolean = initial();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const topMenuStore = {
  get: () => open,
  set: (v: boolean) => {
    open = v;
    try {
      window.localStorage.setItem(STORAGE_KEY, v ? '1' : '0');
    } catch {}
    emit();
  },
  toggle: () => topMenuStore.set(!open),
};

export const useTopMenuOpen = () => {
  const value = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => open,
    () => true,
  );
  return [value, topMenuStore.set, topMenuStore.toggle] as const;
};
