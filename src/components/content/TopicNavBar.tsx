import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { ChevronLeft, ChevronRight, BookOpen } from 'lucide-react';
import { cn } from '@/lib/utils';

interface AssetEntry {
  id: string;
  slug: string | null;
  name: string;
}

interface Props {
  /** Topic id providing context for the floating navigator. */
  topicId: string;
  /** Optional topic slug — used to keep ?t=<slug> stable for the back button. */
  topicSlug?: string | null;
  /** Current asset id, used to derive position when index hint is missing. */
  currentId: string;
  /** Optional starting index from the URL. */
  initialIndex?: number;
}

/**
 * Universal floating navigator. Renders only when the URL carries `?t=<slug>`.
 * It resolves the topic's ordered asset list (manual `position` first, then
 * tag-matched files in chronological order — same composition rule the Topic
 * Hub page applies) and exposes Prev / Next links that preserve the topic
 * context across hops.
 */
export const TopicNavBar = ({ topicId, topicSlug, currentId, initialIndex }: Props) => {
  const navigate = useNavigate();
  const [entries, setEntries] = useState<AssetEntry[]>([]);
  const [topicTitle, setTopicTitle] = useState<string>('');
  const [resolvedSlug, setResolvedSlug] = useState<string | null>(topicSlug ?? null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Topic identity
      const { data: topic } = await supabase
        .from('topics')
        .select('id, name, slug, user_id')
        .eq('id', topicId)
        .maybeSingle();
      if (!topic || cancelled) return;
      setTopicTitle(topic.name);
      setResolvedSlug(topic.slug);

      // Manual members (preserve explicit position).
      const { data: manual } = await supabase
        .from('topic_assets')
        .select('file_id, position, created_at')
        .eq('topic_id', topicId)
        .order('position', { ascending: true })
        .order('created_at', { ascending: true });
      const manualIds = (manual ?? []).map((r) => r.file_id);

      // Tag rules → owner files matching any of those tags.
      const { data: ttags } = await supabase
        .from('topic_tags')
        .select('tag')
        .eq('topic_id', topicId);
      const tagList = (ttags ?? []).map((r) => r.tag);

      let tagIds: string[] = [];
      if (tagList.length) {
        const { data: tagFiles } = await supabase
          .from('files')
          .select('id, created_at, tags, user_id, status')
          .eq('user_id', topic.user_id)
          .overlaps('tags', tagList)
          .order('created_at', { ascending: false });
        tagIds = (tagFiles ?? [])
          .filter((f: any) => f.status === 'published' || f.user_id === topic.user_id)
          .map((f: any) => f.id);
      }

      const seen = new Set<string>();
      const orderedIds: string[] = [];
      for (const id of [...manualIds, ...tagIds]) {
        if (seen.has(id)) continue;
        seen.add(id);
        orderedIds.push(id);
      }
      if (!orderedIds.length) {
        if (!cancelled) setEntries([]);
        return;
      }

      const { data: rows } = await supabase
        .from('files')
        .select('id, slug, name')
        .in('id', orderedIds);
      const map = new Map((rows ?? []).map((r: any) => [r.id, r]));
      const ordered = orderedIds
        .map((fid) => map.get(fid))
        .filter(Boolean) as AssetEntry[];
      if (!cancelled) setEntries(ordered);
    })();
    return () => {
      cancelled = true;
    };
  }, [topicId]);

  if (!entries.length) return null;

  let idx =
    typeof initialIndex === 'number' && initialIndex >= 0 && initialIndex < entries.length
      ? initialIndex
      : -1;
  if (idx === -1 || entries[idx]?.id !== currentId) {
    const byId = entries.findIndex((e) => e.id === currentId);
    if (byId !== -1) idx = byId;
  }
  if (idx === -1) return null;

  const prev = idx > 0 ? entries[idx - 1] : null;
  const next = idx < entries.length - 1 ? entries[idx + 1] : null;

  const goto = (e: AssetEntry, newIdx: number) => {
    const params = new URLSearchParams();
    // Prefer slug for stable, shareable URLs.
    params.set('t', resolvedSlug || topicId);
    params.set('i', String(newIdx));
    navigate(`/c/${e.slug || e.id}?${params.toString()}`);
  };

  const goToHub = () => {
    navigate(`/t/${resolvedSlug || topicId}`);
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
          <span className="truncate text-xs">{prev?.name ?? '—'}</span>
        </Button>
        <button
          onClick={goToHub}
          className="flex items-center gap-1.5 px-3 text-xs text-muted-foreground border-l border-r border-border/50 hover:text-foreground transition"
          title="Back to topic hub"
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span className="truncate max-w-[14ch]" title={topicTitle}>
            {topicTitle || 'Topic'}
          </span>
          <span className="tabular-nums">
            {idx + 1}/{entries.length}
          </span>
        </button>
        <Button
          variant="ghost"
          size="sm"
          disabled={!next}
          onClick={() => next && goto(next, idx + 1)}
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
