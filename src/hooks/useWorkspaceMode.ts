import { useCallback, useEffect, useState } from 'react';

/**
 * Workspace mode — master filter & layout boundary.
 *
 *  • `'whisper'`  → Focus view. Only the personal/private workspace is
 *                   visible. Sidebars default closed. Sanctuary-like.
 *  • `'horizon'`  → Macro view. Every channel, draft and shared asset is
 *                   visible. Sidebars default open. Panorama-like.
 *
 * Persisted to localStorage under `workspace-mode`. A migration shim reads
 * the legacy `admin-mode` key on first load so existing users keep their
 * preference (`'1'` → horizon, `'0'` → whisper).
 */

export type WorkspaceMode = 'whisper' | 'horizon';

const KEY = 'workspace-mode';
const LEGACY_KEY = 'admin-mode';

type Listener = (v: WorkspaceMode) => void;
const listeners = new Set<Listener>();

const read = (): WorkspaceMode => {
  if (typeof window === 'undefined') return 'horizon';
  const raw = window.localStorage.getItem(KEY);
  if (raw === 'whisper' || raw === 'horizon') return raw;
  // Migrate from legacy key.
  const legacy = window.localStorage.getItem(LEGACY_KEY);
  if (legacy !== null) {
    const next: WorkspaceMode = legacy === '0' ? 'whisper' : 'horizon';
    window.localStorage.setItem(KEY, next);
    window.localStorage.removeItem(LEGACY_KEY);
    return next;
  }
  return 'horizon';
};

export const useWorkspaceMode = () => {
  const [mode, setModeState] = useState<WorkspaceMode>(read);

  useEffect(() => {
    const l: Listener = (v) => setModeState(v);
    listeners.add(l);
    return () => { listeners.delete(l); };
  }, []);

  const setMode = useCallback((v: WorkspaceMode) => {
    window.localStorage.setItem(KEY, v);
    listeners.forEach((l) => l(v));
  }, []);

  const toggleMode = useCallback(
    () => setMode(mode === 'horizon' ? 'whisper' : 'horizon'),
    [mode, setMode]
  );

  return {
    mode,
    setMode,
    toggleMode,
    isWhisper: mode === 'whisper',
    isHorizon: mode === 'horizon',
  };
};
