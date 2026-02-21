import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FileImage, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

interface UrlUploadDialogProps {
  onSuccess?: () => void;
}

export const UrlUploadDialog = ({ onSuccess }: UrlUploadDialogProps) => {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;

    setIsLoading(true);
    try {
      // Validate URL
      const parsed = new URL(url);
      
      // Fetch the file
      const response = await fetch(url);
      if (!response.ok) throw new Error("Failed to fetch file from URL");

      const blob = await response.blob();
      const contentType = response.headers.get("content-type") || "application/octet-stream";
      
      // Derive filename from URL
      const pathParts = parsed.pathname.split("/");
      const rawName = pathParts[pathParts.length - 1] || "downloaded-file";
      const fileName = decodeURIComponent(rawName);

      // Determine file type
      const fileType = contentType.startsWith("image/") ? "image"
        : contentType.startsWith("video/") ? "video"
        : contentType.startsWith("audio/") ? "audio"
        : "document";

      // Upload to storage
      const { data: user } = await supabase.auth.getUser();
      if (!user.user) throw new Error("Not authenticated");

      const ext = fileName.split(".").pop() || "bin";
      const storageName = `${Math.random().toString(36).slice(2)}.${ext}`;
      const filePath = `${user.user.id}/${storageName}`;

      const { error: uploadError } = await supabase.storage
        .from("files")
        .upload(filePath, blob, { contentType });

      if (uploadError) throw uploadError;

      // Create DB record
      const { error: dbError } = await supabase.from("files").insert({
        user_id: user.user.id,
        name: fileName,
        type: fileType,
        size: blob.size,
        storage_path: filePath,
        thumbnail_path: fileType === "image" ? filePath : null,
      });

      if (dbError) throw dbError;

      toast.success(`File uploaded from URL! ✨`);
      setUrl("");
      setOpen(false);
      onSuccess?.();
    } catch (error: any) {
      if (error instanceof TypeError && error.message === "Failed to fetch") {
        toast.error("Could not fetch that URL. It may block external access (CORS).");
      } else {
        toast.error(error.message || "Failed to upload from URL");
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <FileImage className="w-4 h-4 mr-2" />
          From URL
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Upload from URL</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            placeholder="https://example.com/image.png"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            type="url"
            required
            disabled={isLoading}
          />
          <div className="flex justify-end space-x-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={isLoading}>
              Cancel
            </Button>
            <Button type="submit" disabled={isLoading || !url.trim()}>
              {isLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <FileImage className="w-4 h-4 mr-2" />}
              Upload
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
