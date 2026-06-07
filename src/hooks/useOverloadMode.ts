import { useSyncExternalStore } from 'react';

/**
 * Master "Overload" mode — toggles between Sanctuary (everything collapsed,
 * calm/minimal) and Empire (everything expanded, bird's-eye). The mode is a
 * global, persisted setting consumed by sidebars, channel views and any
 * nested-list container that wants to honour the master switch.
 */
export type OverloadMode = 'sanctuary' | 'empire';

const STORAGE_KEY = 'overload-mode';

let mode: OverloadMode =
  (typeof window !== 'undefined' &&
    (window.localStorage.getItem(STORAGE_KEY) as OverloadMode)) ||
  'sanctuary';
// Monotonically increasing tick — bumped on every set/toggle so subscribers
// can react even when the value itself is unchanged (e.g. "snap closed").
let tick = 0;

const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const overloadStore = {
  get: () => mode,
  getTick: () => tick,
  set: (next: OverloadMode) => {
    mode = next;
    tick += 1;
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {}
    emit();
  },
  toggle: () => overloadStore.set(mode === 'empire' ? 'sanctuary' : 'empire'),
};

export const useOverloadMode = () => {
  const value = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => mode,
    () => 'sanctuary' as OverloadMode,
  );
  return [value, overloadStore.set, overloadStore.toggle] as const;
};

/** Subscribe to tick changes (re-renders even when value is unchanged). */
export const useOverloadTick = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => tick,
    () => 0,
  );
