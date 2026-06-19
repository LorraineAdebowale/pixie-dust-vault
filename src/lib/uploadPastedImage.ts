import { supabase } from '@/integrations/supabase/client';

/**
 * Upload an in-memory image (from a clipboard paste or screenshot) to the
 * user's storage bucket and return a signed URL suitable for embedding
 * inline inside a note/canvas. Signed for ~1 year so embeds don't decay
 * on a normal use horizon.
 */
export async function uploadPastedImage(
  blob: Blob,
  opts: { filename?: string } = {},
): Promise<{ path: string; url: string } | null> {
  try {
    const { data: userData } = await supabase.auth.getUser();
    if (!userData.user) return null;
    const userId = userData.user.id;
    const ext = (blob.type.split('/')[1] || 'png').replace('jpeg', 'jpg');
    const name = opts.filename || `pasted-${Date.now()}.${ext}`;
    const path = `${userId}/pasted/${crypto.randomUUID()}-${name}`;
    const { error: upErr } = await supabase.storage
      .from('files')
      .upload(path, blob, {
        contentType: blob.type || 'image/png',
        upsert: false,
        cacheControl: '31536000',
      });
    if (upErr) throw upErr;
    const { data: s, error: sErr } = await supabase.storage
      .from('files')
      .createSignedUrl(path, 60 * 60 * 24 * 365);
    if (sErr || !s?.signedUrl) throw sErr ?? new Error('Could not sign URL');
    return { path, url: s.signedUrl };
  } catch (e) {
    console.warn('paste image upload failed', e);
    return null;
  }
}

/**
 * Pull the first image File from a ClipboardEvent (returns null if there
 * is no image in the clipboard payload — text pastes flow through normally).
 */
export function getPastedImageFile(e: ClipboardEvent | React.ClipboardEvent): File | null {
  const items = (e as ClipboardEvent).clipboardData?.items;
  if (!items) return null;
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (it.kind === 'file' && it.type.startsWith('image/')) {
      const f = it.getAsFile();
      if (f) return f;
    }
  }
  return null;
}
