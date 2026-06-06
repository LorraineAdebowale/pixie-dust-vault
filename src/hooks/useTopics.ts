import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

/**
 * Channels — the unified collection concept.
 *
 * A Channel owns:
 *   - identity        (name, slug, color, icon, description)
 *   - audience        ('personal' | 'one_to_one' | 'group' | 'public')
 *   - manual members  (channel_assets — explicit file_id + position)
 *   - smart rules     (channel_tags — auto-include any of the owner's files
 *                      whose tags match)
 *   - access          (invite_code + channel_subscriptions when shared)
 *
 * `useTopics` is kept as a hook name for source-level compatibility; in the
 * UI everything reads "Channel". The exported `Topic` type carries an
 * `audience` field which replaces the old `visibility` toggle.
 */

export type ChannelAudience = 'personal' | 'one_to_one' | 'group' | 'public';
export type SmartType = 'all' | 'favorites' | 'recent' | null;

export interface Topic {
  id: string;
  user_id: string;
  name: string;
  slug: string | null;
  description: string | null;
  color: string;
  icon: string;
  audience: ChannelAudience;
  invite_code: string | null;
  pinned: boolean;
  smart_type: SmartType;
  created_at: string;
  updated_at: string;
  /** Derived: total assets visible inside the channel. */
  asset_count: number;
  /** Derived: number of subscribers (only meaningful when shared). */
  subscriber_count: number;
  /** Derived: viewer's role for this channel. */
  is_owner: boolean;
  /** Derived convenience. True for anything that isn't `personal`. */
  is_shared: boolean;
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

      const { data, error } = await supabase
        .from('channels')
        .select(
          '*, channel_assets(count), channel_subscriptions(count), channel_tags(count)'
        )
        .order('pinned', { ascending: false })
        .order('updated_at', { ascending: false });
      if (error) throw error;

      setTopics(
        (data ?? []).map((row: any) => {
          const audience = (row.audience ?? 'personal') as ChannelAudience;
          return {
            id: row.id,
            user_id: row.user_id,
            name: row.name,
            slug: row.slug,
            description: row.description,
            color: row.color,
            icon: row.icon,
            audience,
            invite_code: row.invite_code,
            pinned: row.pinned,
            smart_type: row.smart_type,
            created_at: row.created_at,
            updated_at: row.updated_at,
            asset_count:
              (row.channel_assets?.[0]?.count ?? 0) +
              (row.channel_tags?.[0]?.count ?? 0),
            subscriber_count: row.channel_subscriptions?.[0]?.count ?? 0,
            is_owner: row.user_id === uid,
            is_shared: audience !== 'personal',
          };
        })
      );
    } catch (e) {
      console.error('Failed to load channels', e);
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
    audience?: ChannelAudience;
    tags?: string[];
  }) => {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      toast.error('Please sign in first');
      return null;
    }
    const { data, error } = await supabase
      .from('channels')
      .insert({
        user_id: userData.user.id,
        name: input.name,
        description: input.description ?? null,
        color: input.color ?? 'ocean',
        icon: input.icon ?? 'BookOpen',
        audience: input.audience ?? 'personal',
      })
      .select()
      .single();
    if (error) {
      toast.error(error.message || 'Could not create channel');
      return null;
    }

    const cleanTags = Array.from(
      new Set((input.tags || []).map((t) => t.trim().toLowerCase()).filter(Boolean))
    );
    if (cleanTags.length > 0) {
      await supabase
        .from('channel_tags')
        .insert(cleanTags.map((tag) => ({ channel_id: data.id, tag })));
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

    if (data.audience !== 'personal' && data.invite_code) {
      toast.success(`Created “${data.name}” — code ${data.invite_code}`);
    } else {
      toast.success(`Created “${data.name}”`);
    }
    await fetchAll();
    return data as any;
  };

  const updateTopic = async (
    id: string,
    patch: Partial<
      Pick<Topic, 'name' | 'slug' | 'description' | 'color' | 'icon' | 'audience' | 'pinned'>
    >
  ) => {
    const { error } = await supabase.from('channels').update(patch as any).eq('id', id);
    if (error) {
      toast.error('Could not update');
      return false;
    }
    await fetchAll();
    return true;
  };

  /** Slugify a string the same way the DB trigger does. */
  const slugifyChannel = (text: string) =>
    text
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/[\s-]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80);

  /** Find a slug that doesn't collide with another channel owned by the same user. */
  const uniqueChannelSlug = useCallback(
    async (userId: string, base: string, ignoreId?: string) => {
      const root = slugifyChannel(base) || 'channel';
      let attempt = 0;
      while (attempt < 25) {
        const candidate = attempt === 0 ? root : `${root}-${attempt + 1}`;
        let q = supabase
          .from('channels')
          .select('id')
          .eq('user_id', userId)
          .eq('slug', candidate);
        if (ignoreId) q = q.neq('id', ignoreId);
        const { data } = await q.maybeSingle();
        if (!data) return candidate;
        attempt += 1;
      }
      return `${root}-${Date.now().toString(36)}`;
    },
    [],
  );

  const deleteTopic = async (id: string) => {
    const { error } = await supabase.from('channels').delete().eq('id', id);
    if (error) {
      toast.error('Could not delete');
      return false;
    }
    setTopics((prev) => prev.filter((t) => t.id !== id));
    toast.success('Channel removed');
    return true;
  };

  const togglePin = async (id: string, pinned: boolean) => {
    const { error } = await supabase.from('channels').update({ pinned: !pinned }).eq('id', id);
    if (error) return toast.error('Could not pin');
    await fetchAll();
  };

  // ---- Manual asset membership ------------------------------------

  const topicNameToTag = (name: string) =>
    name
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

  const resolveEnforcedTag = async (
    channelId: string,
    channelName: string,
    _userId: string
  ): Promise<string | null> => {
    const derived = topicNameToTag(channelName);
    const { data: rules } = await supabase
      .from('channel_tags')
      .select('tag')
      .eq('channel_id', channelId);
    const ruleSet = new Set((rules ?? []).map((r) => r.tag));
    if (ruleSet.size === 0) {
      const seed = derived || 'channel';
      await supabase
        .from('channel_tags')
        .upsert({ channel_id: channelId, tag: seed }, { onConflict: 'channel_id,tag' });
      return seed;
    }
    if (derived && ruleSet.has(derived)) return derived;
    return Array.from(ruleSet)[0] ?? derived ?? null;
  };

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

  const addAssetsToTopic = async (channelId: string, fileIds: string[]) => {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) return;
    if (!fileIds.length) return;
    const userId = userData.user.id;

    const { data: existing } = await supabase
      .from('channel_assets')
      .select('position')
      .eq('channel_id', channelId)
      .order('position', { ascending: false })
      .limit(1);
    const startPos = (existing?.[0]?.position ?? -1) + 1;

    const rows = fileIds.map((fid, i) => ({
      user_id: userId,
      channel_id: channelId,
      file_id: fid,
      position: startPos + i,
    }));
    const { error } = await supabase
      .from('channel_assets')
      .upsert(rows, { onConflict: 'channel_id,file_id', ignoreDuplicates: true });
    if (error) {
      toast.error('Could not add to channel');
      return;
    }

    const { data: channelRow } = await supabase
      .from('channels')
      .select('name')
      .eq('id', channelId)
      .maybeSingle();
    if (channelRow) {
      const enforceTag = await resolveEnforcedTag(channelId, channelRow.name, userId);
      if (enforceTag) {
        const { data: rules } = await supabase
          .from('channel_tags')
          .select('tag')
          .eq('channel_id', channelId);
        const ruleSet = new Set((rules ?? []).map((r) => r.tag));
        ruleSet.add(enforceTag);
        await Promise.all(
          fileIds.map((fid) =>
            ensureFileHasTopicTag(fid, enforceTag, ruleSet, userId)
          )
        );
      }
    }

    toast.success(fileIds.length === 1 ? 'Added to channel' : `${fileIds.length} added`);
    await fetchAll();
  };

  const getEnforcedTopicTag = async (channelId: string, channelName: string) => {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) return null;
    return resolveEnforcedTag(channelId, channelName, userData.user.id);
  };

  const removeAssetFromTopic = async (channelId: string, fileId: string) => {
    const { error } = await supabase
      .from('channel_assets')
      .delete()
      .eq('channel_id', channelId)
      .eq('file_id', fileId);
    if (error) return toast.error('Could not remove');
    await fetchAll();
  };

  const reorderTopicAssets = async (channelId: string, orderedFileIds: string[]) => {
    if (!orderedFileIds.length) return;
    const updates = orderedFileIds.map((fid, i) =>
      supabase
        .from('channel_assets')
        .update({ position: i })
        .eq('channel_id', channelId)
        .eq('file_id', fid)
    );
    await Promise.all(updates);
  };

  // ---- Tag rules --------------------------------------------------

  const getTopicTags = async (channelId: string): Promise<string[]> => {
    const { data, error } = await supabase
      .from('channel_tags')
      .select('tag')
      .eq('channel_id', channelId)
      .order('tag');
    if (error) return [];
    return (data ?? []).map((r) => r.tag);
  };

  const setTopicTags = async (channelId: string, tags: string[]) => {
    const normalized = Array.from(
      new Set(tags.map((t) => t.trim().toLowerCase()).filter(Boolean))
    );
    const { error: delErr } = await supabase
      .from('channel_tags')
      .delete()
      .eq('channel_id', channelId);
    if (delErr) {
      toast.error('Could not update tags');
      return false;
    }
    if (normalized.length > 0) {
      const { error: insErr } = await supabase
        .from('channel_tags')
        .insert(normalized.map((tag) => ({ channel_id: channelId, tag })));
      if (insErr) {
        toast.error('Could not save tags');
        return false;
      }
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

  const getSubscribers = async (channelId: string) => {
    const { data, error } = await supabase
      .from('channel_subscriptions')
      .select('id, user_id, created_at')
      .eq('channel_id', channelId)
      .order('created_at', { ascending: false });
    if (error) return [];
    return data ?? [];
  };

  const removeSubscriber = async (subscriptionId: string) => {
    const { error } = await supabase
      .from('channel_subscriptions')
      .delete()
      .eq('id', subscriptionId);
    if (error) {
      toast.error('Could not remove');
      return false;
    }
    toast.success('Member removed');
    return true;
  };

  const unsubscribe = async (channelId: string) => {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) return false;
    const { error } = await supabase
      .from('channel_subscriptions')
      .delete()
      .eq('channel_id', channelId)
      .eq('user_id', userData.user.id);
    if (error) {
      toast.error('Could not leave');
      return false;
    }
    toast.success('Left channel');
    setTopics((prev) => prev.filter((t) => t.id !== channelId));
    return true;
  };

  const redeemInvite = async (code: string) => {
    const trimmed = code.trim().toUpperCase();
    if (!trimmed) {
      toast.error('Enter an invite code');
      return null;
    }
    const { data, error } = await supabase.rpc('redeem_channel_invite', { _code: trimmed });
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
      topicId: row.channel_id as string,
      slug: row.slug as string | null,
      name: row.name as string,
      alreadyJoined: row.already_subscribed as boolean,
    };
  };

  const previewByCode = async (code: string) => {
    const trimmed = code.trim().toUpperCase();
    if (!trimmed) return null;
    const { data, error } = await supabase.rpc('preview_channel_by_code', { _code: trimmed });
    if (error) return null;
    const row = Array.isArray(data) ? data[0] : (data as any);
    return row || null;
  };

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
    uniqueChannelSlug,
    slugifyChannel,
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
