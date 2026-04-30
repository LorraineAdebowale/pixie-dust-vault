import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { TagMultiSelect } from '@/components/TagMultiSelect';
import { Upload, Link2, FileText, Loader2, Image as ImageIcon, Sparkles } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useLessons } from '@/hooks/useLessons';
import { useTags } from '@/hooks/useTags';
import { toast } from 'sonner';

interface AddNewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Optional callback when an asset is created successfully. */
  onCreated?: () => void;
}

type Mode = 'upload' | 'link' | 'create';

const getFileType = (mime: string): 'image' | 'document' | 'video' | 'audio' => {
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';
  return 'document';
};

/**
 * Unified "Add New" modal — single entry point replacing scattered upload /
 * note / link buttons. Three tabs: Upload, Link, Create.
 *
 * On success:
 *  - Upload  → toast + close
 *  - Link    → navigates to the lesson page (so hero image / prompt / blog
 *              fields can be edited)
 *  - Create  → navigates to /lessons/:slug in edit mode
 */
export const AddNewDialog = ({ open, onOpenChange, onCreated }: AddNewDialogProps) => {
  const navigate = useNavigate();
  const { createLesson } = useLessons();
  const { setAssetTags } = useTags();
  const [mode, setMode] = useState<Mode>('create');
  const [busy, setBusy] = useState(false);

  // Shared
  const [tags, setTags] = useState<string[]>([]);
  const [title, setTitle] = useState('');

  // Link
  const [linkUrl, setLinkUrl] = useState('');

  // Create
  const [heroUrl, setHeroUrl] = useState('');
  const [heroPrompt, setHeroPrompt] = useState('');

  const reset = useCallback(() => {
    setTags([]);
    setTitle('');
    setLinkUrl('');
    setHeroUrl('');
    setHeroPrompt('');
    setMode('create');
  }, []);

  const handleClose = (next: boolean) => {
    if (busy) return;
    if (!next) reset();
    onOpenChange(next);
  };

  // ============= Upload =============
  const handleFiles = async (files: FileList) => {
    setBusy(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      if (!userData.user) throw new Error('Not authenticated');
      const userId = userData.user.id;

      for (const file of Array.from(files)) {
        const fileType = getFileType(file.type);
        const ext = file.name.split('.').pop() || 'bin';
        const storageName = `${crypto.randomUUID()}.${ext}`;
        const storage_path = `${userId}/${storageName}`;

        const { error: upErr } = await supabase.storage
          .from('files')
          .upload(storage_path, file);
        if (upErr) throw upErr;

        const { data: row, error: dbErr } = await supabase
          .from('files')
          .insert({
            user_id: userId,
            name: file.name,
            type: fileType,
            kind: 'upload',
            size: file.size,
            storage_path,
            thumbnail_path: file.type.startsWith('image/') ? storage_path : null,
            status: 'published',
          })
          .select()
          .single();
        if (dbErr) throw dbErr;

        if (tags.length && row) {
          await setAssetTags(row.id, tags);
        }
      }
      toast.success(
        files.length === 1 ? 'File uploaded' : `${files.length} files uploaded`
      );
      onCreated?.();
      handleClose(false);
    } catch (e: any) {
      toast.error(e.message ?? 'Upload failed');
    } finally {
      setBusy(false);
    }
  };

  // ============= Link =============
  const handleSaveLink = async () => {
    if (!linkUrl.trim()) return;
    setBusy(true);
    try {
      try {
        new URL(linkUrl);
      } catch {
        throw new Error('Please enter a valid URL');
      }
      const lesson = await createLesson({
        kind: 'link',
        title: title.trim() || new URL(linkUrl).hostname.replace(/^www\./, ''),
        url: linkUrl.trim(),
        status: 'draft',
      });
      if (!lesson) throw new Error('Could not save link');
      if (tags.length) await setAssetTags(lesson.id, tags);
      toast.success('Link saved');
      onCreated?.();
      handleClose(false);
      navigate(`/lessons/${lesson.slug}`);
    } catch (e: any) {
      toast.error(e.message ?? 'Failed to save link');
    } finally {
      setBusy(false);
    }
  };

  // ============= Create =============
  const handleCreateLesson = async () => {
    if (!title.trim()) {
      toast.error('Give your lesson a title first');
      return;
    }
    setBusy(true);
    try {
      const lesson = await createLesson({
        kind: 'lesson',
        title: title.trim(),
        body: '',
        hero_image_url: heroUrl.trim() || undefined,
        hero_prompt: heroPrompt.trim() || undefined,
        status: 'draft',
      });
      if (!lesson) throw new Error('Could not create lesson');
      if (tags.length) await setAssetTags(lesson.id, tags);
      toast.success('Lesson started');
      onCreated?.();
      handleClose(false);
      navigate(`/lessons/${lesson.slug}?edit=1`);
    } catch (e: any) {
      toast.error(e.message ?? 'Failed to create');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-xl w-[95vw] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add new</DialogTitle>
          <DialogDescription>
            One place to upload a file, save a link, or start a lesson.
          </DialogDescription>
        </DialogHeader>

        <Tabs value={mode} onValueChange={(v) => setMode(v as Mode)} className="w-full">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="upload" className="gap-1.5">
              <Upload className="w-3.5 h-3.5" /> Upload
            </TabsTrigger>
            <TabsTrigger value="link" className="gap-1.5">
              <Link2 className="w-3.5 h-3.5" /> Link
            </TabsTrigger>
            <TabsTrigger value="create" className="gap-1.5">
              <FileText className="w-3.5 h-3.5" /> Create
            </TabsTrigger>
          </TabsList>

          {/* UPLOAD */}
          <TabsContent value="upload" className="space-y-4 pt-4">
            <label
              htmlFor="add-new-file"
              className="block border-2 border-dashed border-border rounded-xl p-8 text-center cursor-pointer hover:border-primary/50 hover:bg-card/50 transition"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (e.dataTransfer.files.length) handleFiles(e.dataTransfer.files);
              }}
            >
              {busy ? (
                <div className="flex flex-col items-center gap-2">
                  <Loader2 className="w-6 h-6 animate-spin text-primary" />
                  <span className="text-sm text-muted-foreground">Uploading…</span>
                </div>
              ) : (
                <>
                  <Upload className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
                  <div className="font-medium">Drop files or click to browse</div>
                  <div className="text-xs text-muted-foreground mt-1">
                    PDFs, docs, images, video, audio
                  </div>
                </>
              )}
              <input
                id="add-new-file"
                type="file"
                multiple
                className="hidden"
                onChange={(e) => e.target.files && handleFiles(e.target.files)}
                accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.txt,.md"
                disabled={busy}
              />
            </label>

            <div className="space-y-1.5">
              <Label className="text-xs">Tags (auto-files into matching folders & subjects)</Label>
              <TagMultiSelect value={tags} onChange={setTags} />
            </div>
          </TabsContent>

          {/* LINK */}
          <TabsContent value="link" className="space-y-4 pt-4">
            <div className="space-y-1.5">
              <Label htmlFor="link-url">URL</Label>
              <Input
                id="link-url"
                type="url"
                placeholder="https://…"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                disabled={busy}
                autoFocus
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="link-title">Title (optional)</Label>
              <Input
                id="link-title"
                placeholder="A friendly name for this link"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={busy}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Tags</Label>
              <TagMultiSelect value={tags} onChange={setTags} />
            </div>
            <div className="text-xs text-muted-foreground">
              You'll be taken to the lesson view next, where you can add a
              hero image, AI prompt and notes.
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => handleClose(false)} disabled={busy}>
                Cancel
              </Button>
              <Button onClick={handleSaveLink} disabled={busy || !linkUrl.trim()}>
                {busy ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Link2 className="w-4 h-4 mr-2" />}
                Save link
              </Button>
            </div>
          </TabsContent>

          {/* CREATE */}
          <TabsContent value="create" className="space-y-4 pt-4">
            <div className="space-y-1.5">
              <Label htmlFor="lesson-title">Lesson title</Label>
              <Input
                id="lesson-title"
                placeholder="e.g. Week 3 — The Industrial Revolution"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={busy}
                autoFocus
              />
              {title.trim() && (
                <p className="text-[11px] text-muted-foreground">
                  URL will be <span className="font-mono">/lessons/{title.toLowerCase().trim().replace(/[^a-z0-9\s-]/g, '').replace(/[\s-]+/g, '-').slice(0, 80)}</span>
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hero-url" className="flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5" /> Hero image URL (optional)
              </Label>
              <Input
                id="hero-url"
                type="url"
                placeholder="https://…"
                value={heroUrl}
                onChange={(e) => setHeroUrl(e.target.value)}
                disabled={busy}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="hero-prompt" className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" /> AI prompt archive (optional)
              </Label>
              <Textarea
                id="hero-prompt"
                placeholder="Paste the prompt you used to generate the hero image, so future-you can recreate the style."
                value={heroPrompt}
                onChange={(e) => setHeroPrompt(e.target.value)}
                disabled={busy}
                rows={3}
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Tags</Label>
              <TagMultiSelect value={tags} onChange={setTags} />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => handleClose(false)} disabled={busy}>
                Cancel
              </Button>
              <Button onClick={handleCreateLesson} disabled={busy || !title.trim()}>
                {busy ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <FileText className="w-4 h-4 mr-2" />}
                Start writing
              </Button>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
};
