import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { AudioPlayer } from '@/components/content/AudioPlayer';
import { NoteCanvas } from '@/components/notes/NoteCanvas';
import { AssetEditor } from '@/components/asset/AssetEditor';
import { useContent } from '@/hooks/useContent';
import { useFiles } from '@/hooks/useFiles';
import { supabase } from '@/integrations/supabase/client';
import { legacyPayloadToHtml } from '@/lib/legacyNote';
import { sanitizeHtml } from '@/lib/sanitizeHtml';
import {
  ExternalLink,
  Download,
  Loader2,
  FileText,
  Pencil,
  Check,
  Copy,
} from 'lucide-react';
import { toast } from 'sonner';
import type { FileItem } from '@/components/FileCard';

interface Props {
  file: FileItem | null;
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

/**
 * Unified preview modal for ANY asset kind:
 *   - image / video / audio / pdf / document → inline preview
 *   - note → rendered HTML (with quick-edit)
 *   - canvas → read-only NoteCanvas
 *   - bookmark → opens externally (handled by callers; here we still
 *     show a friendly card with an "Open link" button)
 *
 * Replaces the previous behaviour of navigating to /c/:slug.
 */
export const AssetPreviewDialog = ({ file, open, onOpenChange }: Props) => {
  const { loadPayload, updateContent } = useContent();
  const navigate = useNavigate();
  const { getPreviewUrl, getDownloadUrl } = useFiles({ enabled: false });

  const [loading, setLoading] = useState(false);
  const [assetUrl, setAssetUrl] = useState<string | null>(null);
  const [html, setHtml] = useState<string>('');
  const [draftHtml, setDraftHtml] = useState<string>('');
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [canvasPayload, setCanvasPayload] = useState<any>(null);

  useEffect(() => {
    if (!open || !file) {
      setAssetUrl(null);
      setHtml('');
      setDraftHtml('');
      setCanvasPayload(null);
      setEditing(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    (async () => {
      // Notes/canvas → load body / payload from DB
      if (file.type === 'note' || file.type === 'canvas') {
        const { data: row } = await supabase
          .from('files')
          .select('id, name, body, storage_path, kind, type')
          .eq('id', file.id)
          .maybeSingle();

        if (cancelled) return;

        if (file.type === 'canvas') {
          if (row?.storage_path) {
            try {
              const { data: signed } = await supabase.storage
                .from('files')
                .createSignedUrl(row.storage_path, 3600);
              if (signed?.signedUrl) {
                const res = await fetch(signed.signedUrl);
                const json = await res.json();
                if (!cancelled) setCanvasPayload(json);
              }
            } catch {
              if (!cancelled) setCanvasPayload({});
            }
          }
        } else {
          let resolved = row?.body ?? '';
          if (!resolved || !resolved.trim()) {
            const legacy = await loadPayload({ id: file.id } as any);
            resolved = legacyPayloadToHtml(legacy);
          }
          if (!cancelled) {
            setHtml(resolved);
            setDraftHtml(resolved);
          }
        }
      } else if (
        file.type === 'image' ||
        file.type === 'video' ||
        file.type === 'audio' ||
        file.type === 'document'
      ) {
        const url = await getPreviewUrl(file.id);
        if (!cancelled) setAssetUrl(url);
      }
      if (!cancelled) setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [file?.id, open]);

  if (!file) return null;

  const isPdf = file.type === 'document' && /\.pdf$/i.test(file.name);
  const target = `/c/${file.slug || file.id}`;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${target}`);
      toast.success('Link copied');
    } catch {
      toast.error('Could not copy');
    }
  };

  const handleDownload = async () => {
    const res = await getDownloadUrl(file.id);
    if (!res) return;
    const a = document.createElement('a');
    a.href = res.url;
    a.download = res.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const saveNote = async () => {
    setSaving(true);
    const ok = await updateContent(file.id, { body: draftHtml });
    setSaving(false);
    if (ok) {
      setHtml(draftHtml);
      setEditing(false);
      toast.success('Saved');
    }
  };

  const renderBody = () => {
    if (loading) {
      return (
        <div className="flex items-center justify-center h-full text-muted-foreground gap-2">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading…
        </div>
      );
    }

    if (file.type === 'bookmark') {
      return (
        <div className="flex flex-col items-center justify-center h-full gap-4 p-8 text-center">
          <ExternalLink className="w-14 h-14 text-pink-400" />
          <div>
            <p className="font-medium">{file.name}</p>
            <p className="text-xs text-muted-foreground break-all max-w-md">
              {file.url}
            </p>
          </div>
          {file.url && (
            <Button
              onClick={() => window.open(file.url, '_blank', 'noopener,noreferrer')}
              className="gap-2"
            >
              <ExternalLink className="w-4 h-4" /> Open link
            </Button>
          )}
        </div>
      );
    }

    if (file.type === 'image' && assetUrl) {
      return (
        <div className="flex items-center justify-center h-full bg-black/30 p-4">
          <img
            src={assetUrl}
            alt={file.name}
            className="max-w-full max-h-full object-contain rounded-lg shadow-2xl"
          />
        </div>
      );
    }

    if (file.type === 'video' && assetUrl) {
      return (
        <div className="flex items-center justify-center h-full bg-black p-2">
          <video
            src={assetUrl}
            controls
            autoPlay
            className="max-w-full max-h-full rounded-lg"
          />
        </div>
      );
    }

    if (file.type === 'audio' && assetUrl) {
      return (
        <div className="flex items-center justify-center h-full p-8">
          <div className="w-full max-w-2xl">
            <AudioPlayer src={assetUrl} title={file.name} />
          </div>
        </div>
      );
    }

    if (isPdf && assetUrl) {
      return (
        <iframe
          src={`${assetUrl}#view=FitH&toolbar=1`}
          title={file.name}
          className="w-full h-full bg-white"
        />
      );
    }

    if (file.type === 'document') {
      return (
        <div className="flex flex-col items-center justify-center h-full gap-4 p-8 text-center">
          <FileText className="w-14 h-14 text-blue-400" />
          <div>
            <p className="font-medium">{file.name}</p>
            <p className="text-xs text-muted-foreground">
              Tap download to open this one in full.
            </p>
          </div>
          <Button onClick={handleDownload} className="gap-2">
            <Download className="w-4 h-4" /> Download
          </Button>
        </div>
      );
    }

    if (file.type === 'canvas') {
      const goEdit = () => {
        onOpenChange(false);
        navigate(`/c/${file.slug || file.id}?edit=1`);
      };
      return (
        <div className="relative h-full overflow-auto">
          <div className="pointer-events-none h-full">
            <NoteCanvas value={canvasPayload ?? {}} onChange={() => {}} />
          </div>
          <div
            className="absolute inset-0 cursor-pointer"
            onDoubleClick={goEdit}
            title="Double-click to edit"
          />
        </div>
      );
    }

    if (file.type === 'note') {
      if (editing) {
        return (
          <div className="max-w-3xl mx-auto px-6 py-6">
            <AssetEditor value={draftHtml} onChange={setDraftHtml} />
          </div>
        );
      }
      if (html && html.trim()) {
        return (
          <article
            className="asset-body asset-body--blog max-w-3xl mx-auto px-6 py-8"
            onDoubleClick={() => setEditing(true)}
            title="Double-click to edit"
          >
            <div
              className="asset-rendered"
              dangerouslySetInnerHTML={{ __html: sanitizeHtml(html) }}
            />
          </article>
        );
      }
      return (
        <div className="flex flex-col items-center justify-center h-full gap-3 text-sm text-muted-foreground">
          <p>This note is empty.</p>
          <Button size="sm" variant="outline" onClick={() => setEditing(true)} className="gap-1.5">
            <Pencil className="w-3.5 h-3.5" /> Start writing
          </Button>
        </div>
      );
    }

    return null;
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl w-[95vw] h-[90vh] p-0 flex flex-col gap-0 overflow-hidden">
        <DialogHeader className="px-4 sm:px-6 pt-4 pb-3 border-b border-border/50 shrink-0">
          <div className="flex items-center justify-between gap-2 pr-8">
            <DialogTitle className="truncate text-base sm:text-lg">
              {file.name}
            </DialogTitle>
            <div className="flex items-center gap-1.5">
              {file.type === 'note' && !editing && (
                <Button size="sm" variant="outline" onClick={() => setEditing(true)} className="gap-1.5">
                  <Pencil className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Edit</span>
                </Button>
              )}
              {file.type === 'note' && editing && (
                <Button size="sm" onClick={saveNote} disabled={saving} className="gap-1.5">
                  {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  Done
                </Button>
              )}
              {file.type !== 'bookmark' && (
                <Button size="sm" variant="ghost" onClick={copyLink} className="gap-1.5" title="Copy link">
                  <Copy className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Copy link</span>
                </Button>
              )}
              {file.type !== 'bookmark' && (
                <Button asChild size="sm" variant="ghost" className="gap-1.5">
                  <Link to={target} onClick={() => onOpenChange(false)}>
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Full page</span>
                  </Link>
                </Button>
              )}
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-auto">{renderBody()}</div>
      </DialogContent>
    </Dialog>
  );
};
