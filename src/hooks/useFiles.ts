import { useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { FileItem } from '@/components/FileCard';
import { toast } from 'sonner';
import { generatePdfThumbnail } from '@/lib/pdfThumbnail';

export const useFiles = () => {
  const [files, setFiles] = useState<FileItem[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchFiles = async () => {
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
            // Bookmarks store the URL in storage as a small JSON blob.
            // The thumbnail_path is a full external URL (e.g., screenshot service).
            try {
              const { data: signed } = await supabase.storage
                .from('files')
                .createSignedUrl(file.storage_path, 3600);
              if (signed?.signedUrl) {
                const res = await fetch(signed.signedUrl);
                const json = await res.json();
                url = json.url;
              }
            } catch {
              // ignore — bookmark will still show without URL
            }
            thumbnail = file.thumbnail_path || undefined;
          } else if (file.thumbnail_path) {
            // Images and PDFs (with generated first-page snapshot) both store
            // a thumbnail_path inside the private bucket — sign it for display.
            const { data: signed } = await supabase.storage
              .from('files')
              .createSignedUrl(file.thumbnail_path, 3600);
            thumbnail = signed?.signedUrl;
          }

          // For canvases AND notes without a thumbnail, fall back to the
          // hero image so cards/sidebar/drag-into-note get a real preview.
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
          };
        })
      );

      setFiles(mappedFiles);

      // Background backfill: for previously uploaded PDFs that have no
      // thumbnail, fetch the file once, render its first page, and store
      // the resulting JPEG as the thumbnail. Runs only for the user's own files.
      void backfillPdfThumbnails(data || []);
    } catch (error: any) {
      toast.error('Failed to fetch files');
      console.error('Error fetching files:', error);
    } finally {
      setLoading(false);
    }
  };

  const backfillPdfThumbnails = async (rows: any[]) => {
    try {
      const { data: userRes } = await supabase.auth.getUser();
      const uid = userRes.user?.id;
      if (!uid) return;
      const candidates = rows.filter(
        (f) =>
          f.user_id === uid &&
          !f.thumbnail_path &&
          f.type === 'document' &&
          /\.pdf$/i.test(f.name || '')
      );
      for (const row of candidates.slice(0, 10)) {
        try {
          const { data: signed } = await supabase.storage
            .from('files')
            .createSignedUrl(row.storage_path, 600);
          if (!signed?.signedUrl) continue;
          const res = await fetch(signed.signedUrl);
          const blob = await res.blob();
          const file = new File([blob], row.name, { type: 'application/pdf' });
          const thumbBlob = await generatePdfThumbnail(file);
          if (!thumbBlob) continue;
          const thumbPath = `${uid}/thumbnails/${row.id}.jpg`;
          const { error: upErr } = await supabase.storage
            .from('files')
            .upload(thumbPath, thumbBlob, { contentType: 'image/jpeg', upsert: true });
          if (upErr) continue;
          await supabase.from('files').update({ thumbnail_path: thumbPath }).eq('id', row.id);
          const { data: thumbSigned } = await supabase.storage
            .from('files')
            .createSignedUrl(thumbPath, 3600);
          if (thumbSigned?.signedUrl) {
            setFiles((prev) =>
              prev.map((f) =>
                f.id === row.id ? { ...f, thumbnail: thumbSigned.signedUrl } : f
              )
            );
          }
        } catch { /* skip this file */ }
      }
    } catch { /* ignore */ }
  };

  const toggleFavorite = async (fileId: string, currentFavorite: boolean) => {
    try {
      const { error } = await supabase
        .from('files')
        .update({ favorite: !currentFavorite })
        .eq('id', fileId);

      if (error) throw error;

      setFiles(files.map(f => 
        f.id === fileId ? { ...f, favorite: !currentFavorite } : f
      ));
      toast.success(currentFavorite ? 'Removed from favorites' : 'Added to favorites');
    } catch (error: any) {
      toast.error('Failed to update favorite');
    }
  };

  const renameFile = async (fileId: string, newName: string) => {
    try {
      const { error } = await supabase
        .from('files')
        .update({ name: newName })
        .eq('id', fileId);
      if (error) throw error;
      setFiles(files.map(f => f.id === fileId ? { ...f, name: newName } : f));
      toast.success('File renamed');
    } catch (e) {
      toast.error('Failed to rename file');
    }
  };

  const updateTags = async (fileId: string, tags: string[]) => {
    try {
      // Normalize: trim, lowercase, dedupe, drop empties
      const normalized = Array.from(
        new Set(tags.map((t) => t.trim().toLowerCase()).filter(Boolean))
      );
      const { error } = await supabase
        .from('files')
        .update({ tags: normalized })
        .eq('id', fileId);
      if (error) throw error;
      setFiles((prev) => prev.map((f) => (f.id === fileId ? { ...f, tags: normalized } : f)));
      toast.success('Tags updated');
    } catch (e) {
      toast.error('Failed to update tags');
    }
  };

  const getDownloadUrl = async (fileId: string): Promise<{ url: string; name: string } | null> => {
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
    } catch (e) {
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
    } catch (e) {
      toast.error('Failed to create share link');
      return null;
    }
  };

  const deleteFile = async (fileId: string, storagePath?: string) => {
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

      setFiles(files.filter(f => f.id !== fileId));
      toast.success('File deleted successfully');
    } catch (error: any) {
      toast.error('Failed to delete file');
    }
  };

  useEffect(() => {
    fetchFiles();

    const channel = supabase
      .channel(`files-changes-${Math.random().toString(36).slice(2)}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'files' },
        () => { fetchFiles(); }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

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
    refetch: fetchFiles,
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

  if (diffMins < 60) return `${diffMins} minutes ago`;
  if (diffHours < 24) return `${diffHours} hours ago`;
  if (diffDays === 1) return '1 day ago';
  if (diffDays < 7) return `${diffDays} days ago`;
  return date.toLocaleDateString();
};
