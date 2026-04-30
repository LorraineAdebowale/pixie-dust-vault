import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight, ListMusic } from 'lucide-react';
import { cn } from '@/lib/utils';

interface PlaylistEntry {
  id: string;
  slug: string | null;
  name: string;
}

interface Props {
  /** Active playlist id (manual or smart). */
  playlistId: string;
  /** The current asset's id, used to derive position when index is missing. */
  currentId: string;
  /** Optional starting index hint from the URL. */
  initialIndex?: number;
}

/**
 * Persistent bottom-floating navigator. Renders only when a playlist context
 * is active (`?pl=<id>` on /c/:slug). Resolves the playlist's ordered items
 * (manual list, smart-favorites, or smart-all) and provides Prev/Next links
 * that keep the same `?pl` context across hops.
 */
export const PlaylistNavBar = ({ playlistId, currentId, initialIndex }: Props) => {
  const navigate = useNavigate();
  const [entries, setEntries] = useState<PlaylistEntry[]>([]);
  const [playlistTitle, setPlaylistTitle] = useState<string>('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Smart playlists
      if (playlistId === 'smart-favorites' || playlistId === 'smart-all') {
        let q = supabase
          .from('files')
          .select('id, slug, name, favorite, created_at')
          .order('created_at', { ascending: false });
        if (playlistId === 'smart-favorites') q = q.eq('favorite', true);
        const { data } = await q;
        if (cancelled) return;
        setEntries((data ?? []).map((r: any) => ({ id: r.id, slug: r.slug, name: r.name })));
        setPlaylistTitle(playlistId === 'smart-favorites' ? 'Favorites' : 'All files');
        return;
      }

      // Manual playlist
      const [{ data: pl }, { data: items }] = await Promise.all([
        supabase.from('playlists').select('title').eq('id', playlistId).maybeSingle(),
        supabase
          .from('playlist_items')
          .select('file_id, position, created_at')
          .eq('playlist_id', playlistId)
          .order('position', { ascending: true })
          .order('created_at', { ascending: true }),
      ]);
      if (cancelled) return;
      const ids = (items ?? []).map((r) => r.file_id);
      if (!ids.length) {
        setEntries([]);
        setPlaylistTitle(pl?.title ?? '');
        return;
      }
      const { data: rows } = await supabase
        .from('files')
        .select('id, slug, name')
        .in('id', ids);
      if (cancelled) return;
      const map = new Map((rows ?? []).map((r: any) => [r.id, r]));
      const ordered = ids
        .map((fid) => map.get(fid))
        .filter(Boolean) as PlaylistEntry[];
      setEntries(ordered);
      setPlaylistTitle(pl?.title ?? '');
    })();
    return () => {
      cancelled = true;
    };
  }, [playlistId]);

  if (!entries.length) return null;

  // Resolve the current position. Prefer URL hint, else find by id.
  let idx =
    typeof initialIndex === 'number' && initialIndex >= 0 && initialIndex < entries.length
      ? initialIndex
      : -1;
  if (idx === -1 || entries[idx]?.id !== currentId) {
    const byId = entries.findIndex((e) => e.id === currentId);
    if (byId !== -1) idx = byId;
  }
  if (idx === -1) return null; // current asset isn't part of this playlist

  const prev = idx > 0 ? entries[idx - 1] : null;
  const next = idx < entries.length - 1 ? entries[idx + 1] : null;

  const goto = (e: PlaylistEntry, newIdx: number) => {
    const params = new URLSearchParams();
    params.set('pl', playlistId);
    params.set('i', String(newIdx));
    navigate(`/c/${e.slug || e.id}?${params.toString()}`);
  };

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 px-3">
      <div
        className={cn(
          'flex items-stretch gap-1 bg-background/90 backdrop-blur',
          'border border-border/60 shadow-lg rounded-full',
          'pl-2 pr-2 py-1.5 max-w-[min(92vw,720px)]'
        )}
      >
        <Button
          variant="ghost"
          size="sm"
          disabled={!prev}
          onClick={() => prev && goto(prev, idx - 1)}
          className="rounded-full gap-1.5 max-w-[40%]"
          title={prev?.name ?? 'No previous'}
        >
          <ChevronLeft className="w-4 h-4 shrink-0" />
          <span className="truncate text-xs">
            {prev?.name ?? '—'}
          </span>
        </Button>
        <div className="flex items-center gap-1.5 px-3 text-xs text-muted-foreground border-l border-r border-border/50">
          <ListMusic className="w-3.5 h-3.5" />
          <span className="truncate max-w-[14ch]" title={playlistTitle}>
            {playlistTitle || 'Playlist'}
          </span>
          <span className="tabular-nums">
            {idx + 1}/{entries.length}
          </span>
        </div>
        <Button
          variant="ghost"
          size="sm"
          disabled={!next}
          onClick={() => next && goto(next, idx + 1)}
          className="rounded-full gap-1.5 max-w-[40%]"
          title={next?.name ?? 'No next'}
        >
          <span className="truncate text-xs">
            {next?.name ?? '—'}
          </span>
          <ChevronRight className="w-4 h-4 shrink-0" />
        </Button>
      </div>
    </div>
  );
};
