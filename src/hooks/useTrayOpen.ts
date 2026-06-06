import { useSyncExternalStore } from 'react';

let open = false;
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((l) => l());

export const trayStore = {
  open: () => {
    open = true;
    emit();
  },
  close: () => {
    open = false;
    emit();
  },
  toggle: () => {
    open = !open;
    emit();
  },
  set: (v: boolean) => {
    open = v;
    emit();
  },
};

/** Global tray open state — accessible from Navbar (trigger) and the tray itself. */
export const useTrayOpen = () => {
  const value = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => open,
    () => false,
  );
  return [value, trayStore.set] as const;
};
