import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AssetEditor } from '@/components/asset/AssetEditor';
import { NoteCanvas } from '@/components/notes/NoteCanvas';
import { useNotes, type Note } from '@/hooks/useNotes';
import { sanitizeHtml } from '@/lib/sanitizeHtml';
import { useContent } from '@/hooks/useContent';
import { supabase } from '@/integrations/supabase/client';
import { legacyPayloadToHtml } from '@/lib/legacyNote';
import { ExternalLink, Copy, Pencil, Check, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

interface NotePreviewDialogProps {
  noteId: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** If true, opens directly into edit mode. */
  startInEdit?: boolean;
}

/**
 * Preview + inline-edit modal for a note/canvas asset. Notes are
 * editable directly in the dialog using the same Tiptap AssetEditor used on
 * the /c/:slug page. Canvases remain read-only here (full canvas editing
 * still lives on the dedicated page).
 */
export const NotePreviewDialog = ({
  noteId,
  open,
  onOpenChange,
  startInEdit = false,
}: NotePreviewDialogProps) => {
  const { notes, loadPayload } = useNotes();
  const { updateContent } = useContent();
  const navigate = useNavigate();
  const note: Note | undefined = notes.find((n) => n.id === noteId);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState<string>('');
  const [html, setHtml] = useState<string>('');
  const [draftHtml, setDraftHtml] = useState<string>('');
  const [draftTitle, setDraftTitle] = useState<string>('');
  const [canvasPayload, setCanvasPayload] = useState<any>(null);
  const [slug, setSlug] = useState<string | null>(null);
  const [kind, setKind] = useState<string>('note');

  useEffect(() => {
    if (!open || !noteId) {
      setHtml('');
      setDraftHtml('');
      setCanvasPayload(null);
      setTitle('');
      setDraftTitle('');
      setSlug(null);
      setEditing(false);
      return;
    }
    let cancelled = false;
    setLoading(true);

    (async () => {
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
      setDraftTitle(row.name ?? '');
      setSlug(row.slug ?? null);
      const k = (row.kind ?? row.type) as string;
      setKind(k);

      if (k === 'canvas') {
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
        let resolved = '';
        if (row.body && row.body.trim()) {
          resolved = row.body;
        } else if (note) {
          const legacy = await loadPayload(note);
          resolved = legacyPayloadToHtml(legacy);
        }
        if (!cancelled) {
          setHtml(resolved);
          setDraftHtml(resolved);
          setEditing(startInEdit && k !== 'canvas');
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

  const startEdit = () => {
    setDraftHtml(html);
    setDraftTitle(title);
    setEditing(true);
  };

  // --- Autosave ---------------------------------------------------------
  // Debounce draft changes and persist to the database. We track the last
  // saved snapshot so we don't redundantly write the same content, and we
  // expose an imperative `flushSave` for close/unmount.
  const savedRef = useRef<{ html: string; title: string }>({ html: '', title: '' });
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [savedAt, setSavedAt] = useState<Date | null>(null);

  // Reset the saved snapshot whenever the loaded content changes.
  useEffect(() => {
    savedRef.current = { html, title };
  }, [noteId, html, title]); // eslint-disable-line react-hooks/exhaustive-deps

  const persist = async (nextHtml: string, nextTitle: string) => {
    if (!noteId) return;
    const cleanTitle = nextTitle.trim() || 'Untitled';
    if (
      nextHtml === savedRef.current.html &&
      cleanTitle === (savedRef.current.title || '').trim()
    ) {
      return;
    }
    setSaving(true);
    const ok = await updateContent(noteId, {
      name: cleanTitle,
      body: nextHtml,
    });
    setSaving(false);
    if (ok) {
      savedRef.current = { html: nextHtml, title: cleanTitle };
      setHtml(nextHtml);
      setTitle(cleanTitle);
      setSavedAt(new Date());
    }
  };

  // Debounced autosave on draft changes (only while editing).
  useEffect(() => {
    if (!editing || !noteId) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      persist(draftHtml, draftTitle);
    }, 800);
    return () => {
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftHtml, draftTitle, editing, noteId]);

  // Flush pending save on dialog close / unmount.
  const flushSave = async () => {
    if (saveTimer.current) {
      clearTimeout(saveTimer.current);
      saveTimer.current = null;
    }
    if (editing) await persist(draftHtml, draftTitle);
  };

  const handleOpenChange = async (next: boolean) => {
    if (!next) await flushSave();
    onOpenChange(next);
  };

  const finishEditing = async () => {
    await flushSave();
    setEditing(false);
  };

  const savedLabel = (() => {
    if (saving) return 'Saving…';
    if (!savedAt) return 'Autosave on';
    const diff = Math.max(0, Math.floor((Date.now() - savedAt.getTime()) / 1000));
    if (diff < 5) return 'Saved';
    if (diff < 60) return `Saved ${diff}s ago`;
    return `Saved ${Math.floor(diff / 60)}m ago`;
  })();

  const isCanvas = kind === 'canvas';

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-5xl w-[95vw] h-[90vh] p-0 flex flex-col gap-0 overflow-hidden">
        <DialogHeader className="px-4 sm:px-6 pt-4 pb-3 border-b border-border/50 shrink-0">
          <div className="flex items-center justify-between gap-2 flex-wrap pr-8">
            {editing ? (
              <Input
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder="Untitled"
                className="h-9 max-w-md text-base font-semibold"
              />
            ) : (
              <DialogTitle className="truncate text-base sm:text-lg">
                {title || note?.title || 'Loading…'}
              </DialogTitle>
            )}
            <div className="flex items-center gap-1.5">
              {!editing && !isCanvas && !loading && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={startEdit}
                  className="gap-1.5"
                  disabled={!noteId}
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Edit</span>
                </Button>
              )}
              {editing && (
                <>
                  <span
                    className="hidden sm:inline-flex items-center gap-1.5 text-xs text-muted-foreground px-2"
                    aria-live="polite"
                  >
                    {saving ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                    )}
                    {savedLabel}
                  </span>
                  <Button
                    size="sm"
                    onClick={finishEditing}
                    className="gap-1.5"
                    disabled={saving}
                  >
                    <Check className="w-3.5 h-3.5" />
                    Done
                  </Button>
                </>
              )}
              {!editing && (
                <>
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
                    <Button asChild size="sm" variant="ghost" className="gap-1.5">
                      <Link to={`/c/${slug ?? noteId}`}>
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Full page</span>
                      </Link>
                    </Button>
                  )}
                </>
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
            <div className="relative h-full overflow-auto">
              <div className="pointer-events-none h-full">
                <NoteCanvas value={canvasPayload ?? {}} onChange={() => {}} />
              </div>
              <div
                className="absolute inset-0 cursor-pointer"
                onDoubleClick={async () => {
                  await flushSave();
                  onOpenChange(false);
                  navigate(`/c/${slug ?? noteId}?edit=1`);
                }}
                title="Double-click to edit"
              />
            </div>
          ) : editing ? (
            <div className="max-w-3xl mx-auto px-6 py-6">
              <AssetEditor value={draftHtml} onChange={setDraftHtml} />
            </div>
          ) : html ? (
            <article
              className="asset-body asset-body--blog max-w-3xl mx-auto px-6 py-8"
              onDoubleClick={startEdit}
              title="Double-click to edit"
            >
              <div
                className="asset-rendered"
                dangerouslySetInnerHTML={{ __html: sanitizeHtml(html) }}
              />
            </article>
          ) : (
            <div className="flex flex-col items-center justify-center h-full gap-3 text-sm text-muted-foreground">
              <p>This note is empty.</p>
              <Button size="sm" variant="outline" onClick={startEdit} className="gap-1.5">
                <Pencil className="w-3.5 h-3.5" />
                Start writing
              </Button>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
