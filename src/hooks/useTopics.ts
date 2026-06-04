import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

/**
 * Universal Topics — the unified replacement for "Playlists" and "Subjects".
 *
 * A Topic owns:
 *   - identity        (name, slug, color, icon, description)
 *   - visibility      ('private' | 'shared')
 *   - manual members  (topic_assets — explicit file_id + position)
 *   - smart rules     (topic_tags — auto-include any of the owner's files
 *                      whose tags match)
 *   - access          (invite_code + topic_subscriptions when shared)
 *
 * The asset list a viewer sees is the **union** of manual + tag-matched files,
 * filtered by role (owners see drafts, subscribers only see published).
 */

export type TopicVisibility = 'private' | 'shared';
export type SmartType = 'all' | 'favorites' | 'recent' | null;

export interface Topic {
  id: string;
  user_id: string;
  name: string;
  slug: string | null;
  description: string | null;
  color: string;
  icon: string;
  visibility: TopicVisibility;
  invite_code: string | null;
  pinned: boolean;
  smart_type: SmartType;
  created_at: string;
  updated_at: string;
  /** Derived: total assets visible inside the topic. */
  asset_count: number;
  /** Derived: number of subscribers (only meaningful when shared). */
  subscriber_count: number;
  /** Derived: viewer's role for this topic. */
  is_owner: boolean;
}

export const useTopics = () => {
  const [topics, setTopics] = useState<Topic[]>([]);
  const [loading, setLoading] = useState(true);
  const [meId, setMeId] = useState<string | null>(null);

  const fetchAll = useCallback(async () => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData.user?.id ?? null;
      setMeId(uid);
      if (!uid) {
        setTopics([]);
        return;
      }

      // RLS limits this to topics owned or subscribed to.
      const { data, error } = await supabase
        .from('topics')
        .select(
          '*, topic_assets(count), topic_subscriptions(count), topic_tags(count)'
        )
        .order('pinned', { ascending: false })
        .order('updated_at', { ascending: false });
      if (error) throw error;

      setTopics(
        (data ?? []).map((row: any) => ({
          id: row.id,
          user_id: row.user_id,
          name: row.name,
          slug: row.slug,
          description: row.description,
          color: row.color,
          icon: row.icon,
          visibility: row.visibility,
          invite_code: row.invite_code,
          pinned: row.pinned,
          smart_type: row.smart_type,
          created_at: row.created_at,
          updated_at: row.updated_at,
          // We approximate "asset_count" as manual + tag-rule count.
          // Real union is computed lazily via getTopicAssets.
          asset_count:
            (row.topic_assets?.[0]?.count ?? 0) +
            (row.topic_tags?.[0]?.count ?? 0),
          subscriber_count: row.topic_subscriptions?.[0]?.count ?? 0,
          is_owner: row.user_id === uid,
        }))
      );
    } catch (e) {
      console.error('Failed to load topics', e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  // ---- CRUD --------------------------------------------------------

  const createTopic = async (input: {
    name: string;
    description?: string;
    color?: string;
    icon?: string;
    visibility?: TopicVisibility;
    tags?: string[];
  }) => {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      toast.error('Please sign in first');
      return null;
    }
    const { data, error } = await supabase
      .from('topics')
      .insert({
        user_id: userData.user.id,
        name: input.name,
        description: input.description ?? null,
        color: input.color ?? 'ocean',
        icon: input.icon ?? 'BookOpen',
        visibility: input.visibility ?? 'private',
      })
      .select()
      .single();
    if (error) {
      toast.error(error.message || 'Could not create topic');
      return null;
    }

    const cleanTags = Array.from(
      new Set((input.tags || []).map((t) => t.trim().toLowerCase()).filter(Boolean))
    );
    if (cleanTags.length > 0) {
      await supabase
        .from('topic_tags')
        .insert(cleanTags.map((tag) => ({ topic_id: data.id, tag })));
      // Mirror into the user's tag library so they show up in autocomplete.
      const { data: existing } = await supabase
        .from('tags')
        .select('name')
        .eq('user_id', userData.user.id)
        .in('name', cleanTags);
      const have = new Set((existing ?? []).map((r: any) => r.name));
      const missing = cleanTags.filter((n) => !have.has(n));
      if (missing.length > 0) {
        await supabase
          .from('tags')
          .insert(missing.map((name) => ({ user_id: userData.user!.id, name })));
      }
    }

    if (input.visibility === 'shared' && data.invite_code) {
      toast.success(`Created “${data.name}” — code ${data.invite_code}`);
    } else {
      toast.success(`Created “${data.name}”`);
    }
    await fetchAll();
    return data;
  };

  const updateTopic = async (
    id: string,
    patch: Partial<
      Pick<Topic, 'name' | 'description' | 'color' | 'icon' | 'visibility' | 'pinned'>
    >
  ) => {
    const { error } = await supabase.from('topics').update(patch).eq('id', id);
    if (error) {
      toast.error('Could not update');
      return false;
    }
    await fetchAll();
    return true;
  };

  const deleteTopic = async (id: string) => {
    const { error } = await supabase.from('topics').delete().eq('id', id);
    if (error) {
      toast.error('Could not delete');
      return false;
    }
    setTopics((prev) => prev.filter((t) => t.id !== id));
    toast.success('Topic removed');
    return true;
  };

  const togglePin = async (id: string, pinned: boolean) => {
    const { error } = await supabase.from('topics').update({ pinned: !pinned }).eq('id', id);
    if (error) return toast.error('Could not pin');
    await fetchAll();
  };

  // ---- Manual asset membership ------------------------------------

  /**
   * Normalise a topic name into a safe tag string (lowercase, alphanumerics
   * and single spaces). Mirrors the rules used by useTags.normalize().
   */
  const topicNameToTag = (name: string) =>
    name
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

  /**
   * Resolve the "enforced" tag for a topic — the one we'll auto-apply to any
   * asset added to the topic so it stays linked even when removed from the
   * manual list. Prefers an existing topic tag rule that matches the topic
   * name, then falls back to the first rule, then to a derived rule from the
   * topic name.
   */
  const resolveEnforcedTag = async (
    topicId: string,
    topicName: string,
    userId: string
  ): Promise<string | null> => {
    const derived = topicNameToTag(topicName);
    const { data: rules } = await supabase
      .from('topic_tags')
      .select('tag')
      .eq('topic_id', topicId);
    const ruleSet = new Set((rules ?? []).map((r) => r.tag));
    if (ruleSet.size === 0) {
      const seed = derived || 'topic';
      // Seed a tag rule so future tag-matched files surface in the topic.
      await supabase
        .from('topic_tags')
        .upsert({ topic_id: topicId, tag: seed }, { onConflict: 'topic_id,tag' });
      return seed;
    }
    if (derived && ruleSet.has(derived)) return derived;
    return Array.from(ruleSet)[0] ?? derived ?? null;
  };

  /** Ensure a file has at least one tag overlapping the topic's tag rules. */
  const ensureFileHasTopicTag = async (
    fileId: string,
    enforceTag: string,
    ruleTags: Set<string>,
    userId: string
  ) => {
    const { data: file } = await supabase
      .from('files')
      .select('tags')
      .eq('id', fileId)
      .maybeSingle();
    const current: string[] = (file?.tags ?? []).map((t: string) => t.toLowerCase());
    if (current.some((t) => ruleTags.has(t))) return;

    // Ensure the tag exists in the user's library.
    let tagId: string | null = null;
    const { data: existingTag } = await supabase
      .from('tags')
      .select('id')
      .eq('user_id', userId)
      .eq('name', enforceTag)
      .maybeSingle();
    if (existingTag) {
      tagId = existingTag.id;
    } else {
      const { data: created, error: insErr } = await supabase
        .from('tags')
        .insert({ user_id: userId, name: enforceTag })
        .select('id')
        .single();
      if (insErr || !created) return;
      tagId = created.id;
    }
    if (!tagId) return;
    await supabase
      .from('asset_tags')
      .upsert(
        { file_id: fileId, tag_id: tagId, user_id: userId },
        { onConflict: 'file_id,tag_id', ignoreDuplicates: true }
      );
  };

  /** Add files to the topic with auto-incrementing position (appends to end). */
  const addAssetsToTopic = async (topicId: string, fileIds: string[]) => {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) return;
    if (!fileIds.length) return;
    const userId = userData.user.id;

    const { data: existing } = await supabase
      .from('topic_assets')
      .select('position')
      .eq('topic_id', topicId)
      .order('position', { ascending: false })
      .limit(1);
    const startPos = (existing?.[0]?.position ?? -1) + 1;

    const rows = fileIds.map((fid, i) => ({
      user_id: userId,
      topic_id: topicId,
      file_id: fid,
      position: startPos + i,
    }));
    const { error } = await supabase
      .from('topic_assets')
      .upsert(rows, { onConflict: 'topic_id,file_id', ignoreDuplicates: true });
    if (error) {
      toast.error('Could not add to topic');
      return;
    }

    // Enforce the topic tag on every newly added asset so the topic's
    // anatomy (manual + tag-rule union) stays intact.
    const { data: topicRow } = await supabase
      .from('topics')
      .select('name')
      .eq('id', topicId)
      .maybeSingle();
    if (topicRow) {
      const enforceTag = await resolveEnforcedTag(topicId, topicRow.name, userId);
      if (enforceTag) {
        const { data: rules } = await supabase
          .from('topic_tags')
          .select('tag')
          .eq('topic_id', topicId);
        const ruleSet = new Set((rules ?? []).map((r) => r.tag));
        ruleSet.add(enforceTag);
        await Promise.all(
          fileIds.map((fid) =>
            ensureFileHasTopicTag(fid, enforceTag, ruleSet, userId)
          )
        );
      }
    }

    toast.success(fileIds.length === 1 ? 'Added to topic' : `${fileIds.length} added`);
    await fetchAll();
  };

  /**
   * Public helper: resolve the enforced tag for a topic without adding any
   * assets — used by the "Add to topic" UI to show the tag that will be
   * applied and to seed the New-asset dialog.
   */
  const getEnforcedTopicTag = async (topicId: string, topicName: string) => {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) return null;
    return resolveEnforcedTag(topicId, topicName, userData.user.id);
  };

  const removeAssetFromTopic = async (topicId: string, fileId: string) => {
    const { error } = await supabase
      .from('topic_assets')
      .delete()
      .eq('topic_id', topicId)
      .eq('file_id', fileId);
    if (error) return toast.error('Could not remove');
    await fetchAll();
  };

  /** Persist a new manual order. Receives an ordered array of file IDs. */
  const reorderTopicAssets = async (topicId: string, orderedFileIds: string[]) => {
    if (!orderedFileIds.length) return;
    const updates = orderedFileIds.map((fid, i) =>
      supabase
        .from('topic_assets')
        .update({ position: i })
        .eq('topic_id', topicId)
        .eq('file_id', fid)
    );
    await Promise.all(updates);
  };

  // ---- Tag rules --------------------------------------------------

  const getTopicTags = async (topicId: string): Promise<string[]> => {
    const { data, error } = await supabase
      .from('topic_tags')
      .select('tag')
      .eq('topic_id', topicId)
      .order('tag');
    if (error) return [];
    return (data ?? []).map((r) => r.tag);
  };

  const setTopicTags = async (topicId: string, tags: string[]) => {
    const normalized = Array.from(
      new Set(tags.map((t) => t.trim().toLowerCase()).filter(Boolean))
    );
    const { error: delErr } = await supabase
      .from('topic_tags')
      .delete()
      .eq('topic_id', topicId);
    if (delErr) {
      toast.error('Could not update tags');
      return false;
    }
    if (normalized.length > 0) {
      const { error: insErr } = await supabase
        .from('topic_tags')
        .insert(normalized.map((tag) => ({ topic_id: topicId, tag })));
      if (insErr) {
        toast.error('Could not save tags');
        return false;
      }

      // Also register each smart-inclusion tag in the user's reusable tag
      // library so it shows up in autocomplete when creating new assets.
      const { data: userData } = await supabase.auth.getUser();
      const userId = userData.user?.id;
      if (userId) {
        const { data: existing } = await supabase
          .from('tags')
          .select('name')
          .eq('user_id', userId)
          .in('name', normalized);
        const have = new Set((existing ?? []).map((r: any) => r.name));
        const missing = normalized.filter((n) => !have.has(n));
        if (missing.length > 0) {
          await supabase
            .from('tags')
            .insert(missing.map((name) => ({ user_id: userId, name })));
        }
      }
    }
    toast.success('Tags updated');
    return true;
  };

  // ---- Subscribers ------------------------------------------------

  const getSubscribers = async (topicId: string) => {
    const { data, error } = await supabase
      .from('topic_subscriptions')
      .select('id, user_id, created_at')
      .eq('topic_id', topicId)
      .order('created_at', { ascending: false });
    if (error) return [];
    return data ?? [];
  };

  const removeSubscriber = async (subscriptionId: string) => {
    const { error } = await supabase
      .from('topic_subscriptions')
      .delete()
      .eq('id', subscriptionId);
    if (error) {
      toast.error('Could not remove');
      return false;
    }
    toast.success('Subscriber removed');
    return true;
  };

  const unsubscribe = async (topicId: string) => {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) return false;
    const { error } = await supabase
      .from('topic_subscriptions')
      .delete()
      .eq('topic_id', topicId)
      .eq('user_id', userData.user.id);
    if (error) {
      toast.error('Could not unsubscribe');
      return false;
    }
    toast.success('Unsubscribed');
    setTopics((prev) => prev.filter((t) => t.id !== topicId));
    return true;
  };

  const redeemInvite = async (code: string) => {
    const trimmed = code.trim().toUpperCase();
    if (!trimmed) {
      toast.error('Enter an invite code');
      return null;
    }
    const { data, error } = await supabase.rpc('redeem_topic_invite', { _code: trimmed });
    if (error) {
      toast.error(error.message || 'Invalid invite code');
      return null;
    }
    const row = Array.isArray(data) ? data[0] : (data as any);
    if (!row) {
      toast.error('Invalid invite code');
      return null;
    }
    if (row.already_subscribed) {
      toast.info(`Already joined “${row.name}”`);
    } else {
      toast.success(`Joined “${row.name}”`);
    }
    await fetchAll();
    return {
      topicId: row.topic_id as string,
      slug: row.slug as string | null,
      name: row.name as string,
      alreadyJoined: row.already_subscribed as boolean,
    };
  };

  const previewByCode = async (code: string) => {
    const trimmed = code.trim().toUpperCase();
    if (!trimmed) return null;
    const { data, error } = await supabase.rpc('preview_topic_by_code', { _code: trimmed });
    if (error) return null;
    const row = Array.isArray(data) ? data[0] : (data as any);
    return row || null;
  };

  // ---- Convenience --------------------------------------------------

  const owned = useMemo(() => topics.filter((t) => t.is_owner), [topics]);
  const subscribed = useMemo(() => topics.filter((t) => !t.is_owner), [topics]);

  return {
    topics,
    owned,
    subscribed,
    loading,
    meId,
    refetch: fetchAll,
    createTopic,
    updateTopic,
    deleteTopic,
    togglePin,
    addAssetsToTopic,
    getEnforcedTopicTag,
    removeAssetFromTopic,
    reorderTopicAssets,
    getTopicTags,
    setTopicTags,
    getSubscribers,
    removeSubscriber,
    unsubscribe,
    redeemInvite,
    previewByCode,
  };
};
