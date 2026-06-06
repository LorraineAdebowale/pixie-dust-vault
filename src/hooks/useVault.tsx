import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

const AUTO_LOCK_MS = 5 * 60 * 1000; // 5 minutes
const ADMIN_MODE_KEY = 'admin-mode';

const hashPin = async (pin: string, userId: string): Promise<string> => {
  const enc = new TextEncoder();
  const data = enc.encode(`${userId}:${pin}`);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
};

type DialogMode = 'setup' | 'enter' | null;

interface VaultContextValue {
  /** Whether the current user has a vault PIN configured. */
  hasPin: boolean;
  /** Whether the vault is unlocked for this session. */
  isUnlocked: boolean;
  /** Open the unlock/setup dialog. Returns a promise that resolves on success/cancel. */
  requireUnlock: () => Promise<boolean>;
  /** Manually lock the vault now. */
  lock: () => void;
  /** Set or change the PIN. */
  setupPin: (pin: string) => Promise<boolean>;
  /** Verify a PIN and unlock the session. */
  unlock: (pin: string) => Promise<boolean>;
  /** Activity ping to defer auto-lock. */
  ping: () => void;
  /** Dialog state (managed internally). */
  dialogMode: DialogMode;
  setDialogMode: (m: DialogMode) => void;
}

const VaultContext = createContext<VaultContextValue | null>(null);

export const VaultProvider = ({ children }: { children: ReactNode }) => {
  const [userId, setUserId] = useState<string | null>(null);
  const [pinHash, setPinHash] = useState<string | null>(null);
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [dialogMode, setDialogMode] = useState<DialogMode>(null);
  const resolverRef = useRef<((v: boolean) => void) | null>(null);
  const timerRef = useRef<number | null>(null);

  // Load user + vault settings
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await supabase.auth.getUser();
      const uid = data.user?.id ?? null;
      if (cancelled) return;
      setUserId(uid);
      if (!uid) {
        setPinHash(null);
        return;
      }
      const { data: row } = await supabase
        .from('vault_settings')
        .select('pin_hash')
        .eq('user_id', uid)
        .maybeSingle();
      if (!cancelled) setPinHash((row as any)?.pin_hash ?? null);
    })();
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      setUserId(session?.user?.id ?? null);
      setIsUnlocked(false);
      setPinHash(null);
    });
    return () => {
      cancelled = true;
      sub.subscription.unsubscribe();
    };
  }, []);

  const lock = useCallback(() => {
    setIsUnlocked(false);
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const ping = useCallback(() => {
    if (!isUnlocked) return;
    if (timerRef.current) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => lock(), AUTO_LOCK_MS);
  }, [isUnlocked, lock]);

  // Auto-lock on visibility loss / blur
  useEffect(() => {
    if (!isUnlocked) return;
    const onVis = () => {
      if (document.visibilityState !== 'visible') lock();
    };
    const onBlur = () => lock();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('blur', onBlur);
    window.addEventListener('beforeunload', lock);
    // Activity listeners reset timer
    const onActivity = () => ping();
    window.addEventListener('mousemove', onActivity);
    window.addEventListener('keydown', onActivity);
    window.addEventListener('pointerdown', onActivity);
    ping();
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('blur', onBlur);
      window.removeEventListener('beforeunload', lock);
      window.removeEventListener('mousemove', onActivity);
      window.removeEventListener('keydown', onActivity);
      window.removeEventListener('pointerdown', onActivity);
    };
  }, [isUnlocked, lock, ping]);

  // Auto-lock when Admin/Sanctuary toggles
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === ADMIN_MODE_KEY) lock();
    };
    window.addEventListener('storage', onStorage);
    // Same-tab toggles don't fire 'storage'; patch setItem to broadcast.
    const original = window.localStorage.setItem.bind(window.localStorage);
    (window.localStorage as any).setItem = (k: string, v: string) => {
      if (k === ADMIN_MODE_KEY) lock();
      return original(k, v);
    };
    return () => {
      window.removeEventListener('storage', onStorage);
      (window.localStorage as any).setItem = original;
    };
  }, [lock]);

  const hasPin = !!pinHash;

  const requireUnlock = useCallback((): Promise<boolean> => {
    if (isUnlocked) return Promise.resolve(true);
    return new Promise<boolean>((resolve) => {
      resolverRef.current = resolve;
      setDialogMode(hasPin ? 'enter' : 'setup');
    });
  }, [isUnlocked, hasPin]);

  const setupPin = useCallback(
    async (pin: string): Promise<boolean> => {
      if (!userId) {
        toast.error('Sign in first');
        return false;
      }
      if (!/^\d{4}$/.test(pin)) {
        toast.error('PIN must be exactly 4 digits');
        return false;
      }
      const hash = await hashPin(pin, userId);
      const { error } = await supabase
        .from('vault_settings')
        .upsert({ user_id: userId, pin_hash: hash }, { onConflict: 'user_id' });
      if (error) {
        toast.error('Could not save PIN');
        return false;
      }
      setPinHash(hash);
      setIsUnlocked(true);
      toast.success('Vault PIN set — unlocked');
      resolverRef.current?.(true);
      resolverRef.current = null;
      setDialogMode(null);
      return true;
    },
    [userId]
  );

  const unlock = useCallback(
    async (pin: string): Promise<boolean> => {
      if (!userId || !pinHash) return false;
      const hash = await hashPin(pin, userId);
      if (hash !== pinHash) {
        toast.error('Incorrect PIN');
        return false;
      }
      setIsUnlocked(true);
      toast.success('Vault unlocked');
      resolverRef.current?.(true);
      resolverRef.current = null;
      setDialogMode(null);
      return true;
    },
    [userId, pinHash]
  );

  const setDialogModeWrapped = useCallback((m: DialogMode) => {
    if (m === null && resolverRef.current) {
      resolverRef.current(false);
      resolverRef.current = null;
    }
    setDialogMode(m);
  }, []);

  const value = useMemo<VaultContextValue>(
    () => ({
      hasPin,
      isUnlocked,
      requireUnlock,
      lock,
      setupPin,
      unlock,
      ping,
      dialogMode,
      setDialogMode: setDialogModeWrapped,
    }),
    [hasPin, isUnlocked, requireUnlock, lock, setupPin, unlock, ping, dialogMode, setDialogModeWrapped]
  );

  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>;
};

export const useVault = () => {
  const ctx = useContext(VaultContext);
  if (!ctx) throw new Error('useVault must be used inside <VaultProvider>');
  return ctx;
};
