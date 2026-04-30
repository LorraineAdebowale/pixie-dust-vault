import { useMemo, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import {
  Search,
  FileText,
  Image,
  Video,
  Music,
  Bookmark,
  StickyNote,
  PenLine,
} from 'lucide-react';
import type { FileItem } from '@/components/FileCard';
import { cn } from '@/lib/utils';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  files: FileItem[];
  /** File IDs already in the topic — disabled in the picker. */
  existingIds: string[];
  onAdd: (fileIds: string[]) => Promise<void> | void;
}

const iconFor = (type: FileItem['type']) => {
  switch (type) {
    case 'image': return Image;
    case 'video': return Video;
    case 'audio': return Music;
    case 'bookmark': return Bookmark;
    case 'note': return StickyNote;
    case 'canvas': return PenLine;
    default: return FileText;
  }
};

export const AddFilesToTopicDialog = ({
  open,
  onOpenChange,
  files,
  existingIds,
  onAdd,
}: Props) => {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);

  const existing = useMemo(() => new Set(existingIds), [existingIds]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return files;
    return files.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.tags.some((t) => t.toLowerCase().includes(q))
    );
  }, [files, query]);

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleAdd = async () => {
    if (selected.size === 0) return;
    setBusy(true);
    await onAdd(Array.from(selected));
    setBusy(false);
    setSelected(new Set());
    setQuery('');
    onOpenChange(false);
  };

  const handleClose = (next: boolean) => {
    if (!next) {
      setSelected(new Set());
      setQuery('');
    }
    onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Add assets to topic</DialogTitle>
          <DialogDescription>
            Pick anything from your library — files, notes, canvases, or links.
          </DialogDescription>
        </DialogHeader>

        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by name or tag…"
            className="pl-9"
            autoFocus
          />
        </div>

        <ScrollArea className="h-[320px] -mx-6 px-6 border-y border-border/50">
          {filtered.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-10">
              {files.length === 0 ? 'No files yet — add some first.' : 'No matches.'}
            </p>
          ) : (
            <ul className="divide-y divide-border/40">
              {filtered.map((f) => {
                const Icon = iconFor(f.type);
                const already = existing.has(f.id);
                const isChecked = selected.has(f.id);
                return (
                  <li
                    key={f.id}
                    className={cn(
                      'flex items-center gap-3 py-2 cursor-pointer',
                      already && 'opacity-50 cursor-not-allowed'
                    )}
                    onClick={() => !already && toggle(f.id)}
                  >
                    <Checkbox
                      checked={already || isChecked}
                      disabled={already}
                      onCheckedChange={() => !already && toggle(f.id)}
                      onClick={(e) => e.stopPropagation()}
                    />
                    <Icon className="w-4 h-4 text-muted-foreground shrink-0" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm truncate">{f.name}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        {f.size} • {f.uploadDate}
                      </p>
                    </div>
                    {already && (
                      <Badge variant="outline" className="text-[10px]">
                        Added
                      </Badge>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </ScrollArea>

        <DialogFooter className="sm:justify-between">
          <p className="text-xs text-muted-foreground self-center">
            {selected.size} selected
          </p>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => handleClose(false)}>
              Cancel
            </Button>
            <Button onClick={handleAdd} disabled={busy || selected.size === 0}>
              Add {selected.size > 0 ? `(${selected.size})` : ''}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
