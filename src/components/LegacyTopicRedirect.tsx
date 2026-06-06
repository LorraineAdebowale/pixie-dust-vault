import { Navigate, useParams } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import SmartView from '@/pages/PlaylistView';

/**
 * Compatibility redirect: old `/playlist/:id` and `/subjects/:id` URLs
 * resolve to the new `/t/:slug` Channel page by looking up the channel
 * backfilled from that legacy id. Smart playlist routes (`smart-all`,
 * `smart-favorites`) keep their dedicated SmartView page with autoplay.
 */
export const LegacyTopicRedirect = ({
  source,
}: {
  source: 'playlist' | 'subject';
}) => {
  const { id } = useParams<{ id: string }>();
  const [target, setTarget] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const isSmart = source === 'playlist' && id?.startsWith('smart-');

  useEffect(() => {
    if (!id || isSmart) {
      setDone(true);
      return;
    }
    const col = source === 'playlist' ? 'legacy_playlist_id' : 'legacy_subject_id';
    (async () => {
      const { data } = await supabase
        .from('channels')
        .select('slug')
        .eq(col as any, id)
        .maybeSingle();
      const slug = (data as any)?.slug as string | undefined;
      setTarget(slug ? `/t/${slug}` : '/');
      setDone(true);
    })();
  }, [id, source, isSmart]);

  if (isSmart) return <SmartView />;
  if (!done) return null;
  return <Navigate to={target ?? '/'} replace />;
};
