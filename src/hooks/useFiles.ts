import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { FileItem } from '@/components/FileCard';
import { toast } from 'sonner';

interface UseFilesOptions {
  enabled?: boolean;
  includeThumbnails?: boolean;
}

/* ============================================================================
 * Shared module-level cache so navigating between pages doesn't refetch the
 * full library every time. All useFiles() consumers subscribe to the same
 * store; a single Postgres realtime channel keeps it live.
 * ========================================================================== */

type Listener = (files: FileItem[], loading: boolean) => void;

interface Store {
  files: FileItem[];
  loading: boolean;
  withThumbs: boolean;            // were the cached entries fetched with signed thumbnail URLs?
  thumbsSignedAt: number;         // ms — to refresh signed urls when stale
  inflight: Promise<void> | null;
  channel: ReturnType<typeof supabase.channel> | null;
  listeners: Set<Listener>;
  refcount: number;
}

const store: Store = {
  files: [],
  loading: true,
  withThumbs: false,
  thumbsSignedAt: 0,
  inflight: null,
  channel: null,
  listeners: new Set(),
  refcount: 0,
};

const notify = () => {
  for (const l of store.listeners) l(store.files, store.loading);
};

const fetchFiles = async (includeThumbnails: boolean): Promise<void> => {
  if (store.inflight) return store.inflight;

  const p = (async () => {
    try {
      const { data, error } = await supabase
        .from('files')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) throw error;

      const mappedFiles: FileItem[] = await Promise.all(
        (data || []).map(async (file) => {
          let thumbnail: string | undefined = undefined;
          let url: string | undefined = undefined;

          if (file.type === 'bookmark') {
            try {
              const { data: signed } = await supabase.storage
                .from('files')
                .createSignedUrl(file.storage_path, 3600);
              if (signed?.signedUrl) {
                const res = await fetch(signed.signedUrl);
                const json = await res.json();
                url = json.url;
              }
            } catch {}
            thumbnail = file.thumbnail_path || undefined;
          } else if (includeThumbnails && file.thumbnail_path) {
            const { data: signed } = await supabase.storage
              .from('files')
              .createSignedUrl(file.thumbnail_path, 3600);
            thumbnail = signed?.signedUrl;
          }

          if (
            !thumbnail &&
            (file.type === 'canvas' || file.type === 'note') &&
            file.hero_image_url
          ) {
            thumbnail = file.hero_image_url;
          }

          return {
            id: file.id,
            name: file.name,
            type: file.type as FileItem['type'],
            size: formatFileSize(file.size),
            uploadDate: formatDate(file.created_at),
            thumbnail,
            tags: file.tags || [],
            favorite: !!file.favorite,
            url,
            slug: file.slug ?? null,
            heroImage: file.hero_image_url ?? null,
            status: (file.status as 'draft' | 'published') ?? 'published',
            bodySnippet:
              (file.type === 'note' || file.type === 'canvas') ? (file.body ?? null) : null,
          };
        })
      );

      store.files = mappedFiles;
      store.withThumbs = includeThumbnails;
      if (includeThumbnails) store.thumbsSignedAt = Date.now();
    } catch (e) {
      console.error('Error fetching files:', e);
      toast.error('Failed to fetch files');
    } finally {
      store.loading = false;
      store.inflight = null;
      notify();
    }
  })();

  store.inflight = p;
  return p;
};

const ensureChannel = () => {
  if (store.channel) return;
  store.channel = supabase
    .channel('files-shared-changes')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'files' },
      () => {
        // Re-fetch with whatever thumbnail mode was last requested.
        fetchFiles(store.withThumbs);
      }
    )
    .subscribe();
};

const teardownChannel = () => {
  if (store.channel) {
    supabase.removeChannel(store.channel);
    store.channel = null;
  }
};

/* ========================================================================== */

export const useFiles = (options: UseFilesOptions = {}) => {
  const { enabled = true, includeThumbnails = true } = options;
  const [files, setFiles] = useState<FileItem[]>(store.files);
  const [loading, setLoading] = useState<boolean>(store.loading && enabled);

  useEffect(() => {
    if (!enabled) {
      setFiles([]);
      setLoading(false);
      return;
    }

    const listener: Listener = (f, l) => {
      setFiles(f);
      setLoading(l);
    };
    store.listeners.add(listener);
    store.refcount += 1;
    ensureChannel();

    // Decide whether we need to (re)fetch
    const needThumbsUpgrade = includeThumbnails && !store.withThumbs;
    const stale =
      includeThumbnails &&
      store.withThumbs &&
      Date.now() - store.thumbsSignedAt > 30 * 60 * 1000; // signed URLs live ~1hr
    const fresh = store.files.length > 0 && !needThumbsUpgrade && !stale;

    if (fresh) {
      // Serve from cache immediately
      setFiles(store.files);
      setLoading(false);
    } else {
      store.loading = true;
      notify();
      fetchFiles(includeThumbnails);
    }

    return () => {
      store.listeners.delete(listener);
      store.refcount -= 1;
      if (store.refcount <= 0) {
        // Don't tear down immediately — keep channel briefly so SPA navigation
        // doesn't churn the subscription on every route change.
        setTimeout(() => {
          if (store.refcount <= 0) teardownChannel();
        }, 5000);
      }
    };
  }, [enabled, includeThumbnails]);

  // ---- Mutations (write to canonical sources, optimistic update) ---------

  const patchLocal = (id: string, patch: Partial<FileItem>) => {
    store.files = store.files.map((f) => (f.id === id ? { ...f, ...patch } : f));
    notify();
  };

  const removeLocal = (id: string) => {
    store.files = store.files.filter((f) => f.id !== id);
    notify();
  };

  const toggleFavorite = async (fileId: string, currentFavorite: boolean) => {
    patchLocal(fileId, { favorite: !currentFavorite });
    try {
      const { error } = await supabase
        .from('files')
        .update({ favorite: !currentFavorite })
        .eq('id', fileId);
      if (error) throw error;
      toast.success(currentFavorite ? 'Removed from favorites' : 'Added to favorites');
    } catch {
      patchLocal(fileId, { favorite: currentFavorite });
      toast.error('Failed to update favorite');
    }
  };

  const renameFile = async (fileId: string, newName: string) => {
    const prev = store.files.find((f) => f.id === fileId)?.name;
    patchLocal(fileId, { name: newName });
    try {
      const { error } = await supabase
        .from('files')
        .update({ name: newName })
        .eq('id', fileId);
      if (error) throw error;
      toast.success('File renamed');
    } catch {
      if (prev !== undefined) patchLocal(fileId, { name: prev });
      toast.error('Failed to rename file');
    }
  };

  /**
   * Update tags by rewriting the canonical `asset_tags` join table.
   * A DB trigger mirrors this back into `files.tags`, so reading code that
   * still relies on the legacy column stays consistent. (Previously this
   * wrote directly to `files.tags` which got overwritten by the trigger on
   * the next change, causing tags to "disappear" after a refresh.)
   */
  const updateTags = async (fileId: string, tagsInput: string[]) => {
    const base = Array.from(
      new Set(tagsInput.map((t) => t.trim().toLowerCase()).filter(Boolean))
    );
    // Expand with inherited parent tags via DB rules so e.g. tagging a file
    // "blood brothers" automatically also tags it "english literature".
    let normalized = base;
    try {
      const { data: userPeek } = await supabase.auth.getUser();
      if (userPeek.user) {
        const { data: expanded } = await supabase.rpc(
          'expand_tags_with_parents',
          { _user_id: userPeek.user.id, _tags: base }
        );
        if (Array.isArray(expanded) && expanded.length) {
          normalized = Array.from(
            new Set(
              (expanded as string[])
                .map((t) => t.trim().toLowerCase())
                .filter(Boolean)
            )
          );
        }
      }
    } catch {
      // fall back to base tags if RPC fails
    }
    const prev = store.files.find((f) => f.id === fileId)?.tags ?? [];
    patchLocal(fileId, { tags: normalized });


    try {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) throw new Error('Not authenticated');
      const userId = userData.user.id;

      // Ensure each tag row exists for the user, capture ids
      const ids: string[] = [];
      for (const name of normalized) {
        const { data: existing } = await supabase
          .from('tags')
          .select('id')
          .eq('user_id', userId)
          .eq('name', name)
          .maybeSingle();
        if (existing) {
          ids.push(existing.id);
        } else {
          const { data: created, error: insErr } = await supabase
            .from('tags')
            .insert({ user_id: userId, name })
            .select('id')
            .single();
          if (insErr) {
            // race fallback
            const { data: again } = await supabase
              .from('tags')
              .select('id')
              .eq('user_id', userId)
              .eq('name', name)
              .maybeSingle();
            if (again) ids.push(again.id);
            else throw insErr;
          } else if (created) {
            ids.push(created.id);
          }
        }
      }

      // Rewrite the join table — wipe & insert (small N per file)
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
        const { error: insErr2 } = await supabase
          .from('asset_tags')
          .insert(rows);
        if (insErr2) throw insErr2;
      }

      toast.success('Tags updated');
    } catch (e) {
      console.error(e);
      patchLocal(fileId, { tags: prev });
      toast.error('Failed to update tags');
    }
  };

  const getDownloadUrl = async (
    fileId: string
  ): Promise<{ url: string; name: string } | null> => {
    try {
      const { data, error } = await supabase
        .from('files')
        .select('storage_path, name')
        .eq('id', fileId)
        .single();
      if (error) throw error;
      const { data: signed, error: sErr } = await supabase.storage
        .from('files')
        .createSignedUrl(data.storage_path, 3600, { download: data.name });
      if (sErr) throw sErr;
      return { url: signed.signedUrl, name: data.name };
    } catch {
      toast.error('Failed to prepare download');
      return null;
    }
  };

  const getPreviewUrl = async (fileId: string): Promise<string | null> => {
    try {
      const { data, error } = await supabase
        .from('files')
        .select('storage_path')
        .eq('id', fileId)
        .single();
      if (error) throw error;
      const { data: signed, error: sErr } = await supabase.storage
        .from('files')
        .createSignedUrl(data.storage_path, 3600);
      if (sErr) throw sErr;
      return signed.signedUrl;
    } catch (e: any) {
      console.error('Failed to get preview url', e);
      toast.error(e?.message || 'Could not load file preview');
      return null;
    }
  };

  const getShareUrl = async (fileId: string): Promise<string | null> => {
    try {
      const { data, error } = await supabase
        .from('files')
        .select('storage_path')
        .eq('id', fileId)
        .single();
      if (error) throw error;
      const { data: signed, error: sErr } = await supabase.storage
        .from('files')
        .createSignedUrl(data.storage_path, 60 * 60 * 24 * 7);
      if (sErr) throw sErr;
      return signed.signedUrl;
    } catch {
      toast.error('Failed to create share link');
      return null;
    }
  };

  const deleteFile = async (fileId: string, storagePath?: string) => {
    const snapshot = store.files;
    removeLocal(fileId);
    try {
      let path = storagePath;
      if (!path) {
        const { data, error } = await supabase
          .from('files')
          .select('storage_path')
          .eq('id', fileId)
          .single();
        if (error) throw error;
        path = data.storage_path;
      }

      const { error: storageError } = await supabase.storage
        .from('files')
        .remove([path!]);
      if (storageError) throw storageError;

      const { error: dbError } = await supabase
        .from('files')
        .delete()
        .eq('id', fileId);
      if (dbError) throw dbError;

      toast.success('File deleted successfully');
    } catch (e) {
      console.error(e);
      // restore
      store.files = snapshot;
      notify();
      toast.error('Failed to delete file');
    }
  };

  return {
    files,
    loading,
    toggleFavorite,
    deleteFile,
    renameFile,
    updateTags,
    getDownloadUrl,
    getShareUrl,
    getPreviewUrl,
    refetch: () => fetchFiles(includeThumbnails),
  };
};

const formatFileSize = (bytes: number): string => {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return Math.round((bytes / Math.pow(k, i)) * 100) / 100 + ' ' + sizes[i];
};

const formatDate = (dateString: string): string => {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return 'just now';
  if (diffMins < 60) return `${diffMins} minutes ago`;
  if (diffHours < 24) return `${diffHours} hours ago`;
  if (diffDays === 1) return '1 day ago';
  if (diffDays < 7) return `${diffDays} days ago`;
  return date.toLocaleDateString();
};
