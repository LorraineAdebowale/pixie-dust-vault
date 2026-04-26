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
import { useFiles } from "@/hooks/useFiles";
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
  const { files, getPreviewUrl } = useFiles();
  const [query, setQuery] = useState("");
  const [slideshowOpen, setSlideshowOpen] = useState(false);
  const [slideshowStart, setSlideshowStart] = useState(0);
  const [slideshowFiles, setSlideshowFiles] = useState<FileItem[]>([]);

  // Reset query when dialog closes
  useEffect(() => {
    if (!open) setQuery("");
  }, [open]);

  const lower = query.trim().toLowerCase();

  const matchingFiles = useMemo(() => {
    if (!lower) return files.slice(0, 8);
    return files
      .filter(
        (f) =>
          f.name.toLowerCase().includes(lower) ||
          f.tags.some((t) => t.toLowerCase().includes(lower))
      )
      .slice(0, 12);
  }, [files, lower]);

  const matchingTags = useMemo(() => {
    const all = Array.from(new Set(files.flatMap((f) => f.tags)));
    if (!lower) return [];
    return all.filter((t) => t.toLowerCase().includes(lower)).slice(0, 8);
  }, [files, lower]);

  const favoriteCount = files.filter((f) => f.favorite).length;

  const goto = (path: string) => {
    onOpenChange(false);
    navigate(path);
  };

  const previewFile = (file: FileItem) => {
    const idx = matchingFiles.findIndex((f) => f.id === file.id);
    setSlideshowFiles(matchingFiles);
    setSlideshowStart(idx >= 0 ? idx : 0);
    onOpenChange(false);
    // Slight delay so the command dialog finishes closing before slideshow opens
    setTimeout(() => setSlideshowOpen(true), 50);
  };

  return (
    <>
      <CommandDialog open={open} onOpenChange={onOpenChange}>
        <CommandInput
          placeholder="Search files, tags, and pages…"
          value={query}
          onValueChange={setQuery}
        />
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
                    onSelect={() => goto("/tags")}
                  >
                    <Hash className="w-4 h-4 mr-2 text-muted-foreground" />
                    <span>{tag}</span>
                    <span className="ml-auto text-xs text-muted-foreground">
                      {files.filter((f) => f.tags.includes(tag)).length} files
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
