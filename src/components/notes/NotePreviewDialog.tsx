import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { RichTextEditor } from '@/components/notes/RichTextEditor';
import { NoteCanvas } from '@/components/notes/NoteCanvas';
import { useNotes, type Note } from '@/hooks/useNotes';
import { supabase } from '@/integrations/supabase/client';
import { legacyPayloadToHtml } from '@/lib/legacyNote';
import { ExternalLink, Copy } from 'lucide-react';
import { toast } from 'sonner';

interface NotePreviewDialogProps {
  /** The note/canvas file id (from the `files` table). */
  noteId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** @deprecated edits now happen on the full /c/:slug page. */
  startInEdit?: boolean;
}

/**
 * Read-only preview modal for a note or canvas. Always pulls the freshest
 * data from the `files` row so HTML written by the new Universal Content
 * editor (`files.body`) is shown. Falls back to legacy JSON-in-Storage
 * payloads for old notes that haven't been migrated yet. Editing is
 * delegated to the full /c/:slug page via the "Open" button.
 */
export const NotePreviewDialog = ({
  noteId,
  open,
  onOpenChange,
}: NotePreviewDialogProps) => {
  const { notes, loadPayload } = useNotes();
  const note: Note | undefined = notes.find((n) => n.id === noteId);

  const [loading, setLoading] = useState(false);
  const [title, setTitle] = useState<string>('');
  /** Rendered HTML for notes (preferred path). */
  const [html, setHtml] = useState<string>('');
  /** Canvas JSON payload (canvases still live in Storage). */
  const [canvasPayload, setCanvasPayload] = useState<any>(null);
  const [slug, setSlug] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !noteId) {
      setHtml('');
      setCanvasPayload(null);
      setTitle('');
      setSlug(null);
      return;
    }
    let cancelled = false;
    setLoading(true);

    (async () => {
      // Always re-fetch the file row so we have the latest body / name.
      const { data: row, error } = await supabase
        .from('files')
        .select('id, name, type, kind, body, storage_path, slug')
        .eq('id', noteId)
        .maybeSingle();

      if (cancelled) return;

      if (error || !row) {
        setLoading(false);
        return;
      }

      setTitle(row.name ?? '');
      setSlug(row.slug ?? null);

      const kind = (row.kind ?? row.type) as string;

      if (kind === 'canvas') {
        // Canvases still load their payload from Storage.
        if (note) {
          const p = await loadPayload(note);
          if (!cancelled) setCanvasPayload(p ?? {});
        } else if (row.storage_path) {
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
        // Note / lesson — prefer fresh HTML body, fall back to legacy JSON.
        if (row.body && row.body.trim()) {
          setHtml(row.body);
        } else if (note) {
          const legacy = await loadPayload(note);
          if (!cancelled) setHtml(legacyPayloadToHtml(legacy));
        }
      }

      if (!cancelled) setLoading(false);
    })();

    return () => {
      cancelled = true;
    };
  }, [noteId, open]); // eslint-disable-line react-hooks/exhaustive-deps

  const copyLink = async () => {
    if (!noteId) return;
    const url = `${window.location.origin}/c/${slug ?? noteId}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Link copied');
    } catch {
      toast.error('Could not copy link');
    }
  };

  const isCanvas =
    (note?.kind ?? '') === 'canvas' || canvasPayload !== null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl w-[95vw] h-[90vh] p-0 flex flex-col gap-0 overflow-hidden">
        <DialogHeader className="px-4 sm:px-6 pt-4 pb-3 border-b border-border/50 shrink-0">
          <div className="flex items-center justify-between gap-2 flex-wrap pr-8">
            <DialogTitle className="truncate text-base sm:text-lg">
              {title || note?.title || 'Loading…'}
            </DialogTitle>
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="ghost"
                onClick={copyLink}
                className="gap-1.5"
                disabled={!noteId}
                title="Copy link"
              >
                <Copy className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Copy link</span>
              </Button>
              {noteId && (
                <Button asChild size="sm" variant="outline" className="gap-1.5">
                  <Link to={`/c/${slug ?? noteId}`}>
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Open & edit</span>
                  </Link>
                </Button>
              )}
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-auto relative">
          {!noteId ? (
            <div className="flex items-center justify-center h-full text-sm text-muted-foreground">
              Not found.
            </div>
          ) : loading ? (
            <div className="flex items-center justify-center h-full text-sm text-muted-foreground">
              Loading…
            </div>
          ) : isCanvas ? (
            <div className="h-full overflow-auto pointer-events-none">
              <NoteCanvas value={canvasPayload ?? {}} onChange={() => {}} />
            </div>
          ) : html ? (
            <article
              className="prose prose-invert max-w-3xl mx-auto px-6 py-8"
              style={{ fontFamily: 'Merriweather, Georgia, serif' }}
              dangerouslySetInnerHTML={{ __html: html }}
            />
          ) : (
            <div className="flex items-center justify-center h-full text-sm text-muted-foreground">
              This note is empty.
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
