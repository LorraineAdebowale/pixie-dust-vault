import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { FileImage, Loader2, Bookmark } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

interface UrlUploadDialogProps {
  onSuccess?: () => void;
}

/** Microlink free screenshot endpoint — no API key required for low volume use. */
const screenshotUrl = (target: string) =>
  `https://api.microlink.io/?url=${encodeURIComponent(target)}&screenshot=true&meta=false&embed=screenshot.url`;

/** Try to fetch the page <title> via Microlink metadata, fall back to hostname. */
const fetchBookmarkTitle = async (target: string): Promise<string> => {
  try {
    const res = await fetch(`https://api.microlink.io/?url=${encodeURIComponent(target)}`);
    if (res.ok) {
      const json = await res.json();
      const title = json?.data?.title;
      if (typeof title === "string" && title.trim()) return title.trim();
    }
  } catch { /* ignore */ }
  try { return new URL(target).hostname.replace(/^www\./, ""); }
  catch { return target; }
};

export const UrlUploadDialog = ({ onSuccess }: UrlUploadDialogProps) => {
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [asBookmark, setAsBookmark] = useState(true);
  const [isLoading, setIsLoading] = useState(false);

  const saveAsBookmark = async (target: string, userId: string) => {
    const title = await fetchBookmarkTitle(target);
    const payload = JSON.stringify({ url: target, savedAt: new Date().toISOString() });
    const blob = new Blob([payload], { type: "application/json" });
    const storageName = `${Math.random().toString(36).slice(2)}.bookmark.json`;
    const filePath = `${userId}/${storageName}`;

    const { error: uploadError } = await supabase.storage
      .from("files")
      .upload(filePath, blob, { contentType: "application/json" });
    if (uploadError) throw uploadError;

    const { error: dbError } = await supabase.from("files").insert({
      user_id: userId,
      name: title,
      type: "bookmark",
      size: blob.size,
      storage_path: filePath,
      thumbnail_path: screenshotUrl(target),
    });
    if (dbError) throw dbError;
  };

  const saveAsFile = async (target: string, userId: string) => {
    const response = await fetch(target);
    if (!response.ok) throw new Error("Failed to fetch file from URL");
    const blob = await response.blob();
    const contentType = response.headers.get("content-type") || "application/octet-stream";

    const parsed = new URL(target);
    const pathParts = parsed.pathname.split("/");
    const rawName = pathParts[pathParts.length - 1] || "downloaded-file";
    const fileName = decodeURIComponent(rawName);

    const fileType = contentType.startsWith("image/") ? "image"
      : contentType.startsWith("video/") ? "video"
      : contentType.startsWith("audio/") ? "audio"
      : "document";

    const ext = fileName.split(".").pop() || "bin";
    const storageName = `${Math.random().toString(36).slice(2)}.${ext}`;
    const filePath = `${userId}/${storageName}`;

    const { error: uploadError } = await supabase.storage
      .from("files")
      .upload(filePath, blob, { contentType });
    if (uploadError) throw uploadError;

    const { error: dbError } = await supabase.from("files").insert({
      user_id: userId,
      name: fileName,
      type: fileType,
      size: blob.size,
      storage_path: filePath,
      thumbnail_path: fileType === "image" ? filePath : null,
    });
    if (dbError) throw dbError;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;

    setIsLoading(true);
    try {
      // Validate URL
      new URL(url);

      const { data: user } = await supabase.auth.getUser();
      if (!user.user) throw new Error("Not authenticated");

      if (asBookmark) {
        await saveAsBookmark(url, user.user.id);
        toast.success("Bookmark saved! 🔖");
      } else {
        try {
          await saveAsFile(url, user.user.id);
          toast.success("File uploaded from URL! ✨");
        } catch (err: any) {
          // Fallback: if direct download fails (CORS / HTML page), save as bookmark.
          if (err instanceof TypeError || /fetch/i.test(err?.message ?? "")) {
            await saveAsBookmark(url, user.user.id);
            toast.success("Couldn't download — saved as a bookmark instead 🔖");
          } else {
            throw err;
          }
        }
      }

      setUrl("");
      setOpen(false);
      onSuccess?.();
    } catch (error: any) {
      toast.error(error.message || "Failed to save URL");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline">
          <Bookmark className="w-4 h-4 mr-2" />
          From URL
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Add from URL</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            placeholder="https://example.com"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            type="url"
            required
            disabled={isLoading}
            autoFocus
          />

          <div className="flex items-center justify-between rounded-lg border border-border p-3">
            <div className="space-y-0.5">
              <Label htmlFor="as-bookmark" className="cursor-pointer">
                Save as bookmark
              </Label>
              <p className="text-xs text-muted-foreground">
                Keep the link with a preview thumbnail. Turn off to download the file.
              </p>
            </div>
            <Switch
              id="as-bookmark"
              checked={asBookmark}
              onCheckedChange={setAsBookmark}
              disabled={isLoading}
            />
          </div>

          <div className="flex justify-end space-x-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)} disabled={isLoading}>
              Cancel
            </Button>
            <Button type="submit" disabled={isLoading || !url.trim()}>
              {isLoading
                ? <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                : asBookmark
                  ? <Bookmark className="w-4 h-4 mr-2" />
                  : <FileImage className="w-4 h-4 mr-2" />}
              {asBookmark ? "Save bookmark" : "Upload file"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
};
