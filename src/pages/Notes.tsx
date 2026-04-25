import { useEffect, useMemo, useRef, useState } from 'react';
import { Navbar } from '@/components/Navbar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useNotes, Note } from '@/hooks/useNotes';
import { RichTextEditor } from '@/components/notes/RichTextEditor';
import { NoteCanvas } from '@/components/notes/NoteCanvas';
import { Plus, Search, Trash2, FileText, PenLine, Star } from 'lucide-react';
import { cn } from '@/lib/utils';

type Tab = 'editor' | 'canvas';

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
  const { notes, loading, createNote, updateNote, deleteNote } = useNotes();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('editor');
  const [query, setQuery] = useState('');
  // Notes the user manually renamed this session — stop auto-titling them
  const manualTitles = useRef<Set<string>>(new Set());

  const selected: Note | undefined = useMemo(
    () => notes.find((n) => n.id === selectedId),
    [notes, selectedId]
  );

  // Auto-select the first note
  useEffect(() => {
    if (!selectedId && notes.length) setSelectedId(notes[0].id);
  }, [notes, selectedId]);

  const filtered = notes.filter((n) =>
    n.title.toLowerCase().includes(query.toLowerCase())
  );

  const handleNew = async () => {
    const n = await createNote();
    if (n) {
      setSelectedId(n.id);
      setTab('editor');
    }
  };

  const handleDelete = async (id: string) => {
    await deleteNote(id);
    manualTitles.current.delete(id);
    if (selectedId === id) setSelectedId(null);
  };

  // Manual rename — disables auto-titling for this note
  const handleTitle = (val: string) => {
    if (!selected) return;
    manualTitles.current.add(selected.id);
    updateNote(selected.id, { title: val || 'Untitled Note' });
  };

  // Auto-title from content when user hasn't manually renamed
  const handleContentChange = (json: any) => {
    if (!selected) return;
    const patch: Partial<Note> = { content: json };
    if (!manualTitles.current.has(selected.id)) {
      const derived = extractTitle(json);
      const next = derived || 'Untitled Note';
      if (next !== selected.title) {
        patch.title = next;
      }
    }
    updateNote(selected.id, patch);
  };

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="flex h-[calc(100vh-73px)]">
        {/* Sidebar */}
        <aside className="w-64 border-r border-border/50 flex flex-col bg-card/30">
          <div className="p-3 border-b border-border/50 space-y-2">
            <Button onClick={handleNew} size="sm" className="w-full justify-start gap-2">
              <Plus className="w-3.5 h-3.5" /> New note
            </Button>
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search notes…"
                className="h-8 pl-7 text-xs"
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
            {filtered.map((n) => (
              <button
                key={n.id}
                onClick={() => setSelectedId(n.id)}
                className={cn(
                  'group w-full text-left px-3 py-1.5 text-xs flex items-center gap-2 hover:bg-secondary/50 transition-colors',
                  selectedId === n.id && 'bg-secondary/70 border-l-2 border-primary'
                )}
              >
                <FileText className="w-3 h-3 shrink-0 text-muted-foreground" />
                <span className="truncate flex-1">{n.title}</span>
                {n.favorite && <Star className="w-3 h-3 text-yellow-400 fill-yellow-400" />}
                <Trash2
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDelete(n.id);
                  }}
                  className="w-3 h-3 opacity-0 group-hover:opacity-100 hover:text-destructive transition"
                />
              </button>
            ))}
          </div>
        </aside>

        {/* Main */}
        <main className="flex-1 flex flex-col min-w-0">
          {selected ? (
            <>
              <div className="flex items-center gap-2 px-4 py-2 border-b border-border/50">
                <Input
                  value={selected.title}
                  onChange={(e) => handleTitle(e.target.value)}
                  className="border-0 bg-transparent text-base font-medium px-0 focus-visible:ring-0 h-8"
                  placeholder="Untitled Note"
                />
                <div className="flex items-center rounded-md border border-border/50 overflow-hidden">
                  <button
                    onClick={() => setTab('editor')}
                    className={cn(
                      'px-2.5 py-1 text-xs flex items-center gap-1 transition',
                      tab === 'editor' ? 'bg-primary/20 text-primary' : 'hover:bg-secondary/50'
                    )}
                  >
                    <FileText className="w-3 h-3" /> Editor
                  </button>
                  <button
                    onClick={() => setTab('canvas')}
                    className={cn(
                      'px-2.5 py-1 text-xs flex items-center gap-1 transition border-l border-border/50',
                      tab === 'canvas' ? 'bg-primary/20 text-primary' : 'hover:bg-secondary/50'
                    )}
                  >
                    <PenLine className="w-3 h-3" /> Canvas
                  </button>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => updateNote(selected.id, { favorite: !selected.favorite })}
                  className="h-7 w-7 p-0"
                  title={selected.favorite ? 'Unfavorite' : 'Favorite'}
                >
                  <Star className={cn('w-3.5 h-3.5', selected.favorite && 'fill-yellow-400 text-yellow-400')} />
                </Button>
              </div>

              <div className="flex-1 relative overflow-hidden">
                {tab === 'editor' ? (
                  <RichTextEditor
                    key={selected.id}
                    value={selected.content}
                    onChange={(json) => updateNote(selected.id, { content: json })}
                  />
                ) : (
                  <NoteCanvas
                    key={selected.id}
                    value={selected.canvas}
                    onChange={(snap) => updateNote(selected.id, { canvas: snap })}
                  />
                )}
              </div>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm">
              <div className="text-center space-y-3">
                <FileText className="w-8 h-8 mx-auto opacity-40" />
                <div>Select a note or create a new one</div>
                <Button onClick={handleNew} size="sm" variant="outline">
                  <Plus className="w-3.5 h-3.5 mr-1" /> New note
                </Button>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};

export default NotesPage;
