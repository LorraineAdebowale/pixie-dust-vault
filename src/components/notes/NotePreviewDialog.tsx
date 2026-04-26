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
import { ExternalLink, Pencil, Eye, Copy } from 'lucide-react';
import { toast } from 'sonner';

interface NotePreviewDialogProps {
  /** The note/canvas file id (from the `files` table). */
  noteId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Start in edit mode rather than read-only preview. Default false. */
  startInEdit?: boolean;
}

/**
 * Lightweight modal that previews a note or canvas inline (e.g. from a
 * playlist) and lets the user toggle into edit mode without leaving the page.
 * Falls back to a deep link to /notes/:id for the full standalone editor.
 */
export const NotePreviewDialog = ({
  noteId,
  open,
  onOpenChange,
  startInEdit = false,
}: NotePreviewDialogProps) => {
  const { notes, loadPayload, saveNotePayload } = useNotes();
  const [payload, setPayload] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(startInEdit);

  const note: Note | undefined = notes.find((n) => n.id === noteId);

  // Load payload whenever a note is opened
  useEffect(() => {
    if (!open || !note) {
      setPayload(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setEditing(startInEdit);
    loadPayload(note).then((p) => {
      if (!cancelled) {
        setPayload(p ?? {});
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [noteId, open]);

  const handleChange = (next: any) => {
    if (!note) return;
    setPayload(next);
    saveNotePayload(note, next);
  };

  const copyLink = async () => {
    if (!note) return;
    const url = `${window.location.origin}/notes/${note.id}`;
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Link copied');
    } catch {
      toast.error('Could not copy link');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl w-[95vw] h-[90vh] p-0 flex flex-col gap-0 overflow-hidden">
        <DialogHeader className="px-4 sm:px-6 pt-4 pb-3 border-b border-border/50 shrink-0">
          <div className="flex items-center justify-between gap-2 flex-wrap pr-8">
            <DialogTitle className="truncate text-base sm:text-lg">
              {note?.title ?? 'Loading…'}
            </DialogTitle>
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setEditing((v) => !v)}
                className="gap-1.5"
                disabled={!note}
              >
                {editing ? (
                  <>
                    <Eye className="w-3.5 h-3.5" /> View
                  </>
                ) : (
                  <>
                    <Pencil className="w-3.5 h-3.5" /> Edit
                  </>
                )}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={copyLink}
                className="gap-1.5"
                disabled={!note}
                title="Copy link"
              >
                <Copy className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Copy link</span>
              </Button>
              {note && (
                <Button asChild size="sm" variant="outline" className="gap-1.5">
                  <Link to={`/notes/${note.id}`}>
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Open</span>
                  </Link>
                </Button>
              )}
            </div>
          </div>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-hidden relative">
          {!note ? (
            <div className="flex items-center justify-center h-full text-sm text-muted-foreground">
              Note not found.
            </div>
          ) : loading || payload === null ? (
            <div className="flex items-center justify-center h-full text-sm text-muted-foreground">
              Loading…
            </div>
          ) : note.kind === 'note' ? (
            editing ? (
              <RichTextEditor value={payload} onChange={handleChange} />
            ) : (
              <ReadOnlyNote payload={payload} />
            )
          ) : editing ? (
            <NoteCanvas value={payload} onChange={handleChange} />
          ) : (
            <ReadOnlyCanvas payload={payload} />
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

/** Render Tiptap JSON read-only via the editor in non-editable mode. */
const ReadOnlyNote = ({ payload }: { payload: any }) => (
  <div className="h-full overflow-auto pointer-events-none select-text">
    <RichTextEditor value={payload} onChange={() => {}} />
  </div>
);

/** Render canvas snapshot read-only (canvas already supports being viewed). */
const ReadOnlyCanvas = ({ payload }: { payload: any }) => (
  <div className="h-full overflow-auto pointer-events-none">
    <NoteCanvas value={payload} onChange={() => {}} />
  </div>
);
