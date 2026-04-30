import { useCallback } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

/**
 * useContent — universal CRUD for the unified Content asset model.
 *
 * Every "Content" item lives in `public.files`. The discriminator is `kind`:
 *   - 'note'   → Tiptap rich-text (HTML stored in `body`, JSON payload in storage for legacy notes)
 *   - 'canvas' → Tldraw-style canvas snapshot stored as JSON in storage
 *   - 'lesson' → legacy Tiptap lesson (kept for back-compat; new writes go to 'note')
 *   - 'link'   → external URL bookmark
 *   - 'upload' → local file
 *
 * Shared meta on every kind:
 *   slug, status (draft|published), hero_image_url, hero_prompt, blog_mode.
 */

export type ContentKind = 'note' | 'canvas' | 'lesson' | 'link' | 'upload';

export interface ContentItem {
  id: string;
  user_id: string;
  name: string;
  type: string; // legacy mime/category
  kind: ContentKind;
  slug: string | null;
  url: string | null;
  body: string | null;
  hero_image_url: string | null;
  hero_prompt: string | null;
  blog_mode: boolean;
  status: 'draft' | 'published';
  storage_path: string;
  thumbnail_path: string | null;
  size: number;
  tags: string[];
  favorite: boolean;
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

export const useContent = () => {
  /** Generate a slug that is unique for this user across the files table. */
  const uniqueSlug = useCallback(async (userId: string, base: string) => {
    const root = slugify(base) || 'untitled';
    let attempt = 0;
    while (attempt < 25) {
      const candidate = attempt === 0 ? root : `${root}-${attempt + 1}`;
      const { data } = await supabase
        .from('files')
        .select('id')
        .eq('user_id', userId)
        .eq('slug', candidate)
        .maybeSingle();
      if (!data) return candidate;
      attempt += 1;
    }
    return `${root}-${Date.now().toString(36)}`;
  }, []);

  /**
   * Create a brand-new Content item. For note/canvas/lesson/link we write a
   * tiny JSON placeholder to storage so the existing files RLS keeps working.
   */
  const createContent = useCallback(
    async (input: {
      kind: Exclude<ContentKind, 'upload'>;
      title: string;
      url?: string;
      body?: string;
      hero_image_url?: string;
      hero_prompt?: string;
      status?: 'draft' | 'published';
    }): Promise<ContentItem | null> => {
      try {
        const { data: userData } = await supabase.auth.getUser();
        if (!userData.user) throw new Error('Not authenticated');
        const userId = userData.user.id;

        const slug = await uniqueSlug(userId, input.title || input.kind);
        const id = crypto.randomUUID();
        const storage_path = `${userId}/${input.kind}/${id}.json`;

        // Initial payload: empty object for note/canvas/lesson, {url} for link.
        const initial =
          input.kind === 'link'
            ? { url: input.url ?? '' }
            : input.kind === 'note' || input.kind === 'lesson'
            ? {}
            : { version: 1, items: [] };

        const blob = new Blob([JSON.stringify(initial)], {
          type: 'application/json',
        });
        const { error: upErr } = await supabase.storage
          .from('files')
          .upload(storage_path, blob, {
            contentType: 'application/json',
            upsert: false,
          });
        if (upErr) throw upErr;

        const dbType =
          input.kind === 'link'
            ? 'bookmark'
            : input.kind === 'lesson'
            ? 'note'
            : input.kind; // 'note' | 'canvas'

        const fallbackName =
          input.kind === 'link'
            ? 'Untitled link'
            : input.kind === 'canvas'
            ? 'Untitled canvas'
            : 'Untitled note';

        const { data, error } = await supabase
          .from('files')
          .insert({
            id,
            user_id: userId,
            name: input.title?.trim() || fallbackName,
            type: dbType,
            kind: input.kind,
            slug,
            url: input.url ?? null,
            body: input.body ?? '',
            hero_image_url: input.hero_image_url ?? null,
            hero_prompt: input.hero_prompt ?? null,
            blog_mode: input.kind === 'note' || input.kind === 'lesson',
            status: input.status ?? 'draft',
            size: blob.size,
            storage_path,
            thumbnail_path: null,
          })
          .select()
          .single();
        if (error) throw error;

        return data as unknown as ContentItem;
      } catch (e: any) {
        console.error(e);
        toast.error(e.message ?? 'Failed to create');
        return null;
      }
    },
    [uniqueSlug]
  );

  /** Look up Content by its slug (any kind), falling back to id lookup. */
  const fetchBySlug = useCallback(
    async (slugOrId: string): Promise<ContentItem | null> => {
      // Try slug first
      const { data: bySlug } = await supabase
        .from('files')
        .select('*')
        .eq('slug', slugOrId)
        .maybeSingle();
      if (bySlug) return bySlug as unknown as ContentItem;

      // Fallback: treat as UUID id (legacy /notes/:id links)
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(slugOrId);
      if (!isUuid) return null;
      const { data: byId, error } = await supabase
        .from('files')
        .select('*')
        .eq('id', slugOrId)
        .maybeSingle();
      if (error) {
        console.error(error);
        return null;
      }
      return (byId as unknown as ContentItem) ?? null;
    },
    []
  );

  /** Patch metadata on a content row. */
  const updateContent = useCallback(
    async (id: string, patch: Partial<ContentItem>): Promise<boolean> => {
      try {
        const dbPatch: Record<string, any> = {};
        const fields: (keyof ContentItem)[] = [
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
        const { error } = await supabase
          .from('files')
          .update(dbPatch as any)
          .eq('id', id);
        if (error) throw error;
        return true;
      } catch (e: any) {
        console.error(e);
        toast.error('Failed to save');
        return false;
      }
    },
    []
  );

  /** Load the storage payload (canvas snapshot or note JSON). */
  const loadPayload = useCallback(
    async (item: ContentItem): Promise<any> => {
      try {
        const { data: signed, error } = await supabase.storage
          .from('files')
          .createSignedUrl(item.storage_path, 3600);
        if (error || !signed?.signedUrl) return {};
        const res = await fetch(signed.signedUrl);
        return await res.json();
      } catch {
        return {};
      }
    },
    []
  );

  /** Save a payload back to storage (canvas snapshot or note JSON). */
  const savePayload = useCallback(async (item: ContentItem, payload: any) => {
    try {
      const blob = new Blob([JSON.stringify(payload ?? {})], {
        type: 'application/json',
      });
      const { error } = await supabase.storage
        .from('files')
        .upload(item.storage_path, blob, {
          contentType: 'application/json',
          upsert: true,
        });
      if (error) throw error;
    } catch (e) {
      console.error(e);
      toast.error('Failed to save');
    }
  }, []);

  return {
    createContent,
    fetchBySlug,
    updateContent,
    loadPayload,
    savePayload,
    uniqueSlug,
  };
};

export { slugify };
