import { useEffect, useMemo, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import { Loader2, Image as ImageIcon, Search } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface PickedAsset {
  id: string;
  name: string;
  url: string;
  alt?: string;
}

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onPick: (asset: PickedAsset) => void;
}

/**
 * Minimal asset picker — pulls the current user's image files (and canvases
 * stored as image type) from the unified files table and signs URLs so they
 * can be embedded directly into the Tiptap editor.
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
          .select('id,name,storage_path,type,thumbnail_path')
          .eq('user_id', userData.user.id)
          .in('type', ['image', 'canvas'])
          .order('created_at', { ascending: false })
          .limit(60);
        if (error) throw error;
        const signed = await Promise.all(
          (data ?? []).map(async (row: any) => {
            const path = row.thumbnail_path || row.storage_path;
            if (!path) return null;
            const { data: s } = await supabase.storage
              .from('files')
              .createSignedUrl(path, 60 * 60);
            if (!s?.signedUrl) return null;
            return { id: row.id, name: row.name, url: s.signedUrl } as PickedAsset;
          })
        );
        if (!cancelled) setItems(signed.filter(Boolean) as PickedAsset[]);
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl w-[95vw] max-h-[85vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle>Insert from library</DialogTitle>
          <DialogDescription>Pick an image or canvas to embed in your lesson.</DialogDescription>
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
              <p className="text-sm">No images yet — upload some first.</p>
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
                  <div className="aspect-square bg-muted overflow-hidden">
                    <img
                      src={a.url}
                      alt={a.name}
                      loading="lazy"
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform"
                    />
                  </div>
                  <div className="px-2 py-1.5 text-xs truncate">{a.name}</div>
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
