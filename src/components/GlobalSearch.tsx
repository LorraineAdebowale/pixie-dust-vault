import { useEffect, useMemo, useState } from "react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command";
import { Checkbox } from "@/components/ui/checkbox";
import { useFiles } from "@/hooks/useFiles";
import { useWorkspaceMode } from "@/hooks/useWorkspaceMode";
import { supabase } from "@/integrations/supabase/client";
import { Slideshow } from "@/components/Slideshow";
import { useNavigate } from "react-router-dom";
import {
  Image as ImageIcon,
  FileText,
  Video,
  Music,
  Heart,
  Hash,
  LayoutGrid,
  Clock,
  Cloud,
  List,
  Layout as LayoutIcon,
  Home as HomeIcon,
} from "lucide-react";
import { FileItem } from "@/components/FileCard";

interface GlobalSearchProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const fileIcon = (type: FileItem["type"]) => {
  switch (type) {
    case "image":
      return ImageIcon;
    case "document":
      return FileText;
    case "video":
      return Video;
    case "audio":
      return Music;
    default:
      return FileText;
  }
};

export const GlobalSearch = ({ open, onOpenChange }: GlobalSearchProps) => {
  const navigate = useNavigate();
  const { files, getPreviewUrl } = useFiles({ enabled: open, includeThumbnails: false });
  const { isWhisper } = useWorkspaceMode();
  const [query, setQuery] = useState("");
  const [searchAll, setSearchAll] = useState(false);
  const [sharedIds, setSharedIds] = useState<Set<string>>(new Set());
  const [slideshowOpen, setSlideshowOpen] = useState(false);
  const [slideshowStart] = useState(0);
  const [slideshowFiles] = useState<FileItem[]>([]);

  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  // When opened in Whisper mode without override, fetch the set of file ids
  // that have been surfaced through any non-personal channel (1:1 / group /
  // public). These are excluded from search results to prevent leaks.
  useEffect(() => {
    if (!open) return;
    if (searchAll || !isWhisper) {
      setSharedIds(new Set());
      return;
    }
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase.rpc("files_in_shared_channels");
      if (cancelled || error || !data) return;
      setSharedIds(new Set((data as any[]).map((r: any) => (typeof r === "string" ? r : r.id ?? r))));
    })();
    return () => {
      cancelled = true;
    };
  }, [open, isWhisper, searchAll]);

  const scopedFiles = useMemo(() => {
    if (searchAll || !isWhisper || sharedIds.size === 0) return files;
    return files.filter((f) => !sharedIds.has(f.id));
  }, [files, searchAll, isWhisper, sharedIds]);

  const lower = query.trim().toLowerCase();

  const matchingFiles = useMemo(() => {
    if (!lower) return scopedFiles.slice(0, 8);
    return scopedFiles
      .filter(
        (f) =>
          f.name.toLowerCase().includes(lower) ||
          f.tags.some((t) => t.toLowerCase().includes(lower))
      )
      .slice(0, 12);
  }, [scopedFiles, lower]);

  const matchingTags = useMemo(() => {
    const all = Array.from(new Set(scopedFiles.flatMap((f) => f.tags)));
    if (!lower) return [];
    return all.filter((t) => t.toLowerCase().includes(lower)).slice(0, 8);
  }, [scopedFiles, lower]);

  const favoriteCount = scopedFiles.filter((f) => f.favorite).length;

  const goto = (path: string) => {
    onOpenChange(false);
    navigate(path);
  };

  const previewFile = (file: FileItem) => {
    onOpenChange(false);
    navigate(`/c/${file.slug || file.id}`);
  };

  return (
    <>
      <CommandDialog open={open} onOpenChange={onOpenChange}>
        <CommandInput
          placeholder={
            isWhisper && !searchAll
              ? "Search your private workspace…"
              : "Search files, tags, and pages…"
          }
          value={query}
          onValueChange={setQuery}
        />
        <div className="flex items-center gap-2 px-3 py-2 border-b border-border/60 bg-muted/20">
          <Checkbox
            id="search-all-files"
            checked={searchAll}
            onCheckedChange={(v) => setSearchAll(v === true)}
          />
          <label
            htmlFor="search-all-files"
            className="text-xs text-muted-foreground cursor-pointer select-none"
          >
            Search All Files
            <span className="ml-1.5 text-[10px] opacity-70">
              {searchAll
                ? "(bypassing mode filter)"
                : isWhisper
                ? "(Whisper Mode active — shared channels hidden)"
                : "(Horizon Mode — all channels)"}
            </span>
          </label>
        </div>
        <CommandList>
          <CommandEmpty>No results found.</CommandEmpty>

          {matchingFiles.length > 0 && (
            <CommandGroup heading={lower ? "Files" : "Recent files"}>
              {matchingFiles.map((file) => {
                const Icon = fileIcon(file.type);
                return (
                  <CommandItem
                    key={file.id}
                    value={`${file.name} ${file.tags.join(" ")}`}
                    onSelect={() => previewFile(file)}
                  >
                    <Icon className="w-4 h-4 mr-2 text-muted-foreground" />
                    <span className="truncate flex-1">{file.name}</span>
                    {file.favorite && (
                      <Heart className="w-3 h-3 ml-2 fill-red-500 text-red-500" />
                    )}
                    <span className="ml-2 text-xs text-muted-foreground">
                      {file.size}
                    </span>
                  </CommandItem>
                );
              })}
            </CommandGroup>
          )}

          {matchingTags.length > 0 && (
            <>
              <CommandSeparator />
              <CommandGroup heading="Tags">
                {matchingTags.map((tag) => (
                  <CommandItem
                    key={tag}
                    value={`tag-${tag}`}
                    onSelect={() => goto(`/tag/${encodeURIComponent(tag)}`)}
                  >
                    <Hash className="w-4 h-4 mr-2 text-muted-foreground" />
                    <span>{tag}</span>
                    <span className="ml-auto text-xs text-muted-foreground">
                      {scopedFiles.filter((f) => f.tags.includes(tag)).length} files
                    </span>
                  </CommandItem>
                ))}
              </CommandGroup>
            </>
          )}

          <CommandSeparator />
          <CommandGroup heading="Pages">
            <CommandItem onSelect={() => goto("/")}>
              <HomeIcon className="w-4 h-4 mr-2 text-muted-foreground" />
              Home
            </CommandItem>
            <CommandItem onSelect={() => goto("/gallery")}>
              <LayoutGrid className="w-4 h-4 mr-2 text-muted-foreground" />
              Gallery
            </CommandItem>
            <CommandItem onSelect={() => goto("/timeline")}>
              <Clock className="w-4 h-4 mr-2 text-muted-foreground" />
              Timeline
            </CommandItem>
            <CommandItem onSelect={() => goto("/tags")}>
              <Cloud className="w-4 h-4 mr-2 text-muted-foreground" />
              Tag Cloud
            </CommandItem>
            <CommandItem onSelect={() => goto("/list")}>
              <List className="w-4 h-4 mr-2 text-muted-foreground" />
              List View
            </CommandItem>
            <CommandItem onSelect={() => goto("/board")}>
              <LayoutIcon className="w-4 h-4 mr-2 text-muted-foreground" />
              Mood Board
            </CommandItem>
          </CommandGroup>

          {favoriteCount > 0 && (
            <>
              <CommandSeparator />
              <CommandGroup heading="Quick filters">
                <CommandItem onSelect={() => goto("/playlist/smart-favorites")}>
                  <Heart className="w-4 h-4 mr-2 fill-red-500 text-red-500" />
                  Show favorites ({favoriteCount})
                </CommandItem>
              </CommandGroup>
            </>
          )}
        </CommandList>
      </CommandDialog>

      <Slideshow
        files={slideshowFiles}
        startIndex={slideshowStart}
        open={slideshowOpen}
        onClose={() => setSlideshowOpen(false)}
        getPreviewUrl={getPreviewUrl}
      />
    </>
  );
};
