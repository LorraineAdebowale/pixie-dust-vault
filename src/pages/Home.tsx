import { useEffect, useMemo, useState } from 'react';
import { Navbar } from '@/components/Navbar';
import { useAuth } from '@/contexts/AuthContext';
import { Search, Plus, ChevronRight } from 'lucide-react';
import { GlobalSearch } from '@/components/GlobalSearch';
import { AddNewDialog } from '@/components/AddNewDialog';
import { HomeTray } from '@/components/HomeTray';
import { Kickstarter } from '@/components/Kickstarter';
import { useHomeTray } from '@/hooks/useHomeTray';

const greetingFor = (date = new Date()) => {
  const h = date.getHours();
  if (h < 5) return 'Resting';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  if (h < 22) return 'Good evening';
  return 'Winding down';
};

/**
 * Home — calm landing. Greeting, search, Add new, and a side tray that holds
 * favourites / spaces / recent. No grid of stuff up-front — the tray is
 * closed by default so a neurodivergent brain isn't bombarded on arrival.
 */
export const Home = () => {
  const { user } = useAuth();
  const { defaultOpen } = useHomeTray();
  const [searchOpen, setSearchOpen] = useState(false);
  const [addNewOpen, setAddNewOpen] = useState(false);
  const [trayOpen, setTrayOpen] = useState(false);

  // Honour the user's "auto-open tray" preference on first mount.
  useEffect(() => {
    if (defaultOpen) setTrayOpen(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keyboard shortcut: T to toggle tray.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable))
        return;
      if (e.key.toLowerCase() === 't' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        setTrayOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const name = useMemo(() => {
    const meta: any = user?.user_metadata || {};
    const raw = meta.full_name || meta.name || (user?.email ? user.email.split('@')[0] : '');
    if (!raw) return '';
    return raw.charAt(0).toUpperCase() + raw.slice(1).split(/[._\s]/)[0];
  }, [user]);

  const greeting = greetingFor();

  return (
    <div className="min-h-screen bg-gradient-calm">
      <Navbar />

      <main className="px-4 sm:px-6 py-16 sm:py-24">
        <div className="max-w-xl mx-auto space-y-10">
          <header className="space-y-2 text-center">
            <p className="text-xs text-muted-foreground">
              {new Date().toLocaleDateString(undefined, {
                weekday: 'long',
                month: 'long',
                day: 'numeric',
              })}
            </p>
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight">
              {greeting}{name ? `, ${name}` : ''}.
            </h1>
            <p className="text-muted-foreground text-base">Take your time.</p>
          </header>

          <button
            onClick={() => setSearchOpen(true)}
            className="w-full flex items-center gap-3 rounded-2xl bg-card/60 hover:bg-card/80 border border-border/60 px-5 py-4 text-left transition-colors"
            aria-label="Search your files, notes and tags"
          >
            <Search className="w-5 h-5 text-muted-foreground shrink-0" />
            <span className="text-muted-foreground text-base flex-1">
              What's on your mind?
            </span>
            <kbd className="hidden sm:inline-flex items-center gap-1 rounded border border-border bg-muted/40 px-1.5 py-0.5 text-[11px] text-muted-foreground">
              ⌘K
            </kbd>
          </button>

          <button
            onClick={() => setAddNewOpen(true)}
            className="group w-full flex items-center justify-center gap-2 rounded-2xl border border-primary/30 bg-gradient-to-br from-primary/10 to-accent/5 hover:from-primary/20 hover:to-accent/10 px-5 py-4 transition-colors"
          >
            <Plus className="w-5 h-5 text-primary" />
            <span className="font-medium">Add something new</span>
          </button>

          <div className="flex justify-center">
            <button
              onClick={() => setTrayOpen(true)}
              className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1 group"
              aria-label="Open tray"
            >
              Open your tray
              <kbd className="ml-1 rounded border border-border bg-muted/40 px-1 py-0.5 text-[10px]">T</kbd>
              <ChevronRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
            </button>
          </div>
        </div>
      </main>

      {/* Persistent edge-tab so users can always find the tray */}
      <button
        onClick={() => setTrayOpen(true)}
        aria-label="Open tray"
        className="fixed right-0 top-1/2 -translate-y-1/2 z-30 bg-card/80 hover:bg-card border border-r-0 border-border/60 rounded-l-xl py-6 px-1.5 backdrop-blur-sm transition-colors group"
      >
        <ChevronRight className="w-4 h-4 text-muted-foreground rotate-180 group-hover:text-primary transition-colors" />
      </button>

      <GlobalSearch open={searchOpen} onOpenChange={setSearchOpen} />
      <AddNewDialog open={addNewOpen} onOpenChange={setAddNewOpen} />
      <HomeTray open={trayOpen} onOpenChange={setTrayOpen} />
      <Kickstarter />
    </div>
  );
};

export default Home;
