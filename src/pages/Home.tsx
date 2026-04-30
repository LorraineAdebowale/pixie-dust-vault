import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Navbar } from '@/components/Navbar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useAuth } from '@/contexts/AuthContext';
import { usePlaylists } from '@/hooks/usePlaylists';
import { useFiles } from '@/hooks/useFiles';
import { useNotes } from '@/hooks/useNotes';
import {
  Search,
  PenLine,
  PaintbrushVertical,
  Plus,
  Heart,
  Library,
  Clock,
  Pin,
  Focus,
  Sparkles,
} from 'lucide-react';
import { GlobalSearch } from '@/components/GlobalSearch';
import { AddNewDialog } from '@/components/AddNewDialog';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

const greetingFor = (date = new Date()) => {
  const h = date.getHours();
  if (h < 5) return 'Resting';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  if (h < 22) return 'Good evening';
  return 'Winding down';
};

export const Home = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { playlists, loading, createPlaylist, togglePin } = usePlaylists();
  const { files } = useFiles();
  const { createNote } = useNotes();

  const [searchOpen, setSearchOpen] = useState(false);
  const [addNewOpen, setAddNewOpen] = useState(false);
  const [focusMode, setFocusMode] = useState(false);

  // Greeting uses first name from email if no name set
  const name = useMemo(() => {
    const meta: any = user?.user_metadata || {};
    const raw =
      meta.full_name ||
      meta.name ||
      (user?.email ? user.email.split('@')[0] : '');
    if (!raw) return '';
    // Capitalise first letter only — keep it gentle
    return raw.charAt(0).toUpperCase() + raw.slice(1).split(/[._\s]/)[0];
  }, [user]);

  const greeting = greetingFor();

  const favouritesCount = files.filter((f) => f.favorite).length;

  // Focus mode toggle — adds class to body and dims everything not marked
  useEffect(() => {
    if (focusMode) document.body.classList.add('focus-mode');
    else document.body.classList.remove('focus-mode');
    return () => document.body.classList.remove('focus-mode');
  }, [focusMode]);

  const handleNewNote = async () => {
    const note = await createNote('note');
    if (note) navigate('/notes', { state: { fileId: note.id } });
  };

  const handleNewCanvas = async () => {
    const note = await createNote('canvas');
    if (note) navigate('/notes', { state: { fileId: note.id } });
  };

  const handleNewPlaylist = async () => {
    const pl = await createPlaylist({ title: 'New playlist' });
    if (pl) navigate(`/playlist/${pl.id}`);
    else toast.error('Could not create playlist');
  };

  const userPlaylists = playlists;

  return (
    <div className="min-h-screen bg-gradient-calm">
      <div data-focus-dim={focusMode ? 'true' : 'false'}>
        <Navbar />
      </div>

      <main className="px-4 sm:px-6 py-10 sm:py-16">
        <div className="max-w-3xl mx-auto space-y-10 sm:space-y-14">
          {/* Greeting */}
          <header className="space-y-2 text-center sm:text-left" data-focus="on">
            <p className="text-sm text-muted-foreground">
              {new Date().toLocaleDateString(undefined, {
                weekday: 'long',
                month: 'long',
                day: 'numeric',
              })}
            </p>
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight">
              {greeting}{name ? `, ${name}` : ''}.
            </h1>
            <p className="text-muted-foreground text-base">
              Take your time. What feels right today?
            </p>
          </header>

          {/* Big calm search bar */}
          <button
            onClick={() => setSearchOpen(true)}
            className="w-full flex items-center gap-3 rounded-2xl bg-card/60 hover:bg-card/80 border border-border/60 px-5 py-4 text-left transition-colors"
            data-focus="on"
            aria-label="Search your files, notes and tags"
          >
            <Search className="w-5 h-5 text-muted-foreground shrink-0" />
            <span className="text-muted-foreground text-base flex-1">
              Search files, notes or tags…
            </span>
            <kbd className="hidden sm:inline-flex items-center gap-1 rounded border border-border bg-muted/40 px-1.5 py-0.5 text-[11px] text-muted-foreground">
              ⌘K
            </kbd>
          </button>

          {/* One unified Add New entry point + secondary quick actions */}
          <section className="space-y-3" data-focus-dim={focusMode ? 'true' : 'false'}>
            <button
              onClick={() => setAddNewOpen(true)}
              className="group w-full flex items-center gap-4 rounded-2xl border border-primary/30 bg-gradient-to-br from-primary/10 to-accent/5 hover:from-primary/15 hover:to-accent/10 px-5 py-5 text-left transition-colors"
            >
              <div className="w-12 h-12 rounded-xl bg-gradient-electric text-primary-foreground flex items-center justify-center shrink-0 shadow-md">
                <Plus className="w-6 h-6" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-medium flex items-center gap-2">
                  Add new
                  <Sparkles className="w-3.5 h-3.5 text-accent" />
                </div>
                <div className="text-sm text-muted-foreground">
                  Upload a file, save a link, or write a lesson — all in one place.
                </div>
              </div>
            </button>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                onClick={handleNewNote}
                className="group flex items-center gap-3 rounded-2xl border border-border/60 bg-card/40 hover:bg-card px-4 py-3 text-left transition-colors"
              >
                <div className="w-9 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <PenLine className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-medium">Quick note</div>
                  <div className="text-xs text-muted-foreground">Just words.</div>
                </div>
              </button>
              <button
                onClick={handleNewCanvas}
                className="group flex items-center gap-3 rounded-2xl border border-border/60 bg-card/40 hover:bg-card px-4 py-3 text-left transition-colors"
              >
                <div className="w-9 h-9 rounded-lg bg-accent/10 text-accent flex items-center justify-center shrink-0">
                  <PaintbrushVertical className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-medium">Quick canvas</div>
                  <div className="text-xs text-muted-foreground">Sketch ideas.</div>
                </div>
              </button>
            </div>
          </section>

          {/* Playlists */}
          <section className="space-y-4" data-focus-dim={focusMode ? 'true' : 'false'}>
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-medium flex items-center gap-2">
                <Library className="w-4 h-4 text-muted-foreground" />
                Your playlists
              </h2>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleNewPlaylist}
                className="gap-1"
              >
                <Plus className="w-4 h-4" /> New
              </Button>
            </div>

            {/* Smart playlists — always present, simple */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <PlaylistTile
                title="Favorites"
                subtitle={`${favouritesCount} ${favouritesCount === 1 ? 'item' : 'items'}`}
                icon={<Heart className="w-5 h-5" />}
                tone="accent"
                to="/playlist/smart-favorites"
              />
              <PlaylistTile
                title="All files"
                subtitle={`${files.length} ${files.length === 1 ? 'item' : 'items'}`}
                icon={<Library className="w-5 h-5" />}
                tone="primary"
                to="/playlist/smart-all"
              />
            </div>

            {/* User playlists */}
            {loading ? (
              <p className="text-sm text-muted-foreground py-4">Loading…</p>
            ) : userPlaylists.length === 0 ? (
              <Card className="bg-card/40 border-border/60 p-6 text-center">
                <p className="text-sm text-muted-foreground mb-3">
                  No playlists yet. Make one when you're ready — group anything that belongs together.
                </p>
                <Button variant="outline" size="sm" onClick={handleNewPlaylist}>
                  <Plus className="w-4 h-4 mr-1" /> Create your first playlist
                </Button>
              </Card>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {userPlaylists.map((p) => (
                  <PlaylistTile
                    key={p.id}
                    title={p.title}
                    subtitle={`${p.item_count} ${p.item_count === 1 ? 'item' : 'items'}`}
                    icon={<Library className="w-5 h-5" />}
                    tone="muted"
                    to={`/playlist/${p.id}`}
                    pinned={p.pinned}
                    onPin={() => togglePin(p.id, p.pinned)}
                  />
                ))}
              </div>
            )}
          </section>

          {/* Focus mode toggle — pinned at the bottom, always reachable */}
          <div className="flex justify-center pt-4" data-focus="on">
            <Button
              variant={focusMode ? 'default' : 'ghost'}
              size="sm"
              onClick={() => setFocusMode((v) => !v)}
              className="gap-2 rounded-full"
            >
              <Focus className="w-4 h-4" />
              {focusMode ? 'Leave focus mode' : 'Focus mode'}
            </Button>
          </div>
        </div>
      </main>

      <GlobalSearch open={searchOpen} onOpenChange={setSearchOpen} />
      <AddNewDialog open={addNewOpen} onOpenChange={setAddNewOpen} />
    </div>
  );
};

interface PlaylistTileProps {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  tone: 'primary' | 'accent' | 'muted';
  to: string;
  pinned?: boolean;
  onPin?: () => void;
}

const PlaylistTile = ({ title, subtitle, icon, tone, to, pinned, onPin }: PlaylistTileProps) => {
  const toneClass =
    tone === 'primary'
      ? 'bg-primary/10 text-primary'
      : tone === 'accent'
      ? 'bg-accent/10 text-accent'
      : 'bg-muted text-muted-foreground';

  return (
    <div className="relative group">
      <Link
        to={to}
        className="flex items-center gap-4 rounded-2xl border border-border/60 bg-card/60 hover:bg-card px-4 py-4 transition-colors"
      >
        <div className={cn('w-11 h-11 rounded-xl flex items-center justify-center shrink-0', toneClass)}>
          {icon}
        </div>
        <div className="min-w-0 flex-1">
          <div className="font-medium truncate flex items-center gap-2">
            {title}
            {pinned && <Pin className="w-3 h-3 text-muted-foreground" />}
          </div>
          <div className="text-xs text-muted-foreground truncate">{subtitle}</div>
        </div>
      </Link>
      {onPin && (
        <button
          onClick={(e) => {
            e.preventDefault();
            onPin();
          }}
          className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-foreground p-1 rounded transition-opacity"
          aria-label={pinned ? 'Unpin playlist' : 'Pin playlist'}
        >
          <Pin className={cn('w-4 h-4', pinned && 'fill-current')} />
        </button>
      )}
    </div>
  );
};

export default Home;
