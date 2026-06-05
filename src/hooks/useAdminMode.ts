import { useEffect, useState, useCallback } from 'react';

const KEY = 'admin-mode';

type Listener = (v: boolean) => void;
const listeners = new Set<Listener>();

const read = (): boolean => {
  if (typeof window === 'undefined') return true;
  const raw = window.localStorage.getItem(KEY);
  if (raw === null) return true; // default ON
  return raw === '1';
};

/**
 * useAdminMode — Sanctuary toggle. When OFF, the UI strips work channels
 * (1:1 Hubs, Group Channels, Public Libraries) from the sidebar and only
 * shows the Personal Workspace. Persisted to localStorage, shared across
 * hook instances via a tiny pub/sub.
 */
export const useAdminMode = () => {
  const [adminMode, setAdminMode] = useState<boolean>(read);

  useEffect(() => {
    const l: Listener = (v) => setAdminMode(v);
    listeners.add(l);
    return () => { listeners.delete(l); };
  }, []);

  const set = useCallback((v: boolean) => {
    window.localStorage.setItem(KEY, v ? '1' : '0');
    listeners.forEach((l) => l(v));
  }, []);

  const toggle = useCallback(() => set(!adminMode), [adminMode, set]);

  return { adminMode, setAdminMode: set, toggleAdminMode: toggle };
};
