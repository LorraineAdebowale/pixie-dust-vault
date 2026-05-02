import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Navbar } from '@/components/Navbar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { FileCard, FileItem } from '@/components/FileCard';
import { Slideshow } from '@/components/Slideshow';
import { NotePreviewDialog } from '@/components/notes/NotePreviewDialog';
import { AssetPreviewDialog } from '@/components/AssetPreviewDialog';
import { AddFilesToPlaylistDialog } from '@/components/AddFilesToPlaylistDialog';
import { useFiles } from '@/hooks/useFiles';
import { usePlaylists } from '@/hooks/usePlaylists';
import { ArrowLeft, Play, Pencil, Trash2, Heart, Library, Plus, Loader2 } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

const PlaylistView = () => {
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
  const { playlists, renamePlaylist, deletePlaylist, removeFromPlaylist, addToPlaylist } = usePlaylists();

  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [membersLoading, setMembersLoading] = useState(true);
  const [titleDraft, setTitleDraft] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [slideshowOpen, setSlideshowOpen] = useState(false);
  const [slideshowStart, setSlideshowStart] = useState(0);
  const [notePreviewId, setNotePreviewId] = useState<string | null>(null);
  const [previewFile, setPreviewFile] = useState<FileItem | null>(null);
  const [addFilesOpen, setAddFilesOpen] = useState(false);

  const isSmart = id?.startsWith('smart-');
  const playlist = playlists.find((p) => p.id === id);

  // Title + items per playlist type
  const title = isSmart
    ? id === 'smart-favorites'
      ? 'Favorites'
      : 'All files'
    : playlist?.title ?? 'Playlist';

  const items: FileItem[] = useMemo(() => {
    if (id === 'smart-favorites') return files.filter((f) => f.favorite);
    if (id === 'smart-all') return files;
    if (!memberIds.length) return [];
    const map = new Map(files.map((f) => [f.id, f]));
    return memberIds.map((fid) => map.get(fid)).filter(Boolean) as FileItem[];
  }, [id, files, memberIds]);

  // Load manual playlist members
  useEffect(() => {
    if (isSmart) {
      setMembersLoading(false);
      return;
    }
    if (!id) return;
    let cancelled = false;
    setMembersLoading(true);
    (async () => {
      const { data } = await supabase
        .from('playlist_items')
        .select('file_id, position, created_at')
        .eq('playlist_id', id)
        .order('position', { ascending: true })
        .order('created_at', { ascending: true });
      if (!cancelled) {
        setMemberIds((data || []).map((r) => r.file_id));
        setMembersLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, isSmart]);

  const isLoading = filesLoading || membersLoading;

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

  const handleTitleBlur = async () => {
    if (titleDraft === null) return;
    const trimmed = titleDraft.trim();
    if (!trimmed) {
      setTitleDraft(null);
      setEditing(false);
      return;
    }
    if (playlist && trimmed !== playlist.title) {
      await renamePlaylist(playlist.id, trimmed);
    }
    setTitleDraft(null);
    setEditing(false);
  };

  const handleDeletePlaylist = async () => {
    if (!playlist) return;
    if (!confirm(`Delete playlist "${playlist.title}"? Files inside it stay safe.`)) return;
    await deletePlaylist(playlist.id);
    navigate('/');
  };

  const handleRemoveFromPlaylist = async (file: FileItem) => {
    if (!playlist) return;
    await removeFromPlaylist(playlist.id, file.id);
    setMemberIds((prev) => prev.filter((x) => x !== file.id));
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

          {/* Header */}
          <header className="flex flex-col sm:flex-row sm:items-end gap-4 sm:gap-6">
            <div className="w-24 h-24 sm:w-32 sm:h-32 rounded-2xl bg-card/60 border border-border/60 flex items-center justify-center shrink-0">
              {id === 'smart-favorites' ? (
                <Heart className="w-10 h-10 text-accent" />
              ) : (
                <Library className="w-10 h-10 text-primary" />
              )}
            </div>
            <div className="flex-1 min-w-0 space-y-2">
              <p className="text-xs uppercase tracking-wider text-muted-foreground">
                {isSmart ? 'Smart playlist' : 'Playlist'}
              </p>
              {editing && playlist ? (
                <Input
                  autoFocus
                  value={titleDraft ?? title}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  onBlur={handleTitleBlur}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                    if (e.key === 'Escape') {
                      setTitleDraft(null);
                      setEditing(false);
                    }
                  }}
                  className="text-2xl sm:text-4xl font-semibold h-auto py-1"
                />
              ) : (
                <h1
                  className="text-2xl sm:text-4xl font-semibold tracking-tight break-words"
                  onClick={() => !isSmart && playlist && setEditing(true)}
                >
                  {title}
                </h1>
              )}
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
                {!isSmart && playlist && (
                  <>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setAddFilesOpen(true)}
                      className="gap-1"
                    >
                      <Plus className="w-4 h-4" /> Add files
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setEditing(true)}
                      className="gap-1"
                    >
                      <Pencil className="w-4 h-4" /> Rename
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={handleDeletePlaylist}
                      className="gap-1 text-destructive hover:text-destructive"
                    >
                      <Trash2 className="w-4 h-4" /> Delete
                    </Button>
                  </>
                )}
              </div>
            </div>
          </header>

          {/* Items */}
          {items.length === 0 ? (
            <div className="text-center py-16 space-y-4">
              <p className="text-muted-foreground">
                {isSmart
                  ? 'Nothing here yet.'
                  : 'This playlist is empty.'}
              </p>
              {!isSmart && playlist && (
                <Button onClick={() => setAddFilesOpen(true)} className="gap-2">
                  <Plus className="w-4 h-4" /> Add files
                </Button>
              )}
            </div>
          ) : (
            <div className="grid gap-4 grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
              {items.map((file, index) => (
                <FileCard
                  key={file.id}
                  file={file}
                  onToggleFavorite={(f) => toggleFavorite(f.id, f.favorite)}
                  onDownload={handleDownload}
                  onShare={handleShare}
                  onDelete={(f) => deleteFile(f.id)}
                  onRename={(f, name) => renameFile(f.id, name)}
                  onUpdateTags={(f, tags) => updateTags(f.id, tags)}
                  onPreview={(f) => {
                    // Universal navigation: every asset opens at /c/:slug,
                    // carrying playlist context so the floating Prev/Next bar
                    // stays active.
                    const target = f.slug || f.id;
                    const ctx = id ? `?pl=${encodeURIComponent(id)}&i=${index}` : '';
                    navigate(`/c/${target}${ctx}`);
                  }}
                />
              ))}
            </div>
          )}

          {/* Remove from playlist (only for manual) */}
          {!isSmart && playlist && items.length > 0 && (
            <p className="text-xs text-muted-foreground text-center">
              Tip: open a file's menu to remove it from this playlist.
            </p>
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

      <NotePreviewDialog
        noteId={notePreviewId}
        open={!!notePreviewId}
        onOpenChange={(o) => !o && setNotePreviewId(null)}
      />

      {playlist && !isSmart && (
        <AddFilesToPlaylistDialog
          open={addFilesOpen}
          onOpenChange={setAddFilesOpen}
          files={files}
          existingIds={memberIds}
          onAdd={async (ids) => {
            for (const fid of ids) {
              await addToPlaylist(playlist.id, fid);
            }
            setMemberIds((prev) => Array.from(new Set([...prev, ...ids])));
          }}
        />
      )}
    </div>
  );
};

export default PlaylistView;
