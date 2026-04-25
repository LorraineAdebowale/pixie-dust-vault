import { useState, useRef, useEffect } from "react";
import { Navbar } from "@/components/Navbar";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import {
  Layout,
  Save,
  Share,
  Download,
  Plus,
  Grid,
  Palette,
  Move,
  RotateCcw,
  ZoomIn,
  ZoomOut,
  Loader2,
  Trash2,
  Copy,
  Check,
  FolderOpen,
} from "lucide-react";
import { useFiles } from "@/hooks/useFiles";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

interface BoardItem {
  id: string;
  fileId: string;
  fileName: string;
  thumbnailUrl?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  zIndex: number;
}

interface MoodBoardRecord {
  id: string;
  title: string;
  items: BoardItem[];
  created_at: string;
  updated_at: string;
}

export const MoodBoard = () => {
  const { user } = useAuth();
  const { files } = useFiles();
  const [boards, setBoards] = useState<MoodBoardRecord[]>([]);
  const [activeBoardId, setActiveBoardId] = useState<string | null>(null);
  const [boardItems, setBoardItems] = useState<BoardItem[]>([]);
  const [selectedItem, setSelectedItem] = useState<string | null>(null);
  const [boardTitle, setBoardTitle] = useState("Untitled Board");
  const [zoom, setZoom] = useState(100);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [isSaving, setIsSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [loadDialogOpen, setLoadDialogOpen] = useState(false);
  const boardRef = useRef<HTMLDivElement>(null);

  // Load all boards on mount
  useEffect(() => {
    fetchBoards();
  }, []);

  const fetchBoards = async () => {
    const { data, error } = await supabase
      .from("mood_boards")
      .select("*")
      .order("updated_at", { ascending: false });
    if (!error && data) {
      setBoards(data.map((b: any) => ({ ...b, items: b.items as BoardItem[] })));
    }
  };

  const loadBoard = (board: MoodBoardRecord) => {
    setActiveBoardId(board.id);
    setBoardTitle(board.title);
    // Refresh thumbnail URLs from current files (signed URLs expire)
    const refreshed = board.items.map((item) => {
      const file = files.find((f) => f.id === item.fileId);
      return file?.thumbnail ? { ...item, thumbnailUrl: file.thumbnail } : item;
    });
    setBoardItems(refreshed);
    setSelectedItem(null);
    setLoadDialogOpen(false);
    toast.success(`Loaded "${board.title}"`);
  };

  const saveBoard = async () => {
    if (!user) {
      toast.error("You must be signed in to save boards");
      return;
    }
    if (boardItems.length === 0) {
      toast.error("Add at least one item to the canvas before saving");
      return;
    }
    // Require a real title for the first save so boards aren't all "Untitled Board"
    let titleToSave = boardTitle.trim();
    if (!titleToSave || titleToSave.toLowerCase() === "untitled board") {
      const suggested = `Board ${new Date().toLocaleString()}`;
      const entered = window.prompt(
        "Give this board a name so you can find it later:",
        suggested
      );
      if (entered === null) return; // user cancelled
      titleToSave = entered.trim() || suggested;
      setBoardTitle(titleToSave);
    }
    setIsSaving(true);
    try {
      if (activeBoardId) {
        const { error } = await supabase
          .from("mood_boards")
          .update({ title: titleToSave, items: boardItems as any })
          .eq("id", activeBoardId);
        if (error) throw error;
      } else {
        const { data, error } = await supabase
          .from("mood_boards")
          .insert({ user_id: user.id, title: titleToSave, items: boardItems as any })
          .select("id")
          .single();
        if (error) throw error;
        setActiveBoardId(data.id);
      }
      await fetchBoards();
      toast.success(`Saved "${titleToSave}"`, {
        description: `${boardItems.length} item${boardItems.length === 1 ? "" : "s"} • Open it again from the "Open" menu`,
      });
    } catch (e: any) {
      toast.error(e.message || "Failed to save");
    } finally {
      setIsSaving(false);
    }
  };

  const newBoard = () => {
    setActiveBoardId(null);
    setBoardTitle("Untitled Board");
    setBoardItems([]);
    setSelectedItem(null);
  };

  const deleteBoard = async (id: string) => {
    const { error } = await supabase.from("mood_boards").delete().eq("id", id);
    if (error) {
      toast.error("Failed to delete board");
      return;
    }
    if (activeBoardId === id) newBoard();
    await fetchBoards();
    toast.success("Board deleted");
  };

  const handleShare = async () => {
    const shareData = {
      title: boardTitle,
      text: `Check out my mood board: ${boardTitle}`,
      url: window.location.href,
    };
    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else {
        await navigator.clipboard.writeText(window.location.href);
        setCopied(true);
        toast.success("Link copied to clipboard!");
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      toast.success("Link copied to clipboard!");
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const addFileToBoard = (file: any) => {
    const newItem: BoardItem = {
      id: `item-${Date.now()}`,
      fileId: file.id,
      fileName: file.name,
      // useFiles already provides a signed URL in `thumbnail` for image files
      thumbnailUrl: file.thumbnail,
      x: Math.random() * 400 + 50,
      y: Math.random() * 300 + 50,
      width: 200,
      height: 200,
      rotation: 0,
      zIndex: boardItems.length + 1,
    };
    setBoardItems((prev) => [...prev, newItem]);
  };

  const updateItem = (itemId: string, updates: Partial<BoardItem>) => {
    setBoardItems((items) =>
      items.map((item) => (item.id === itemId ? { ...item, ...updates } : item))
    );
  };

  const deleteItem = (itemId: string) => {
    setBoardItems((items) => items.filter((item) => item.id !== itemId));
    setSelectedItem(null);
  };

  const handleMouseDown = (e: React.MouseEvent, itemId: string) => {
    e.preventDefault();
    setSelectedItem(itemId);
    setIsDragging(true);
    setDragStart({ x: e.clientX, y: e.clientY });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging || !selectedItem) return;
    const deltaX = e.clientX - dragStart.x;
    const deltaY = e.clientY - dragStart.y;
    const item = boardItems.find((i) => i.id === selectedItem);
    if (!item) return;
    updateItem(selectedItem, {
      x: Math.max(0, item.x + deltaX / (zoom / 100)),
      y: Math.max(0, item.y + deltaY / (zoom / 100)),
    });
    setDragStart({ x: e.clientX, y: e.clientY });
  };

  const handleMouseUp = () => setIsDragging(false);

  return (
    <div className="min-h-screen bg-gradient-ocean">
      <Navbar />
      <div className="p-6">
        <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-center space-x-4">
            <div>
              <Input
                value={boardTitle}
                onChange={(e) => setBoardTitle(e.target.value)}
                className="text-2xl font-bold bg-transparent border border-transparent hover:border-border focus-visible:border-primary rounded-md px-2 -mx-2 h-auto py-1 transition-colors"
                placeholder="Click to name your board…"
              />
              <p className="text-muted-foreground text-sm mt-1">
                {activeBoardId ? "Editing saved board" : "Unsaved board · click the title to rename"}
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2 flex-wrap">
            <div className="flex items-center space-x-1 border border-border rounded-lg">
              <Button variant="ghost" size="sm" onClick={() => setZoom(Math.max(25, zoom - 25))} disabled={zoom <= 25}>
                <ZoomOut className="w-4 h-4" />
              </Button>
              <span className="px-2 text-sm font-medium">{zoom}%</span>
              <Button variant="ghost" size="sm" onClick={() => setZoom(Math.min(200, zoom + 25))} disabled={zoom >= 200}>
                <ZoomIn className="w-4 h-4" />
              </Button>
            </div>

            <Button variant="outline" size="sm" onClick={newBoard}>
              <Plus className="w-4 h-4 mr-2" />
              New
            </Button>

            <Dialog open={loadDialogOpen} onOpenChange={setLoadDialogOpen}>
              <DialogTrigger asChild>
                <Button variant="outline" size="sm">
                  <FolderOpen className="w-4 h-4 mr-2" />
                  Open
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Your Mood Boards</DialogTitle>
                </DialogHeader>
                {boards.length === 0 ? (
                  <p className="text-muted-foreground text-center py-8">No saved boards yet.</p>
                ) : (
                  <div className="space-y-2 max-h-80 overflow-y-auto">
                    {boards.map((b) => (
                      <div
                        key={b.id}
                        className={cn(
                          "flex items-center justify-between p-3 rounded-lg border border-border hover:bg-muted/50 cursor-pointer transition-colors",
                          activeBoardId === b.id && "border-primary bg-primary/5"
                        )}
                        onClick={() => loadBoard(b)}
                      >
                        <div>
                          <p className="font-medium">{b.title}</p>
                          <p className="text-xs text-muted-foreground">
                            {b.items.length} items · {new Date(b.updated_at).toLocaleDateString()}
                          </p>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(e) => { e.stopPropagation(); deleteBoard(b.id); }}
                        >
                          <Trash2 className="w-4 h-4 text-destructive" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </DialogContent>
            </Dialog>

            <Button variant="outline" size="sm" onClick={saveBoard} disabled={isSaving}>
              {isSaving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
              Save
            </Button>
            <Button variant="outline" size="sm" onClick={handleShare}>
              {copied ? <Check className="w-4 h-4 mr-2" /> : <Share className="w-4 h-4 mr-2" />}
              {copied ? "Copied!" : "Share"}
            </Button>
            <Button variant="default" size="sm" className="electric-glow">
              <Download className="w-4 h-4 mr-2" />
              Export
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-4 gap-6">
          {/* File Library */}
          <div className="space-y-4">
            <Card className="glass-card p-4">
              <h3 className="font-semibold mb-4 flex items-center">
                <Palette className="w-4 h-4 mr-2" />
                File Library
              </h3>

              {files.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">
                  Upload files in the Gallery to use them here.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-2 max-h-96 overflow-y-auto">
                  {files.map((file) => (
                    <div
                      key={file.id}
                      className="relative group cursor-pointer rounded-lg overflow-hidden hover:scale-105 transition-transform"
                      onClick={() => addFileToBoard(file)}
                    >
                      {file.thumbnail ? (
                        <img
                          src={file.thumbnail}
                          alt={file.name}
                          className="w-full aspect-square object-cover"
                        />
                      ) : (
                        <div className="w-full aspect-square bg-muted/20 flex items-center justify-center">
                          <Layout className="w-6 h-6 text-muted-foreground" />
                        </div>
                      )}
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/20 transition-colors flex items-center justify-center">
                        <Plus className="w-6 h-6 text-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                      <div className="absolute bottom-1 left-1 right-1">
                        <p className="text-xs bg-background/50 rounded px-1 truncate">
                          {file.name}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            {/* Item Controls */}
            {selectedItem && (() => {
              const item = boardItems.find((i) => i.id === selectedItem);
              if (!item) return null;
              return (
                <Card className="glass-card p-4">
                  <h3 className="font-semibold mb-4 flex items-center">
                    <Move className="w-4 h-4 mr-2" />
                    Item Controls
                  </h3>
                  <div className="space-y-3">
                    <div>
                      <label className="text-xs text-muted-foreground">Width</label>
                      <Input type="number" value={item.width} onChange={(e) => updateItem(selectedItem, { width: parseInt(e.target.value) || 0 })} className="h-8" />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground">Height</label>
                      <Input type="number" value={item.height} onChange={(e) => updateItem(selectedItem, { height: parseInt(e.target.value) || 0 })} className="h-8" />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground">Rotation</label>
                      <Input type="number" value={item.rotation} onChange={(e) => updateItem(selectedItem, { rotation: parseInt(e.target.value) || 0 })} className="h-8" />
                    </div>
                    <div className="flex space-x-2">
                      <Button variant="outline" size="sm" onClick={() => updateItem(selectedItem, { rotation: 0 })} className="flex-1">
                        <RotateCcw className="w-3 h-3 mr-1" /> Reset
                      </Button>
                      <Button variant="destructive" size="sm" onClick={() => deleteItem(selectedItem)} className="flex-1">
                        Delete
                      </Button>
                    </div>
                  </div>
                </Card>
              );
            })()}
          </div>

          {/* Canvas */}
          <div className="xl:col-span-3">
            <Card className="glass-card overflow-hidden">
              <div className="p-4 border-b border-border flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <Grid className="w-4 h-4" />
                  <span className="font-medium">Canvas</span>
                  <Badge variant="outline">{boardItems.length} items</Badge>
                  {activeBoardId && (
                    <Badge variant="secondary" className="text-xs">Saved</Badge>
                  )}
                </div>
                <Button variant="ghost" size="sm" onClick={() => setBoardItems([])} disabled={boardItems.length === 0}>
                  Clear All
                </Button>
              </div>

              <div
                ref={boardRef}
                className="relative bg-muted/5 min-h-[600px] overflow-hidden cursor-crosshair"
                style={{
                  backgroundImage: `radial-gradient(circle, hsl(var(--muted-foreground)) 1px, transparent 1px)`,
                  backgroundSize: "20px 20px",
                }}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onMouseLeave={handleMouseUp}
              >
                <div className="origin-top-left transition-transform duration-200" style={{ transform: `scale(${zoom / 100})` }}>
                  {boardItems.map((item) => (
                    <div
                      key={item.id}
                      className={cn(
                        "absolute cursor-move group transition-all duration-200",
                        selectedItem === item.id && "ring-2 ring-primary electric-glow"
                      )}
                      style={{
                        left: item.x,
                        top: item.y,
                        width: item.width,
                        height: item.height,
                        transform: `rotate(${item.rotation}deg)`,
                        zIndex: item.zIndex,
                      }}
                      onMouseDown={(e) => handleMouseDown(e, item.id)}
                      onClick={() => setSelectedItem(item.id)}
                    >
                      {item.thumbnailUrl ? (
                        <img src={item.thumbnailUrl} alt={item.fileName} className="w-full h-full object-cover rounded-lg shadow-lg" draggable={false} />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-muted/30 to-muted/10 rounded-lg shadow-lg flex items-center justify-center">
                          <Layout className="w-8 h-8 text-muted-foreground" />
                        </div>
                      )}
                      <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors rounded-lg" />
                      <div className="absolute -bottom-6 left-0 right-0 text-center">
                        <Badge variant="secondary" className="text-xs bg-background/50 border-none">
                          {item.fileName}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>

                {boardItems.length === 0 && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div className="text-center space-y-4">
                      <div className="w-16 h-16 mx-auto bg-muted/20 rounded-full flex items-center justify-center">
                        <Layout className="w-8 h-8 text-muted-foreground" />
                      </div>
                      <div>
                        <h3 className="text-lg font-semibold mb-2">Empty Canvas</h3>
                        <p className="text-muted-foreground">
                          Click on files from the library to add them to your mood board
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </Card>
          </div>
        </div>
      </div>
      </div>
    </div>
  );
};

export default MoodBoard;
