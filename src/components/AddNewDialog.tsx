import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { TagMultiSelect } from '@/components/TagMultiSelect';
import {
  Upload,
  Link2,
  PenLine,
  FileText,
  Loader2,
  Image as ImageIcon,
  Sparkles,
  Zap,
  CornerDownLeft,
} from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { useContent, slugify } from '@/hooks/useContent';
import { useTags } from '@/hooks/useTags';
import { useTagRules } from '@/hooks/useTagRules';
import { toast } from 'sonner';

interface AddNewDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: () => void;
  /**
   * Tags to pre-seed on the new asset. Used by the topic flow to enforce
   * that anything created from inside a topic carries that topic's tag.
   */
  initialTags?: string[];
}

type Mode = 'quick' | 'write' | 'draw' | 'upload' | 'link';

const getFileType = (mime: string): 'image' | 'document' | 'video' | 'audio' => {
  if (mime.startsWith('image/')) return 'image';
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';
  return 'document';
};

const looksLikeUrl = (s: string) => {
  const t = s.trim();
  if (!t) return false;
  if (/^https?:\/\//i.test(t)) return true;
  // bare domain like "example.com/path"
  return /^[\w-]+(\.[\w-]+)+(\/.*)?$/i.test(t) && !/\s/.test(t);
};

/**
 * Unified "Add new" — defaults to a single-input "Quick" mode (Notion-style).
 * Type and press Enter to instantly create a draft note. Paste a URL to save
 * a link. Drop files to upload. Power tabs (Write/Draw/Upload/Link) are still
 * available for richer setup, but you never have to fill a long form just to
 * get started.
 */
export const AddNewDialog = ({ open, onOpenChange, onCreated, initialTags }: AddNewDialogProps) => {
  const navigate = useNavigate();
  const { createContent } = useContent();
  const { setAssetTags, tags: tagLibrary } = useTags();
  const { expandWithParents, detectTagsInText } = useTagRules();
  const [mode, setMode] = useState<Mode>('quick');
  const [busy, setBusy] = useState(false);

  /**
   * Smart-default lifecycle: any tag in the Personal Workspace or a 1:1 Hub
   * means "publish instantly" (no friction). Group / Public channels buffer
   * to Draft so admins explicitly promote them to Live. No tags → defaults
   * to the user's personal workspace (instant publish).
   */
  const defaultStatusFor = useCallback(
    (tagNames: string[]): 'draft' | 'published' => {
      if (!tagNames.length) return 'published';
      const lookup = new Map(tagLibrary.map((t) => [t.name.toLowerCase(), t.category]));
      const cats = tagNames
        .map((n) => lookup.get(n.trim().toLowerCase()))
        .filter(Boolean) as string[];
      if (cats.some((c) => c === 'personal' || c === 'one_to_one')) return 'published';
      if (cats.some((c) => c === 'group' || c === 'public')) return 'draft';
      return 'published';
    },
    [tagLibrary]
  );


  // Quick capture
  const [quick, setQuick] = useState('');
  const quickInputRef = useRef<HTMLInputElement>(null);

  // Shared advanced fields
  const [tags, setTags] = useState<string[]>(initialTags ?? []);
  const [title, setTitle] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [heroUrl, setHeroUrl] = useState('');
  const [heroPrompt, setHeroPrompt] = useState('');

  const reset = useCallback(() => {
    setQuick('');
    setTags(initialTags ?? []);
    setTitle('');
    setLinkUrl('');
    setHeroUrl('');
    setHeroPrompt('');
    setMode('quick');
  }, [initialTags]);

  // Re-seed tags whenever the dialog opens with a fresh initialTags prop.
  useEffect(() => {
    if (open) setTags(initialTags ?? []);
  }, [open, initialTags]);

  // Autofocus quick input when dialog opens
  useEffect(() => {
    if (open && mode === 'quick') {
      setTimeout(() => quickInputRef.current?.focus(), 60);
    }
  }, [open, mode]);

  const handleClose = (next: boolean) => {
    if (busy) return;
    if (!next) reset();
    onOpenChange(next);
  };

  /**
   * Combine the explicit tag picks with any child-tags detected inside the
   * supplied text, then expand the whole set with inherited parents from
   * the Tag Settings rules. This is the central inheritance pipeline used
   * by every creation path in this dialog.
   */
  const applyInheritedTags = async (
    itemId: string,
    baseTags: string[],
    contextText = ''
  ) => {
    const detected = contextText ? detectTagsInText(contextText) : [];
    const expanded = expandWithParents([...baseTags, ...detected]);
    if (expanded.length) {
      await setAssetTags(itemId, expanded);
    }
    return expanded;
  };

  // ============= Quick capture =============
  const createQuickNote = async (raw: string) => {
    const text = raw.trim();
    if (!text) return;
    setBusy(true);
    try {
      // URL? Save as link, no extra step.
      if (looksLikeUrl(text)) {
        const url = /^https?:\/\//i.test(text) ? text : `https://${text}`;
        const item = await createContent({
          kind: 'link',
          title: new URL(url).hostname.replace(/^www\./, ''),
          url,
          status: defaultStatusFor(tags),
        });
        if (!item) throw new Error('Could not save link');
        const applied = await applyInheritedTags(item.id, tags, text);
        toast.success(
          applied.length > tags.length
            ? `Link saved — auto-tagged ${applied.length} tag${applied.length === 1 ? '' : 's'}`
            : 'Link saved'
        );
        onCreated?.();
        handleClose(false);
        return;
      }

      // Otherwise create an instant note, title-only. Status follows the
      // channel-category rule for the seeded tags.
      const item = await createContent({
        kind: 'note',
        title: text,
        body: '',
        status: defaultStatusFor(tags),
      });
      if (!item) throw new Error('Could not create');
      const applied = await applyInheritedTags(item.id, tags, text);
      if (applied.length > tags.length) {
        toast.success(
          `Auto-tagged: ${applied.filter((t) => !tags.includes(t)).join(', ')}`
        );
      }
      onCreated?.();
      handleClose(false);
      navigate(`/c/${item.slug}?edit=1`);
    } catch (e: any) {
      toast.error(e.message ?? 'Failed to create');
    } finally {
      setBusy(false);
    }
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
            status: defaultStatusFor(tags),
          })
          .select()
          .single();
        if (dbErr) throw dbErr;

        if (row) {
          await applyInheritedTags(row.id, tags, file.name);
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

  // ============= Link (advanced) =============
  const handleSaveLink = async () => {
    if (!linkUrl.trim()) return;
    setBusy(true);
    try {
      const normalized = /^https?:\/\//i.test(linkUrl.trim())
        ? linkUrl.trim()
        : `https://${linkUrl.trim()}`;
      try {
        new URL(normalized);
      } catch {
        throw new Error('Please enter a valid URL');
      }
      const item = await createContent({
        kind: 'link',
        title:
          title.trim() || new URL(normalized).hostname.replace(/^www\./, ''),
        url: normalized,
        status: defaultStatusFor(tags),
      });
      if (!item) throw new Error('Could not save link');
      await applyInheritedTags(item.id, tags, `${title} ${linkUrl}`);
      toast.success('Link saved');
      onCreated?.();
      handleClose(false);
      navigate(`/c/${item.slug}`);
    } catch (e: any) {
      toast.error(e.message ?? 'Failed to save link');
    } finally {
      setBusy(false);
    }
  };

  // ============= Write =============
  const handleCreateWrite = async () => {
    if (!title.trim()) {
      toast.error('Give it a title first');
      return;
    }
    setBusy(true);
    try {
      const item = await createContent({
        kind: 'note',
        title: title.trim(),
        body: '',
        hero_image_url: heroUrl.trim() || undefined,
        hero_prompt: heroPrompt.trim() || undefined,
        status: defaultStatusFor(tags),
      });
      if (!item) throw new Error('Could not create');
      await applyInheritedTags(item.id, tags, title);
      onCreated?.();
      handleClose(false);
      navigate(`/c/${item.slug}?edit=1`);
    } catch (e: any) {
      toast.error(e.message ?? 'Failed to create');
    } finally {
      setBusy(false);
    }
  };

  // ============= Draw =============
  const handleCreateDraw = async () => {
    if (!title.trim()) {
      toast.error('Give it a title first');
      return;
    }
    setBusy(true);
    try {
      const item = await createContent({
        kind: 'canvas',
        title: title.trim(),
        hero_image_url: heroUrl.trim() || undefined,
        hero_prompt: heroPrompt.trim() || undefined,
        status: defaultStatusFor(tags),
      });
      if (!item) throw new Error('Could not create');
      await applyInheritedTags(item.id, tags, title);
      onCreated?.();
      handleClose(false);
      navigate(`/c/${item.slug}?edit=1`);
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
            Capture instantly — type, paste a link, or drop a file.
          </DialogDescription>
        </DialogHeader>

        <Tabs
          value={mode}
          onValueChange={(v) => setMode(v as Mode)}
          className="w-full"
        >
          <TabsList className="grid w-full grid-cols-5">
            <TabsTrigger value="quick" className="gap-1.5">
              <Zap className="w-3.5 h-3.5" /> Quick
            </TabsTrigger>
            <TabsTrigger value="write" className="gap-1.5">
              <FileText className="w-3.5 h-3.5" /> Write
            </TabsTrigger>
            <TabsTrigger value="draw" className="gap-1.5">
              <PenLine className="w-3.5 h-3.5" /> Draw
            </TabsTrigger>
            <TabsTrigger value="upload" className="gap-1.5">
              <Upload className="w-3.5 h-3.5" /> Upload
            </TabsTrigger>
            <TabsTrigger value="link" className="gap-1.5">
              <Link2 className="w-3.5 h-3.5" /> Link
            </TabsTrigger>
          </TabsList>

          {/* QUICK — single input, instant create */}
          <TabsContent value="quick" className="space-y-3 pt-4">
            <label
              htmlFor="quick-input"
              className="block border-2 border-dashed border-border/60 rounded-xl p-4 hover:border-primary/40 transition"
              onDragOver={(e) => {
                e.preventDefault();
              }}
              onDrop={(e) => {
                e.preventDefault();
                if (e.dataTransfer.files.length) handleFiles(e.dataTransfer.files);
              }}
            >
              <div className="relative">
                <Input
                  id="quick-input"
                  ref={quickInputRef}
                  placeholder="Type, paste a link, paste a screenshot, or drop a file…"
                  value={quick}
                  onChange={(e) => setQuick(e.target.value)}
                  onPaste={(e) => {
                    const items = e.clipboardData?.items;
                    if (!items) return;
                    const imageFiles: File[] = [];
                    for (let i = 0; i < items.length; i++) {
                      const it = items[i];
                      if (it.kind === 'file' && it.type.startsWith('image/')) {
                        const f = it.getAsFile();
                        if (f) imageFiles.push(f);
                      }
                    }
                    if (imageFiles.length) {
                      e.preventDefault();
                      const dt = new DataTransfer();
                      imageFiles.forEach((f) => dt.items.add(f));
                      handleFiles(dt.files);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      createQuickNote(quick);
                    }
                  }}
                  disabled={busy}
                  className="pr-24 h-12 text-base"
                />
                <div className="absolute right-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                  {busy ? (
                    <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                  ) : quick.trim() ? (
                    <Button
                      size="sm"
                      onClick={() => createQuickNote(quick)}
                      className="h-9 gap-1.5"
                      disabled={busy}
                    >
                      {looksLikeUrl(quick) ? (
                        <>
                          <Link2 className="w-3.5 h-3.5" /> Save link
                        </>
                      ) : (
                        <>
                          <CornerDownLeft className="w-3.5 h-3.5" /> Create
                        </>
                      )}
                    </Button>
                  ) : (
                    <span className="text-[11px] text-muted-foreground pr-2 hidden sm:inline">
                      Drop or paste files
                    </span>
                  )}
                </div>
              </div>
            </label>

            <div className="space-y-1.5">
              <Label className="text-xs">Tags (applied to whatever you capture)</Label>
              <TagMultiSelect value={tags} onChange={setTags} />
            </div>

            <p className="text-[11px] text-muted-foreground px-1">
              <kbd className="px-1 py-0.5 rounded bg-muted text-[10px]">Enter</kbd> creates a
              draft note. URLs are saved as links. Paste a screenshot or drop a
              file to upload it instantly with the tags above.
            </p>
          </TabsContent>

          {/* WRITE */}
          <TabsContent value="write" className="space-y-4 pt-4">
            <div className="space-y-1.5">
              <Label htmlFor="write-title">Title</Label>
              <Input
                id="write-title"
                placeholder="e.g. Week 3 — The Industrial Revolution"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={busy}
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && title.trim()) handleCreateWrite();
                }}
              />
              {title.trim() && (
                <p className="text-[11px] text-muted-foreground">
                  URL will be{' '}
                  <span className="font-mono">/c/{slugify(title)}</span>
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
                placeholder="Paste the prompt you used to generate the hero image."
                value={heroPrompt}
                onChange={(e) => setHeroPrompt(e.target.value)}
                disabled={busy}
                rows={2}
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Tags</Label>
              <TagMultiSelect value={tags} onChange={setTags} />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                onClick={() => handleClose(false)}
                disabled={busy}
              >
                Cancel
              </Button>
              <Button onClick={handleCreateWrite} disabled={busy || !title.trim()}>
                {busy ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <FileText className="w-4 h-4 mr-2" />
                )}
                Start writing
              </Button>
            </div>
          </TabsContent>

          {/* DRAW */}
          <TabsContent value="draw" className="space-y-4 pt-4">
            <div className="space-y-1.5">
              <Label htmlFor="draw-title">Title</Label>
              <Input
                id="draw-title"
                placeholder="e.g. Mind map — atomic theory"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                disabled={busy}
                autoFocus
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && title.trim()) handleCreateDraw();
                }}
              />
              {title.trim() && (
                <p className="text-[11px] text-muted-foreground">
                  URL will be{' '}
                  <span className="font-mono">/c/{slugify(title)}</span>
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Tags</Label>
              <TagMultiSelect value={tags} onChange={setTags} />
            </div>

            <p className="text-xs text-muted-foreground">
              You'll land in a clean canvas. Sticky notes, shapes, arrows and free
              text are all available from the toolbar.
            </p>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                onClick={() => handleClose(false)}
                disabled={busy}
              >
                Cancel
              </Button>
              <Button onClick={handleCreateDraw} disabled={busy || !title.trim()}>
                {busy ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <PenLine className="w-4 h-4 mr-2" />
                )}
                Start drawing
              </Button>
            </div>
          </TabsContent>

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
              <Label className="text-xs">
                Tags (auto-files into matching channels)
              </Label>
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
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && linkUrl.trim()) handleSaveLink();
                }}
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
            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                onClick={() => handleClose(false)}
                disabled={busy}
              >
                Cancel
              </Button>
              <Button onClick={handleSaveLink} disabled={busy || !linkUrl.trim()}>
                {busy ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Link2 className="w-4 h-4 mr-2" />
                )}
                Save link
              </Button>
            </div>
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  );
};
