import { Navigate, useParams } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import PlaylistView from '@/pages/PlaylistView';

/**
 * Compatibility redirect: old /playlist/:id and /subjects/:id URLs resolve
 * to the new /t/:slug Topic Hub by looking up the topic backfilled from
 * that legacy id. Smart playlists (smart-all, smart-favorites) keep their
 * dedicated PlaylistView page with slideshow + autoplay.
 */
export const LegacyTopicRedirect = ({
  source,
}: {
  source: 'playlist' | 'subject';
}) => {
  const { id } = useParams<{ id: string }>();
  const [target, setTarget] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  // Smart playlists render the original PlaylistView (not a redirect target).
  const isSmart = source === 'playlist' && id?.startsWith('smart-');

  useEffect(() => {
    if (!id || isSmart) {
      setDone(true);
      return;
    }
    const col = source === 'playlist' ? 'legacy_playlist_id' : 'legacy_subject_id';
    supabase
      .from('topics')
      .select('slug')
      .eq(col, id)
      .maybeSingle()
      .then(({ data }) => {
        setTarget(data?.slug ? `/t/${data.slug}` : '/');
        setDone(true);
      });
  }, [id, source, isSmart]);

  if (isSmart) return <PlaylistView />;
  if (!done) return null;
  return <Navigate to={target ?? '/'} replace />;
};
