import { useEffect, useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import {
  Loader2,
  Image as ImageIcon,
  Search,
  StickyNote,
  PenLine,
  Bookmark,
  FileText,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export interface PickedAsset {
  id: string;
  name: string;
  /** When kind is 'image' this is a signed URL to the image. Otherwise it
   *  is the canonical /c/:slug link to the content item. */
  url: string;
  kind: 'image' | 'note' | 'canvas' | 'link' | 'document' | 'video' | 'audio' | 'other';
  alt?: string;
}

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onPick: (asset: PickedAsset) => void;
}

/**
 * Library picker for the lesson editor. Shows all of the user's content —
 * images get a signed URL (so they can be embedded inline), everything
 * else returns a link to its /c/:slug page so the editor can drop in a
 * hyperlink.
 */
export const AssetPickerDialog = ({ open, onOpenChange, onPick }: Props) => {
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<PickedAsset[]>([]);
  const [q, setQ] = useState('');

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        const { data: userData } = await supabase.auth.getUser();
        if (!userData.user) return;
        const { data, error } = await supabase
          .from('files')
          .select('id,name,storage_path,type,kind,thumbnail_path,slug,url')
          .eq('user_id', userData.user.id)
          .order('created_at', { ascending: false })
          .limit(120);
        if (error) throw error;

        const origin = window.location.origin;
        const resolved = await Promise.all(
          (data ?? []).map(async (row: any): Promise<PickedAsset | null> => {
            const k = (row.kind ?? row.type) as string;
            // Image: sign a URL so we can embed
            if (row.type === 'image' || k === 'image') {
              const path = row.thumbnail_path || row.storage_path;
              if (!path) return null;
              const { data: s } = await supabase.storage
                .from('files')
                .createSignedUrl(path, 60 * 60);
              if (!s?.signedUrl) return null;
              return {
                id: row.id,
                name: row.name,
                url: s.signedUrl,
                kind: 'image',
              };
            }
            // External link bookmark — link to the underlying URL
            if (k === 'link' || row.type === 'bookmark') {
              return {
                id: row.id,
                name: row.name,
                url: row.url || `${origin}/c/${row.slug ?? row.id}`,
                kind: 'link',
              };
            }
            // Note / canvas / upload → link to /c/:slug (file card / hyperlink)
            const target = `${origin}/c/${row.slug ?? row.id}`;
            const kind: PickedAsset['kind'] =
              k === 'note' || k === 'lesson'
                ? 'note'
                : k === 'canvas'
                ? 'canvas'
                : row.type === 'video'
                ? 'video'
                : row.type === 'audio'
                ? 'audio'
                : 'document';
            return { id: row.id, name: row.name, url: target, kind };
          })
        );
        if (!cancelled) setItems(resolved.filter(Boolean) as PickedAsset[]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open]);

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return items;
    return items.filter((i) => i.name.toLowerCase().includes(s));
  }, [items, q]);

  const renderTile = (a: PickedAsset) => {
    if (a.kind === 'image') {
      return (
        <div className="aspect-square bg-muted overflow-hidden">
          <img
            src={a.url}
            alt={a.name}
            loading="lazy"
            className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform"
          />
        </div>
      );
    }
    const Icon =
      a.kind === 'note'
        ? StickyNote
        : a.kind === 'canvas'
        ? PenLine
        : a.kind === 'link'
        ? Bookmark
        : FileText;
    const tint =
      a.kind === 'note'
        ? 'text-yellow-400'
        : a.kind === 'canvas'
        ? 'text-cyan-400'
        : a.kind === 'link'
        ? 'text-pink-400'
        : 'text-muted-foreground';
    return (
      <div className="aspect-square bg-gradient-to-br from-muted/30 to-muted/10 flex items-center justify-center">
        <Icon className={cn('w-12 h-12', tint)} />
      </div>
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl w-[95vw] max-h-[85vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle>Insert from library</DialogTitle>
          <DialogDescription>
            Pick anything from your library. Images embed inline; notes,
            canvases and links drop in as a hyperlink.
          </DialogDescription>
        </DialogHeader>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by name…"
            className="pl-8"
          />
        </div>

        <div className="flex-1 overflow-y-auto -mx-1 px-1">
          {loading ? (
            <div className="flex items-center justify-center py-16 text-muted-foreground gap-2">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading library…
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
              <ImageIcon className="w-8 h-8 mb-2" />
              <p className="text-sm">Nothing here yet — create some content first.</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 pb-2">
              {filtered.map((a) => (
                <button
                  key={a.id}
                  onClick={() => {
                    onPick(a);
                    onOpenChange(false);
                  }}
                  className={cn(
                    'group rounded-xl overflow-hidden border border-border/60 bg-card text-left',
                    'hover:border-primary/60 hover:shadow-md transition'
                  )}
                >
                  {renderTile(a)}
                  <div className="px-2 py-1.5 text-xs truncate flex items-center gap-1.5">
                    <span className="text-[10px] uppercase tracking-wider text-muted-foreground shrink-0">
                      {a.kind}
                    </span>
                    <span className="truncate">{a.name}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex justify-end pt-2">
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
