import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet';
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
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useHomeTray, TraySection } from '@/hooks/useHomeTray';
import { useTopics } from '@/hooks/useTopics';
import { useFiles } from '@/hooks/useFiles';
import { useAdminMode } from '@/hooks/useAdminMode';
import { JoinSpaceDialog } from '@/components/JoinSpaceDialog';
import { toast } from 'sonner';

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

/**
 * HomeTray — the slide-out drawer that holds Favourites, Spaces, All files,
 * Recent, and Join. Closed by default so the Home page stays calm. The user
 * can reorder, hide, and choose whether it auto-opens.
 */
export const HomeTray = ({ open, onOpenChange }: Props) => {
  const { visibleOrder, hidden, order, move, toggleHidden, defaultOpen, setDefaultOpen } =
    useHomeTray();
  const { topics, createTopic } = useTopics();
  const { adminMode } = useAdminMode();
  const { files } = useFiles({ includeThumbnails: false });
  const [customise, setCustomise] = useState(false);
  const [joinOpen, setJoinOpen] = useState(false);
  const [newSpaceOpen, setNewSpaceOpen] = useState(false);
  const [newSpaceName, setNewSpaceName] = useState('');
  const [creating, setCreating] = useState(false);
  const navigate = useNavigate();

  const favCount = files.filter((f) => f.favorite).length;
  // In Sanctuary mode, only personal (private) channels are shown.
  const visibleTopics = adminMode ? topics : topics.filter((t: any) => (t.audience ?? 'personal') === 'personal');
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
            onNav={() => onOpenChange(false)}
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
            onNav={() => onOpenChange(false)}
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(pinnedSpaces.length ? pinnedSpaces : allSpaces.slice(0, 6)).map((t) => (
                  <SectionLink
                    key={t.id}
                    to={`/t/${t.slug || t.id}`}
                    title={t.name}
                    subtitle={`${t.asset_count} ${t.asset_count === 1 ? 'item' : 'items'}`}
                    icon={<Library className="w-5 h-5" />}
                    tone="muted"
                    pinned={t.pinned}
                    onNav={() => onOpenChange(false)}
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
                      onClick={() => onOpenChange(false)}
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
                Got an invite code from someone? Redeem it here.
              </div>
            </div>
          </button>
        );
    }
  };

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="right"
          className="w-full sm:max-w-md overflow-y-auto"
        >
          <SheetHeader>
            <SheetTitle className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-primary" /> Your tray
            </SheetTitle>
            <SheetDescription>
              Everything you need, hidden until you ask for it.
            </SheetDescription>
          </SheetHeader>

          <div className="mt-5 space-y-5">
            {visibleOrder.map(renderSection)}
          </div>

          <div className="mt-6 pt-4 border-t border-border/60 space-y-3">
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
        </SheetContent>
      </Sheet>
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
                  onOpenChange(false);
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
                  onOpenChange(false);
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
  onNav?: () => void;
}

const SectionLink = ({ to, title, subtitle, icon, tone, pinned, onNav }: SLProps) => {
  const toneClass =
    tone === 'primary'
      ? 'bg-primary/10 text-primary'
      : tone === 'accent'
      ? 'bg-accent/10 text-accent'
      : 'bg-muted text-muted-foreground';
  return (
    <Link
      to={to}
      onClick={onNav}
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
