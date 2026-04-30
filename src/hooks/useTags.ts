import { useEffect, useState, useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export interface Tag {
  id: string;
  name: string;
  color: string | null;
}

const normalize = (raw: string) =>
  raw.trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * useTags — CRUD over the user's reusable tag library, plus helpers to
 * apply tags to an asset (file row) via the `asset_tags` join table.
 *
 * The DB has a trigger that mirrors `asset_tags` back into the legacy
 * `files.tags` text[] column, so anything reading the old column keeps
 * working during the transition.
 */
export const useTags = () => {
  const [tags, setTags] = useState<Tag[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchTags = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('tags')
        .select('*')
        .order('name');
      if (error) throw error;
      setTags(data ?? []);
    } catch (e) {
      console.error('Failed to load tags', e);
    } finally {
      setLoading(false);
    }
  }, []);

  /** Get-or-create a tag by name for the current user. Returns the tag id. */
  const ensureTag = useCallback(
    async (rawName: string): Promise<string | null> => {
      const name = normalize(rawName);
      if (!name) return null;
      const existing = tags.find((t) => t.name === name);
      if (existing) return existing.id;
      try {
        const { data: userData } = await supabase.auth.getUser();
        if (!userData.user) throw new Error('Not authenticated');
        const { data, error } = await supabase
          .from('tags')
          .insert({ user_id: userData.user.id, name })
          .select()
          .single();
        if (error) {
          // Race: someone else just created it. Re-fetch and try lookup.
          const { data: again } = await supabase
            .from('tags')
            .select('*')
            .eq('name', name)
            .maybeSingle();
          if (again) {
            setTags((prev) =>
              prev.some((t) => t.id === again.id) ? prev : [...prev, again]
            );
            return again.id;
          }
          throw error;
        }
        setTags((prev) => [...prev, data]);
        return data.id;
      } catch (e: any) {
        toast.error(`Could not create tag "${name}"`);
        return null;
      }
    },
    [tags]
  );

  /** Replace the full set of tags on a file. Names are normalised. */
  const setAssetTags = useCallback(
    async (fileId: string, names: string[]) => {
      try {
        const { data: userData } = await supabase.auth.getUser();
        if (!userData.user) throw new Error('Not authenticated');
        const userId = userData.user.id;

        const cleaned = Array.from(
          new Set(names.map(normalize).filter(Boolean))
        );
        const ids: string[] = [];
        for (const n of cleaned) {
          const id = await ensureTag(n);
          if (id) ids.push(id);
        }

        // Wipe & rewrite — simplest correct approach for a small N.
        const { error: delErr } = await supabase
          .from('asset_tags')
          .delete()
          .eq('file_id', fileId);
        if (delErr) throw delErr;

        if (ids.length) {
          const rows = ids.map((tag_id) => ({
            file_id: fileId,
            tag_id,
            user_id: userId,
          }));
          const { error: insErr } = await supabase
            .from('asset_tags')
            .insert(rows);
          if (insErr) throw insErr;
        }
        return cleaned;
      } catch (e: any) {
        toast.error('Failed to update tags');
        return null;
      }
    },
    [ensureTag]
  );

  /** Get the current tag names attached to a file. */
  const getAssetTagNames = useCallback(async (fileId: string): Promise<string[]> => {
    const { data, error } = await supabase
      .from('asset_tags')
      .select('tag_id, tags(name)')
      .eq('file_id', fileId);
    if (error) {
      console.error(error);
      return [];
    }
    return (data ?? [])
      .map((r: any) => r.tags?.name)
      .filter(Boolean) as string[];
  }, []);

  useEffect(() => {
    fetchTags();
  }, [fetchTags]);

  return {
    tags,
    loading,
    refetch: fetchTags,
    ensureTag,
    setAssetTags,
    getAssetTagNames,
  };
};
