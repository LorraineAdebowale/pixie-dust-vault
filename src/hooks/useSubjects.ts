import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export interface SharedSubject {
  id: string;
  owner_id: string;
  name: string;
  description: string | null;
  color: string;
  icon: string;
  invite_code: string;
  created_at: string;
  updated_at: string;
  tag_count?: number;
  subscriber_count?: number;
  is_owner?: boolean;
}

export interface SubjectTag {
  id: string;
  subject_id: string;
  tag: string;
}

export interface SubjectSubscriber {
  id: string;
  user_id: string;
  created_at: string;
}

/**
 * Manages "shared subjects" — bundles of tags an owner publishes for others
 * to subscribe to via invite code. Subscribers automatically see any of the
 * owner's files/notes/canvases tagged with the subject's tags.
 */
export const useSubjects = () => {
  const [owned, setOwned] = useState<SharedSubject[]>([]);
  const [subscribed, setSubscribed] = useState<SharedSubject[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchAll = useCallback(async () => {
    try {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData.user?.id;
      if (!uid) {
        setOwned([]);
        setSubscribed([]);
        return;
      }

      // RLS will limit this to subjects the user owns or is subscribed to.
      const { data, error } = await supabase
        .from('shared_subjects')
        .select('*, subject_tags(count), subject_subscriptions(count)')
        .order('updated_at', { ascending: false });

      if (error) throw error;

      const all: SharedSubject[] = (data || []).map((row: any) => ({
        id: row.id,
        owner_id: row.owner_id,
        name: row.name,
        description: row.description,
        color: row.color,
        icon: row.icon,
        invite_code: row.invite_code,
        created_at: row.created_at,
        updated_at: row.updated_at,
        tag_count: row.subject_tags?.[0]?.count ?? 0,
        subscriber_count: row.subject_subscriptions?.[0]?.count ?? 0,
        is_owner: row.owner_id === uid,
      }));

      setOwned(all.filter((s) => s.is_owner));
      setSubscribed(all.filter((s) => !s.is_owner));
    } catch (e) {
      console.error('Failed to load subjects', e);
    } finally {
      setLoading(false);
    }
  }, []);

  const createSubject = async (input: {
    name: string;
    description?: string;
    color?: string;
    icon?: string;
    tags?: string[];
  }) => {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) {
      toast.error('Please sign in first');
      return null;
    }

    // Insert with empty invite_code — the BEFORE INSERT trigger fills it in.
    const { data, error } = await supabase
      .from('shared_subjects')
      .insert({
        owner_id: userData.user.id,
        name: input.name,
        description: input.description ?? null,
        color: input.color ?? 'ocean',
        icon: input.icon ?? 'BookOpen',
        invite_code: '',
      })
      .select()
      .single();
    if (error) {
      console.error('createSubject failed', error);
      toast.error(error.message || 'Could not create subject');
      return null;
    }

    // Optionally seed tags so the subject is immediately usable.
    const cleanTags = Array.from(
      new Set((input.tags || []).map((t) => t.trim().toLowerCase()).filter(Boolean))
    );
    if (cleanTags.length > 0) {
      const { error: tagErr } = await supabase
        .from('subject_tags')
        .insert(cleanTags.map((tag) => ({ subject_id: data.id, tag })));
      if (tagErr) {
        console.error('seed subject_tags failed', tagErr);
        toast.error('Subject created, but tags could not be saved');
      }
    }

    toast.success(`Created “${data.name}” — code ${data.invite_code}`);
    await fetchAll();
    return data;
  };

  const updateSubject = async (
    id: string,
    patch: Partial<Pick<SharedSubject, 'name' | 'description' | 'color' | 'icon'>>
  ) => {
    const { error } = await supabase.from('shared_subjects').update(patch).eq('id', id);
    if (error) {
      toast.error('Could not update');
      return false;
    }
    await fetchAll();
    return true;
  };

  const deleteSubject = async (id: string) => {
    const { error } = await supabase.from('shared_subjects').delete().eq('id', id);
    if (error) {
      toast.error('Could not delete');
      return false;
    }
    setOwned((prev) => prev.filter((s) => s.id !== id));
    toast.success('Subject removed');
    return true;
  };

  const getSubjectTags = async (subjectId: string): Promise<string[]> => {
    const { data, error } = await supabase
      .from('subject_tags')
      .select('tag')
      .eq('subject_id', subjectId)
      .order('tag');
    if (error) return [];
    return (data || []).map((r) => r.tag);
  };

  const setSubjectTags = async (subjectId: string, tags: string[]) => {
    const normalized = Array.from(
      new Set(tags.map((t) => t.trim().toLowerCase()).filter(Boolean))
    );

    // Replace strategy: delete existing then insert new
    const { error: delErr } = await supabase
      .from('subject_tags')
      .delete()
      .eq('subject_id', subjectId);
    if (delErr) {
      toast.error('Could not update tags');
      return false;
    }
    if (normalized.length > 0) {
      const { error: insErr } = await supabase
        .from('subject_tags')
        .insert(normalized.map((tag) => ({ subject_id: subjectId, tag })));
      if (insErr) {
        toast.error('Could not save tags');
        return false;
      }
    }
    toast.success('Tags updated');
    return true;
  };

  const getSubscribers = async (subjectId: string): Promise<SubjectSubscriber[]> => {
    const { data, error } = await supabase
      .from('subject_subscriptions')
      .select('id, user_id, created_at')
      .eq('subject_id', subjectId)
      .order('created_at', { ascending: false });
    if (error) return [];
    return data || [];
  };

  const removeSubscriber = async (subscriptionId: string) => {
    const { error } = await supabase
      .from('subject_subscriptions')
      .delete()
      .eq('id', subscriptionId);
    if (error) {
      toast.error('Could not remove');
      return false;
    }
    toast.success('Subscriber removed');
    return true;
  };

  const unsubscribe = async (subjectId: string) => {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) return false;
    const { error } = await supabase
      .from('subject_subscriptions')
      .delete()
      .eq('subject_id', subjectId)
      .eq('user_id', userData.user.id);
    if (error) {
      toast.error('Could not unsubscribe');
      return false;
    }
    toast.success('Unsubscribed');
    setSubscribed((prev) => prev.filter((s) => s.id !== subjectId));
    return true;
  };

  /** Use the invite code to join. Returns the subject id on success. */
  const redeemInvite = async (
    code: string
  ): Promise<{ subjectId: string; name: string; alreadyJoined: boolean } | null> => {
    const trimmed = code.trim().toUpperCase();
    if (!trimmed) {
      toast.error('Enter an invite code');
      return null;
    }
    const { data, error } = await supabase.rpc('redeem_subject_invite', { _code: trimmed });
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
      subjectId: row.subject_id,
      name: row.name,
      alreadyJoined: row.already_subscribed,
    };
  };

  /** Look up a subject preview by code (used on the join page before committing). */
  const previewByCode = async (code: string) => {
    const trimmed = code.trim().toUpperCase();
    if (!trimmed) return null;
    const { data, error } = await supabase.rpc('preview_subject_by_code', { _code: trimmed });
    if (error) return null;
    const row = Array.isArray(data) ? data[0] : (data as any);
    return row || null;
  };

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  return {
    owned,
    subscribed,
    loading,
    refetch: fetchAll,
    createSubject,
    updateSubject,
    deleteSubject,
    getSubjectTags,
    setSubjectTags,
    getSubscribers,
    removeSubscriber,
    unsubscribe,
    redeemInvite,
    previewByCode,
  };
};
