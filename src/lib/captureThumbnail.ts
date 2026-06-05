import html2canvas from 'html2canvas-pro';
import { supabase } from '@/integrations/supabase/client';

/**
 * Capture a JPEG snapshot of a DOM element and store it as the thumbnail
 * for a `files` row. Intentionally low-fidelity (max 720px wide) so we keep
 * upload size + render cost small. Designed to be called from a debounced
 * autosave flow — never in a tight loop.
 *
 * Errors are swallowed (logged only): a missing thumbnail is never worth
 * surfacing to the user because the TitleThumbnail fallback handles it.
 */
export async function captureAndUploadThumbnail(
  element: HTMLElement | null,
  fileId: string,
  userId: string,
  opts: { maxWidth?: number } = {},
): Promise<string | null> {
  if (!element) return null;
  const maxWidth = opts.maxWidth ?? 720;

  try {
    // Wait one paint so any debounced layout settles before capture
    await new Promise((r) => requestAnimationFrame(() => r(null)));

    const rect = element.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return null;

    const scale = Math.min(1.5, maxWidth / Math.max(rect.width, 1));

    const canvas = await html2canvas(element, {
      backgroundColor: '#0b1020',
      scale,
      useCORS: true,
      logging: false,
      // Cap height so very long notes don't produce huge thumbnails
      height: Math.min(rect.height, rect.width * 1.4),
      windowHeight: Math.min(rect.height, rect.width * 1.4),
    });

    const blob: Blob | null = await new Promise((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.78),
    );
    if (!blob) return null;

    const path = `${userId}/thumbnails/${fileId}.jpg`;
    const { error: upErr } = await supabase.storage
      .from('files')
      .upload(path, blob, {
        contentType: 'image/jpeg',
        upsert: true,
        cacheControl: '60',
      });
    if (upErr) throw upErr;

    const { error: dbErr } = await supabase
      .from('files')
      .update({ thumbnail_path: path })
      .eq('id', fileId);
    if (dbErr) throw dbErr;

    return path;
  } catch (e) {
    console.warn('thumbnail snapshot failed', e);
    return null;
  }
}
