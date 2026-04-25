import { useMemo, useState } from "react";
import { FileCard, FileItem } from "@/components/FileCard";
import { Navbar } from "@/components/Navbar";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Calendar, Clock, TrendingUp, Loader2 } from "lucide-react";
import { useFiles } from "@/hooks/useFiles";
import { Slideshow } from "@/components/Slideshow";
import { toast } from "sonner";

interface RawFile extends FileItem {
  createdAt: Date;
}

const startOfDay = (d: Date) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};

const groupLabelFor = (date: Date): string => {
  const today = startOfDay(new Date());
  const target = startOfDay(date);
  const diffDays = Math.floor((today.getTime() - target.getTime()) / 86400000);

  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return "This Week";
  if (diffDays < 14) return "Last Week";
  if (diffDays < 30) return "This Month";
  return "Older";
};

const GROUP_ORDER = ["Today", "Yesterday", "This Week", "Last Week", "This Month", "Older"];

export const Timeline = () => {
  const {
    files,
    loading,
    toggleFavorite,
    deleteFile,
    renameFile,
    updateTags,
    getDownloadUrl,
    getPreviewUrl,
  } = useFiles();
  const [viewMode, setViewMode] = useState<"chronological" | "grouped">("grouped");
  const [slideshowOpen, setSlideshowOpen] = useState(false);
  const [slideshowStart, setSlideshowStart] = useState(0);

  // Attach a real Date to each file (uploadDate is a relative string in useFiles)
  // We sort via the underlying created_at by re-fetching is overkill; instead we
  // parse "X minutes/hours/days ago" or fall back to current time order.
  const filesWithDates = useMemo<RawFile[]>(() => {
    const now = Date.now();
    return files.map((f) => {
      const u = f.uploadDate.toLowerCase();
      let approx = now;
      const numMatch = u.match(/(\d+)/);
      const n = numMatch ? parseInt(numMatch[1], 10) : 0;
      if (u.includes("minute")) approx = now - n * 60_000;
      else if (u.includes("hour")) approx = now - n * 3_600_000;
      else if (u.includes("1 day")) approx = now - 86_400_000;
      else if (u.includes("day")) approx = now - n * 86_400_000;
      else {
        // Locale date string fallback
        const parsed = Date.parse(f.uploadDate);
        if (!isNaN(parsed)) approx = parsed;
      }
      return { ...f, createdAt: new Date(approx) };
    });
  }, [files]);

  const sortedFiles = useMemo(
    () => [...filesWithDates].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()),
    [filesWithDates]
  );

  const groupedFiles = useMemo(() => {
    const groups: Record<string, RawFile[]> = {};
    sortedFiles.forEach((f) => {
      const label = groupLabelFor(f.createdAt);
      if (!groups[label]) groups[label] = [];
      groups[label].push(f);
    });
    return GROUP_ORDER.filter((label) => groups[label]?.length).map((label) => ({
      period: label,
      files: groups[label],
    }));
  }, [sortedFiles]);

  const thisWeekCount = useMemo(
    () =>
      filesWithDates.filter((f) => {
        const days = (Date.now() - f.createdAt.getTime()) / 86_400_000;
        return days < 7;
      }).length,
    [filesWithDates]
  );

  const mostActivePeriod = useMemo(() => {
    if (groupedFiles.length === 0) return "—";
    return [...groupedFiles].sort((a, b) => b.files.length - a.files.length)[0].period;
  }, [groupedFiles]);

  const allTags = useMemo(
    () => Array.from(new Set(files.flatMap((f) => f.tags))),
    [files]
  );

  const handleDownload = async (file: FileItem) => {
    const result = await getDownloadUrl(file.id);
    if (!result) return;
    const a = document.createElement("a");
    a.href = result.url;
    a.download = result.name;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handlePreview = (file: FileItem) => {
    const idx = sortedFiles.findIndex((f) => f.id === file.id);
    setSlideshowStart(idx >= 0 ? idx : 0);
    setSlideshowOpen(true);
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-ocean">
        <Navbar />
        <div className="flex items-center justify-center min-h-[60vh]">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-ocean">
      <Navbar />
      <div className="p-6">
        <div className="max-w-7xl mx-auto space-y-6">
          {/* Header */}
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold mb-2 bg-gradient-electric bg-clip-text text-transparent">
                Timeline View
              </h1>
              <p className="text-muted-foreground">
                Browse your files chronologically and discover patterns
              </p>
            </div>

            <div className="flex items-center space-x-2">
              <Button
                variant={viewMode === "grouped" ? "default" : "outline"}
                size="sm"
                onClick={() => setViewMode("grouped")}
              >
                <Calendar className="w-4 h-4 mr-2" />
                Grouped
              </Button>
              <Button
                variant={viewMode === "chronological" ? "default" : "outline"}
                size="sm"
                onClick={() => setViewMode("chronological")}
              >
                <Clock className="w-4 h-4 mr-2" />
                Chronological
              </Button>
            </div>
          </div>

          {/* Statistics */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="glass-card p-6">
              <div className="flex items-center space-x-2">
                <TrendingUp className="w-5 h-5 text-primary" />
                <div>
                  <p className="text-sm text-muted-foreground">Total Files</p>
                  <p className="text-2xl font-bold">{files.length}</p>
                </div>
              </div>
            </Card>

            <Card className="glass-card p-6">
              <div className="flex items-center space-x-2">
                <Calendar className="w-5 h-5 text-green-400" />
                <div>
                  <p className="text-sm text-muted-foreground">This Week</p>
                  <p className="text-2xl font-bold">{thisWeekCount}</p>
                </div>
              </div>
            </Card>

            <Card className="glass-card p-6">
              <div className="flex items-center space-x-2">
                <Clock className="w-5 h-5 text-accent" />
                <div>
                  <p className="text-sm text-muted-foreground">Most Active</p>
                  <p className="text-lg font-bold">{mostActivePeriod}</p>
                </div>
              </div>
            </Card>
          </div>

          {/* Timeline Content */}
          {files.length === 0 ? (
            <div className="text-center py-12">
              <div className="w-16 h-16 mx-auto mb-4 bg-muted/20 rounded-full flex items-center justify-center">
                <Clock className="w-8 h-8 text-muted-foreground" />
              </div>
              <h3 className="text-lg font-semibold mb-2">No files in timeline</h3>
              <p className="text-muted-foreground">
                Upload some files in the Gallery to see them here.
              </p>
            </div>
          ) : viewMode === "grouped" ? (
            <div className="space-y-8">
              {groupedFiles.map((group, groupIndex) => (
                <div key={group.period} className="space-y-4">
                  <div className="flex items-center space-x-4">
                    <div className="flex items-center space-x-2">
                      <div className="w-3 h-3 rounded-full bg-primary electric-glow" />
                      <h2 className="text-xl font-semibold">{group.period}</h2>
                      <Badge variant="outline" className="ml-2">
                        {group.files.length} files
                      </Badge>
                    </div>
                    <div className="flex-1 h-px bg-border" />
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                    {group.files.map((file, fileIndex) => (
                      <FileCard
                        key={file.id}
                        file={file}
                        className="animate-slide-in"
                        style={{
                          animationDelay: `${groupIndex * 0.2 + fileIndex * 0.1}s`,
                        }}
                        allTags={allTags}
                        onToggleFavorite={(f) => toggleFavorite(f.id, f.favorite)}
                        onDownload={handleDownload}
                        onDelete={(f) => deleteFile(f.id)}
                        onRename={(f, newName) => renameFile(f.id, newName)}
                        onUpdateTags={(f, tags) => updateTags(f.id, tags)}
                        onPreview={handlePreview}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="relative">
              <div className="absolute left-8 top-0 bottom-0 w-0.5 bg-gradient-to-b from-primary via-accent to-primary/20" />
              <div className="space-y-6">
                {sortedFiles.map((file, index) => (
                  <div key={file.id} className="flex items-start space-x-6 relative">
                    <div className="relative z-10 mt-2">
                      <div className="w-4 h-4 rounded-full bg-primary border-4 border-background electric-glow" />
                    </div>

                    <div className="flex-1 grid grid-cols-1 lg:grid-cols-4 gap-4 items-start">
                      <div className="space-y-1">
                        <p className="text-sm font-medium">{file.uploadDate}</p>
                        <p className="text-xs text-muted-foreground">
                          {file.size} • {file.type}
                        </p>
                      </div>

                      <div className="lg:col-span-3">
                        <FileCard
                          file={file}
                          className="animate-slide-in"
                          style={{ animationDelay: `${index * 0.1}s` }}
                          allTags={allTags}
                          onToggleFavorite={(f) => toggleFavorite(f.id, f.favorite)}
                          onDownload={handleDownload}
                          onDelete={(f) => deleteFile(f.id)}
                          onRename={(f, newName) => renameFile(f.id, newName)}
                          onUpdateTags={(f, tags) => updateTags(f.id, tags)}
                          onPreview={handlePreview}
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <Slideshow
        files={sortedFiles}
        startIndex={slideshowStart}
        open={slideshowOpen}
        onClose={() => setSlideshowOpen(false)}
        getPreviewUrl={getPreviewUrl}
      />
    </div>
  );
};

export default Timeline;
