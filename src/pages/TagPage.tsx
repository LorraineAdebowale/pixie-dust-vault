import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { FileCard, FileItem } from '@/components/FileCard';
import { Slideshow } from '@/components/Slideshow';
import { AddNewDialog } from '@/components/AddNewDialog';
import { HomeTray } from '@/components/HomeTray';
import { useFiles } from '@/hooks/useFiles';
import { useAdminMode } from '@/hooks/useAdminMode';
import { trayStore } from '@/hooks/useTrayOpen';
import {
  ArrowLeft,
  Play,
  Plus,
  PanelRight,
  Loader2,
} from 'lucide-react';
import { toast } from 'sonner';

const decode = (s: string) =>
  decodeURIComponent(s).trim().toLowerCase();

/**
 * Tag Detail View — /tag/:tag
 *
 * Craft-style minimalist layout: just the tag name, a prominent Play button,
 * a tray toggle, a "New" action, and a dense grid of file cards carrying
 * this tag. Status filter follows the Sanctuary/Admin toggle:
 *   - Sanctuary (private): drafts + published
 *   - Admin (shared)     : published only
 */
const TagPage = () => {
  const { tag: rawTag } = useParams<{ tag: string }>();
  const navigate = useNavigate();
  const tag = useMemo(() => (rawTag ? decode(rawTag) : ''), [rawTag]);
  const { adminMode } = useAdminMode();
  const {
    files,
    loading,
    toggleFavorite,
    deleteFile,
    renameFile,
    updateTags,
    getDownloadUrl,
    getPreviewUrl,
    getShareUrl,
    refetch,
  } = useFiles();

  const [slideshowOpen, setSlideshowOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);

  // Files carrying this tag, respecting the Sanctuary/Admin status filter.
  const matching = useMemo<FileItem[]>(() => {
    if (!tag) return [];
    return files.filter((f) => {
      const has = (f.tags ?? [])
        .map((t) => t.toLowerCase())
        .includes(tag);
      if (!has) return false;
      // Admin mode = shared mode → only show what's been published.
      if (adminMode) return (f.status ?? 'published') === 'published';
      // Sanctuary mode = private workspace → drafts + published both visible.
      return true;
    });
  }, [files, tag, adminMode]);

  const allTagNames = useMemo(() => {
    const s = new Set<string>();
    files.forEach((f) => f.tags?.forEach((t) => s.add(t)));
    return Array.from(s).sort();
  }, [files]);

  // SEO
  useEffect(() => {
    if (!tag) return;
    document.title = `#${tag} — ${matching.length} item${matching.length === 1 ? '' : 's'}`;
  }, [tag, matching.length]);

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
      toast.success('Link copied');
    } catch {
      const signed = await getShareUrl(f.id);
      if (signed) {
        await navigator.clipboard.writeText(signed);
        toast.success('Link copied');
      }
    }
  };

  const startPlay = () => {
    if (!matching.length) {
      toast.error(`Nothing tagged #${tag} yet`);
      return;
    }
    setSlideshowOpen(true);
  };

  if (!tag) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <p className="text-sm text-muted-foreground">Invalid tag.</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Tray sheet — toggled from anywhere via trayStore. */}
      <HomeTray />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {/* Minimal header — Craft-style: name, play, tray, new. */}
        <header className="flex items-center gap-2 sm:gap-3 mb-8">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => navigate(-1)}
            className="shrink-0 h-9 w-9"
            title="Back"
          >
            <ArrowLeft className="w-4 h-4" />
          </Button>

          <h1
            className="font-bold tracking-tight text-2xl sm:text-3xl truncate flex-1 min-w-0"
            style={{ fontFamily: "'Merriweather', Georgia, serif" }}
          >
            <span className="text-muted-foreground/50 font-normal">#</span>
            {tag}
            <span className="ml-3 text-sm font-normal text-muted-foreground tabular-nums align-middle">
              {matching.length}
            </span>
          </h1>

          <Button
            onClick={startPlay}
            disabled={!matching.length}
            className="gap-1.5 rounded-full h-9 px-4 shrink-0"
            size="sm"
          >
            <Play className="w-4 h-4 fill-current" /> Play
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setAddOpen(true)}
            className="gap-1.5 h-9 shrink-0"
            title={`New file tagged #${tag}`}
          >
            <Plus className="w-4 h-4" /> <span className="hidden sm:inline">New</span>
          </Button>

          <Button
            variant="ghost"
            size="icon"
            onClick={() => trayStore.open()}
            className="shrink-0 h-9 w-9"
            title="Open tray (T)"
          >
            <PanelRight className="w-4 h-4" />
          </Button>
        </header>

        {/* Dense grid */}
        {loading ? (
          <div className="flex items-center justify-center py-24 gap-2 text-muted-foreground">
            <Loader2 className="w-4 h-4 animate-spin" /> Loading…
          </div>
        ) : matching.length === 0 ? (
          <div className="text-center py-20 space-y-3">
            <p className="text-muted-foreground text-sm">
              Nothing tagged <code className="px-1.5 py-0.5 rounded bg-muted text-xs">#{tag}</code> yet.
            </p>
            <Button onClick={() => setAddOpen(true)} className="gap-1.5">
              <Plus className="w-4 h-4" /> Create the first one
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3">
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
        )}
      </main>

      {/* Play mode */}
      <Slideshow
        files={matching}
        startIndex={0}
        open={slideshowOpen}
        onClose={() => setSlideshowOpen(false)}
        getPreviewUrl={getPreviewUrl}
      />

      {/* Instant inherited creation — seeds this tag, status follows smart defaults */}
      <AddNewDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        initialTags={[tag]}
        onCreated={() => refetch()}
      />
    </div>
  );
};

export default TagPage;
