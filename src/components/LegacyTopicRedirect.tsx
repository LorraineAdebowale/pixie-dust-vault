import { Navigate, useParams } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';

/**
 * Compatibility redirect: old /playlist/:id and /subjects/:id URLs resolve
 * to the new /t/:slug Topic Hub by looking up the topic backfilled from
 * that legacy id.
 */
export const LegacyTopicRedirect = ({
  source,
}: {
  source: 'playlist' | 'subject';
}) => {
  const { id } = useParams<{ id: string }>();
  const [target, setTarget] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!id) {
      setDone(true);
      return;
    }
    // Smart playlists are not backfilled — point them at home.
    if (id.startsWith('smart-')) {
      setTarget('/');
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
  }, [id, source]);

  if (!done) return null;
  return <Navigate to={target ?? '/'} replace />;
};
