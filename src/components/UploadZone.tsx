import { useState, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Upload, Plus, FileImage, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { UrlUploadDialog } from "@/components/UrlUploadDialog";

interface UploadZoneProps {
  onFileUpload?: (files: FileList) => void;
  className?: string;
}

export const UploadZone = ({ onFileUpload, className }: UploadZoneProps) => {
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    
    const files = e.dataTransfer.files;
    if (files.length > 0) {
      handleUpload(files);
    }
  }, []);

  const handleFileInput = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      handleUpload(files);
    }
  }, []);

  const handleUpload = async (files: FileList) => {
    setIsUploading(true);
    
    try {
      const uploadPromises = Array.from(files).map(async (file) => {
        // Get file type
        const fileType = getFileType(file.type);
        
        // Upload to storage
        const fileExt = file.name.split('.').pop();
        const fileName = `${Math.random()}.${fileExt}`;
        const { data: user } = await supabase.auth.getUser();
        const filePath = `${user.user?.id}/${fileName}`;
        
        const { error: uploadError } = await supabase.storage
          .from('files')
          .upload(filePath, file);

        if (uploadError) throw uploadError;

        // Generate a PDF thumbnail (first page → JPEG) for documents.
        let thumbnailPath: string | null = file.type.startsWith('image/') ? filePath : null;
        if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
          try {
            const { generatePdfThumbnail } = await import('@/lib/pdfThumbnail');
            const thumbBlob = await generatePdfThumbnail(file);
            if (thumbBlob) {
              const thumbPath = `${user.user?.id}/thumbnails/${fileName}.jpg`;
              const { error: thumbErr } = await supabase.storage
                .from('files')
                .upload(thumbPath, thumbBlob, { contentType: 'image/jpeg' });
              if (!thumbErr) thumbnailPath = thumbPath;
            }
          } catch { /* non-fatal */ }
        }

        // Ask AI for calm, descriptive tags (best-effort, never blocks upload)
        let tags: string[] = [];
        try {
          const { data: tagData } = await supabase.functions.invoke('auto-tag', {
            body: { name: file.name, type: fileType },
          });
          if (Array.isArray(tagData?.tags)) tags = tagData.tags;
        } catch {
          /* ignore — tags are optional */
        }

        // Create database record
        const { error: dbError } = await supabase
          .from('files')
          .insert({
            user_id: user.user?.id,
            name: file.name,
            type: fileType,
            size: file.size,
            storage_path: filePath,
            thumbnail_path: thumbnailPath,
            tags,
          });

        if (dbError) throw dbError;
      });

      await Promise.all(uploadPromises);
      toast.success(`${files.length} file(s) uploaded successfully! ✨`);
      onFileUpload?.(files);
    } catch (error: any) {
      toast.error(error.message || 'Failed to upload files');
    } finally {
      setIsUploading(false);
    }
  };

  const getFileType = (mimeType: string): 'image' | 'document' | 'video' | 'audio' => {
    if (mimeType.startsWith('image/')) return 'image';
    if (mimeType.startsWith('video/')) return 'video';
    if (mimeType.startsWith('audio/')) return 'audio';
    return 'document';
  };

  return (
    <Card
      className={cn(
        "glass-card transition-all duration-300 relative overflow-hidden",
        "border-2 border-dashed",
        isDragging 
          ? "border-primary bg-primary/5 scale-105 electric-glow" 
          : "border-muted-foreground/30 hover:border-primary/50",
        isUploading && "animate-pulse",
        className
      )}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <div className="relative p-8 text-center">
        {/* Background decoration */}
        <div className="absolute inset-0 overflow-hidden">
          <div className="absolute -top-4 -right-4 w-24 h-24 bg-gradient-electric rounded-full opacity-10 animate-float" />
          <div className="absolute -bottom-4 -left-4 w-32 h-32 bg-gradient-to-r from-accent/20 to-primary/20 rounded-full opacity-20 animate-float" style={{ animationDelay: '1s' }} />
        </div>

        <div className="relative z-10 space-y-4">
          {isUploading ? (
            <div className="space-y-4">
              <Sparkles className="w-12 h-12 mx-auto text-primary animate-spin" />
              <div>
                <h3 className="text-lg font-semibold">Uploading files...</h3>
                <p className="text-sm text-muted-foreground">Please wait while we process your files</p>
              </div>
            </div>
          ) : (
            <>
              <div className="relative">
                <div className={cn(
                  "w-16 h-16 mx-auto rounded-full flex items-center justify-center transition-all duration-300",
                  "bg-gradient-electric",
                  isDragging ? "scale-110 animate-glow" : ""
                )}>
                  <Upload className="w-8 h-8 text-primary-foreground" />
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-lg font-semibold">
                  {isDragging ? "Drop files here!" : "Upload your files"}
                </h3>
                <p className="text-sm text-muted-foreground">
                  Drag & drop files here, or click to browse
                </p>
              </div>

              <div className="flex items-center justify-center space-x-4">
                <input
                  type="file"
                  multiple
                  className="hidden"
                  id="file-upload"
                  onChange={handleFileInput}
                  accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.txt"
                />
                <label htmlFor="file-upload">
                  <Button asChild className="electric-glow">
                    <span>
                      <Plus className="w-4 h-4 mr-2" />
                      Choose Files
                    </span>
                  </Button>
                </label>
                <UrlUploadDialog onSuccess={() => onFileUpload?.(new DataTransfer().files)} />
              </div>

              <div className="text-xs text-muted-foreground">
                Supports: Images, Videos, Documents, Audio files
              </div>
            </>
          )}
        </div>
      </div>
    </Card>
  );
};