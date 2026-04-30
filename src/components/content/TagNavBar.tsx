import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight, Tag as TagIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Entry {
  id: string;
  slug: string | null;
  name: string;
}

interface Props {
  /** Tag name (already lowercased). */
  tag: string;
  /** The current asset id. */
  currentId: string;
}

/**
 * Floating navigator that walks every asset carrying a given tag, in
 * `updated_at DESC` order. Mirrors `PlaylistNavBar` but for /t/:tag context,
 * preserved across hops via `?tg=<tag>` on /c/:slug.
 */
export const TagNavBar = ({ tag, currentId }: Props) => {
  const navigate = useNavigate();
  const [entries, setEntries] = useState<Entry[]>([]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // RLS restricts to what the user can see; .contains uses the legacy
      // files.tags text[] column, kept in sync by the asset_tags trigger.
      const { data } = await supabase
        .from('files')
        .select('id, slug, name, tags, updated_at')
        .contains('tags', [tag])
        .order('updated_at', { ascending: false });
      if (cancelled) return;
      setEntries(
        (data ?? []).map((r: any) => ({ id: r.id, slug: r.slug, name: r.name }))
      );
    })();
    return () => {
      cancelled = true;
    };
  }, [tag]);

  if (!entries.length) return null;

  const idx = entries.findIndex((e) => e.id === currentId);
  if (idx === -1) return null;

  const prev = idx > 0 ? entries[idx - 1] : null;
  const next = idx < entries.length - 1 ? entries[idx + 1] : null;

  const goto = (e: Entry) => {
    const params = new URLSearchParams();
    params.set('tg', tag);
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
          onClick={() => prev && goto(prev)}
          className="rounded-full gap-1.5 max-w-[40%]"
          title={prev?.name ?? 'No previous'}
        >
          <ChevronLeft className="w-4 h-4 shrink-0" />
          <span className="truncate text-xs">{prev?.name ?? '—'}</span>
        </Button>
        <button
          onClick={() => navigate(`/t/${encodeURIComponent(tag)}`)}
          className="flex items-center gap-1.5 px-3 text-xs text-muted-foreground border-l border-r border-border/50 hover:text-foreground transition"
          title={`Open #${tag} collection`}
        >
          <TagIcon className="w-3.5 h-3.5" />
          <span className="truncate max-w-[14ch]">{tag}</span>
          <span className="tabular-nums">
            {idx + 1}/{entries.length}
          </span>
        </button>
        <Button
          variant="ghost"
          size="sm"
          disabled={!next}
          onClick={() => next && goto(next)}
          className="rounded-full gap-1.5 max-w-[40%]"
          title={next?.name ?? 'No next'}
        >
          <span className="truncate text-xs">{next?.name ?? '—'}</span>
          <ChevronRight className="w-4 h-4 shrink-0" />
        </Button>
      </div>
    </div>
  );
};
