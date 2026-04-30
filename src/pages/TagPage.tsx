import { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { Navbar } from '@/components/Navbar';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { FileCard, FileItem } from '@/components/FileCard';
import { useFiles } from '@/hooks/useFiles';
import { supabase } from '@/integrations/supabase/client';
import {
  ArrowLeft,
  Tag as TagIcon,
  LayoutGrid,
  Rows,
  Loader2,
  Pencil,
  Check,
  ExternalLink,
  Pencil as PencilIcon,
  Palette,
  Paperclip,
  Link2,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const slugifyTag = (s: string) =>
  decodeURIComponent(s).trim().toLowerCase().replace(/\s+/g, ' ');

const KIND_ICON: Record<string, any> = {
  note: PencilIcon,
  lesson: PencilIcon,
  canvas: Palette,
  upload: Paperclip,
  link: Link2,
};

/**
 * Tag Dashboard — /t/:tag
 *
 * Lists every Universal Asset that carries the requested tag and lets the
 * owner edit a short description that lives on the `tags` row. Clicking any
 * asset routes to /c/:slug?tg=<tag> so the floating navigator can keep tag
 * context active across hops.
 */
const TagPage = () => {
  const { tag: rawTag } = useParams<{ tag: string }>();
  const navigate = useNavigate();
  const tag = useMemo(() => (rawTag ? slugifyTag(rawTag) : ''), [rawTag]);
  const {
    files,
    loading: filesLoading,
    toggleFavorite,
    deleteFile,
    renameFile,
    updateTags,
    getDownloadUrl,
    getShareUrl,
  } = useFiles();

  const [meId, setMeId] = useState<string | null>(null);
  const [tagRow, setTagRow] = useState<{
    id: string;
    name: string;
    color: string | null;
    description: string | null;
  } | null>(null);
  const [tagLoading, setTagLoading] = useState(true);
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [editingDesc, setEditingDesc] = useState(false);
  const [description, setDescription] = useState('');
  const [savingDesc, setSavingDesc] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Resolve current user
  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setMeId(data.user?.id ?? null));
  }, []);

  // Fetch the tag row (owned by current user) to read/write the description.
  useEffect(() => {
    if (!tag || !meId) return;
    let cancelled = false;
    setTagLoading(true);
    (async () => {
      const { data } = await supabase
        .from('tags')
        .select('id, name, color, description')
        .eq('user_id', meId)
        .eq('name', tag)
        .maybeSingle();
      if (cancelled) return;
      setTagRow(data ?? null);
      setDescription(data?.description ?? '');
      setTagLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [tag, meId]);

  // Filter assets carrying this tag. RLS already restricts visibility.
  const matching = useMemo<FileItem[]>(() => {
    if (!tag) return [];
    return files.filter((f) => (f.tags ?? []).map((t) => t.toLowerCase()).includes(tag));
  }, [files, tag]);

  const allTagNames = useMemo(() => {
    const s = new Set<string>();
    files.forEach((f) => f.tags?.forEach((t) => s.add(t)));
    return Array.from(s).sort();
  }, [files]);

  // Aggregate breakdown per kind for the header
  const breakdown = useMemo(() => {
    const counts: Record<string, number> = {};
    matching.forEach((f) => {
      const k = f.type === 'note' ? 'note' : f.type === 'canvas' ? 'canvas' : f.type === 'bookmark' ? 'link' : 'upload';
      counts[k] = (counts[k] ?? 0) + 1;
    });
    return counts;
  }, [matching]);

  // ---- Description autosave -----------------------------------------
  const persistDescription = useCallback(
    async (value: string) => {
      if (!meId || !tag) return;
      setSavingDesc(true);
      try {
        if (tagRow) {
          await supabase
            .from('tags')
            .update({ description: value || null })
            .eq('id', tagRow.id);
          setTagRow({ ...tagRow, description: value || null });
        } else {
          // Tag exists implicitly via files.tags but no row in `tags`.
          // Create one for this user so we can attach a description.
          const { data, error } = await supabase
            .from('tags')
            .insert({ user_id: meId, name: tag, description: value || null })
            .select()
            .single();
          if (error) throw error;
          setTagRow(data);
        }
      } catch (e) {
        toast.error('Could not save description');
      } finally {
        setSavingDesc(false);
      }
    },
    [meId, tag, tagRow]
  );

  // Debounced save while typing
  useEffect(() => {
    if (!editingDesc) return;
    if ((tagRow?.description ?? '') === description) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => persistDescription(description), 700);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
  }, [description, editingDesc, persistDescription, tagRow?.description]);

  const handleAssetOpen = (f: FileItem) => {
    const slugOrId = f.slug || f.id;
    navigate(`/c/${slugOrId}?tg=${encodeURIComponent(tag)}`);
  };

  const handleDownload = async (f: FileItem) => {
    const res = await getDownloadUrl(f.id);
    if (res?.url) {
      const a = document.createElement('a');
      a.href = res.url;
      a.download = res.name;
      a.click();
    }
  };

  const handleShare = async (f: FileItem) => {
    const url = `${window.location.origin}/c/${f.slug || f.id}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Link copied to clipboard');
    } catch {
      const signed = await getShareUrl(f.id);
      if (signed) {
        await navigator.clipboard.writeText(signed);
        toast.success('Share link copied');
      }
    }
  };

  // SEO — single H1 + document title
  useEffect(() => {
    if (!tag) return;
    document.title = `#${tag} — ${matching.length} item${matching.length === 1 ? '' : 's'}`;
  }, [tag, matching.length]);

  if (!tag) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="max-w-md mx-auto py-32 text-center">
          <p className="text-sm text-muted-foreground">Invalid tag.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      <main className="max-w-6xl mx-auto px-4 py-8 sm:py-10">
        {/* Toolbar */}
        <div className="flex items-center gap-2 mb-6">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate(-1)}
            className="gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" /> Back
          </Button>
          <div className="text-xs text-muted-foreground">/t/{tag}</div>

          <div className="ml-auto flex items-center gap-1.5">
            <Button
              variant={view === 'grid' ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setView('grid')}
              className="gap-1.5"
            >
              <LayoutGrid className="w-4 h-4" /> <span className="hidden sm:inline">Grid</span>
            </Button>
            <Button
              variant={view === 'list' ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setView('list')}
              className="gap-1.5"
            >
              <Rows className="w-4 h-4" /> <span className="hidden sm:inline">List</span>
            </Button>
          </div>
        </div>

        {/* Header */}
        <header className="mb-8 pb-6 border-b border-border/50">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center shrink-0">
              <TagIcon className="w-6 h-6 text-primary" />
            </div>
            <div className="min-w-0">
              <p className="text-xs uppercase tracking-wider text-muted-foreground">
                Tag collection
              </p>
              <h1
                className="font-sans text-3xl sm:text-4xl font-bold tracking-tight truncate"
                style={{ fontFamily: "'Merriweather', Georgia, serif" }}
              >
                #{tag}
              </h1>
            </div>
          </div>

          {/* Breakdown badges */}
          <div className="flex flex-wrap items-center gap-2 mb-4 text-xs text-muted-foreground">
            <span className="font-medium text-foreground tabular-nums">
              {matching.length} {matching.length === 1 ? 'item' : 'items'}
            </span>
            {Object.entries(breakdown).map(([kind, n]) => {
              const Icon = KIND_ICON[kind] ?? Paperclip;
              return (
                <span
                  key={kind}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-secondary/50 border border-border/40"
                >
                  <Icon className="w-3 h-3" />
                  {n} {kind}
                </span>
              );
            })}
          </div>

          {/* Description */}
          <div className="space-y-2">
            {editingDesc ? (
              <div className="space-y-2">
                <Textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Describe what this collection is about…"
                  rows={3}
                  className="resize-none"
                />
                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setEditingDesc(false);
                      // flush
                      if (saveTimer.current) clearTimeout(saveTimer.current);
                      if ((tagRow?.description ?? '') !== description) {
                        persistDescription(description);
                      }
                    }}
                    className="gap-1.5"
                  >
                    <Check className="w-3.5 h-3.5" /> Done
                  </Button>
                  <span className="text-xs text-muted-foreground inline-flex items-center gap-1.5">
                    {savingDesc ? (
                      <>
                        <Loader2 className="w-3 h-3 animate-spin" /> Saving…
                      </>
                    ) : (
                      'Autosaved'
                    )}
                  </span>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setEditingDesc(true)}
                className="group block w-full text-left"
                title="Click to edit description"
              >
                {tagRow?.description ? (
                  <p className="text-base text-muted-foreground leading-relaxed group-hover:text-foreground transition">
                    {tagRow.description}
                    <Pencil className="w-3 h-3 ml-1.5 inline opacity-0 group-hover:opacity-60 transition" />
                  </p>
                ) : !tagLoading ? (
                  <p className="text-sm italic text-muted-foreground/70 inline-flex items-center gap-1.5 group-hover:text-foreground transition">
                    <Pencil className="w-3 h-3" /> Add a description for this collection
                  </p>
                ) : null}
              </button>
            )}
          </div>
        </header>

        {/* Empty / loading */}
        {filesLoading ? (
          <div className="flex items-center justify-center py-24 gap-2 text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading…
          </div>
        ) : matching.length === 0 ? (
          <div className="text-center py-20 space-y-3">
            <p className="text-muted-foreground">
              No assets are tagged <code className="px-1.5 py-0.5 rounded bg-muted text-xs">#{tag}</code> yet.
            </p>
            <Button variant="outline" onClick={() => navigate('/')} className="gap-1.5">
              <ExternalLink className="w-3.5 h-3.5" /> Browse library
            </Button>
          </div>
        ) : view === 'grid' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {matching.map((f) => (
              <FileCard
                key={f.id}
                file={f}
                allTags={allTagNames}
                onPreview={handleAssetOpen}
                onToggleFavorite={(file) => toggleFavorite(file.id, file.favorite)}
                onDownload={handleDownload}
                onShare={handleShare}
                onRename={(file, newName) => renameFile(file.id, newName)}
                onUpdateTags={(file, tags) => updateTags(file.id, tags)}
                onDelete={(file) => deleteFile(file.id)}
              />
            ))}
          </div>
        ) : (
          <div className="border border-border/50 rounded-xl overflow-hidden">
            {matching.map((f, i) => {
              const kind = f.type === 'note' ? 'note' : f.type === 'canvas' ? 'canvas' : f.type === 'bookmark' ? 'link' : 'upload';
              const Icon = KIND_ICON[kind] ?? Paperclip;
              return (
                <button
                  key={f.id}
                  onClick={() => handleAssetOpen(f)}
                  className={cn(
                    'w-full flex items-center gap-3 px-4 py-3 hover:bg-secondary/40 transition text-left',
                    i !== matching.length - 1 && 'border-b border-border/40'
                  )}
                >
                  <Icon className="w-4 h-4 text-muted-foreground shrink-0" />
                  <span className="flex-1 truncate font-medium">{f.name || 'Untitled'}</span>
                  <div className="hidden sm:flex flex-wrap gap-1 max-w-[40%]">
                    {f.tags.slice(0, 3).map((t) => (
                      <Badge
                        key={t}
                        variant={t === tag ? 'default' : 'secondary'}
                        className="text-[10px] font-normal"
                      >
                        {t}
                      </Badge>
                    ))}
                  </div>
                  <span className="text-xs text-muted-foreground tabular-nums shrink-0">
                    {f.uploadDate}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
};

export default TagPage;
