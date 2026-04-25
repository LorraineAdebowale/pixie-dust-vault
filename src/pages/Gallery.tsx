import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Navbar } from "@/components/Navbar";
import { FileCard, FileItem } from "@/components/FileCard";
import { UploadZone } from "@/components/UploadZone";
import { Slideshow } from "@/components/Slideshow";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Search,
  Filter,
  Grid3X3,
  Grid2X2,
  Rows3,
  Heart,
  SortAsc,
  Play,
} from "lucide-react";
import { useFiles } from "@/hooks/useFiles";
import { toast } from "sonner";

export const Gallery = () => {
  const { files, loading, refetch, toggleFavorite, deleteFile, renameFile, updateTags, getDownloadUrl, getShareUrl, getPreviewUrl } = useFiles();
  const navigate = useNavigate();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [viewMode, setViewMode] = useState<'grid-large' | 'grid-small' | 'list'>('grid-large');
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [slideshowOpen, setSlideshowOpen] = useState(false);
  const [slideshowStart, setSlideshowStart] = useState(0);

  const allTags = Array.from(new Set(files.flatMap(f => f.tags)));

  const handleDownload = async (file: FileItem) => {
    const res = await getDownloadUrl(file.id);
    if (!res) return;
    const a = document.createElement('a');
    a.href = res.url;
    a.download = res.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleShare = async (file: FileItem) => {
    const url = await getShareUrl(file.id);
    if (!url) return;
    if (navigator.share) {
      try {
        await navigator.share({ title: file.name, url });
        return;
      } catch { /* user cancelled */ }
    }
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Share link copied to clipboard');
    } catch {
      toast.error('Could not copy link');
    }
  };

  const filteredFiles = files.filter(file => {
    const matchesSearch = file.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                         file.tags.some(tag => tag.toLowerCase().includes(searchQuery.toLowerCase()));
    
    const matchesTags = selectedTags.length === 0 || 
                       selectedTags.some(tag => file.tags.includes(tag));
    
    const matchesFavorites = !showFavoritesOnly || file.favorite;
    
    return matchesSearch && matchesTags && matchesFavorites;
  });

  const toggleTag = (tag: string) => {
    setSelectedTags(prev => 
      prev.includes(tag) 
        ? prev.filter(t => t !== tag)
        : [...prev, tag]
    );
  };

  const getGridCols = () => {
    switch (viewMode) {
      case 'grid-large': return 'grid-cols-2 md:grid-cols-3 lg:grid-cols-4';
      case 'grid-small': return 'grid-cols-3 md:grid-cols-4 lg:grid-cols-6';
      case 'list': return 'grid-cols-1';
      default: return 'grid-cols-2 md:grid-cols-3 lg:grid-cols-4';
    }
  };

  return (
    <div className="min-h-screen bg-gradient-ocean">
      <Navbar />
      <div className="p-6">
        <div className="max-w-7xl mx-auto space-y-6">
          {/* Header */}
          <div className="flex flex-col lg:flex-row gap-6">
            <div className="flex-1">
              <h1 className="text-3xl font-bold mb-2 bg-gradient-electric bg-clip-text text-transparent">
                File Gallery
              </h1>
              <p className="text-muted-foreground">
                Manage and explore your files in a beautiful visual interface
              </p>
            </div>
            
            <UploadZone className="lg:w-80" onFileUpload={refetch} />
          </div>

          {/* Search and Filters */}
          <div className="glass-card p-6 space-y-4">
            <div className="flex flex-col lg:flex-row gap-4">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
                <Input
                  placeholder="Search files, tags..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10"
                />
              </div>
              
              <div className="flex items-center space-x-2 flex-wrap gap-y-2">
                <Button
                  variant={showFavoritesOnly ? "default" : "outline"}
                  size="sm"
                  onClick={() => setShowFavoritesOnly(!showFavoritesOnly)}
                >
                  <Heart className="w-4 h-4 mr-2" />
                  Favorites
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    if (filteredFiles.length === 0) {
                      toast.error('No files to display');
                      return;
                    }
                    setSlideshowStart(0);
                    setSlideshowOpen(true);
                  }}
                >
                  <Play className="w-4 h-4 mr-2" />
                  Slideshow
                </Button>

                <div className="flex border border-border rounded-lg">
                  <Button
                    variant={viewMode === 'grid-large' ? 'default' : 'ghost'}
                    size="sm"
                    onClick={() => setViewMode('grid-large')}
                    className="rounded-r-none"
                  >
                    <Grid2X2 className="w-4 h-4" />
                  </Button>
                  <Button
                    variant={viewMode === 'grid-small' ? 'default' : 'ghost'}
                    size="sm"
                    onClick={() => setViewMode('grid-small')}
                    className="rounded-none border-x border-border"
                  >
                    <Grid3X3 className="w-4 h-4" />
                  </Button>
                  <Button
                    variant={viewMode === 'list' ? 'default' : 'ghost'}
                    size="sm"
                    onClick={() => setViewMode('list')}
                    className="rounded-l-none"
                  >
                    <Rows3 className="w-4 h-4" />
                  </Button>
                </div>

                <Button variant="outline" size="sm">
                  <SortAsc className="w-4 h-4 mr-2" />
                  Sort
                </Button>
              </div>
            </div>

            {/* Tag Filters */}
            {allTags.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center space-x-2">
                  <Filter className="w-4 h-4 text-muted-foreground" />
                  <span className="text-sm font-medium">Filter by tags:</span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {allTags.slice(0, 10).map((tag) => (
                    <Badge
                      key={tag}
                      variant={selectedTags.includes(tag) ? "default" : "outline"}
                      className="cursor-pointer transition-all hover:scale-105"
                      onClick={() => toggleTag(tag)}
                    >
                      {tag}
                    </Badge>
                  ))}
                  {selectedTags.length > 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setSelectedTags([])}
                      className="h-6 px-2 text-xs"
                    >
                      Clear all
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Files Grid */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold">
                {filteredFiles.length} file{filteredFiles.length !== 1 ? 's' : ''} found
              </h2>
            </div>
            
            {loading ? (
              <div className="text-center py-12">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
              </div>
            ) : filteredFiles.length === 0 ? (
              <div className="text-center py-12">
                <div className="w-16 h-16 mx-auto mb-4 bg-muted/20 rounded-full flex items-center justify-center">
                  <Search className="w-8 h-8 text-muted-foreground" />
                </div>
                <h3 className="text-lg font-semibold mb-2">No files found</h3>
                <p className="text-muted-foreground">
                  {files.length === 0 ? "Upload your first file to get started!" : "Try adjusting your search or filter criteria"}
                </p>
              </div>
            ) : (
              <div className={`grid gap-4 ${getGridCols()}`}>
                {filteredFiles.map((file, index) => (
                  <FileCard
                    key={file.id}
                    file={file}
                    className="animate-slide-in"
                    style={{ animationDelay: `${index * 0.1}s` }}
                    allTags={allTags}
                    onToggleFavorite={(f) => toggleFavorite(f.id, f.favorite)}
                    onDownload={handleDownload}
                    onShare={handleShare}
                    onDelete={(f) => deleteFile(f.id)}
                    onRename={(f, name) => renameFile(f.id, name)}
                    onUpdateTags={(f, tags) => updateTags(f.id, tags)}
                    onPreview={(f) => {
                      if (f.type === 'note' || f.type === 'canvas') {
                        navigate('/notes', { state: { fileId: f.id } });
                        return;
                      }
                      const idx = filteredFiles.findIndex(x => x.id === f.id);
                      setSlideshowStart(idx >= 0 ? idx : 0);
                      setSlideshowOpen(true);
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <Slideshow
        files={filteredFiles}
        startIndex={slideshowStart}
        open={slideshowOpen}
        onClose={() => setSlideshowOpen(false)}
        getPreviewUrl={getPreviewUrl}
      />
    </div>
  );
};

export default Gallery;
