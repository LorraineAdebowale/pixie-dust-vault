import { useState } from 'react';
import {
  DropdownMenuSub,
  DropdownMenuSubTrigger,
  DropdownMenuSubContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { BookOpen, Plus } from 'lucide-react';
import { useTopics } from '@/hooks/useTopics';

interface Props {
  fileId: string;
}

/**
 * Nested dropdown sub-menu for adding a file to a topic. Designed to be
 * dropped inside an existing `<DropdownMenuContent>`. Lists every topic the
 * current user OWNS (subscribed-to topics aren't writable).
 */
export const AddToTopicMenu = ({ fileId }: Props) => {
  const { owned, addAssetsToTopic, createTopic } = useTopics();
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);

  const handleCreateAndAdd = async () => {
    const name = newName.trim();
    if (!name) return;
    setBusy(true);
    const t = await createTopic({ name });
    if (t) await addAssetsToTopic(t.id, [fileId]);
    setBusy(false);
    setNewName('');
    setCreateOpen(false);
  };

  return (
    <>
      <DropdownMenuSub>
        <DropdownMenuSubTrigger>
          <BookOpen className="w-4 h-4 mr-2" /> Add to channel
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent className="max-h-72 overflow-y-auto">
          <DropdownMenuItem
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setCreateOpen(true);
            }}
          >
            <Plus className="w-4 h-4 mr-2" /> New channel…
          </DropdownMenuItem>
          {owned.length > 0 && <DropdownMenuSeparator />}
          {owned.length === 0 ? (
            <div className="px-2 py-1.5 text-xs text-muted-foreground">
              No channels yet
            </div>
          ) : (
            owned.map((t) => (
              <DropdownMenuItem
                key={t.id}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  addAssetsToTopic(t.id, [fileId]);
                }}
              >
                <BookOpen className="w-4 h-4 mr-2 opacity-60" />
                <span className="truncate">{t.name}</span>
                <span className="ml-auto text-xs text-muted-foreground">
                  {t.asset_count}
                </span>
              </DropdownMenuItem>
            ))
          )}
        </DropdownMenuSubContent>
      </DropdownMenuSub>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New channel</DialogTitle>
          </DialogHeader>
          <Input
            autoFocus
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Channel name"
            onKeyDown={(e) => e.key === 'Enter' && handleCreateAndAdd()}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleCreateAndAdd} disabled={busy || !newName.trim()}>
              Create &amp; add
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};
