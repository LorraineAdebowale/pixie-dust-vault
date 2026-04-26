import { useEffect, useMemo, useRef, useState } from 'react';
import { Navbar } from '@/components/Navbar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useNotes, Note, NoteKind } from '@/hooks/useNotes';
import { RichTextEditor } from '@/components/notes/RichTextEditor';
import { NoteCanvas } from '@/components/notes/NoteCanvas';
import { Plus, Search, Trash2, FileText, PenLine, Star, Menu } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { Sheet, SheetContent, SheetTitle, SheetHeader } from '@/components/ui/sheet';
import { useIsMobile } from '@/hooks/use-mobile';

// Extract first meaningful line of text from Tiptap JSON
const extractTitle = (doc: any): string => {
  if (!doc || !doc.content) return '';
  const walk = (node: any): string => {
    if (!node) return '';
    if (node.type === 'text' && typeof node.text === 'string') return node.text;
    if (Array.isArray(node.content)) {
      for (const child of node.content) {
        const t = walk(child);
        if (t.trim()) return t;
      }
    }
    return '';
  };
  for (const block of doc.content) {
    const text = walk(block).trim();
    if (text) return text.slice(0, 80);
  }
  return '';
};

const NotesPage = () => {
  const { notes, loading, createNote, updateNoteMeta, saveNotePayload, loadPayload, deleteNote } = useNotes();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [payload, setPayload] = useState<any>(null);
  const [payloadLoading, setPayloadLoading] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  // Local draft of the title so the user can fully clear the field without
  // it snapping back to the default placeholder mid-edit.
  const [titleDraft, setTitleDraft] = useState<string | null>(null);
  const isMobile = useIsMobile();
  // Notes the user manually renamed this session — stop auto-titling them
  const manualTitles = useRef<Set<string>>(new Set());
  const location = useLocation();
  const navigate = useNavigate();
  const params = useParams<{ id?: string }>();
  // Pending fileId from route state OR URL param — applied once notes load
  const pendingFileId = useRef<string | null>(null);

  const selected: Note | undefined = useMemo(
    () => notes.find((n) => n.id === selectedId),
    [notes, selectedId]
  );

  // Capture routed-in fileId (from /notes/:id or location.state) so
  // auto-select doesn't race ahead.
  useEffect(() => {
    const stateId = (location.state as any)?.fileId;
    const id = params.id || stateId;
    if (id) {
      pendingFileId.current = id;
      if (stateId) {
        // Clear router state so back/forward doesn't re-trigger
        navigate(location.pathname, { replace: true, state: {} });
      }
    }
  }, [location, navigate, params.id]);

  // Apply pending fileId once notes are loaded; otherwise auto-select first
  useEffect(() => {
    if (!notes.length) return;
    if (pendingFileId.current) {
      const match = notes.find((n) => n.id === pendingFileId.current);
      if (match) {
        setSelectedId(match.id);
        pendingFileId.current = null;
        return;
      }
      // Note not found yet — wait for next notes update before falling back
      return;
    }
    if (!selectedId) setSelectedId(notes[0].id);
  }, [notes, selectedId]);

  // Keep the URL in sync with the selected note (deep-linkable)
  useEffect(() => {
    if (!selectedId) return;
    if (params.id === selectedId) return;
    navigate(`/notes/${selectedId}`, { replace: true });
  }, [selectedId, params.id, navigate]);

  // Load payload when selection changes
  useEffect(() => {
    let cancelled = false;
    setTitleDraft(null);
    if (!selected) {
      setPayload(null);
      return;
    }
    setPayloadLoading(true);
    setPayload(null);
    loadPayload(selected).then((p) => {
      if (!cancelled) {
        setPayload(p);
        setPayloadLoading(false);
      }
    });
    return () => { cancelled = true; };
  }, [selectedId]);

  const filtered = notes.filter((n) =>
    n.title.toLowerCase().includes(query.toLowerCase())
  );

  const handleSelect = (id: string) => {
    setSelectedId(id);
    setMobileSidebarOpen(false);
  };

  const handleNew = async (kind: NoteKind) => {
    const n = await createNote(kind);
    if (n) {
      setSelectedId(n.id);
      setPayload({});
      setMobileSidebarOpen(false);
    }
  };

  const handleDelete = async (id: string) => {
    await deleteNote(id);
    manualTitles.current.delete(id);
    if (selectedId === id) setSelectedId(null);
  };

  // Manual rename — disables auto-titling for this note. Keeps an empty
  // string in the local draft so the user can fully clear and retype.
  const handleTitle = (val: string) => {
    if (!selected) return;
    setTitleDraft(val);
    manualTitles.current.add(selected.id);
    // Only commit non-empty values to storage while typing; empty stays local
    // until the user blurs (then we fall back to the default).
    if (val.trim()) {
      updateNoteMeta(selected.id, { title: val });
    }
  };

  const handleTitleBlur = () => {
    if (!selected) return;
    if (titleDraft !== null && !titleDraft.trim()) {
      const fallback = selected.kind === 'canvas' ? 'Untitled Canvas' : 'Untitled Note';
      updateNoteMeta(selected.id, { title: fallback });
      manualTitles.current.delete(selected.id);
    }
    setTitleDraft(null);
  };

  // Editor content change — save payload + maybe auto-title
  const handleContentChange = (json: any) => {
    if (!selected) return;
    saveNotePayload(selected, json);
    if (!manualTitles.current.has(selected.id)) {
      const derived = extractTitle(json);
      const next = derived || 'Untitled Note';
      if (next !== selected.title) {
        updateNoteMeta(selected.id, { title: next });
      }
    }
  };

  const handleCanvasChange = (snap: any) => {
    if (!selected) return;
    saveNotePayload(selected, snap);
  };

  const sidebarContent = (
    <>
      <div className="p-3 border-b border-border/50 space-y-2">
        <div className="flex gap-1">
          <Button onClick={() => handleNew('note')} size="sm" className="flex-1 justify-center gap-1 h-9 sm:h-8">
            <FileText className="w-3.5 h-3.5" /> Note
          </Button>
          <Button onClick={() => handleNew('canvas')} size="sm" variant="secondary" className="flex-1 justify-center gap-1 h-9 sm:h-8">
            <PenLine className="w-3.5 h-3.5" /> Canvas
          </Button>
        </div>
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search…"
            className="h-9 sm:h-8 pl-7 text-sm sm:text-xs"
          />
        </div>
      </div>
      <div className="flex-1 overflow-auto py-1">
        {loading && (
          <div className="px-3 py-2 text-xs text-muted-foreground">Loading…</div>
        )}
        {!loading && filtered.length === 0 && (
          <div className="px-3 py-2 text-xs text-muted-foreground">
            No notes yet
          </div>
        )}
        {filtered.map((n) => {
          const Icon = n.kind === 'canvas' ? PenLine : FileText;
          return (
            <div
              key={n.id}
              className={cn(
                'group w-full flex items-center gap-2 px-3 py-2 sm:py-1.5 text-sm sm:text-xs hover:bg-secondary/50 transition-colors',
                selectedId === n.id && 'bg-secondary/70 border-l-2 border-primary'
              )}
            >
              <button
                onClick={() => handleSelect(n.id)}
                className="flex items-center gap-2 flex-1 min-w-0 text-left"
              >
                <Icon className="w-3.5 h-3.5 sm:w-3 sm:h-3 shrink-0 text-muted-foreground" />
                <span className="truncate flex-1">{n.title}</span>
                {n.favorite && <Star className="w-3 h-3 text-yellow-400 fill-yellow-400 shrink-0" />}
              </button>
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  handleDelete(n.id);
                }}
                className="p-1 -m-1 sm:opacity-0 sm:group-hover:opacity-100 hover:text-destructive transition shrink-0"
                aria-label="Delete"
              >
                <Trash2 className="w-3.5 h-3.5 sm:w-3 sm:h-3" />
              </button>
            </div>
          );
        })}
      </div>
    </>
  );

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="flex h-[calc(100vh-73px)]">
        {/* Desktop sidebar */}
        <aside className="hidden md:flex w-64 border-r border-border/50 flex-col bg-card/30">
          {sidebarContent}
        </aside>

        {/* Mobile sidebar (sheet) */}
        <Sheet open={mobileSidebarOpen} onOpenChange={setMobileSidebarOpen}>
          <SheetContent side="left" className="w-[85vw] max-w-xs p-0 flex flex-col bg-card">
            <SheetHeader className="px-3 py-2 border-b border-border/50">
              <SheetTitle className="text-sm">Notes & Canvases</SheetTitle>
            </SheetHeader>
            {sidebarContent}
          </SheetContent>
        </Sheet>

        {/* Main */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0">
          {selected ? (
            <>
              <div className="flex items-center gap-1 sm:gap-2 px-2 sm:px-4 py-2 border-b border-border/50 shrink-0">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setMobileSidebarOpen(true)}
                  className="md:hidden h-8 w-8 p-0 shrink-0"
                  aria-label="Open notes list"
                >
                  <Menu className="w-4 h-4" />
                </Button>
                <Input
                  value={titleDraft ?? selected.title}
                  onChange={(e) => handleTitle(e.target.value)}
                  onBlur={handleTitleBlur}
                  className="border-0 bg-transparent text-base font-medium px-0 focus-visible:ring-0 h-8 min-w-0"
                  placeholder={selected.kind === 'canvas' ? 'Untitled Canvas' : 'Untitled Note'}
                />
                <span className="hidden sm:inline-block text-[10px] uppercase tracking-wider text-muted-foreground px-2 py-0.5 rounded border border-border/50">
                  {selected.kind}
                </span>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => updateNoteMeta(selected.id, { favorite: !selected.favorite })}
                  className="h-8 w-8 p-0 shrink-0"
                  title={selected.favorite ? 'Unfavorite' : 'Favorite'}
                >
                  <Star className={cn('w-4 h-4 sm:w-3.5 sm:h-3.5', selected.favorite && 'fill-yellow-400 text-yellow-400')} />
                </Button>
              </div>

              <div className="flex-1 min-h-0 h-full relative overflow-hidden">
                {payloadLoading || payload === null ? (
                  <div className="flex items-center justify-center h-full text-xs text-muted-foreground">
                    Loading…
                  </div>
                ) : selected.kind === 'note' ? (
                  <RichTextEditor
                    key={selected.id}
                    value={payload}
                    onChange={handleContentChange}
                  />
                ) : (
                  <NoteCanvas
                    key={selected.id}
                    value={payload}
                    onChange={handleCanvasChange}
                  />
                )}
              </div>
            </>
          ) : (
            <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground text-sm p-4">
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setMobileSidebarOpen(true)}
                className="md:hidden self-start mb-4 gap-2"
              >
                <Menu className="w-4 h-4" /> Browse notes
              </Button>
              <div className="text-center space-y-3 m-auto">
                <FileText className="w-8 h-8 mx-auto opacity-40" />
                <div>Select a note or canvas, or create one</div>
                <div className="flex gap-2 justify-center">
                  <Button onClick={() => handleNew('note')} size="sm" variant="outline">
                    <Plus className="w-3.5 h-3.5 mr-1" /> Note
                  </Button>
                  <Button onClick={() => handleNew('canvas')} size="sm" variant="outline">
                    <Plus className="w-3.5 h-3.5 mr-1" /> Canvas
                  </Button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};

export default NotesPage;
