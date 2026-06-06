import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Navbar } from '@/components/Navbar';
import { Button } from '@/components/ui/button';
import { FileCard, FileItem } from '@/components/FileCard';
import { Slideshow } from '@/components/Slideshow';
import { AssetPreviewDialog } from '@/components/AssetPreviewDialog';
import { useFiles } from '@/hooks/useFiles';
import { ArrowLeft, Play, Heart, Library, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

/**
 * SmartView — the lightweight, channel-free page that powers the two
 * built-in smart collections: "All files" and "Favourites". It's reached
 * via the legacy `/playlist/smart-*` route so existing bookmarks keep
 * working. Real channels live at `/t/:slug` and use ChannelHub instead.
 */
const SmartView = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const {
    files,
    loading: filesLoading,
    toggleFavorite,
    deleteFile,
    renameFile,
    updateTags,
    getDownloadUrl,
    getShareUrl,
    getPreviewUrl,
  } = useFiles();

  const [slideshowOpen, setSlideshowOpen] = useState(false);
  const [slideshowStart, setSlideshowStart] = useState(0);
  const [previewFile, setPreviewFile] = useState<FileItem | null>(null);

  const isFavorites = id === 'smart-favorites';
  const title = isFavorites ? 'Favourites' : 'All files';

  const items: FileItem[] = useMemo(() => {
    if (isFavorites) return files.filter((f) => f.favorite);
    return files;
  }, [files, isFavorites]);

  const handleDownload = async (file: FileItem) => {
    const res = await getDownloadUrl(file.id);
    if (!res) return;
    const a = document.createElement('a');
    a.href = res.url;
    a.download = res.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleShare = async (file: FileItem) => {
    const url = await getShareUrl(file.id);
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Share link copied');
    } catch {
      toast.error('Could not copy link');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-calm">
      <Navbar />
      <main className="px-4 sm:px-6 py-8">
        <div className="max-w-5xl mx-auto space-y-8">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate('/')}
            className="gap-2 -ml-2"
          >
            <ArrowLeft className="w-4 h-4" /> Back
          </Button>

          <header className="flex flex-col sm:flex-row sm:items-end gap-4 sm:gap-6">
            <div className="w-24 h-24 sm:w-32 sm:h-32 rounded-2xl bg-card/60 border border-border/60 flex items-center justify-center shrink-0">
              {isFavorites ? (
                <Heart className="w-10 h-10 text-accent" />
              ) : (
                <Library className="w-10 h-10 text-primary" />
              )}
            </div>
            <div className="flex-1 min-w-0 space-y-2">
              <p className="text-xs uppercase tracking-wider text-muted-foreground">
                Smart view
              </p>
              <h1 className="text-2xl sm:text-4xl font-semibold tracking-tight break-words">
                {title}
              </h1>
              <p className="text-sm text-muted-foreground">
                {items.length} {items.length === 1 ? 'item' : 'items'}
              </p>
              <div className="flex items-center gap-2 pt-2">
                <Button
                  size="sm"
                  onClick={() => {
                    if (!items.length) return toast.error('Nothing to play');
                    setSlideshowStart(0);
                    setSlideshowOpen(true);
                  }}
                  className="rounded-full gap-2"
                >
                  <Play className="w-4 h-4" /> Play
                </Button>
              </div>
            </div>
          </header>

          {filesLoading ? (
            <div className="flex items-center justify-center py-20 text-muted-foreground gap-2">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading…
            </div>
          ) : items.length === 0 ? (
            <div className="text-center py-16 space-y-4">
              <p className="text-muted-foreground">Nothing here yet.</p>
            </div>
          ) : (
            <div className="grid gap-4 grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {items.map((file) => (
                <FileCard
                  key={file.id}
                  file={file}
                  onToggleFavorite={(f) => toggleFavorite(f.id, f.favorite)}
                  onDownload={handleDownload}
                  onShare={handleShare}
                  onDelete={(f) => deleteFile(f.id)}
                  onRename={(f, name) => renameFile(f.id, name)}
                  onUpdateTags={(f, tags) => updateTags(f.id, tags)}
                  onPreview={(f) => setPreviewFile(f)}
                />
              ))}
            </div>
          )}
        </div>
      </main>

      <Slideshow
        files={items}
        startIndex={slideshowStart}
        open={slideshowOpen}
        onClose={() => setSlideshowOpen(false)}
        getPreviewUrl={getPreviewUrl}
      />

      <AssetPreviewDialog
        file={previewFile}
        open={!!previewFile}
        onOpenChange={(o) => !o && setPreviewFile(null)}
      />
    </div>
  );
};

export default SmartView;
