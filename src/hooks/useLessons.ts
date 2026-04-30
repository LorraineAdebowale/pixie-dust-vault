import { useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

/**
 * useLessons — handles the new 'lesson' and 'link' kinds in the unified
 * files table. A lesson stores its prose in `body` (markdown) so it doesn't
 * need a storage object; a link stores the external `url`.
 *
 * Both share: slug, hero_image_url, hero_prompt, blog_mode, status (draft|published).
 */

export interface Lesson {
  id: string;
  user_id: string;
  name: string;
  kind: 'lesson' | 'link';
  slug: string | null;
  url: string | null;
  body: string | null;
  hero_image_url: string | null;
  hero_prompt: string | null;
  blog_mode: boolean;
  status: 'draft' | 'published';
  tags: string[];
  created_at: string;
  updated_at: string;
}

const slugify = (text: string) =>
  text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);

export const useLessons = () => {
  /** Generate a slug that is unique for this user. */
  const uniqueSlug = useCallback(async (userId: string, base: string) => {
    let slug = slugify(base) || 'untitled';
    let attempt = 0;
    while (attempt < 25) {
      const candidate = attempt === 0 ? slug : `${slug}-${attempt + 1}`;
      const { data, error } = await supabase
        .from('files')
        .select('id')
        .eq('user_id', userId)
        .eq('slug', candidate)
        .maybeSingle();
      if (error && error.code !== 'PGRST116') break;
      if (!data) return candidate;
      attempt += 1;
    }
    return `${slug}-${Date.now().toString(36)}`;
  }, []);

  /**
   * Create a new Lesson (Create path) or Link (Link path).
   * For lessons we still write a tiny placeholder JSON to storage so the
   * existing files RLS / preview tooling keeps working.
   */
  const createLesson = useCallback(
    async (input: {
      kind: 'lesson' | 'link';
      title: string;
      url?: string;
      body?: string;
      hero_image_url?: string;
      hero_prompt?: string;
      status?: 'draft' | 'published';
    }): Promise<Lesson | null> => {
      try {
        const { data: userData } = await supabase.auth.getUser();
        if (!userData.user) throw new Error('Not authenticated');
        const userId = userData.user.id;

        const slug = await uniqueSlug(userId, input.title || input.kind);
        const id = crypto.randomUUID();
        const storage_path = `${userId}/${input.kind}/${id}.json`;
        const placeholder = new Blob(
          [JSON.stringify({ kind: input.kind, slug })],
          { type: 'application/json' }
        );

        const { error: upErr } = await supabase.storage
          .from('files')
          .upload(storage_path, placeholder, {
            contentType: 'application/json',
            upsert: false,
          });
        if (upErr) throw upErr;

        const { data, error } = await supabase
          .from('files')
          .insert({
            id,
            user_id: userId,
            name: input.title || (input.kind === 'lesson' ? 'Untitled lesson' : 'Untitled link'),
            type: input.kind === 'link' ? 'bookmark' : 'note',
            kind: input.kind,
            slug,
            url: input.url ?? null,
            body: input.body ?? '',
            hero_image_url: input.hero_image_url ?? null,
            hero_prompt: input.hero_prompt ?? null,
            blog_mode: input.kind === 'lesson',
            status: input.status ?? 'draft',
            size: placeholder.size,
            storage_path,
          })
          .select()
          .single();
        if (error) throw error;

        return data as unknown as Lesson;
      } catch (e: any) {
        console.error(e);
        toast.error(e.message ?? 'Failed to create');
        return null;
      }
    },
    [uniqueSlug]
  );

  const fetchBySlug = useCallback(async (slug: string): Promise<Lesson | null> => {
    const { data, error } = await supabase
      .from('files')
      .select('*')
      .eq('slug', slug)
      .in('kind', ['lesson', 'link'])
      .maybeSingle();
    if (error) {
      console.error(error);
      return null;
    }
    return (data as unknown as Lesson) ?? null;
  }, []);

  const updateLesson = useCallback(
    async (id: string, patch: Partial<Lesson>): Promise<boolean> => {
      try {
        // Map Lesson fields to file row columns. Title -> name.
        const dbPatch: Record<string, any> = {};
        const fields: (keyof Lesson)[] = [
          'name',
          'slug',
          'url',
          'body',
          'hero_image_url',
          'hero_prompt',
          'blog_mode',
          'status',
        ];
        for (const f of fields) {
          if (patch[f] !== undefined) dbPatch[f] = patch[f];
        }
        if (Object.keys(dbPatch).length === 0) return true;
        const { error } = await supabase.from('files').update(dbPatch as any).eq('id', id);
        if (error) throw error;
        return true;
      } catch (e: any) {
        toast.error('Failed to save');
        console.error(e);
        return false;
      }
    },
    []
  );

  return { createLesson, fetchBySlug, updateLesson };
};

export { slugify };
