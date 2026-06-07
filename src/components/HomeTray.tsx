import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import {
  Heart,
  Library,
  Pin,
  Clock,
  Users,
  Eye,
  EyeOff,
  ArrowUp,
  ArrowDown,
  Sparkles,
  Plus,
  Search,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useHomeTray, TraySection } from '@/hooks/useHomeTray';
import { useTopics } from '@/hooks/useTopics';
import { useFiles } from '@/hooks/useFiles';
import { useWorkspaceMode } from '@/hooks/useWorkspaceMode';
import { useTrayOpen } from '@/hooks/useTrayOpen';
import { useResizableWidth } from '@/hooks/useResizableWidth';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { JoinSpaceDialog } from '@/components/JoinSpaceDialog';
import { GlobalSearch } from '@/components/GlobalSearch';
import { AddNewDialog } from '@/components/AddNewDialog';
import { toast } from 'sonner';

interface Props {
  /** Optional className — unused for sheet variant, kept for backwards compat. */
  className?: string;
}

/**
 * HomeTray — slide-out side panel containing Search, Add new, Favourites,
 * Channels, All files, Recent and Join. Toggled globally via `useTrayOpen`
 * so it can be opened from anywhere in the app (Navbar button or ⌘J).
 */
export const HomeTray = (_props: Props) => {

  const { visibleOrder, hidden, order, move, toggleHidden, defaultOpen, setDefaultOpen } =
    useHomeTray();
  const { topics, createTopic } = useTopics();
  const { isHorizon } = useWorkspaceMode();
  const { files } = useFiles({ includeThumbnails: false });
  const [customise, setCustomise] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [addNewOpen, setAddNewOpen] = useState(false);
  const [newSpaceOpen, setNewSpaceOpen] = useState(false);
  const [newSpaceName, setNewSpaceName] = useState('');
  const [creating, setCreating] = useState(false);
  const navigate = useNavigate();

  const favCount = files.filter((f) => f.favorite).length;
  // In Whisper mode, only your own personal (private) channels are shown —
  // shared, group and public channels are all hidden, including ones you
  // subscribe to.
  const visibleTopics = isHorizon
    ? topics
    : topics.filter((t: any) => t.is_owner && t.audience === 'personal');
  const pinnedSpaces = visibleTopics.filter((t) => t.pinned);
  const allSpaces = visibleTopics;
  const recent = [...files]
    .sort((a: any, b: any) => {
      const av = a.created_at ?? a.uploadDate ?? '';
      const bv = b.created_at ?? b.uploadDate ?? '';
      return String(bv).localeCompare(String(av));
    })
    .slice(0, 6);

  const renderSection = (s: TraySection) => {
    switch (s) {
      case 'favourites':
        return (
          <SectionLink
            key={s}
            to="/playlist/smart-favorites"
            title="Favourites"
            subtitle={`${favCount} ${favCount === 1 ? 'item' : 'items'}`}
            icon={<Heart className="w-5 h-5" />}
            tone="accent"
          />
        );
      case 'all':
        return (
          <SectionLink
            key={s}
            to="/playlist/smart-all"
            title="All files"
            subtitle={`${files.length} ${files.length === 1 ? 'item' : 'items'}`}
            icon={<Library className="w-5 h-5" />}
            tone="primary"
          />
        );
      case 'spaces':
        return (
          <div key={s} className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Your channels
              </h3>
              <div className="flex items-center gap-2">
                <span className="text-[10px] text-muted-foreground">
                  {allSpaces.length}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-6 px-2 text-[11px] gap-1"
                  onClick={() => setNewSpaceOpen(true)}
                >
                  <Plus className="w-3 h-3" /> New
                </Button>
              </div>
            </div>
            {allSpaces.length === 0 ? (
              <button
                onClick={() => setNewSpaceOpen(true)}
                className="w-full flex items-center gap-2 rounded-xl border border-dashed border-primary/30 bg-primary/5 hover:bg-primary/10 px-3 py-3 text-left transition-colors"
              >
                <Plus className="w-4 h-4 text-primary" />
                <span className="text-sm">Create your first channel</span>
              </button>
            ) : (
              <div className="grid grid-cols-1 gap-2">
                {(pinnedSpaces.length ? pinnedSpaces : allSpaces.slice(0, 6)).map((t) => (
                  <SectionLink
                    key={t.id}
                    to={`/t/${t.slug || t.id}`}
                    title={t.name}
                    subtitle={`${t.asset_count} ${t.asset_count === 1 ? 'item' : 'items'}`}
                    icon={<Library className="w-5 h-5" />}
                    tone="muted"
                    pinned={t.pinned}
                  />
                ))}
              </div>
            )}
          </div>
        );
      case 'recent':
        return (
          <div key={s} className="space-y-2">
            <h3 className="px-1 text-xs font-medium text-muted-foreground uppercase tracking-wide">
              Recent
            </h3>
            {recent.length === 0 ? (
              <p className="text-xs text-muted-foreground px-1">Nothing yet.</p>
            ) : (
              <ul className="divide-y divide-border/60 rounded-xl border border-border/60 bg-card/40">
                {recent.map((f) => (
                  <li key={f.id}>
                    <Link
                      to={`/c/${(f as any).slug || f.id}`}
                      className="flex items-center gap-3 px-3 py-2 hover:bg-muted/40 transition-colors"
                    >
                      <Clock className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                      <span className="text-sm truncate flex-1">{f.name}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      case 'join':
        return (
          <button
            key={s}
            onClick={() => setJoinOpen(true)}
            className="w-full flex items-center gap-3 rounded-xl border border-dashed border-primary/30 bg-primary/5 hover:bg-primary/10 px-4 py-3 text-left transition-colors"
          >
            <Users className="w-5 h-5 text-primary" />
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium">Join a channel</div>
              <div className="text-xs text-muted-foreground">
                Got an invite code? Redeem it here.
              </div>
            </div>
          </button>
        );
    }
  };

  const [trayOpen, setTrayOpen] = useTrayOpen();
  const [trayWidth, startTrayResize] = useResizableWidth('tray-width', 420, 320, 800);

  return (
    <>
      <Sheet open={trayOpen} onOpenChange={setTrayOpen}>
        <SheetContent
          side="right"
          className="p-0 overflow-y-auto sm:max-w-none"
          style={{ width: trayWidth, maxWidth: '100vw' }}
          aria-label="Tray"
        >
          {/* Drag-to-resize handle on the tray's left edge */}
          <div
            role="separator"
            aria-orientation="vertical"
            aria-label="Resize tray"
            onPointerDown={(e) => startTrayResize(e, -1)}
            className="absolute left-0 top-0 z-50 h-full w-1.5 cursor-col-resize hover:bg-primary/30 active:bg-primary/50 transition-colors"
          />
          <SheetHeader className="sr-only">
            <SheetTitle>Your tray</SheetTitle>
          </SheetHeader>
          <div className="p-4 sm:p-5 space-y-5">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-primary" />
              <h2 className="text-sm font-semibold">Your tray</h2>
            </div>


          {/* Permanent Search trigger */}
          <button
            onClick={() => setSearchOpen(true)}
            className="w-full flex items-center gap-2 rounded-xl border border-border/60 bg-background/60 hover:bg-background px-3 py-2.5 text-left transition-colors"
            aria-label="Search"
          >
            <Search className="w-4 h-4 text-muted-foreground shrink-0" />
            <span className="text-sm text-muted-foreground flex-1 truncate">
              Search files, tags, channels…
            </span>
            <kbd className="hidden sm:inline-flex items-center gap-1 rounded border border-border bg-muted/40 px-1.5 py-0.5 text-[10px] text-muted-foreground">
              ⌘K
            </kbd>
          </button>

          {/* Permanent New button */}
          <Button
            onClick={() => setAddNewOpen(true)}
            className="w-full gap-2"
            variant="default"
          >
            <Plus className="w-4 h-4" /> New
          </Button>

          <div className="space-y-5">
            {visibleOrder.map(renderSection)}
          </div>

          <div className="pt-4 border-t border-border/60 space-y-3">
            <button
              onClick={() => setCustomise((v) => !v)}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              {customise ? '✕ Done customising' : '⚙ Customise tray'}
            </button>

            {customise && (
              <div className="space-y-2 rounded-xl border border-border/60 bg-muted/20 p-3">
                <label className="flex items-center gap-2 text-xs">
                  <input
                    type="checkbox"
                    checked={defaultOpen}
                    onChange={(e) => setDefaultOpen(e.target.checked)}
                  />
                  Open tray automatically when I land on Home
                </label>
                <div className="space-y-1">
                  {order.map((s, i) => {
                    const isHidden = hidden.includes(s);
                    return (
                      <div
                        key={s}
                        className="flex items-center justify-between gap-2 text-xs rounded-md bg-background/60 px-2 py-1.5"
                      >
                        <span className={cn('capitalize', isHidden && 'line-through opacity-50')}>
                          {s}
                        </span>
                        <div className="flex items-center gap-1">
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-6 w-6"
                            onClick={() => move(s, -1)}
                            disabled={i === 0}
                          >
                            <ArrowUp className="w-3 h-3" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-6 w-6"
                            onClick={() => move(s, 1)}
                            disabled={i === order.length - 1}
                          >
                            <ArrowDown className="w-3 h-3" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="h-6 w-6"
                            onClick={() => toggleHidden(s)}
                          >
                            {isHidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
          </div>
        </SheetContent>
      </Sheet>






      <GlobalSearch open={searchOpen} onOpenChange={setSearchOpen} />
      <AddNewDialog open={addNewOpen} onOpenChange={setAddNewOpen} />
      <JoinSpaceDialog open={joinOpen} onOpenChange={setJoinOpen} />
      <Dialog
        open={newSpaceOpen}
        onOpenChange={(o) => {
          setNewSpaceOpen(o);
          if (!o) setNewSpaceName('');
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New channel</DialogTitle>
            <DialogDescription>
              A channel groups related files together — like a project, subject or theme.
              You can add tag rules later so files file themselves in automatically.
            </DialogDescription>
          </DialogHeader>
          <Input
            autoFocus
            placeholder="e.g. Project X, English Lit, Garden ideas…"
            value={newSpaceName}
            onChange={(e) => setNewSpaceName(e.target.value)}
            onKeyDown={async (e) => {
              if (e.key === 'Enter' && newSpaceName.trim() && !creating) {
                setCreating(true);
                const t = await createTopic({ name: newSpaceName.trim() });
                setCreating(false);
                if (t) {
                  setNewSpaceOpen(false);
                  setNewSpaceName('');
                  navigate(`/t/${t.slug || t.id}`);
                }
              }
            }}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setNewSpaceOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!newSpaceName.trim() || creating}
              onClick={async () => {
                setCreating(true);
                const t = await createTopic({ name: newSpaceName.trim() });
                setCreating(false);
                if (t) {
                  setNewSpaceOpen(false);
                  setNewSpaceName('');
                  toast.success(`Channel “${t.name}” created`);
                  navigate(`/t/${t.slug || t.id}`);
                }
              }}
            >
              {creating ? 'Creating…' : 'Create channel'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};

interface SLProps {
  to: string;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  tone: 'primary' | 'accent' | 'muted';
  pinned?: boolean;
}

const SectionLink = ({ to, title, subtitle, icon, tone, pinned }: SLProps) => {
  const toneClass =
    tone === 'primary'
      ? 'bg-primary/10 text-primary'
      : tone === 'accent'
      ? 'bg-accent/10 text-accent'
      : 'bg-muted text-muted-foreground';
  return (
    <Link
      to={to}
      className="flex items-center gap-3 rounded-xl border border-border/60 bg-card/60 hover:bg-card px-3 py-3 transition-colors"
    >
      <div
        className={cn(
          'w-10 h-10 rounded-lg flex items-center justify-center shrink-0',
          toneClass
        )}
      >
        {icon}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium truncate flex items-center gap-1.5">
          {title}
          {pinned && <Pin className="w-3 h-3 text-muted-foreground" />}
        </div>
        <div className="text-[11px] text-muted-foreground truncate">{subtitle}</div>
      </div>
    </Link>
  );
};

export default HomeTray;
