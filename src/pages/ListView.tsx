import { useState } from "react";
import { Navbar } from "@/components/Navbar";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { 
  Search, 
  Download, 
  Share, 
  Trash2, 
  MoreVertical,
  SortAsc,
  SortDesc,
  FileText,
  Image,
  Video,
  Music,
  Calendar,
  HardDrive,
  Eye,
  Star,
  Bookmark,
} from "lucide-react";
import { useFiles } from "@/hooks/useFiles";
import { cn } from "@/lib/utils";

type SortField = 'name' | 'type' | 'size' | 'uploadDate';
type SortDirection = 'asc' | 'desc';

const getFileIcon = (type: string) => {
  switch (type) {
    case 'image': return Image;
    case 'document': return FileText;
    case 'video': return Video;
    case 'audio': return Music;
    case 'bookmark': return Bookmark;
    default: return FileText;
  }
};

const getTypeColor = (type: string) => {
  switch (type) {
    case 'image': return 'text-green-400 bg-green-400/10';
    case 'document': return 'text-blue-400 bg-blue-400/10';
    case 'video': return 'text-purple-400 bg-purple-400/10';
    case 'audio': return 'text-orange-400 bg-orange-400/10';
    case 'bookmark': return 'text-pink-400 bg-pink-400/10';
    default: return 'text-gray-400 bg-gray-400/10';
  }
};

const parseSizeToBytes = (sizeStr: string): number => {
  const [num, unit] = sizeStr.split(' ');
  const size = parseFloat(num);
  switch (unit?.toLowerCase()) {
    case 'kb': return size * 1024;
    case 'mb': return size * 1024 * 1024;
    case 'gb': return size * 1024 * 1024 * 1024;
    default: return size;
  }
};

export const ListView = () => {
  const { files, loading } = useFiles();
  const [selectedFiles, setSelectedFiles] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [sortField, setSortField] = useState<SortField>('uploadDate');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const sortedFiles = [...files].sort((a, b) => {
    let comparison = 0;
    
    switch (sortField) {
      case 'name':
        comparison = a.name.localeCompare(b.name);
        break;
      case 'type':
        comparison = a.type.localeCompare(b.type);
        break;
      case 'size':
        comparison = parseSizeToBytes(a.size) - parseSizeToBytes(b.size);
        break;
      case 'uploadDate':
        comparison = a.uploadDate.localeCompare(b.uploadDate);
        break;
    }
    
    return sortDirection === 'asc' ? comparison : -comparison;
  });

  const filteredFiles = sortedFiles.filter(file =>
    file.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
    file.tags.some(tag => tag.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  const toggleFileSelection = (fileId: string) => {
    setSelectedFiles(prev =>
      prev.includes(fileId)
        ? prev.filter(id => id !== fileId)
        : [...prev, fileId]
    );
  };

  const toggleAllFiles = () => {
    setSelectedFiles(
      selectedFiles.length === filteredFiles.length 
        ? [] 
        : filteredFiles.map(f => f.id)
    );
  };

  const SortButton = ({ field, children }: { field: SortField; children: React.ReactNode }) => (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => handleSort(field)}
      className="h-auto p-2 justify-start font-medium"
    >
      {children}
      {sortField === field && (
        sortDirection === 'asc' ? 
        <SortAsc className="w-4 h-4 ml-1" /> : 
        <SortDesc className="w-4 h-4 ml-1" />
      )}
    </Button>
  );

  return (
    <div className="min-h-screen bg-gradient-ocean">
      <Navbar />
      <div className="p-6">
        <div className="max-w-7xl mx-auto space-y-6">
          {/* Header */}
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold mb-2 bg-gradient-electric bg-clip-text text-transparent">
                List View
              </h1>
              <p className="text-muted-foreground">
                Detailed file management with sorting and bulk operations
              </p>
            </div>
            
            <div className="flex items-center space-x-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
                <Input
                  placeholder="Search files..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10 w-64"
                />
              </div>
            </div>
          </div>

          {/* Bulk Actions */}
          {selectedFiles.length > 0 && (
            <Card className="glass-card p-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-4">
                  <span className="text-sm font-medium">
                    {selectedFiles.length} file{selectedFiles.length > 1 ? 's' : ''} selected
                  </span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedFiles([])}
                  >
                    Clear selection
                  </Button>
                </div>
                
                <div className="flex items-center space-x-2">
                  <Button variant="outline" size="sm">
                    <Download className="w-4 h-4 mr-2" />
                    Download
                  </Button>
                  <Button variant="outline" size="sm">
                    <Share className="w-4 h-4 mr-2" />
                    Share
                  </Button>
                  <Button variant="outline" size="sm" className="text-destructive hover:text-destructive">
                    <Trash2 className="w-4 h-4 mr-2" />
                    Delete
                  </Button>
                </div>
              </div>
            </Card>
          )}

          {/* Files Table */}
          <Card className="glass-card overflow-hidden">
            {/* Table Header */}
            <div className="border-b border-border p-4">
              <div className="grid grid-cols-12 gap-4 items-center">
                <div className="flex items-center space-x-2">
                  <Checkbox
                    checked={selectedFiles.length === filteredFiles.length && filteredFiles.length > 0}
                    onCheckedChange={toggleAllFiles}
                  />
                </div>
                
                <div className="col-span-5">
                  <SortButton field="name">Name</SortButton>
                </div>
                
                <div className="col-span-2">
                  <SortButton field="type">Type</SortButton>
                </div>
                
                <div className="col-span-1">
                  <SortButton field="size">Size</SortButton>
                </div>
                
                <div className="col-span-2">
                  <SortButton field="uploadDate">Modified</SortButton>
                </div>
                
                <div className="col-span-1 text-center">
                  <span className="text-sm font-medium text-muted-foreground">Actions</span>
                </div>
              </div>
            </div>

            {/* Table Body */}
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
                  {files.length === 0 ? "Upload your first file to get started!" : "Try adjusting your search criteria"}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {filteredFiles.map((file, index) => {
                  const Icon = getFileIcon(file.type);
                  const isSelected = selectedFiles.includes(file.id);
                  
                  return (
                    <div
                      key={file.id}
                      className={cn(
                        "grid grid-cols-12 gap-4 items-center p-4 hover:bg-muted/5 transition-colors",
                        "animate-slide-in",
                        isSelected && "bg-primary/5"
                      )}
                      style={{ animationDelay: `${index * 0.05}s` }}
                    >
                      {/* Checkbox */}
                      <div className="flex items-center space-x-2">
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={() => toggleFileSelection(file.id)}
                        />
                      </div>

                      {/* Name with thumbnail */}
                      <div className="col-span-5 flex items-center space-x-3 min-w-0">
                        {file.thumbnail ? (
                          <img
                            src={`https://images.unsplash.com/${file.thumbnail}?w=40&h=40&fit=crop`}
                            alt={file.name}
                            className="w-10 h-10 rounded-lg object-cover flex-shrink-0"
                          />
                        ) : (
                          <div className={cn(
                            "w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0",
                            getTypeColor(file.type)
                          )}>
                            <Icon className="w-5 h-5" />
                          </div>
                        )}
                        
                        <div className="min-w-0 flex-1">
                          <p className="font-medium truncate" title={file.name}>
                            {file.name}
                          </p>
                          <div className="flex flex-wrap gap-1 mt-1">
                            {file.tags.slice(0, 2).map(tag => (
                              <Badge key={tag} variant="outline" className="text-xs">
                                {tag}
                              </Badge>
                            ))}
                            {file.tags.length > 2 && (
                              <span className="text-xs text-muted-foreground">
                                +{file.tags.length - 2}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Type */}
                      <div className="col-span-2">
                        <Badge variant="outline" className={cn("capitalize", getTypeColor(file.type))}>
                          {file.type}
                        </Badge>
                      </div>

                      {/* Size */}
                      <div className="col-span-1">
                        <div className="flex items-center space-x-1">
                          <HardDrive className="w-4 h-4 text-muted-foreground" />
                          <span className="text-sm">{file.size}</span>
                        </div>
                      </div>

                      {/* Date */}
                      <div className="col-span-2">
                        <div className="flex items-center space-x-1">
                          <Calendar className="w-4 h-4 text-muted-foreground" />
                          <span className="text-sm">{file.uploadDate}</span>
                        </div>
                        {file.favorite && (
                          <Star className="w-4 h-4 text-yellow-400 fill-current inline ml-2" />
                        )}
                      </div>

                      {/* Actions */}
                      <div className="col-span-1 flex items-center justify-center space-x-1">
                        <Button variant="ghost" size="sm" className="w-8 h-8 p-0">
                          <Eye className="w-4 h-4" />
                        </Button>
                        <Button variant="ghost" size="sm" className="w-8 h-8 p-0">
                          <Download className="w-4 h-4" />
                        </Button>
                        <Button variant="ghost" size="sm" className="w-8 h-8 p-0">
                          <MoreVertical className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Footer Stats */}
          <div className="flex items-center justify-between text-sm text-muted-foreground">
            <span>
              Showing {filteredFiles.length} of {files.length} files
            </span>
            <span>
              {selectedFiles.length} selected
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ListView;
