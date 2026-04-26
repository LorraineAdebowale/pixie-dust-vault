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
import { ListMusic, Plus } from 'lucide-react';
import { usePlaylists } from '@/hooks/usePlaylists';

interface Props {
  fileId: string;
}

/**
 * A nested dropdown sub-menu for adding a file to any playlist.
 * Designed to be dropped inside an existing <DropdownMenuContent>.
 */
export const AddToPlaylistMenu = ({ fileId }: Props) => {
  const { playlists, addToPlaylist, createPlaylist } = usePlaylists();
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [busy, setBusy] = useState(false);

  const userPlaylists = playlists.filter((p) => !p.smart_type);

  const handleCreateAndAdd = async () => {
    const name = newName.trim();
    if (!name) return;
    setBusy(true);
    const pl = await createPlaylist({ title: name });
    if (pl) await addToPlaylist(pl.id, fileId);
    setBusy(false);
    setNewName('');
    setCreateOpen(false);
  };

  return (
    <>
      <DropdownMenuSub>
        <DropdownMenuSubTrigger>
          <ListMusic className="w-4 h-4 mr-2" /> Add to playlist
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent className="max-h-72 overflow-y-auto">
          <DropdownMenuItem
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setCreateOpen(true);
            }}
          >
            <Plus className="w-4 h-4 mr-2" /> New playlist…
          </DropdownMenuItem>
          {userPlaylists.length > 0 && <DropdownMenuSeparator />}
          {userPlaylists.length === 0 ? (
            <div className="px-2 py-1.5 text-xs text-muted-foreground">
              No playlists yet
            </div>
          ) : (
            userPlaylists.map((p) => (
              <DropdownMenuItem
                key={p.id}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  addToPlaylist(p.id, fileId);
                }}
              >
                <ListMusic className="w-4 h-4 mr-2 opacity-60" />
                <span className="truncate">{p.title}</span>
                <span className="ml-auto text-xs text-muted-foreground">
                  {p.item_count}
                </span>
              </DropdownMenuItem>
            ))
          )}
        </DropdownMenuSubContent>
      </DropdownMenuSub>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New playlist</DialogTitle>
          </DialogHeader>
          <Input
            autoFocus
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Playlist name"
            onKeyDown={(e) => e.key === 'Enter' && handleCreateAndAdd()}
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleCreateAndAdd} disabled={busy || !newName.trim()}>
              Create & add
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
};
