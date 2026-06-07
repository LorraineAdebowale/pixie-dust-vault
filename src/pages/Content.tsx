import { useEffect, useMemo, useRef, useState, useCallback, type MouseEvent } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Navbar } from '@/components/Navbar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { TagMultiSelect } from '@/components/TagMultiSelect';
import { AssetEditor } from '@/components/asset/AssetEditor';
import { NoteCanvas } from '@/components/notes/NoteCanvas';
import { ContentSidebar } from '@/components/content/ContentSidebar';
import { sidebarStore } from '@/hooks/useSidebarCollapsed';
import { TagNavBar } from '@/components/content/TagNavBar';
import { TopicNavBar } from '@/components/content/TopicNavBar';
import { supabase } from '@/integrations/supabase/client';
import { AudioPlayer } from '@/components/content/AudioPlayer';
import { useContent, slugify, type ContentItem } from '@/hooks/useContent';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Link2 } from 'lucide-react';
import { useFiles } from '@/hooks/useFiles';
import { useTags } from '@/hooks/useTags';
import { legacyPayloadToHtml } from '@/lib/legacyNote';
import { sanitizeHtml } from '@/lib/sanitizeHtml';
import { captureAndUploadThumbnail } from '@/lib/captureThumbnail';
import {
  ArrowLeft,
  Eye,
  Pencil,
  Sparkles,
  Image as ImageIcon,
  ChevronDown,
  ExternalLink,
  Loader2,
  CheckCircle2,
  Circle,
  PanelLeft,
  Check,
  Download,
  FileText,
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

/**
 * Universal Content page — /c/:slug
 *
 * Smart-renders any content kind:
 *   - 'note' → Tiptap (Professional View toggle = Merriweather/Inter)
 *   - 'canvas'          → NoteCanvas in read-only Presentation View, edit-toggle
 *                         flips to interactive
 *   - 'link'            → external URL card with optional notes body
 *   - 'upload'          → minimal preview redirecting to file action
 *
 * View ⇄ Edit stays in place (no route jump). Status toggle (Draft/Published)
 * controls visibility for shared subjects.
 */
const ContentPage = () => {
  const { slug } = useParams<{ slug: string }>();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { fetchBySlug, updateContent, loadPayload, savePayload, uniqueSlug } = useContent();
  const { getPreviewUrl, getDownloadUrl } = useFiles({ enabled: false });
  const { getAssetTagNames, setAssetTags } = useTags();

  const [item, setItem] = useState<ContentItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(params.get('edit') === '1');
  const [focusEditorOnOpen, setFocusEditorOnOpen] = useState(params.get('edit') === '1');
  const [saving, setSaving] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true); // unused — sidebar visibility now controlled globally via Navbar hamburger
  const [slugDialogOpen, setSlugDialogOpen] = useState(false);
  const [proposedSlug, setProposedSlug] = useState('');
  const [slugBusy, setSlugBusy] = useState(false);



  // Editable state
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [heroUrl, setHeroUrl] = useState('');
  const [heroPrompt, setHeroPrompt] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [blogMode, setBlogMode] = useState(true);
  const [status, setStatus] = useState<'draft' | 'published'>('draft');
  const [tags, setTags] = useState<string[]>([]);
  const [promptOpen, setPromptOpen] = useState(false);
  const [canvasPayload, setCanvasPayload] = useState<any>(null);

  // Slug ⇄ title sync helpers (manual, with confirmation — never automatic
  // so existing links don't break behind the user's back).
  const proposedSlugFromTitle = useMemo(() => slugify(title || ''), [title]);
  const slugOutOfSync = !!(
    item &&
    proposedSlugFromTitle &&
    proposedSlugFromTitle !== item.slug
  );

  const openSlugDialog = useCallback(async () => {
    if (!item) return;
    const base = proposedSlugFromTitle || item.slug || 'untitled';
    if (base === item.slug) {
      toast.info('URL already matches the title');
      return;
    }
    setSlugBusy(true);
    try {
      const next = await uniqueSlug(item.user_id, base);
      setProposedSlug(next);
      setSlugDialogOpen(true);
    } finally {
      setSlugBusy(false);
    }
  }, [item, proposedSlugFromTitle, uniqueSlug]);

  const confirmSlugChange = useCallback(async () => {
    if (!item || !proposedSlug) return;
    setSlugBusy(true);
    try {
      const ok = await updateContent(item.id, { slug: proposedSlug });
      if (ok) {
        setItem((prev) => (prev ? { ...prev, slug: proposedSlug } : prev));
        setSlugDialogOpen(false);
        toast.success('URL updated');
        navigate(`/c/${proposedSlug}${editing ? '?edit=1' : ''}`, {
          replace: true,
        });
      }
    } finally {
      setSlugBusy(false);
    }
  }, [item, proposedSlug, updateContent, navigate, editing]);

  const [assetUrl, setAssetUrl] = useState<string | null>(null);
  const [assetLoading, setAssetLoading] = useState(false);
  const [topicId, setTopicId] = useState<string | null>(null);

  // Load
  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    setLoading(true);
    setCanvasPayload(null);
    fetchBySlug(slug).then(async (l) => {
      if (cancelled) return;
      if (!l) {
        setLoading(false);
        return;
      }
      setItem(l);
      setTitle(l.name);
      setHeroUrl(l.hero_image_url ?? '');
      setHeroPrompt(l.hero_prompt ?? '');
      setLinkUrl(l.url ?? '');
      setBlogMode(!!l.blog_mode);
      setStatus((l.status as any) ?? 'draft');
      const names = await getAssetTagNames(l.id);
      if (!cancelled) setTags(names);

      // Body resolution: prefer files.body. For legacy notes whose Tiptap
      // doc was saved as JSON in storage, hydrate from the payload so the
      // editor can render & re-save it as clean HTML.
      let resolvedBody = l.body ?? '';
      if (
        (l.kind === 'note' || (l.kind as string) === 'lesson') &&
        (!resolvedBody || !resolvedBody.trim())
      ) {
        const p = await loadPayload(l);
        const html = legacyPayloadToHtml(p);
        if (html) resolvedBody = html;
      }
      if (!cancelled) setBody(resolvedBody);

      // Canvas needs payload from storage
      if (l.kind === 'canvas') {
        const p = await loadPayload(l);
        if (!cancelled) setCanvasPayload(p);
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  // Fetch a signed URL for uploaded assets so we can render image/video/audio/PDF inline
  useEffect(() => {
    if (!item || item.kind !== 'upload') {
      setAssetUrl(null);
      return;
    }
    let cancelled = false;
    setAssetLoading(true);
    setAssetUrl(null);
    getPreviewUrl(item.id).then((url) => {
      if (cancelled) return;
      setAssetUrl(url);
      setAssetLoading(false);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id, item?.kind]);

  // Resolve `?t=<slug-or-id>` to a topic id for the floating Topic navigator.
  const tParam = params.get('t');
  useEffect(() => {
    if (!tParam) {
      setTopicId(null);
      return;
    }
    let cancelled = false;
    (async () => {
      // UUID-ish? Try id first; otherwise slug.
      const isUuid = /^[0-9a-f-]{36}$/i.test(tParam);
      const q = supabase.from('channels').select('id').limit(1);
      const { data } = isUuid
        ? await q.eq('id', tParam).maybeSingle()
        : await q.eq('slug', tParam).maybeSingle();
      if (!cancelled) setTopicId((data as any)?.id ?? null);
    })();
    return () => {
      cancelled = true;
    };
  }, [tParam]);

  const dirty = useMemo(() => {
    if (!item) return false;
    return (
      title !== item.name ||
      body !== (item.body ?? '') ||
      heroUrl !== (item.hero_image_url ?? '') ||
      heroPrompt !== (item.hero_prompt ?? '') ||
      linkUrl !== (item.url ?? '') ||
      blogMode !== !!item.blog_mode ||
      status !== ((item.status as any) ?? 'draft')
    );
  }, [item, title, body, heroUrl, heroPrompt, linkUrl, blogMode, status]);

  // ---- Autosave -------------------------------------------------------
  // Debounced background persistence: every change to title/body/meta/tags
  // is committed ~800ms after the user stops editing. We expose a status
  // pill so the user always knows whether their work is safe.
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const lastTagsSaved = useRef<string>('');

  // Snapshot thumbnail of the current view (editor or canvas), debounced.
  const snapshotTargetRef = useRef<HTMLDivElement | null>(null);
  const snapshotTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scheduleThumbnail = useCallback(() => {
    if (!item) return;
    if (snapshotTimer.current) clearTimeout(snapshotTimer.current);
    snapshotTimer.current = setTimeout(async () => {
      const { data } = await supabase.auth.getUser();
      if (!data.user) return;
      await captureAndUploadThumbnail(snapshotTargetRef.current, item.id, data.user.id);
    }, 2500);
  }, [item]);

  useEffect(() => () => {
    if (snapshotTimer.current) clearTimeout(snapshotTimer.current);
  }, []);

  const persist = useCallback(async () => {
    if (!item) return;
    const cleanTitle = (title || '').trim() || 'Untitled';
    const patch = {
      name: cleanTitle,
      body,
      hero_image_url: heroUrl.trim() || null,
      hero_prompt: heroPrompt.trim() || null,
      url: linkUrl.trim() || null,
      blog_mode: blogMode,
      status,
    };
    setSaving(true);
    try {
      const ok = await updateContent(item.id, patch);
      if (ok) {
        const tagsKey = JSON.stringify([...tags].sort());
        if (tagsKey !== lastTagsSaved.current) {
          await setAssetTags(item.id, tags);
          lastTagsSaved.current = tagsKey;
        }
        setItem((prev) => (prev ? { ...prev, ...patch } : prev));
        setSavedAt(new Date());
        scheduleThumbnail();
      }
    } finally {
      setSaving(false);
    }
  }, [item, title, body, heroUrl, heroPrompt, linkUrl, blogMode, status, tags, updateContent, setAssetTags, scheduleThumbnail]);

  // Reset the tag baseline whenever a new item loads
  useEffect(() => {
    if (item) lastTagsSaved.current = JSON.stringify([...tags].sort());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item?.id]);

  // Debounced autosave while editing
  useEffect(() => {
    if (!item) return;
    const tagsDirty = JSON.stringify([...tags].sort()) !== lastTagsSaved.current;
    if (!dirty && !tagsDirty) return;
    // Status changes must persist immediately even when not in edit mode;
    // other field edits only autosave while editing.
    const statusChanged = status !== ((item.status as any) ?? 'draft');
    if (!editing && !statusChanged && !tagsDirty) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      persist();
    }, statusChanged ? 0 : 800);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [dirty, tags, editing, item, persist, status]);

  // Flush pending save on unmount
  useEffect(() => {
    return () => {
      if (saveTimer.current) {
        clearTimeout(saveTimer.current);
        persist();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSave = persist;

  const savedLabel = (() => {
    if (saving) return 'Saving…';
    if (!savedAt) return editing ? 'Autosave on' : '';
    const diff = Math.max(0, Math.floor((Date.now() - savedAt.getTime()) / 1000));
    if (diff < 5) return 'Saved';
    if (diff < 60) return `Saved ${diff}s ago`;
    return `Saved ${Math.floor(diff / 60)}m ago`;
  })();

  // Canvas: persist payload changes (debounced inside NoteCanvas)
  const handleCanvasChange = useCallback(
    (snap: any) => {
      if (!item) return;
      setCanvasPayload(snap);
      savePayload(item, snap);
      scheduleThumbnail();
    },
    [item, savePayload, scheduleThumbnail]
  );

  const toggleEdit = () => {
    const next = !editing;
    setEditing(next);
    setFocusEditorOnOpen(next);
    // Preserve playlist context (pl, i) when flipping edit mode.
    const newParams = new URLSearchParams(params);
    if (next) newParams.set('edit', '1');
    else newParams.delete('edit');
    setParams(newParams, { replace: true });
  };

  const beginEditingFromPageDoubleClick = (event: MouseEvent<HTMLElement>) => {
    if (editing || !item) return;
    const k = item.kind as string;
    if (k !== 'note' && k !== 'lesson' && k !== 'canvas') return;
    const target = event.target as HTMLElement | null;
    if (target?.closest('button, a, input, textarea, select, [role="button"]')) return;
    setEditing(true);
    setFocusEditorOnOpen(true);
    const newParams = new URLSearchParams(params);
    newParams.set('edit', '1');
    setParams(newParams, { replace: true });
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="flex items-center justify-center py-32 text-muted-foreground gap-2">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading…
        </div>
      </div>
    );
  }

  if (!item) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="max-w-md mx-auto py-32 text-center space-y-3">
          <h2 className="text-lg font-medium">Content not found</h2>
          <p className="text-sm text-muted-foreground">
            This may have been deleted or its URL changed.
          </p>
          <Button onClick={() => navigate('/')} variant="outline">
            <ArrowLeft className="w-4 h-4 mr-2" /> Back home
          </Button>
        </div>
      </div>
    );
  }

  const isWritable = item.kind === 'note' || (item.kind as string) === 'lesson';
  const isCanvas = item.kind === 'canvas';
  const isLink = item.kind === 'link';
  const isUpload = item.kind === 'upload';
  const showProfessionalToggle = isWritable;
  const isPdf = isUpload && /\.pdf$/i.test(item.name);
  const handleDownload = async () => {
    const res = await getDownloadUrl(item.id);
    if (res?.url) window.open(res.url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      <div className="flex">
        {/* Tag-folder sidebar */}
        <ContentSidebar
          open={sidebarOpen}
          onOpenChange={setSidebarOpen}
          activeSlug={slug}
        />

        <div className="flex-1 min-w-0">
          {/* Sticky toolbar */}
          <div className="sticky top-0 z-20 bg-background/80 backdrop-blur border-b border-border/50">
            <div className="max-w-4xl mx-auto px-4 py-2 flex items-center gap-2 flex-wrap">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => sidebarStore.toggle()}
                className="h-8 w-8 p-0"
                title="Toggle sidebar"
              >
                <PanelLeft className="w-4 h-4" />
              </Button>

              <Button
                variant="ghost"
                size="sm"
                onClick={() => navigate(-1)}
                className="gap-1.5"
              >
                <ArrowLeft className="w-4 h-4" />
                <span className="hidden sm:inline">Back</span>
              </Button>

              <button
                type="button"
                onClick={editing && slugOutOfSync ? openSlugDialog : undefined}
                disabled={!editing || !slugOutOfSync || slugBusy}
                title={
                  !editing
                    ? `/c/${item.slug}`
                    : slugOutOfSync
                    ? 'URL is out of sync with title — click to update'
                    : 'URL matches the title'
                }
                className={cn(
                  'group items-center gap-1 text-xs hidden md:inline-flex truncate max-w-[28ch] px-1.5 py-0.5 rounded transition',
                  editing && slugOutOfSync
                    ? 'text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 cursor-pointer'
                    : 'text-muted-foreground cursor-default'
                )}
              >
                <span className="truncate">/c/{item.slug}</span>
                {editing && slugOutOfSync && (
                  <Link2 className="w-3 h-3 shrink-0" />
                )}
              </button>


              <span
                className={cn(
                  'hidden sm:inline-flex items-center text-[10px] uppercase tracking-wider px-1.5 py-0.5 rounded border',
                  isWritable && 'border-primary/40 text-primary',
                  isCanvas && 'border-accent/40 text-accent',
                  isLink && 'border-border text-muted-foreground'
                )}
              >
                {isWritable ? 'Write' : isCanvas ? 'Draw' : isLink ? 'Link' : 'File'}
              </span>

              <div className="ml-auto flex items-center gap-1.5 flex-wrap">
                <button
                  onClick={() =>
                    setStatus(status === 'published' ? 'draft' : 'published')
                  }
                  className={cn(
                    'flex items-center gap-1 text-xs px-2 py-1 rounded-md border transition',
                    status === 'published'
                      ? 'border-primary/40 bg-primary/10 text-primary'
                      : 'border-border text-muted-foreground hover:text-foreground'
                  )}
                  title="Drafts are hidden from subject subscribers"
                >
                  {status === 'published' ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <Circle className="w-3.5 h-3.5" />
                  )}
                  {status === 'published' ? 'Published' : 'Draft'}
                </button>

                {showProfessionalToggle && (
                  <div className="flex items-center gap-1.5 text-xs px-2 py-1 rounded-md border border-border">
                    <span
                      className={cn(
                        'text-muted-foreground',
                        blogMode && 'text-foreground'
                      )}
                    >
                      Pro
                    </span>
                    <Switch checked={blogMode} onCheckedChange={setBlogMode} />
                    <span
                      className={cn(
                        'text-muted-foreground',
                        !blogMode && 'text-foreground'
                      )}
                    >
                      Plain
                    </span>
                  </div>
                )}

                <Button
                  size="sm"
                  variant="ghost"
                  onClick={toggleEdit}
                  className="gap-1.5"
                >
                  {editing ? (
                    <>
                      <Eye className="w-3.5 h-3.5" /> View
                    </>
                  ) : (
                    <>
                      <Pencil className="w-3.5 h-3.5" /> Edit
                    </>
                  )}
                </Button>

                {editing && (
                  <span
                    className="inline-flex items-center gap-1.5 text-xs text-muted-foreground px-2 py-1 rounded-md border border-border/60"
                    aria-live="polite"
                    title="Changes are saved automatically"
                  >
                    {saving ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                    )}
                    {savedLabel}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Canvas (Draw) — full-bleed presentation view */}
          {isCanvas ? (
            <div ref={snapshotTargetRef} className="relative h-[calc(100vh-105px)] w-full">
              <NoteCanvas
                key={`${item.id}-${editing ? 'edit' : 'view'}`}
                value={canvasPayload ?? { version: 1, items: [] }}
                onChange={editing ? handleCanvasChange : () => {}}
              />
              {!editing && (
                <div className="pointer-events-none absolute inset-0">
                  {/* Block all pointer interaction in view mode for a clean
                      Presentation View while keeping the canvas visible.
                      Double-click anywhere to start editing. */}
                  <div
                    className="pointer-events-auto absolute inset-0 bg-transparent cursor-pointer"
                    onDoubleClick={beginEditingFromPageDoubleClick}
                    title="Double-click to edit"
                  />
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Hero banner */}
              {heroUrl && (
                <div className="w-full">
                  <div className="max-w-5xl mx-auto px-4 pt-6">
                    <div className="aspect-[21/9] w-full overflow-hidden rounded-2xl shadow-lg border border-border/40 bg-muted">
                      <img
                        src={heroUrl}
                        alt={title}
                        className="w-full h-full object-cover"
                        loading="lazy"
                      />
                    </div>
                  </div>
                </div>
              )}

              <main
                className="max-w-4xl mx-auto px-4 py-8 sm:py-10"
                onDoubleClick={beginEditingFromPageDoubleClick}
              >
                {/* Title */}
                {editing ? (
                  <Input
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Untitled"
                    className={cn(
                      'border-0 bg-transparent px-0 focus-visible:ring-0 mb-2',
                      blogMode && isWritable
                        ? 'font-sans text-3xl sm:text-4xl font-bold tracking-tight h-auto'
                        : 'text-2xl font-semibold h-auto'
                    )}
                  />
                ) : (
                    <h1
                    className={cn(
                        'mb-2 cursor-text',
                      blogMode && isWritable
                        ? 'font-sans text-3xl sm:text-4xl font-bold tracking-tight'
                        : 'text-2xl font-semibold'
                    )}
                  >
                    {title || 'Untitled'}
                  </h1>
                )}

                {/* Tags — clickable, open the /t/:tag dashboard */}
                <div className="flex flex-wrap gap-1.5 mb-6">
                  {!editing &&
                    tags.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() =>
                          navigate(`/tag/${encodeURIComponent(t.toLowerCase())}`)
                        }
                        title={`Open #${t} collection`}
                      >
                        <Badge
                          variant="secondary"
                          className="text-xs font-normal hover:bg-secondary/80 transition cursor-pointer"
                        >
                          {t}
                        </Badge>
                      </button>
                    ))}
                </div>

                {/* Link card */}
                {isLink && (
                  <div className="mb-8 p-4 rounded-xl border border-border bg-card/40 space-y-2">
                    <Label className="text-xs uppercase tracking-wider text-muted-foreground">
                      External link
                    </Label>
                    {editing ? (
                      <Input
                        type="url"
                        value={linkUrl}
                        onChange={(e) => setLinkUrl(e.target.value)}
                        placeholder="https://…"
                      />
                    ) : linkUrl ? (
                      <a
                        href={linkUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 text-primary hover:underline break-all"
                      >
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        {linkUrl}
                      </a>
                    ) : (
                      <p className="text-sm text-muted-foreground">No URL set yet</p>
                    )}
                  </div>
                )}

                {/* Edit-mode metadata panel */}
                {editing && (
                  <div className="space-y-4 mb-8 p-4 rounded-xl border border-border/60 bg-card/30">
                    <div className="space-y-1.5">
                      <Label
                        htmlFor="hero"
                        className="flex items-center gap-1.5 text-xs"
                      >
                        <ImageIcon className="w-3.5 h-3.5" /> Hero image URL
                      </Label>
                      <Input
                        id="hero"
                        type="url"
                        value={heroUrl}
                        onChange={(e) => setHeroUrl(e.target.value)}
                        placeholder="https://…"
                      />
                    </div>

                    <Collapsible open={promptOpen} onOpenChange={setPromptOpen}>
                      <CollapsibleTrigger asChild>
                        <button
                          type="button"
                          className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          AI prompt archive
                          <ChevronDown
                            className={cn(
                              'w-3 h-3 transition-transform',
                              promptOpen && 'rotate-180'
                            )}
                          />
                        </button>
                      </CollapsibleTrigger>
                      <CollapsibleContent className="pt-2">
                        <Textarea
                          rows={3}
                          value={heroPrompt}
                          onChange={(e) => setHeroPrompt(e.target.value)}
                          placeholder="Save the prompt you used to generate the hero image so you can replicate the style later."
                        />
                      </CollapsibleContent>
                    </Collapsible>

                    <div className="space-y-1.5">
                      <Label className="text-xs">Tags</Label>
                      <TagMultiSelect value={tags} onChange={setTags} />
                    </div>
                  </div>
                )}

                {/* Uploaded asset preview — image / video / audio / PDF / document */}
                {isUpload && (
                  <div className="mb-8">
                    {assetLoading && !assetUrl ? (
                      <div className="flex items-center justify-center py-16 text-muted-foreground gap-2">
                        <Loader2 className="w-4 h-4 animate-spin" /> Loading asset…
                      </div>
                    ) : item.type === 'image' && assetUrl ? (
                      <figure className="space-y-4">
                        <div className="rounded-2xl overflow-hidden border border-border/40 bg-gradient-to-br from-muted/30 to-muted shadow-2xl ring-1 ring-black/5">
                          <img
                            src={assetUrl}
                            alt={item.name}
                            className="w-full max-h-[85vh] object-contain bg-background/40"
                            loading="lazy"
                          />
                        </div>
                        <figcaption
                          className="text-center text-sm text-muted-foreground italic"
                          style={{
                            fontFamily:
                              "'Merriweather', Georgia, 'Times New Roman', serif",
                          }}
                        >
                          {item.name}
                        </figcaption>
                      </figure>
                    ) : item.type === 'video' && assetUrl ? (
                      <video
                        src={assetUrl}
                        controls
                        className="w-full max-h-[80vh] rounded-2xl shadow-lg bg-black"
                      />
                    ) : item.type === 'audio' && assetUrl ? (
                      <AudioPlayer src={assetUrl} title={item.name} />
                    ) : isPdf && assetUrl ? (
                      <div className="rounded-2xl overflow-hidden border border-border/40 shadow-2xl bg-white ring-1 ring-black/5">
                        <iframe
                          src={`${assetUrl}#view=FitH&toolbar=1`}
                          title={item.name}
                          className="w-full bg-white"
                          style={{ height: 'calc(100vh - 180px)', minHeight: '600px' }}
                        />
                      </div>
                    ) : (
                      <div className="p-8 rounded-2xl border border-border/40 bg-card/40 flex flex-col items-center gap-4 text-center">
                        <FileText className="w-16 h-16 text-primary" />
                        <div>
                          <p className="font-medium">{item.name}</p>
                          <p className="text-xs text-muted-foreground">
                            Tap download to open this one in full.
                          </p>
                        </div>
                        <Button onClick={handleDownload} className="gap-2">
                          <Download className="w-4 h-4" /> Download
                        </Button>
                      </div>
                    )}

                    {assetUrl && item.type !== 'image' && item.type !== 'audio' && (
                      <div className="flex justify-end mt-3">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={handleDownload}
                          className="gap-2"
                        >
                          <Download className="w-4 h-4" /> Download
                        </Button>
                      </div>
                    )}
                  </div>
                )}

                {/* Body — Tiptap for write kinds */}
                {isWritable && (
                  <article
                    ref={snapshotTargetRef as any}
                    className={cn(
                      'asset-body',
                      !editing && 'cursor-text',
                      blogMode ? 'asset-body--blog' : 'asset-body--bland'
                    )}
                  >
                    {editing ? (
                      <AssetEditor value={body} onChange={setBody} autoFocus={focusEditorOnOpen} />
                    ) : body && body.trim() ? (
                      <div
                        className="asset-rendered"
                        dangerouslySetInnerHTML={{ __html: sanitizeHtml(body) }}
                      />
                    ) : (
                      <p className="text-muted-foreground italic">
                        No content yet. Click <strong>Edit</strong> to start writing.
                      </p>
                    )}
                  </article>
                )}

                {/* AI prompt archive (read-only view) */}
                {!editing && heroPrompt && (
                  <Collapsible
                    open={promptOpen}
                    onOpenChange={setPromptOpen}
                    className="mt-12"
                  >
                    <CollapsibleTrigger asChild>
                      <button className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition">
                        <Sparkles className="w-3.5 h-3.5" />
                        Show AI prompt used for hero image
                        <ChevronDown
                          className={cn(
                            'w-3 h-3 transition-transform',
                            promptOpen && 'rotate-180'
                          )}
                        />
                      </button>
                    </CollapsibleTrigger>
                    <CollapsibleContent className="pt-2">
                      <pre className="text-xs whitespace-pre-wrap rounded-lg bg-muted/40 border border-border/50 p-3 font-mono">
                        {heroPrompt}
                      </pre>
                    </CollapsibleContent>
                  </Collapsible>
                )}
              </main>
            </>
          )}
        </div>
      </div>

      {/* Persistent navigator — Channel or Tag context */}
      {item && topicId ? (
        <TopicNavBar
          topicId={topicId}
          topicSlug={tParam}
          currentId={item.id}
          initialIndex={
            params.get('i') !== null && !Number.isNaN(Number(params.get('i')))
              ? Number(params.get('i'))
              : undefined
          }
        />
      ) : item && params.get('tg') ? (
        <TagNavBar tag={params.get('tg')!.toLowerCase()} currentId={item.id} />
      ) : null}

      <AlertDialog open={slugDialogOpen} onOpenChange={setSlugDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Update URL to match title?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm">
                <p>
                  Any existing links, bookmarks, or shares pointing to the old
                  URL will stop working. The title itself won't change.
                </p>
                <div className="rounded-md border border-border bg-muted/40 p-2 font-mono text-xs space-y-1">
                  <div className="text-muted-foreground line-through">
                    /c/{item?.slug}
                  </div>
                  <div className="text-foreground">/c/{proposedSlug}</div>
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={slugBusy}>Keep current URL</AlertDialogCancel>
            <AlertDialogAction onClick={confirmSlugChange} disabled={slugBusy}>
              {slugBusy ? 'Updating…' : 'Update URL'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>

  );
};

export default ContentPage;
