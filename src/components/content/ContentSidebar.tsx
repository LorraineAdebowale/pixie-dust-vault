import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { useWorkspaceMode } from '@/hooks/useWorkspaceMode';
import { useTags } from '@/hooks/useTags';
import { useSidebarCollapsed } from '@/hooks/useSidebarCollapsed';
import { useOverloadMode, useOverloadTick } from '@/hooks/useOverloadMode';
import { useResizableWidth } from '@/hooks/useResizableWidth';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
  ChevronDown,
  ChevronRight,
  ChevronLeft,
  Pencil,
  Palette,
  Paperclip,
  Link2,
  FileText,
  Tag as TagIcon,
  FolderOpen,
  Search,
  Circle,
  Image as ImageIcon,
  Video,
  Music,
  FileType,
  Lock,
  Eye,
  EyeOff,
} from 'lucide-react';
import { useVault } from '@/hooks/useVault';
import { cn } from '@/lib/utils';

interface AssetRow {
  id: string;
  name: string;
  slug: string | null;
  kind: 'note' | 'canvas' | 'link' | 'upload';
  status: 'draft' | 'published' | 'archived';
  tags: string[];
  user_id: string;
  hero_image_url: string | null;
  type: string;
  locked?: boolean;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  activeSlug?: string;
}

const KindIcon = ({ kind, type, name }: { kind: AssetRow['kind']; type?: string; name?: string }) => {
  switch (kind) {
    case 'canvas':
      return <Palette className="w-3.5 h-3.5 text-cyan-500" />;
    case 'link':
      return <Link2 className="w-3.5 h-3.5 text-pink-500" />;
    case 'upload': {
      // Differentiate upload sub-types so the user can tell audio / video /
      // pdf / image / document apart at a glance.
      if (type === 'image') return <ImageIcon className="w-3.5 h-3.5 text-green-500" />;
      if (type === 'video') return <Video className="w-3.5 h-3.5 text-purple-500" />;
      if (type === 'audio') return <Music className="w-3.5 h-3.5 text-orange-500" />;
      if (name && /\.pdf$/i.test(name))
        return <FileType className="w-3.5 h-3.5 text-red-500" />;
      return <Paperclip className="w-3.5 h-3.5 text-blue-500" />;
    }
    case 'note':
    default:
      return <Pencil className="w-3.5 h-3.5 text-amber-500" />;
  }
};

const UNTAGGED = '__untagged__';

/**
 * Tag-folder sidebar for the Content page. Groups every Universal Asset
 * (note/canvas/link/upload) by its tags, hides drafts of OTHER users,
 * and lets the current user see their own drafts (marked with a small dot).
 */
export const ContentSidebar = ({ open: _open, onOpenChange: _onOpenChange, activeSlug }: Props) => {
  const [collapsed, , toggleCollapsed] = useSidebarCollapsed();
  const [overload, , toggleOverload] = useOverloadMode();
  const [sidebarWidth, startResize, resizing] = useResizableWidth('sidebar-width', 256, 200, 560);
  const overloadTick = useOverloadTick();
  const [items, setItems] = useState<AssetRow[]>([]);
  const [meId, setMeId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  // Default: all groups COLLAPSED on first paint. The overload master switch
  // can force-open ('empire') or force-closed ('sanctuary') instantly.
  const [openTags, setOpenTags] = useState<Record<string, boolean>>({});
  // Track the last overload tick we reacted to so toggling the switch always
  // snaps the tree even if the mode value itself is unchanged.
  const lastTick = useRef(-1);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data: userData } = await supabase.auth.getUser();
      if (cancelled) return;
      const uid = userData.user?.id ?? null;
      setMeId(uid);

      // RLS already filters subscribers to published-only; owners see all.
      const { data, error } = await supabase
        .from('files')
        .select('id, name, slug, kind, status, tags, user_id, hero_image_url, type, locked')
        .order('updated_at', { ascending: false });
      if (error || cancelled) return;
      setItems((data ?? []) as AssetRow[]);
    })();

    const channel = supabase
      .channel(`content-sidebar-${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'files' },
        async () => {
          const { data } = await supabase
            .from('files')
            .select('id, name, slug, kind, status, tags, user_id, hero_image_url, type, locked')
            .order('updated_at', { ascending: false });
          if (!cancelled) setItems((data ?? []) as AssetRow[]);
        }
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, []);

  const { isHorizon } = useWorkspaceMode();
  const { tags: tagLibrary } = useTags();
  const { isUnlocked, requireUnlock } = useVault();

  // Channel lookup keyed by lowercase tag name → category.
  const tagCategoryMap = useMemo(() => {
    const m = new Map<string, 'personal' | 'one_to_one' | 'group' | 'public'>();
    tagLibrary.forEach((t) => m.set(t.name.toLowerCase(), t.category as any));
    return m;
  }, [tagLibrary]);

  const personalTagSet = useMemo(
    () =>
      new Set(
        tagLibrary
          .filter((t) => t.category === 'personal')
          .map((t) => t.name.toLowerCase())
      ),
    [tagLibrary]
  );

  const lockedTagSet = useMemo(
    () =>
      new Set(
        tagLibrary
          .filter((t) => (t as any).locked)
          .map((t) => t.name.toLowerCase())
      ),
    [tagLibrary]
  );

  const isLockedItem = useCallback(
    (a: AssetRow) =>
      a.locked || a.tags?.some((t) => lockedTagSet.has(t.toLowerCase())),
    [lockedTagSet]
  );

  // Whether this file has ANY personal tag → strictest-wins privacy: it is
  // a Personal Workspace item and never appears under collab brackets.
  const hasPersonalTag = useCallback(
    (tags: string[]) =>
      tags.some((t) => personalTagSet.has(t.toLowerCase())),
    [personalTagSet]
  );

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const map = new Map<string, AssetRow[]>();

    for (const it of items) {
      if (q && !it.name.toLowerCase().includes(q)) continue;

      // GLOBAL filter — archived is hidden everywhere by default.
      if (it.status === 'archived') continue;

      const rawTags = it.tags?.length ? it.tags : [UNTAGGED];
      // Whisper mode = Personal Workspace only.
      const tagList = isHorizon
        ? rawTags
        : rawTags.filter(
            (t) => t === UNTAGGED || personalTagSet.has(t.toLowerCase())
          );
      if (tagList.length === 0) continue;

      const personal = hasPersonalTag(rawTags);

      for (const tag of tagList) {
        const cat =
          tag === UNTAGGED ? 'personal' : tagCategoryMap.get(tag.toLowerCase());
        // Channel-aware status filter:
        //  • Personal Workspace bracket → show Draft + Published (already !=Archived)
        //  • Collab brackets (1:1 / Group / Public) → only Published
        if (cat && cat !== 'personal' && it.status !== 'published') continue;
        // Strictest-tag-wins: a personal-tagged file is invisible under any
        // collab bracket, even from the owner's own view of that bracket.
        if (cat && cat !== 'personal' && personal) continue;
        if (!map.has(tag)) map.set(tag, []);
        map.get(tag)!.push(it);
      }
    }

    const entries = Array.from(map.entries()).sort(([a], [b]) => {
      if (a === UNTAGGED) return 1;
      if (b === UNTAGGED) return -1;
      return a.localeCompare(b);
    });
    return entries;
  }, [items, query, isHorizon, personalTagSet, tagCategoryMap, hasPersonalTag]);

  // React to the master Overload switch — snap every group open or closed.
  useEffect(() => {
    if (lastTick.current === overloadTick) return;
    lastTick.current = overloadTick;
    if (overload === 'empire') {
      const all: Record<string, boolean> = {};
      for (const [tag] of grouped) all[tag] = true;
      setOpenTags(all);
    } else {
      setOpenTags({});
    }
  }, [overload, overloadTick, grouped]);

  return (
    <>
      <aside
        className={cn(
          'hidden md:flex shrink-0 border-r border-border/50 bg-card/30 flex-col h-[calc(100vh-73px)] sticky top-[73px] overflow-hidden ease-in-out relative',
          resizing ? '' : 'transition-[width,opacity] duration-300',
          collapsed ? 'opacity-0 border-r-0 pointer-events-none' : 'opacity-100'
        )}
        style={{ width: collapsed ? 0 : sidebarWidth }}
        aria-hidden={collapsed}
      >
      <div className="p-3 border-b border-border/50 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
            <FolderOpen className="w-3.5 h-3.5" /> Library
          </p>
          <Button
            variant="ghost"
            size="sm"
            onClick={toggleOverload}
            className={cn(
              'h-6 gap-1 px-1.5 border text-[10px]',
              overload === 'empire'
                ? 'border-amber-500/60 text-amber-500'
                : 'border-sky-500/40 text-sky-500'
            )}
            title={
              overload === 'empire'
                ? 'Horizon View ON — all tags expanded. Click for Focus.'
                : 'Focus ON — tags collapsed. Click for Horizon View.'
            }
            aria-pressed={overload === 'empire'}
          >
            {overload === 'empire' ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
            <span>{overload === 'empire' ? 'Horizon' : 'Focus'}</span>
          </Button>
        </div>
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search…"
            className="h-8 pl-7 text-xs"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto py-1">
        {grouped.length === 0 && (
          <p className="px-3 py-4 text-xs text-muted-foreground">
            Nothing here yet.
          </p>
        )}
        {grouped.map(([tag, assets]) => {
          const isOpen = openTags[tag] ?? false;
          return (
            <Collapsible
              key={tag}
              open={isOpen}
              onOpenChange={(v) =>
                setOpenTags((prev) => ({ ...prev, [tag]: v }))
              }
            >
              <div className="w-full flex items-center hover:bg-secondary/40 transition group">
                <CollapsibleTrigger asChild>
                  <button
                    className="flex items-center px-2 py-1.5"
                    aria-label={isOpen ? 'Collapse' : 'Expand'}
                  >
                    {isOpen ? (
                      <ChevronDown className="w-3 h-3" />
                    ) : (
                      <ChevronRight className="w-3 h-3" />
                    )}
                  </button>
                </CollapsibleTrigger>
                {tag === UNTAGGED ? (
                  <div className="flex-1 flex items-center gap-1.5 pr-3 py-1.5 text-xs font-medium">
                    <TagIcon className="w-3 h-3 text-muted-foreground" />
                    <span className="truncate flex-1 text-left">Untagged</span>
                    <span className="text-[10px] text-muted-foreground tabular-nums">
                      {assets.length}
                    </span>
                  </div>
                ) : (
                  (() => {
                    const tagLocked = lockedTagSet.has(tag.toLowerCase());
                    const obscure = tagLocked && !isUnlocked;
                    return (
                      <Link
                        to={`/tag/${encodeURIComponent(tag)}`}
                        className="flex-1 flex items-center gap-1.5 pr-3 py-1.5 text-xs font-medium hover:underline underline-offset-2"
                        title={obscure ? 'Locked — tap lock to unlock' : `Open #${tag} dashboard`}
                        onClick={(e) => {
                          if (obscure) {
                            e.preventDefault();
                            requireUnlock();
                          }
                        }}
                      >
                        {tagLocked ? (
                          <Lock className="w-3 h-3 text-amber-500" />
                        ) : (
                          <TagIcon className="w-3 h-3 text-muted-foreground" />
                        )}
                        <span className={cn('truncate flex-1 text-left', obscure && 'blur-sm select-none')}>
                          {obscure ? '••••••' : tag}
                        </span>
                        <span className="text-[10px] text-muted-foreground tabular-nums">
                          {assets.length}
                        </span>
                      </Link>
                    );
                  })()
                )}
              </div>
              <CollapsibleContent>
                {assets.map((a) => {
                  const baseHref = a.slug ? `/c/${a.slug}` : `/c/${a.id}`;
                  const href =
                    tag !== UNTAGGED
                      ? `${baseHref}?tg=${encodeURIComponent(tag)}`
                      : baseHref;
                  const active = activeSlug === a.slug;
                  const isMyDraft = a.status === 'draft' && a.user_id === meId;
                  // Map sidebar asset kinds to the editor's drop payload kind.
                  // Canvases with a hero snapshot drag as 'image' so they
                  // embed inline in a Tiptap note.
                  const canvasSnap = a.kind === 'canvas' && !!a.hero_image_url;
                  const dragKind: string = canvasSnap
                    ? 'image'
                    : a.kind === 'note'
                    ? 'note'
                    : a.kind === 'canvas'
                    ? 'canvas'
                    : a.kind === 'link'
                    ? 'bookmark'
                    : 'document';
                  const handleDragStart = (e: React.DragEvent) => {
                    const origin = window.location.origin;
                    const linkTarget = `${origin}${href}`;
                    const dragUrl = canvasSnap ? a.hero_image_url! : linkTarget;
                    const payload = {
                      id: a.id,
                      name: a.name || 'Untitled',
                      url: dragUrl,
                      kind: dragKind,
                      slug: a.slug,
                    };
                    e.dataTransfer.setData(
                      'application/x-lovable-asset',
                      JSON.stringify(payload)
                    );
                    e.dataTransfer.setData('text/uri-list', dragUrl);
                    e.dataTransfer.setData('text/plain', a.name || 'Untitled');
                    e.dataTransfer.effectAllowed = 'copyLink';
                  };
                  const locked = isLockedItem(a);
                  const obscure = locked && !isUnlocked;
                  return (
                    <Link
                      key={a.id}
                      to={href}
                      draggable={!obscure}
                      onDragStart={obscure ? (e) => e.preventDefault() : handleDragStart}
                      onClick={(e) => {
                        if (obscure) {
                          e.preventDefault();
                          requireUnlock();
                        }
                      }}
                      className={cn(
                        'flex items-center gap-2 pl-7 pr-3 py-1.5 text-xs hover:bg-secondary/40 transition cursor-grab active:cursor-grabbing',
                        active &&
                          'bg-secondary/70 border-l-2 border-primary text-foreground'
                      )}
                    >
                      {locked ? (
                        <Lock className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                      ) : (
                        <KindIcon kind={a.kind} type={a.type} name={a.name} />
                      )}
                      <span className={cn('truncate flex-1', obscure && 'blur-sm select-none')}>
                        {obscure ? '••••••••' : (a.name || 'Untitled')}
                      </span>
                      {isMyDraft && !obscure && (
                        <Circle
                          className="w-2 h-2 fill-muted-foreground/50 text-muted-foreground/50 shrink-0"
                          aria-label="Draft"
                        />
                      )}
                    </Link>
                  );
                })}
              </CollapsibleContent>
            </Collapsible>
          );
        })}
        </div>
      </aside>

      {/* Drag-to-resize handle on the sidebar's right edge (open state only) */}
      {!collapsed && (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize sidebar"
          onPointerDown={(e) => startResize(e, 1)}
          className="hidden md:block fixed top-[73px] z-20 h-[calc(100vh-73px)] w-1.5 -translate-x-1/2 cursor-col-resize hover:bg-primary/30 active:bg-primary/50 transition-colors"
          style={{ left: sidebarWidth }}
        />
      )}

      {/* Edge handle — always visible toggle that lives on the sidebar's
          edge. Collapses from the right edge of the open sidebar, and
          re-opens from the left edge of the viewport when collapsed. */}
      <button
        type="button"
        onClick={toggleCollapsed}
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        className={cn(
          'hidden md:flex fixed top-1/2 -translate-y-1/2 z-30 h-16 w-5 items-center justify-center',
          'rounded-r-md border border-l-0 border-border/60 bg-card/80 backdrop-blur',
          'text-muted-foreground hover:text-foreground hover:bg-secondary/80 transition-all'
        )}
        style={{ left: collapsed ? 0 : sidebarWidth }}
      >
        {collapsed ? (
          <ChevronRight className="w-3.5 h-3.5" />
        ) : (
          <ChevronLeft className="w-3.5 h-3.5" />
        )}
      </button>
    </>
  );
};
