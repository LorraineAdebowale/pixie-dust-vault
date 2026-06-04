import { useState, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Upload, Plus, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { UrlUploadDialog } from "@/components/UrlUploadDialog";
import { TagMultiSelect } from "@/components/TagMultiSelect";

interface UploadZoneProps {
  onFileUpload?: (files: FileList) => void;
  className?: string;
}

export const UploadZone = ({ onFileUpload, className }: UploadZoneProps) => {
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [presetTags, setPresetTags] = useState<string[]>([]);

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
  }, [presetTags]);

  const handleFileInput = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      handleUpload(files);
    }
  }, [presetTags]);

  /**
   * Ensure each tag exists in `public.tags` for the user, and expand them with
   * any parent rules via the `expand_tags_with_parents` RPC so bulk-uploaded
   * files inherit parent tags just like manually-edited ones do.
   */
  const ensureTagsAndExpand = async (
    userId: string,
    baseTags: string[]
  ): Promise<{ names: string[]; ids: string[] }> => {
    const base = Array.from(
      new Set(baseTags.map((t) => t.trim().toLowerCase()).filter(Boolean))
    );
    if (base.length === 0) return { names: [], ids: [] };

    let expanded = base;
    try {
      const { data } = await supabase.rpc("expand_tags_with_parents", {
        _user_id: userId,
        _tags: base,
      });
      if (Array.isArray(data) && data.length) {
        expanded = Array.from(
          new Set((data as string[]).map((t) => t.trim().toLowerCase()).filter(Boolean))
        );
      }
    } catch {
      /* fall back to base */
    }

    const ids: string[] = [];
    for (const name of expanded) {
      const { data: existing } = await supabase
        .from("tags")
        .select("id")
        .eq("user_id", userId)
        .eq("name", name)
        .maybeSingle();
      if (existing) {
        ids.push(existing.id);
      } else {
        const { data: created, error } = await supabase
          .from("tags")
          .insert({ user_id: userId, name })
          .select("id")
          .single();
        if (error) {
          const { data: again } = await supabase
            .from("tags")
            .select("id")
            .eq("user_id", userId)
            .eq("name", name)
            .maybeSingle();
          if (again) ids.push(again.id);
        } else if (created) {
          ids.push(created.id);
        }
      }
    }
    return { names: expanded, ids };
  };

  const handleUpload = async (files: FileList) => {
    setIsUploading(true);

    try {
      const { data: userRes } = await supabase.auth.getUser();
      const userId = userRes.user?.id;
      if (!userId) throw new Error("Not authenticated");

      const uploadPromises = Array.from(files).map(async (file) => {
        const fileType = getFileType(file.type);

        const fileExt = file.name.split('.').pop();
        const fileName = `${Math.random()}.${fileExt}`;
        const filePath = `${userId}/${fileName}`;

        const { error: uploadError } = await supabase.storage
          .from('files')
          .upload(filePath, file);
        if (uploadError) throw uploadError;

        let thumbnailPath: string | null = file.type.startsWith('image/') ? filePath : null;
        if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
          try {
            const { generatePdfThumbnail } = await import('@/lib/pdfThumbnail');
            const thumbBlob = await generatePdfThumbnail(file);
            if (thumbBlob) {
              const thumbPath = `${userId}/thumbnails/${fileName}.jpg`;
              const { error: thumbErr } = await supabase.storage
                .from('files')
                .upload(thumbPath, thumbBlob, { contentType: 'image/jpeg' });
              if (!thumbErr) thumbnailPath = thumbPath;
            }
          } catch { /* non-fatal */ }
        }

        // AI tags (optional)
        let aiTags: string[] = [];
        try {
          const { data: tagData } = await supabase.functions.invoke('auto-tag', {
            body: { name: file.name, type: fileType },
          });
          if (Array.isArray(tagData?.tags)) aiTags = tagData.tags;
        } catch { /* ignore */ }

        // Combine user-preset tags + AI tags, expand with parent rules
        const combined = [...presetTags, ...aiTags];
        const { names: finalTagNames, ids: tagIds } = await ensureTagsAndExpand(
          userId,
          combined
        );

        const { data: inserted, error: dbError } = await supabase
          .from('files')
          .insert({
            user_id: userId,
            name: file.name,
            type: fileType,
            size: file.size,
            storage_path: filePath,
            thumbnail_path: thumbnailPath,
            tags: finalTagNames,
          })
          .select('id')
          .single();
        if (dbError) throw dbError;

        // Write canonical join rows so future tag edits stay consistent
        if (inserted && tagIds.length) {
          const rows = tagIds.map((tag_id) => ({
            file_id: inserted.id,
            tag_id,
            user_id: userId,
          }));
          await supabase.from('asset_tags').insert(rows);
        }
      });

      await Promise.all(uploadPromises);
      const tagMsg = presetTags.length
        ? ` with tag${presetTags.length > 1 ? 's' : ''} ${presetTags.map((t) => `"${t}"`).join(', ')}`
        : '';
      toast.success(`${files.length} file(s) uploaded${tagMsg} ✨`);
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

              {/* Pre-upload tag selector — every file uploaded in this batch
                  is auto-tagged with these, in addition to AI-suggested tags. */}
              <div
                className="max-w-md mx-auto text-left"
                onClick={(e) => e.stopPropagation()}
                onDragOver={(e) => e.stopPropagation()}
                onDrop={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-muted-foreground">
                    Auto-apply these tags to every file in this upload
                  </label>
                  {presetTags.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setPresetTags([])}
                      className="text-[11px] text-muted-foreground hover:text-foreground"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <TagMultiSelect
                  value={presetTags}
                  onChange={setPresetTags}
                  placeholder="e.g. blood brothers"
                />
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
