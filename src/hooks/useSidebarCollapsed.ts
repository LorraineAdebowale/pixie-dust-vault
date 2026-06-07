import { useSyncExternalStore } from 'react';

/**
 * Global collapsed-state for the main left-hand "Library" sidebar.
 * Lives in module scope so the Navbar hamburger (anywhere in the app) and
 * the sidebar itself stay in sync. Persisted across reloads.
 */
const STORAGE_KEY = 'sidebar-collapsed';

// Default: collapsed (hidden). User explicitly toggles on.
let collapsed: boolean =
  typeof window === 'undefined'
    ? true
    : window.localStorage.getItem(STORAGE_KEY) !== '0';

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const sidebarStore = {
  get: () => collapsed,
  set: (v: boolean) => {
    collapsed = v;
    try {
      window.localStorage.setItem(STORAGE_KEY, v ? '1' : '0');
    } catch {}
    emit();
  },
  toggle: () => sidebarStore.set(!collapsed),
};

export const useSidebarCollapsed = () => {
  const value = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => collapsed,
    () => false,
  );
  return [value, sidebarStore.set, sidebarStore.toggle] as const;
};
