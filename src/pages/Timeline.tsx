import { useState } from "react";
import { FileCard } from "@/components/FileCard";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Calendar, Clock, TrendingUp, Filter } from "lucide-react";
import { mockFiles } from "@/lib/mockData";

interface TimeGroup {
  period: string;
  files: typeof mockFiles;
}

export const Timeline = () => {
  const [files] = useState(mockFiles);
  const [viewMode, setViewMode] = useState<'chronological' | 'grouped'>('grouped');

  // Group files by time periods
  const groupFilesByTime = () => {
    const groups: TimeGroup[] = [];
    const today = new Date();
    
    const timeGroups = [
      { period: "Today", files: [] as typeof mockFiles },
      { period: "Yesterday", files: [] as typeof mockFiles },
      { period: "This Week", files: [] as typeof mockFiles },
      { period: "Last Week", files: [] as typeof mockFiles },
      { period: "This Month", files: [] as typeof mockFiles },
      { period: "Older", files: [] as typeof mockFiles }
    ];

    files.forEach(file => {
      if (file.uploadDate.includes("hour")) {
        timeGroups[0].files.push(file);
      } else if (file.uploadDate.includes("1 day")) {
        timeGroups[1].files.push(file);
      } else if (file.uploadDate.includes("day") && !file.uploadDate.includes("week")) {
        timeGroups[2].files.push(file);
      } else if (file.uploadDate.includes("week")) {
        timeGroups[4].files.push(file);
      } else {
        timeGroups[5].files.push(file);
      }
    });

    return timeGroups.filter(group => group.files.length > 0);
  };

  const timeGroups = groupFilesByTime();

  return (
    <div className="min-h-screen p-6">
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
              variant={viewMode === 'grouped' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setViewMode('grouped')}
            >
              <Calendar className="w-4 h-4 mr-2" />
              Grouped
            </Button>
            <Button
              variant={viewMode === 'chronological' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setViewMode('chronological')}
            >
              <Clock className="w-4 h-4 mr-2" />
              Chronological
            </Button>
            <Button variant="outline" size="sm">
              <Filter className="w-4 h-4 mr-2" />
              Filter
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
                <p className="text-2xl font-bold">
                  {files.filter(f => f.uploadDate.includes("day") || f.uploadDate.includes("hour")).length}
                </p>
              </div>
            </div>
          </Card>
          
          <Card className="glass-card p-6">
            <div className="flex items-center space-x-2">
              <Clock className="w-5 h-5 text-accent" />
              <div>
                <p className="text-sm text-muted-foreground">Most Active</p>
                <p className="text-lg font-bold">Today</p>
              </div>
            </div>
          </Card>
        </div>

        {/* Timeline Content */}
        {viewMode === 'grouped' ? (
          <div className="space-y-8">
            {timeGroups.map((group, groupIndex) => (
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
                        animationDelay: `${(groupIndex * 0.2) + (fileIndex * 0.1)}s` 
                      }}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="relative">
            {/* Timeline Line */}
            <div className="absolute left-8 top-0 bottom-0 w-0.5 bg-gradient-to-b from-primary via-accent to-primary/20" />
            
            <div className="space-y-6">
              {files.map((file, index) => (
                <div key={file.id} className="flex items-start space-x-6 relative">
                  {/* Timeline Node */}
                  <div className="relative z-10">
                    <div className="w-4 h-4 rounded-full bg-primary border-4 border-background electric-glow" />
                  </div>
                  
                  {/* Content */}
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
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {files.length === 0 && (
          <div className="text-center py-12">
            <div className="w-16 h-16 mx-auto mb-4 bg-muted/20 rounded-full flex items-center justify-center">
              <Clock className="w-8 h-8 text-muted-foreground" />
            </div>
            <h3 className="text-lg font-semibold mb-2">No files in timeline</h3>
            <p className="text-muted-foreground">
              Upload some files to see them in your timeline
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default Timeline;