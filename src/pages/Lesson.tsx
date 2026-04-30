import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Navbar } from '@/components/Navbar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { TagMultiSelect } from '@/components/TagMultiSelect';
import { useLessons, type Lesson } from '@/hooks/useLessons';
import { useTags } from '@/hooks/useTags';
import {
  ArrowLeft,
  Eye,
  Pencil,
  Sparkles,
  Image as ImageIcon,
  ChevronDown,
  ExternalLink,
  Loader2,
  CheckCircle2,
  Circle,
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

/**
 * Lesson page — /lessons/:slug
 *
 * Single page that handles both Lesson (rich body) and Link assets.
 * View ⇄ Edit toggle keeps you in place (no route jump).
 * Blog Mode toggle re-skins the body in serif/sans typography with a
 * generous reading column. Bland Mode is the simple draft view.
 */
const LessonPage = () => {
  const { slug } = useParams<{ slug: string }>();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { fetchBySlug, updateLesson } = useLessons();
  const { getAssetTagNames, setAssetTags } = useTags();

  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(params.get('edit') === '1');
  const [saving, setSaving] = useState(false);

  // Local editable state
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [heroUrl, setHeroUrl] = useState('');
  const [heroPrompt, setHeroPrompt] = useState('');
  const [linkUrl, setLinkUrl] = useState('');
  const [blogMode, setBlogMode] = useState(true);
  const [status, setStatus] = useState<'draft' | 'published'>('draft');
  const [tags, setTags] = useState<string[]>([]);
  const [promptOpen, setPromptOpen] = useState(false);

  // Load
  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    setLoading(true);
    fetchBySlug(slug).then(async (l) => {
      if (cancelled) return;
      if (!l) {
        setLoading(false);
        return;
      }
      setLesson(l);
      setTitle(l.name);
      setBody(l.body ?? '');
      setHeroUrl(l.hero_image_url ?? '');
      setHeroPrompt(l.hero_prompt ?? '');
      setLinkUrl(l.url ?? '');
      setBlogMode(!!l.blog_mode);
      setStatus((l.status as any) ?? 'draft');
      const names = await getAssetTagNames(l.id);
      if (!cancelled) setTags(names);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  const dirty = useMemo(() => {
    if (!lesson) return false;
    return (
      title !== lesson.name ||
      body !== (lesson.body ?? '') ||
      heroUrl !== (lesson.hero_image_url ?? '') ||
      heroPrompt !== (lesson.hero_prompt ?? '') ||
      linkUrl !== (lesson.url ?? '') ||
      blogMode !== !!lesson.blog_mode ||
      status !== ((lesson.status as any) ?? 'draft')
    );
  }, [lesson, title, body, heroUrl, heroPrompt, linkUrl, blogMode, status]);

  const handleSave = async () => {
    if (!lesson) return;
    setSaving(true);
    try {
      const ok = await updateLesson(lesson.id, {
        name: title,
        body,
        hero_image_url: heroUrl.trim() || null,
        hero_prompt: heroPrompt.trim() || null,
        url: linkUrl.trim() || null,
        blog_mode: blogMode,
        status,
      });
      if (ok) {
        await setAssetTags(lesson.id, tags);
        setLesson({
          ...lesson,
          name: title,
          body,
          hero_image_url: heroUrl.trim() || null,
          hero_prompt: heroPrompt.trim() || null,
          url: linkUrl.trim() || null,
          blog_mode: blogMode,
          status,
        });
        toast.success('Saved');
      }
    } finally {
      setSaving(false);
    }
  };

  const toggleEdit = () => {
    const next = !editing;
    setEditing(next);
    setParams(next ? { edit: '1' } : {}, { replace: true });
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="flex items-center justify-center py-32 text-muted-foreground gap-2">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading…
        </div>
      </div>
    );
  }

  if (!lesson) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="max-w-md mx-auto py-32 text-center space-y-3">
          <h2 className="text-lg font-medium">Lesson not found</h2>
          <p className="text-sm text-muted-foreground">
            This lesson may have been deleted or its URL has changed.
          </p>
          <Button onClick={() => navigate('/')} variant="outline">
            <ArrowLeft className="w-4 h-4 mr-2" /> Back home
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />

      {/* Sticky toolbar */}
      <div className="sticky top-0 z-20 bg-background/80 backdrop-blur border-b border-border/50">
        <div className="max-w-4xl mx-auto px-4 py-2 flex items-center gap-2 flex-wrap">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => navigate(-1)}
            className="gap-1.5"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Back</span>
          </Button>

          <div className="text-xs text-muted-foreground hidden md:block truncate max-w-[20ch]">
            /lessons/{lesson.slug}
          </div>

          <div className="ml-auto flex items-center gap-1.5 flex-wrap">
            <button
              onClick={() => setStatus(status === 'published' ? 'draft' : 'published')}
              className={cn(
                'flex items-center gap-1 text-xs px-2 py-1 rounded-md border transition',
                status === 'published'
                  ? 'border-primary/40 bg-primary/10 text-primary'
                  : 'border-border text-muted-foreground hover:text-foreground'
              )}
              title="Drafts are hidden from subject subscribers"
            >
              {status === 'published' ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <Circle className="w-3.5 h-3.5" />
              )}
              {status === 'published' ? 'Published' : 'Draft'}
            </button>

            {lesson.kind === 'lesson' && (
              <div className="flex items-center gap-1.5 text-xs px-2 py-1 rounded-md border border-border">
                <span className={cn('text-muted-foreground', blogMode && 'text-foreground')}>Blog</span>
                <Switch checked={blogMode} onCheckedChange={setBlogMode} />
                <span className={cn('text-muted-foreground', !blogMode && 'text-foreground')}>Bland</span>
              </div>
            )}

            <Button size="sm" variant="ghost" onClick={toggleEdit} className="gap-1.5">
              {editing ? (
                <>
                  <Eye className="w-3.5 h-3.5" /> View
                </>
              ) : (
                <>
                  <Pencil className="w-3.5 h-3.5" /> Edit
                </>
              )}
            </Button>

            {editing && (
              <Button size="sm" onClick={handleSave} disabled={saving || !dirty}>
                {saving ? <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" /> : null}
                Save
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Hero banner */}
      {heroUrl && (
        <div className="w-full">
          <div className="max-w-5xl mx-auto px-4 pt-6">
            <div className="aspect-[21/9] w-full overflow-hidden rounded-2xl shadow-lg border border-border/40 bg-muted">
              <img
                src={heroUrl}
                alt={title}
                className="w-full h-full object-cover"
                loading="lazy"
              />
            </div>
          </div>
        </div>
      )}

      <main className="max-w-4xl mx-auto px-4 py-8 sm:py-10">
        {/* Title */}
        {editing ? (
          <Input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Untitled lesson"
            className={cn(
              'border-0 bg-transparent px-0 focus-visible:ring-0 mb-2',
              blogMode && lesson.kind === 'lesson'
                ? 'font-sans text-3xl sm:text-4xl font-bold tracking-tight h-auto'
                : 'text-2xl font-semibold h-auto'
            )}
          />
        ) : (
          <h1
            className={cn(
              'mb-2',
              blogMode && lesson.kind === 'lesson'
                ? 'font-sans text-3xl sm:text-4xl font-bold tracking-tight'
                : 'text-2xl font-semibold'
            )}
          >
            {title || 'Untitled lesson'}
          </h1>
        )}

        {/* Tags row */}
        <div className="flex flex-wrap gap-1.5 mb-6">
          {!editing &&
            tags.map((t) => (
              <Badge key={t} variant="secondary" className="text-xs font-normal">
                {t}
              </Badge>
            ))}
        </div>

        {/* Link asset: external URL prominent */}
        {lesson.kind === 'link' && (
          <div className="mb-8 p-4 rounded-xl border border-border bg-card/40 space-y-2">
            <Label className="text-xs uppercase tracking-wider text-muted-foreground">
              External link
            </Label>
            {editing ? (
              <Input
                type="url"
                value={linkUrl}
                onChange={(e) => setLinkUrl(e.target.value)}
                placeholder="https://…"
              />
            ) : linkUrl ? (
              <a
                href={linkUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 text-primary hover:underline break-all"
              >
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                {linkUrl}
              </a>
            ) : (
              <p className="text-sm text-muted-foreground">No URL set yet</p>
            )}
          </div>
        )}

        {/* Edit-mode metadata panel */}
        {editing && (
          <div className="space-y-4 mb-8 p-4 rounded-xl border border-border/60 bg-card/30">
            <div className="space-y-1.5">
              <Label htmlFor="hero" className="flex items-center gap-1.5 text-xs">
                <ImageIcon className="w-3.5 h-3.5" /> Hero image URL
              </Label>
              <Input
                id="hero"
                type="url"
                value={heroUrl}
                onChange={(e) => setHeroUrl(e.target.value)}
                placeholder="https://…"
              />
            </div>

            <Collapsible open={promptOpen} onOpenChange={setPromptOpen}>
              <CollapsibleTrigger asChild>
                <button
                  type="button"
                  className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  AI prompt archive
                  <ChevronDown
                    className={cn(
                      'w-3 h-3 transition-transform',
                      promptOpen && 'rotate-180'
                    )}
                  />
                </button>
              </CollapsibleTrigger>
              <CollapsibleContent className="pt-2">
                <Textarea
                  rows={3}
                  value={heroPrompt}
                  onChange={(e) => setHeroPrompt(e.target.value)}
                  placeholder="Save the prompt you used to generate the hero image so you can replicate the style later."
                />
              </CollapsibleContent>
            </Collapsible>

            <div className="space-y-1.5">
              <Label className="text-xs">Tags</Label>
              <TagMultiSelect value={tags} onChange={setTags} />
            </div>
          </div>
        )}

        {/* Body — only for Lesson kind */}
        {lesson.kind === 'lesson' && (
          <article
            className={cn(
              'lesson-body',
              blogMode ? 'lesson-body--blog' : 'lesson-body--bland'
            )}
          >
            {editing ? (
              <Textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                placeholder="Write your lesson… Markdown is welcome."
                className={cn(
                  'min-h-[50vh] resize-y border-0 bg-transparent focus-visible:ring-0 px-0',
                  blogMode
                    ? 'lesson-body--blog text-lg leading-relaxed'
                    : 'text-base font-mono leading-relaxed'
                )}
              />
            ) : body.trim() ? (
              <BlogRender markdown={body} blog={blogMode} />
            ) : (
              <p className="text-muted-foreground italic">
                No content yet. Click <strong>Edit</strong> to start writing.
              </p>
            )}
          </article>
        )}

        {/* AI prompt archive (read-only view) */}
        {!editing && heroPrompt && (
          <Collapsible open={promptOpen} onOpenChange={setPromptOpen} className="mt-12">
            <CollapsibleTrigger asChild>
              <button className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition">
                <Sparkles className="w-3.5 h-3.5" />
                Show AI prompt used for hero image
                <ChevronDown
                  className={cn(
                    'w-3 h-3 transition-transform',
                    promptOpen && 'rotate-180'
                  )}
                />
              </button>
            </CollapsibleTrigger>
            <CollapsibleContent className="pt-2">
              <pre className="text-xs whitespace-pre-wrap rounded-lg bg-muted/40 border border-border/50 p-3 font-mono">
                {heroPrompt}
              </pre>
            </CollapsibleContent>
          </Collapsible>
        )}
      </main>
    </div>
  );
};

/**
 * Very small markdown-ish renderer — keeps Phase 1 self-contained
 * (no new deps). Handles: # / ## / ### headers, blank-line paragraphs,
 * **bold**, *italic*, `code`, > quotes, - list items, and image lines.
 * In blog mode, images are rounded with a drop-shadow.
 */
const BlogRender = ({ markdown, blog }: { markdown: string; blog: boolean }) => {
  const lines = markdown.split(/\n/);
  const blocks: { kind: string; content: string }[] = [];
  let buf: string[] = [];
  const flush = () => {
    if (buf.length) {
      blocks.push({ kind: 'p', content: buf.join(' ') });
      buf = [];
    }
  };
  for (const raw of lines) {
    const line = raw.trimEnd();
    if (!line.trim()) {
      flush();
      continue;
    }
    if (line.startsWith('### ')) { flush(); blocks.push({ kind: 'h3', content: line.slice(4) }); continue; }
    if (line.startsWith('## ')) { flush(); blocks.push({ kind: 'h2', content: line.slice(3) }); continue; }
    if (line.startsWith('# ')) { flush(); blocks.push({ kind: 'h1', content: line.slice(2) }); continue; }
    if (line.startsWith('> ')) { flush(); blocks.push({ kind: 'quote', content: line.slice(2) }); continue; }
    if (/^[-*]\s+/.test(line)) { flush(); blocks.push({ kind: 'li', content: line.replace(/^[-*]\s+/, '') }); continue; }
    const img = line.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (img) { flush(); blocks.push({ kind: 'img', content: `${img[2]}|${img[1]}` }); continue; }
    buf.push(line);
  }
  flush();

  const inline = (text: string) => {
    const parts: (string | JSX.Element)[] = [];
    const regex = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
    let last = 0;
    let m: RegExpExecArray | null;
    let key = 0;
    while ((m = regex.exec(text))) {
      if (m.index > last) parts.push(text.slice(last, m.index));
      const tok = m[0];
      if (tok.startsWith('**')) parts.push(<strong key={key++}>{tok.slice(2, -2)}</strong>);
      else if (tok.startsWith('*')) parts.push(<em key={key++}>{tok.slice(1, -1)}</em>);
      else parts.push(<code key={key++}>{tok.slice(1, -1)}</code>);
      last = m.index + tok.length;
    }
    if (last < text.length) parts.push(text.slice(last));
    return parts;
  };

  return (
    <>
      {blocks.map((b, i) => {
        if (b.kind === 'h1') return <h1 key={i}>{inline(b.content)}</h1>;
        if (b.kind === 'h2') return <h2 key={i}>{inline(b.content)}</h2>;
        if (b.kind === 'h3') return <h3 key={i}>{inline(b.content)}</h3>;
        if (b.kind === 'quote') return <blockquote key={i}>{inline(b.content)}</blockquote>;
        if (b.kind === 'li') return <li key={i}>{inline(b.content)}</li>;
        if (b.kind === 'img') {
          const [src, alt] = b.content.split('|');
          return (
            <img
              key={i}
              src={src}
              alt={alt}
              loading="lazy"
              className={cn(
                'my-6 w-full',
                blog && 'rounded-xl shadow-lg'
              )}
            />
          );
        }
        return <p key={i}>{inline(b.content)}</p>;
      })}
    </>
  );
};

export default LessonPage;
