import { useMemo, useState } from "react";
import { FileCard, FileItem } from "@/components/FileCard";
import { Navbar } from "@/components/Navbar";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Cloud, Search, Hash, TrendingUp, Shuffle, Loader2 } from "lucide-react";
import { useFiles } from "@/hooks/useFiles";
import { Slideshow } from "@/components/Slideshow";
import { cn } from "@/lib/utils";

export const TagCloud = () => {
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
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [shuffleSeed, setShuffleSeed] = useState(0);
  const [slideshowOpen, setSlideshowOpen] = useState(false);
  const [slideshowStart, setSlideshowStart] = useState(0);

  // Build tag counts from real files
  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    files.forEach((f) => {
      f.tags.forEach((t) => counts.set(t, (counts.get(t) || 0) + 1));
    });
    const arr = Array.from(counts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count);
    if (shuffleSeed > 0) {
      // Fisher-Yates shuffle for display order
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
    }
    return arr;
  }, [files, shuffleSeed]);

  const filteredTags = allTags.filter(({ tag }) =>
    tag.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const selectedFiles = selectedTag
    ? files.filter((file) => file.tags.includes(selectedTag))
    : [];

  const getTagSize = (count: number) => {
    if (allTags.length === 0) return "text-lg";
    const maxCount = Math.max(...allTags.map((t) => t.count));
    const minCount = Math.min(...allTags.map((t) => t.count));
    const range = maxCount - minCount || 1;
    const normalized = (count - minCount) / range;
    if (normalized > 0.8) return "text-4xl";
    if (normalized > 0.6) return "text-3xl";
    if (normalized > 0.4) return "text-2xl";
    if (normalized > 0.2) return "text-xl";
    return "text-lg";
  };

  const getTagColor = (index: number) => {
    const colors = [
      "text-primary hover:text-primary/80",
      "text-accent hover:text-accent/80",
      "text-green-400 hover:text-green-300",
      "text-blue-400 hover:text-blue-300",
      "text-purple-400 hover:text-purple-300",
      "text-orange-400 hover:text-orange-300",
      "text-pink-400 hover:text-pink-300",
      "text-cyan-400 hover:text-cyan-300",
    ];
    return colors[index % colors.length];
  };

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
    const idx = selectedFiles.findIndex((f) => f.id === file.id);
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
                Tag Cloud
              </h1>
              <p className="text-muted-foreground">
                Explore your files through an interactive tag visualization
              </p>
            </div>

            <div className="flex items-center space-x-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
                <Input
                  placeholder="Search tags..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10 w-64"
                />
              </div>
              <Button variant="outline" size="sm" onClick={() => setShuffleSeed((s) => s + 1)}>
                <Shuffle className="w-4 h-4 mr-2" />
                Shuffle
              </Button>
            </div>
          </div>

          {/* Tag Statistics */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="glass-card p-6">
              <div className="flex items-center space-x-2">
                <Hash className="w-5 h-5 text-primary" />
                <div>
                  <p className="text-sm text-muted-foreground">Total Tags</p>
                  <p className="text-2xl font-bold">{allTags.length}</p>
                </div>
              </div>
            </Card>

            <Card className="glass-card p-6">
              <div className="flex items-center space-x-2">
                <TrendingUp className="w-5 h-5 text-green-400" />
                <div>
                  <p className="text-sm text-muted-foreground">Most Popular</p>
                  <p className="text-lg font-bold">{allTags[0]?.tag || "None"}</p>
                </div>
              </div>
            </Card>

            <Card className="glass-card p-6">
              <div className="flex items-center space-x-2">
                <Cloud className="w-5 h-5 text-accent" />
                <div>
                  <p className="text-sm text-muted-foreground">Selected Tag</p>
                  <p className="text-lg font-bold">{selectedTag || "None"}</p>
                </div>
              </div>
            </Card>
          </div>

          {allTags.length === 0 ? (
            <div className="text-center py-12">
              <div className="w-16 h-16 mx-auto mb-4 bg-muted/20 rounded-full flex items-center justify-center">
                <Hash className="w-8 h-8 text-muted-foreground" />
              </div>
              <h3 className="text-lg font-semibold mb-2">No tags yet</h3>
              <p className="text-muted-foreground">
                Add tags to your files in the Gallery to build your tag cloud.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
              {/* Tag Cloud */}
              <div className="xl:col-span-2">
                <Card className="glass-card p-8">
                  <div className="flex items-center space-x-2 mb-6">
                    <Cloud className="w-5 h-5 text-primary" />
                    <h2 className="text-xl font-semibold">Interactive Tag Cloud</h2>
                    {selectedTag && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setSelectedTag(null)}
                        className="ml-auto"
                      >
                        Clear Selection
                      </Button>
                    )}
                  </div>

                  <div className="relative min-h-[400px] flex flex-wrap items-center justify-center gap-4 p-4 rounded-lg bg-muted/5">
                    {filteredTags.map(({ tag, count }, index) => (
                      <button
                        key={tag}
                        onClick={() => setSelectedTag(tag === selectedTag ? null : tag)}
                        className={cn(
                          "font-bold transition-all duration-300 transform hover:scale-110 cursor-pointer",
                          "rounded-lg px-3 py-1 relative",
                          getTagSize(count),
                          getTagColor(index),
                          selectedTag === tag
                            ? "bg-primary/20 ring-2 ring-primary electric-glow scale-110"
                            : "hover:bg-white/5"
                        )}
                      >
                        {tag}
                        <span className="absolute -top-1 -right-1 text-xs bg-accent text-accent-foreground rounded-full w-5 h-5 flex items-center justify-center">
                          {count}
                        </span>
                      </button>
                    ))}

                    {filteredTags.length === 0 && (
                      <div className="text-center py-12">
                        <Search className="w-12 h-12 mx-auto text-muted-foreground/50 mb-4" />
                        <p className="text-muted-foreground">
                          No tags found matching your search
                        </p>
                      </div>
                    )}
                  </div>
                </Card>
              </div>

              {/* Tag Details */}
              <div className="space-y-4">
                <Card className="glass-card p-6">
                  <h3 className="text-lg font-semibold mb-4">Tag Details</h3>

                  {selectedTag ? (
                    <div className="space-y-4">
                      <div className="flex items-center justify-between">
                        <Badge variant="default" className="text-base px-3 py-1">
                          {selectedTag}
                        </Badge>
                        <span className="text-sm text-muted-foreground">
                          {selectedFiles.length} files
                        </span>
                      </div>

                      <div className="space-y-2">
                        <p className="text-sm font-medium">File Types:</p>
                        <div className="flex flex-wrap gap-1">
                          {Array.from(new Set(selectedFiles.map((f) => f.type))).map((type) => (
                            <Badge key={type} variant="outline" className="text-xs">
                              {type}
                            </Badge>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <p className="text-sm font-medium">Related Tags:</p>
                        <div className="flex flex-wrap gap-1">
                          {Array.from(
                            new Set(
                              selectedFiles
                                .flatMap((f) => f.tags)
                                .filter((t) => t !== selectedTag)
                            )
                          )
                            .slice(0, 5)
                            .map((tag) => (
                              <Badge
                                key={tag}
                                variant="secondary"
                                className="text-xs cursor-pointer hover:bg-primary/20"
                                onClick={() => setSelectedTag(tag)}
                              >
                                {tag}
                              </Badge>
                            ))}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="text-center py-8">
                      <Cloud className="w-12 h-12 mx-auto text-muted-foreground/50 mb-4" />
                      <p className="text-muted-foreground">
                        Click on a tag in the cloud to see details
                      </p>
                    </div>
                  )}
                </Card>

                {/* Top Tags List */}
                <Card className="glass-card p-6">
                  <h3 className="text-lg font-semibold mb-4">Popular Tags</h3>
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {allTags.slice(0, 10).map(({ tag, count }) => (
                      <div
                        key={tag}
                        className={cn(
                          "flex items-center justify-between p-2 rounded-lg cursor-pointer transition-colors",
                          selectedTag === tag
                            ? "bg-primary/20 ring-1 ring-primary"
                            : "hover:bg-muted/20"
                        )}
                        onClick={() => setSelectedTag(tag === selectedTag ? null : tag)}
                      >
                        <span className="font-medium">#{tag}</span>
                        <Badge variant="outline">{count}</Badge>
                      </div>
                    ))}
                  </div>
                </Card>
              </div>
            </div>
          )}

          {/* Files with Selected Tag */}
          {selectedTag && selectedFiles.length > 0 && (
            <div className="space-y-4">
              <h2 className="text-xl font-semibold">
                Files tagged with "{selectedTag}" ({selectedFiles.length})
              </h2>

              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
                {selectedFiles.map((file, index) => (
                  <FileCard
                    key={file.id}
                    file={file}
                    className="animate-slide-in"
                    style={{ animationDelay: `${index * 0.1}s` }}
                    allTags={allTags.map((t) => t.tag)}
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
          )}
        </div>
      </div>

      <Slideshow
        files={selectedFiles}
        startIndex={slideshowStart}
        open={slideshowOpen}
        onClose={() => setSlideshowOpen(false)}
        getPreviewUrl={getPreviewUrl}
      />
    </div>
  );
};

export default TagCloud;
