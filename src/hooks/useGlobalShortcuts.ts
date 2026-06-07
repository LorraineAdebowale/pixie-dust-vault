import { useEffect } from 'react';
import { sidebarStore } from '@/hooks/useSidebarCollapsed';
import { trayStore } from '@/hooks/useTrayOpen';
import { topMenuStore } from '@/hooks/useTopMenuOpen';

/**
 * Returns true when the keyboard event originated from a text input,
 * textarea, contenteditable surface (e.g. Tiptap / ProseMirror) or any
 * element marked with `data-shortcut-exempt`. Global shortcuts MUST
 * short-circuit when this returns true to avoid character collisions.
 */
export const isTypingTarget = (target: EventTarget | null): boolean => {
  const el = target as HTMLElement | null;
  if (!el) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if ((el as HTMLElement).isContentEditable) return true;
  if (el.closest?.('[contenteditable="true"]')) return true;
  if (el.closest?.('.ProseMirror')) return true;
  if (el.closest?.('[data-shortcut-exempt]')) return true;
  return false;
};

interface Options {
  onOpenSearch: () => void;
}

/**
 * Single global keydown listener. Mount once near the top of the app.
 *
 *   Mod + \  → toggle the top navbar menu (hamburger)
 *   Mod + .  → toggle left sidebar (file pages)
 *   Mod + /  → toggle right tray   (Canva habit)
 *   Mod + K  → open global search
 *   T        → open right tray
 *   Esc      → close any open rail/tray, then fire `app:escape` for popovers
 *
 * Every binding is suppressed while typing in an input / editor.
 */
export const useGlobalShortcuts = ({ onOpenSearch }: Options) => {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;

      // Esc — close rails / tray first, then broadcast for popovers.
      if (e.key === 'Escape') {
        if (sidebarStore.get() === false) {
          // Sidebar is OPEN — close it (collapsed=true means closed).
          sidebarStore.set(true);
        }
        window.dispatchEvent(new CustomEvent('app:escape'));
        return;
      }

      if (isTypingTarget(e.target)) return;

      if (mod && e.key === '\\') {
        e.preventDefault();
        topMenuStore.toggle();
        return;
      }
      if (mod && e.key === '.') {
        e.preventDefault();
        sidebarStore.toggle();
        return;
      }
      if (mod && e.key === '/') {
        e.preventDefault();
        trayStore.toggle();
        return;
      }
      if (mod && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenSearch();
        return;
      }
      if (!mod && !e.altKey && e.key.toLowerCase() === 't') {
        e.preventDefault();
        trayStore.set(true);
        return;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onOpenSearch]);
};
