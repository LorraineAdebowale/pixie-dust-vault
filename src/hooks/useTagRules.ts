import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export interface TagRule {
  id: string;
  user_id: string;
  child_tag: string;
  parent_tag: string;
  created_at: string;
}

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * useTagRules — manages parent->child tag inheritance rules and provides
 * helpers to expand a tag set with all transitively inherited parents,
 * plus a text scanner that detects known child-tag names inside free text
 * (e.g. "Sam - Blood Brothers" auto-tags "blood brothers").
 */
export const useTagRules = () => {
  const [rules, setRules] = useState<TagRule[]>([]);
  const [loading, setLoading] = useState(true);

  const refetch = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from('tag_inheritance_rules')
      .select('*')
      .order('child_tag', { ascending: true });
    if (!error) setRules((data ?? []) as TagRule[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const addRule = useCallback(
    async (childRaw: string, parentRaw: string) => {
      const child = norm(childRaw);
      const parent = norm(parentRaw);
      if (!child || !parent) return false;
      if (child === parent) {
        toast.error('A tag cannot inherit from itself');
        return false;
      }
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) return false;
      const { error } = await supabase.from('tag_inheritance_rules').insert({
        user_id: u.user.id,
        child_tag: child,
        parent_tag: parent,
      });
      if (error) {
        if (!String(error.message).includes('duplicate')) {
          toast.error(error.message);
        }
        return false;
      }
      await refetch();
      return true;
    },
    [refetch]
  );

  const removeRule = useCallback(
    async (id: string) => {
      const { error } = await supabase
        .from('tag_inheritance_rules')
        .delete()
        .eq('id', id);
      if (error) {
        toast.error(error.message);
        return false;
      }
      setRules((prev) => prev.filter((r) => r.id !== id));
      return true;
    },
    []
  );

  /** Expand a tag list with all inherited parents using local rule cache. */
  const expandWithParents = useCallback(
    (tags: string[]): string[] => {
      const out = new Set<string>();
      const queue: string[] = [];
      for (const t of tags) {
        const n = norm(t);
        if (n) {
          out.add(n);
          queue.push(n);
        }
      }
      while (queue.length) {
        const cur = queue.shift()!;
        for (const r of rules) {
          if (norm(r.child_tag) === cur) {
            const p = norm(r.parent_tag);
            if (p && !out.has(p)) {
              out.add(p);
              queue.push(p);
            }
          }
        }
      }
      return Array.from(out);
    },
    [rules]
  );

  /** Find known child tags inside a free-text string (e.g. note title). */
  const detectTagsInText = useCallback(
    (text: string): string[] => {
      const hay = ' ' + norm(text) + ' ';
      const hits: string[] = [];
      const seenChildren = new Set<string>();
      for (const r of rules) {
        const child = norm(r.child_tag);
        if (seenChildren.has(child)) continue;
        seenChildren.add(child);
        const needle = ` ${child} `;
        // word-boundary-ish match: also allow punctuation around it
        const re = new RegExp(
          `(^|[^a-z0-9])${child.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`
        );
        if (re.test(' ' + norm(text) + ' ') || hay.includes(needle)) {
          hits.push(child);
        }
      }
      return hits;
    },
    [rules]
  );

  return {
    rules,
    loading,
    refetch,
    addRule,
    removeRule,
    expandWithParents,
    detectTagsInText,
  };
};
