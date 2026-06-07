import { useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Download,
  Share,
  Heart,
  MoreVertical,
  FileText,
  Image,
  Video,
  Music,
  Trash2,
  Pencil,
  Play,
  Tag as TagIcon,
  Bookmark,
  ExternalLink,
  StickyNote,
  PenLine,
  Lock,
  Unlock,
} from "lucide-react";
import { useVault } from "@/hooks/useVault";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { TagEditor } from "@/components/TagEditor";

import { TitleThumbnail } from "@/components/TitleThumbnail";
import { cn } from "@/lib/utils";

export interface FileItem {
  id: string;
  name: string;
  type: 'image' | 'document' | 'video' | 'audio' | 'bookmark' | 'note' | 'canvas';
  size: string;
  uploadDate: string;
  thumbnail?: string;
  tags: string[];
  favorite: boolean;
  /** Only set for bookmarks — the external URL to navigate to. */
  url?: string;
  /** Universal Asset slug (preferred over id for /c/:slug links). */
  slug?: string | null;
  /** Optional hero image — used as canvas drag-snapshot. */
  heroImage?: string | null;
  /** Draft/published status for the universal content row. */
  status?: 'draft' | 'published';
  /** Short plain-text preview (notes/canvases) for fallback thumbnails. */
  bodySnippet?: string | null;
  /** Confidential — must be unlocked via PIN to view. */
  locked?: boolean;
}

interface FileCardProps {
  file: FileItem;
  className?: string;
  style?: React.CSSProperties;
  /** All known tags across the user's library, used for autocomplete in the tag editor. */
  allTags?: string[];
  onToggleFavorite?: (file: FileItem) => void;
  onDownload?: (file: FileItem) => void;
  onShare?: (file: FileItem) => void;
  onDelete?: (file: FileItem) => void;
  onRename?: (file: FileItem, newName: string) => void;
  onPreview?: (file: FileItem) => void;
  onUpdateTags?: (file: FileItem, tags: string[]) => void | Promise<void>;
  /** Toggle the LOCKED flag on this file. */
  onToggleLocked?: (file: FileItem, locked: boolean) => void | Promise<void>;
  /** Locked-tag lookup so cards inherit lock from any tag. */
  lockedTagNames?: Set<string>;
}

const getFileIcon = (type: FileItem['type']) => {
  switch (type) {
    case 'image': return Image;
    case 'document': return FileText;
    case 'video': return Video;
    case 'audio': return Music;
    case 'bookmark': return Bookmark;
    case 'note': return StickyNote;
    case 'canvas': return PenLine;
    default: return FileText;
  }
};

const getTypeColor = (type: FileItem['type']) => {
  switch (type) {
    case 'image': return 'text-green-400';
    case 'document': return 'text-blue-400';
    case 'video': return 'text-purple-400';
    case 'audio': return 'text-orange-400';
    case 'bookmark': return 'text-pink-400';
    case 'note': return 'text-yellow-400';
    case 'canvas': return 'text-cyan-400';
    default: return 'text-gray-400';
  }
};

export const FileCard = ({
  file,
  className,
  style,
  allTags = [],
  onToggleFavorite,
  onDownload,
  onShare,
  onDelete,
  onRename,
  onPreview,
  onUpdateTags,
  onToggleLocked,
  lockedTagNames,
}: FileCardProps) => {
  const [isHovered, setIsHovered] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [tagsOpen, setTagsOpen] = useState(false);
  const [newName, setNewName] = useState(file.name);
  const { isUnlocked, requireUnlock } = useVault();
  const navigate = useNavigate();

  const tagLocked = !!file.tags?.some((t) =>
    lockedTagNames?.has(t.toLowerCase())
  );
  const isLocked = !!file.locked || tagLocked;
  const obscure = isLocked && !isUnlocked;

  const Icon = getFileIcon(file.type);

  const stop = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
  };

  // Drag payload — every uploaded file is a "Universal Asset". Images and
  // canvases (with a hero/snapshot) embed inline in the Tiptap editor; PDFs /
  // documents / video / audio / bookmarks become a styled FileCard node
  // (icon + filename) that opens the asset's content page.
  const handleDragStart = (e: React.DragEvent) => {
    const origin = window.location.origin;
    const slugOrId = file.slug || file.id;
    const isImage = file.type === 'image' && !!file.thumbnail;
    // Canvas with a stored hero image → drag as image so it embeds visually.
    const isCanvasSnap = file.type === 'canvas' && !!file.heroImage;
    const imageSrc = isImage ? file.thumbnail! : isCanvasSnap ? file.heroImage! : null;
    const target = imageSrc ?? `${origin}/c/${slugOrId}`;
    const kind: string = imageSrc
      ? 'image'
      : file.type === 'note' || file.type === 'canvas'
      ? 'note' // hyperlink for write/draw without snapshot
      : file.type === 'bookmark'
      ? 'bookmark'
      : file.type === 'video'
      ? 'video'
      : file.type === 'audio'
      ? 'audio'
      : 'document'; // pdf and other uploads
    const payload = {
      id: file.id,
      name: file.name,
      url: target,
      kind,
      size: file.size,
      slug: file.slug ?? null,
    };
    e.dataTransfer.setData('application/x-lovable-asset', JSON.stringify(payload));
    e.dataTransfer.setData('text/uri-list', target);
    e.dataTransfer.setData('text/plain', file.name);
    e.dataTransfer.effectAllowed = 'copyLink';
  };

  // Text-based files (notes, canvases, documents) support double-click to
  // jump straight into edit mode. Single-click still opens the preview, but
  // is deferred briefly so a double-click can cancel it.
  const isTextFile =
    file.type === 'note' || file.type === 'canvas' || file.type === 'document';
  const clickTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const openPreview = () => {
    if (obscure) {
      requireUnlock();
      return;
    }
    if (file.type === 'bookmark') {
      if (file.url) window.open(file.url, '_blank', 'noopener,noreferrer');
      return;
    }
    onPreview?.(file);
  };

  const handleCardClick = () => {
    if (!isTextFile) {
      openPreview();
      return;
    }
    if (clickTimer.current) clearTimeout(clickTimer.current);
    clickTimer.current = setTimeout(() => {
      clickTimer.current = null;
      openPreview();
    }, 220);
  };

  const handleCardDoubleClick = (e: React.MouseEvent) => {
    if (!isTextFile) return;
    if (clickTimer.current) {
      clearTimeout(clickTimer.current);
      clickTimer.current = null;
    }
    if (obscure) {
      requireUnlock();
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    navigate(`/c/${file.slug || file.id}?edit=1`);
  };

  return (
    <>
      <Card
        className={cn(
          "glass-card overflow-hidden transition-all duration-300 animate-scale-in",
          "hover:scale-105 cursor-pointer group",
          className
        )}
        style={style}
        draggable={!obscure}
        onDragStart={obscure ? (e) => e.preventDefault() : handleDragStart}
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        onClick={handleCardClick}
        onDoubleClick={handleCardDoubleClick}
      >
        {/* Thumbnail/Preview Area */}
        <div className="relative aspect-square bg-muted/20 overflow-hidden">
          <div className={cn(obscure && 'blur-2xl scale-110')}>
            {file.type === 'image' && file.thumbnail ? (
              <img
                src={file.thumbnail}
                alt={obscure ? 'Locked' : file.name}
                loading="lazy"
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-110"
              />
            ) : (
              // Skip stored hero/canvas snapshots in the grid — they tank load
              // performance. Show the friendly TitleThumbnail tile instead so
              // the wall stays scannable and fast.
              <TitleThumbnail file={file} />
            )}
          </div>

          {obscure && (
            <button
              type="button"
              onClick={(e) => { stop(e); requireUnlock(); }}
              className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2 bg-background/40 backdrop-blur-md text-foreground"
              title="Locked — tap to unlock"
            >
              <Lock className="w-8 h-8 text-amber-500" />
              <span className="text-xs font-medium">Locked</span>
            </button>
          )}

          {!obscure && file.status === 'draft' && (
            <div className="absolute top-2 left-2 z-10 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider px-1.5 py-0.5 rounded bg-amber-500/90 text-amber-950 shadow-sm">
              Draft
            </div>
          )}


          {/* Overlay Actions */}
          <div className={cn(
            "absolute inset-0 bg-black/20 backdrop-blur-sm transition-opacity duration-300",
            "flex items-center justify-center space-x-2",
            isHovered ? "opacity-100" : "opacity-0"
          )}>
            {file.type === 'bookmark' ? (
              <Button
                size="sm"
                variant="secondary"
                className="bg-white/10 backdrop-blur-sm"
                onClick={(e) => { stop(e); if (file.url) window.open(file.url, '_blank', 'noopener,noreferrer'); }}
                title="Open link"
              >
                <ExternalLink className="w-4 h-4" />
              </Button>
            ) : (
              <Button
                size="sm"
                variant="secondary"
                className="bg-white/10 backdrop-blur-sm"
                onClick={(e) => { stop(e); onDownload?.(file); }}
                title="Download"
              >
                <Download className="w-4 h-4" />
              </Button>
            )}
            <Button
              size="sm"
              variant="secondary"
              className="bg-white/10 backdrop-blur-sm"
              onClick={(e) => { stop(e); onShare?.(file); }}
              title="Share"
            >
              <Share className="w-4 h-4" />
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  size="sm"
                  variant="secondary"
                  className="bg-white/10 backdrop-blur-sm"
                  onClick={stop}
                  title="More"
                >
                  <MoreVertical className="w-4 h-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" onClick={stop}>
                {file.type !== 'bookmark' && (
                  <DropdownMenuItem onClick={(e) => { stop(e); onPreview?.(file); }}>
                    <Play className="w-4 h-4 mr-2" /> Preview
                  </DropdownMenuItem>
                )}
                {(file.type === 'note' || file.type === 'canvas') && (
                  <>
                    <DropdownMenuItem onClick={(e) => { stop(e); window.open(`/c/${file.slug || file.id}`, '_blank', 'noopener,noreferrer'); }}>
                      <ExternalLink className="w-4 h-4 mr-2" /> Open in new tab
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={async (e) => {
                      stop(e);
                      const url = `${window.location.origin}/c/${file.slug || file.id}`;
                      try { await navigator.clipboard.writeText(url); } catch {}
                    }}>
                      <Share className="w-4 h-4 mr-2" /> Copy link
                    </DropdownMenuItem>
                  </>
                )}
                {file.type === 'bookmark' && file.url && (
                  <DropdownMenuItem onClick={(e) => { stop(e); window.open(file.url, '_blank', 'noopener,noreferrer'); }}>
                    <ExternalLink className="w-4 h-4 mr-2" /> Open link
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onClick={(e) => { stop(e); setNewName(file.name); setTimeout(() => setRenameOpen(true), 0); }}>
                  <Pencil className="w-4 h-4 mr-2" /> Rename
                </DropdownMenuItem>
                <DropdownMenuItem onClick={(e) => { stop(e); setTimeout(() => setTagsOpen(true), 0); }}>
                  <TagIcon className="w-4 h-4 mr-2" /> Manage tags
                </DropdownMenuItem>
                
                {file.type !== 'bookmark' && (
                  <DropdownMenuItem onClick={(e) => { stop(e); onDownload?.(file); }}>
                    <Download className="w-4 h-4 mr-2" /> Download
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem onClick={(e) => { stop(e); onShare?.(file); }}>
                  <Share className="w-4 h-4 mr-2" /> Share
                </DropdownMenuItem>
                {onToggleLocked && (
                  <DropdownMenuItem
                    onClick={async (e) => {
                      stop(e);
                      if (!file.locked) {
                        // Require unlock before flagging — sets PIN if missing.
                        const ok = await requireUnlock();
                        if (!ok) return;
                      }
                      await onToggleLocked?.(file, !file.locked);
                    }}
                  >
                    {file.locked ? (
                      <><Unlock className="w-4 h-4 mr-2" /> Unmark as Locked</>
                    ) : (
                      <><Lock className="w-4 h-4 mr-2" /> Mark as Locked</>
                    )}
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-destructive focus:text-destructive"
                  onClick={(e) => { stop(e); setTimeout(() => setConfirmDelete(true), 0); }}
                >
                  <Trash2 className="w-4 h-4 mr-2" /> Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {/* Favorite Button */}
          <Button
            size="sm"
            variant="ghost"
            className="absolute top-2 right-2 w-8 h-8 p-0 bg-black/20 backdrop-blur-sm hover:bg-black/40"
            onClick={(e) => { stop(e); onToggleFavorite?.(file); }}
            title={file.favorite ? "Remove from favorites" : "Add to favorites"}
          >
            <Heart className={cn(
              "w-4 h-4 transition-colors",
              file.favorite ? "fill-red-500 text-red-500" : "text-white"
            )} />
          </Button>

          {/* Type Badge */}
          <Badge
            variant="secondary"
            className="absolute top-2 left-2 bg-black/20 backdrop-blur-sm text-white border-white/20"
          >
            {file.type}
          </Badge>
        </div>

        {/* File Info */}
        <div className="p-4 space-y-3">
          <div>
            <h3
              className={cn(
                'font-medium text-sm truncate',
                obscure && 'blur-sm select-none'
              )}
              title={obscure ? 'Locked' : file.name}
            >
              {obscure ? '••••••••••' : file.name}
            </h3>
            <p className="text-xs text-muted-foreground">
              {file.size} • {file.uploadDate}
            </p>
          </div>

          {/* Tags — each pill navigates to its dedicated /tag/:tag page.
              Click the dashed "Add tags" placeholder (or the row whitespace
              when no tags exist) to open the tag editor. */}
          <div
            className="flex flex-wrap gap-1 rounded-md -m-1 p-1 transition-colors"
          >
            {file.tags.length === 0 ? (
              <button
                type="button"
                onClick={(e) => { stop(e); setTagsOpen(true); }}
                className="inline-flex"
                title="Add tags"
              >
                <Badge
                  variant="outline"
                  className="text-xs border-dashed text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <TagIcon className="w-3 h-3 mr-1" />
                  Add tags
                </Badge>
              </button>
            ) : (
              <>
                {file.tags.slice(0, 3).map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={(e) => {
                      stop(e);
                      navigate(`/tag/${encodeURIComponent(tag.toLowerCase())}`);
                    }}
                    className="inline-flex"
                    title={`Open #${tag}`}
                  >
                    <Badge
                      variant="outline"
                      className="text-xs bg-primary/10 border-primary/20 text-primary cursor-pointer hover:bg-primary/20"
                    >
                      {tag}
                    </Badge>
                  </button>
                ))}
                {file.tags.length > 3 && (
                  <button
                    type="button"
                    onClick={(e) => { stop(e); setTagsOpen(true); }}
                    className="inline-flex"
                    title="Manage tags"
                  >
                    <Badge variant="outline" className="text-xs cursor-pointer">
                      +{file.tags.length - 3}
                    </Badge>
                  </button>
                )}
              </>
            )}
          </div>

        </div>
      </Card>

      {/* Delete confirmation */}
      <AlertDialog open={confirmDelete} onOpenChange={(o) => { setConfirmDelete(o); if (!o) setTimeout(() => { document.body.style.pointerEvents = ''; }, 0); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this file?</AlertDialogTitle>
            <AlertDialogDescription>
              "{file.name}" will be permanently removed. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => { onDelete?.(file); setConfirmDelete(false); }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Rename dialog */}
      <Dialog open={renameOpen} onOpenChange={setRenameOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename file</DialogTitle>
          </DialogHeader>
          <Input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New file name"
            autoFocus
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenameOpen(false)}>Cancel</Button>
            <Button
              onClick={() => {
                const trimmed = newName.trim();
                if (trimmed && trimmed !== file.name) onRename?.(file, trimmed);
                setRenameOpen(false);
              }}
            >
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Tag editor */}
      <TagEditor
        open={tagsOpen}
        onOpenChange={setTagsOpen}
        initialTags={file.tags}
        suggestions={allTags}
        title="Manage tags"
        subtitle={file.name}
        onSave={async (tags) => {
          await onUpdateTags?.(file, tags);
        }}
      />
    </>
  );
};
