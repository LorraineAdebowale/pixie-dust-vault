import { useEffect, useMemo, useState, useCallback } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Navbar } from '@/components/Navbar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { TagEditor } from '@/components/TagEditor';
import { FileCard, FileItem } from '@/components/FileCard';
import { Slideshow } from '@/components/Slideshow';
import { AssetPreviewDialog } from '@/components/AssetPreviewDialog';
import { AddFilesToTopicDialog } from '@/components/AddFilesToTopicDialog';
import { useFiles } from '@/hooks/useFiles';
import { useTopics, type Topic } from '@/hooks/useTopics';
import { supabase } from '@/integrations/supabase/client';
import {
  ArrowLeft,
  BookOpen,
  Copy,
  Globe,
  Lock,
  LogOut,
  Pencil,
  Play,
  Plus,
  Tag as TagIcon,
  Trash2,
  Users,
  GripVertical,
  Link2,
  Settings as SettingsIcon,
} from 'lucide-react';
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from '@/components/ui/hover-card';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

/**
 * Universal Topic Hub — `/t/:slug`
 *
 * One page for what used to be Playlists + Subjects:
 *   - Owner sees full management UI: rename, edit description, manage tags,
 *     add/reorder manual assets, manage subscribers (when shared), flip
 *     visibility, delete topic.
 *   - Subscriber sees a clean read-only gallery + Leave button.
 *
 * The asset list is the **union** of:
 *   1. Manual `topic_assets` ordered by their explicit `position`
 *   2. Tag-matched files (any of the owner's files whose tags overlap with
 *      `topic_tags`), ordered chronologically (newest first).
 * Drafts are visible to the owner only.
 */
const TopicHub = () => {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const {
    topics,
    loading: topicsLoading,
    refetch,
    updateTopic,
    uniqueChannelSlug,
    slugifyChannel,
    deleteTopic,
    unsubscribe,
    getTopicTags,
    setTopicTags,
    addAssetsToTopic,
    getEnforcedTopicTag,
    removeAssetFromTopic,
    reorderTopicAssets,
    getSubscribers,
    removeSubscriber,
  } = useTopics();
  const {
    files,
    toggleFavorite,
    deleteFile,
    renameFile,
    updateTags,
    getDownloadUrl,
    getShareUrl,
    getPreviewUrl,
    refetch: refetchFiles,
  } = useFiles();

  // Resolve the topic from the slug.
  const topic = useMemo<Topic | null>(() => {
    if (!slug) return null;
    return topics.find((t) => t.slug === slug) || null;
  }, [topics, slug]);

  const isOwner = topic?.is_owner ?? false;
  const isShared = topic?.is_shared ?? false;
  const audience = topic?.audience ?? 'personal';

  // Local state
  const [tags, setTags] = useState<string[]>([]);
  const [tagsLoading, setTagsLoading] = useState(true);
  const [tagEditorOpen, setTagEditorOpen] = useState(false);
  const [subscribers, setSubscribers] = useState<{ id: string; user_id: string }[]>([]);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [editingDesc, setEditingDesc] = useState(false);
  const [descDraft, setDescDraft] = useState('');
  const [allUserTags, setAllUserTags] = useState<string[]>([]);
  const [addAssetsOpen, setAddAssetsOpen] = useState(false);
  const [enforcedTag, setEnforcedTag] = useState<string>('topic');
  const [slideshowOpen, setSlideshowOpen] = useState(false);
  const [slideshowStart, setSlideshowStart] = useState(0);
  const [previewFile, setPreviewFile] = useState<FileItem | null>(null);
  const [manualIds, setManualIds] = useState<string[]>([]);
  const [dragId, setDragId] = useState<string | null>(null);
  const [slugDialogOpen, setSlugDialogOpen] = useState(false);
  const [proposedSlug, setProposedSlug] = useState('');
  const [slugBusy, setSlugBusy] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.localStorage.getItem('topicSettingsOpen') === '1';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      window.localStorage.setItem('topicSettingsOpen', settingsOpen ? '1' : '0');
    } catch {}
  }, [settingsOpen]);

  // Slug ⇄ name sync — mirrors the file/content title→URL flow.
  const proposedSlugFromName = useMemo(
    () => (topic ? slugifyChannel(topic.name || '') : ''),
    [topic, slugifyChannel],
  );
  const slugOutOfSync = !!(
    topic && isOwner && proposedSlugFromName && proposedSlugFromName !== topic.slug
  );

  const openSlugDialog = useCallback(async () => {
    if (!topic) return;
    const base = proposedSlugFromName || topic.slug || 'channel';
    if (base === topic.slug) {
      toast.info('URL already matches the name');
      return;
    }
    setSlugBusy(true);
    try {
      const next = await uniqueChannelSlug(topic.user_id, base, topic.id);
      setProposedSlug(next);
      setSlugDialogOpen(true);
    } finally {
      setSlugBusy(false);
    }
  }, [topic, proposedSlugFromName, uniqueChannelSlug]);

  const confirmSlugChange = useCallback(async () => {
    if (!topic || !proposedSlug) return;
    setSlugBusy(true);
    try {
      const ok = await updateTopic(topic.id, { slug: proposedSlug });
      if (ok) {
        setSlugDialogOpen(false);
        toast.success('URL updated');
        navigate(`/t/${proposedSlug}`, { replace: true });
      }
    } finally {
      setSlugBusy(false);
    }
  }, [topic, proposedSlug, updateTopic, navigate]);

  // Resolve (and seed if missing) the enforced tag whenever the add dialog
  // opens, then refresh local topic tag rules so the new asset shows up via
  // the tag-rule union immediately after creation.
  useEffect(() => {
    if (!topic || !addAssetsOpen || !isOwner) return;
    let cancelled = false;
    (async () => {
      const t = await getEnforcedTopicTag(topic.id, topic.name);
      if (cancelled) return;
      if (t) setEnforcedTag(t);
      const fresh = await getTopicTags(topic.id);
      if (!cancelled) setTags(fresh);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addAssetsOpen, topic?.id, isOwner]);

  // Pull tags + manual asset list + subscribers
  useEffect(() => {
    if (!topic) return;
    let cancelled = false;
    (async () => {
      setTagsLoading(true);
      const [t, manual] = await Promise.all([
        getTopicTags(topic.id),
        supabase
          .from('channel_assets')
          .select('file_id, position, created_at')
          .eq('channel_id', topic.id)
          .order('position', { ascending: true })
          .order('created_at', { ascending: true }),
      ]);
      if (cancelled) return;
      setTags(t);
      setManualIds(((manual.data as any[]) ?? []).map((r) => r.file_id));
      setTagsLoading(false);

      if (isOwner && isShared) {
        const subs = await getSubscribers(topic.id);
        if (!cancelled) setSubscribers(subs);
      } else {
        setSubscribers([]);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [topic?.id, isOwner, isShared]);

  // Suggest tags from the user's files for the editor
  useEffect(() => {
    const set = new Set<string>();
    files.forEach((f) => f.tags.forEach((t) => set.add(t)));
    setAllUserTags(Array.from(set).sort());
  }, [files]);

  // Compose the visible asset list = manual (in position order) + tag-matched
  // (chronological). De-duplicate, keep manual ordering authoritative.
  const visibleAssets = useMemo<FileItem[]>(() => {
    if (!topic) return [];
    const map = new Map(files.map((f) => [f.id, f]));
    const seen = new Set<string>();
    const out: FileItem[] = [];

    for (const fid of manualIds) {
      const f = map.get(fid);
      if (f && !seen.has(f.id)) {
        seen.add(f.id);
        out.push(f);
      }
    }

    if (tags.length > 0) {
      const lower = tags.map((t) => t.toLowerCase());
      const tagged = files
        .filter((f) => {
          if (seen.has(f.id)) return false;
          // Only the topic owner's files participate in the tag rule.
          if (f.tags.length === 0) return false;
          if (!isOwner && f.tags.length === 0) return false;
          // The file's tags must overlap with the topic's tags.
          const fTags = f.tags.map((t) => t.toLowerCase());
          return fTags.some((t) => lower.includes(t));
        })
        // For subscribers RLS already filters drafts out, but as a defence
        // hide drafts from subscribers in the UI too.
        .filter((f) => isOwner || (f as any).status !== 'draft')
        .sort((a, b) => (b.uploadDate < a.uploadDate ? -1 : 1));
      for (const f of tagged) {
        if (seen.has(f.id)) continue;
        seen.add(f.id);
        out.push(f);
      }
    }

    return out;
  }, [files, manualIds, tags, isOwner, topic]);

  // ---------- Owner actions -----------------------------------------

  const handleSaveName = async () => {
    if (!topic || !nameDraft.trim() || nameDraft === topic.name) {
      setEditingName(false);
      return;
    }
    await updateTopic(topic.id, { name: nameDraft.trim() });
    setEditingName(false);
  };

  const handleSaveDesc = async () => {
    if (!topic) return;
    if (descDraft === (topic.description ?? '')) {
      setEditingDesc(false);
      return;
    }
    await updateTopic(topic.id, { description: descDraft.trim() || null });
    setEditingDesc(false);
  };

  const handleSaveTags = async (next: string[]) => {
    if (!topic) return;
    await setTopicTags(topic.id, next);
    setTags(next.map((t) => t.trim().toLowerCase()).filter(Boolean));
  };

  const handleDelete = async () => {
    if (!topic) return;
    const ok = await deleteTopic(topic.id);
    if (ok) navigate('/');
  };

  const handleUnsubscribe = async () => {
    if (!topic) return;
    const ok = await unsubscribe(topic.id);
    if (ok) navigate('/');
  };

  const handleSetAudience = async (next: 'personal' | 'one_to_one' | 'group' | 'public') => {
    if (!topic) return;
    await updateTopic(topic.id, { audience: next });
  };

  const handleAddAssets = async (ids: string[]) => {
    if (!topic) return;
    await addAssetsToTopic(topic.id, ids);
    setManualIds((prev) => Array.from(new Set([...prev, ...ids])));
  };

  const handleRemoveAsset = async (fileId: string) => {
    if (!topic) return;
    await removeAssetFromTopic(topic.id, fileId);
    setManualIds((prev) => prev.filter((id) => id !== fileId));
  };

  // Drag & drop reordering of MANUAL assets only.
  const handleDragOver = (e: React.DragEvent) => e.preventDefault();
  const handleDrop = useCallback(
    async (overId: string) => {
      if (!topic || !dragId || dragId === overId) return;
      const next = [...manualIds];
      const fromIdx = next.indexOf(dragId);
      const toIdx = next.indexOf(overId);
      if (fromIdx === -1 || toIdx === -1) return;
      next.splice(fromIdx, 1);
      next.splice(toIdx, 0, dragId);
      setManualIds(next);
      setDragId(null);
      await reorderTopicAssets(topic.id, next);
    },
    [dragId, manualIds, reorderTopicAssets, topic]
  );

  // ---------- File row helpers --------------------------------------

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
    try {
      await navigator.clipboard.writeText(url);
      toast.success('Share link copied');
    } catch {
      toast.error('Could not copy link');
    }
  };

  const copyInvite = () => {
    if (!topic?.invite_code) return;
    const link = `${window.location.origin}/join/${topic.invite_code}`;
    navigator.clipboard.writeText(link);
    toast.success('Invite link copied');
  };

  const copyCode = () => {
    if (!topic?.invite_code) return;
    navigator.clipboard.writeText(topic.invite_code);
    toast.success('Code copied');
  };

  // SEO
  useEffect(() => {
    if (!topic) return;
    document.title = `${topic.name} — Topic`;
  }, [topic?.name]);

  // ---------- Render -----------------------------------------------

  if (topicsLoading) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <p className="text-center text-muted-foreground py-20">Loading…</p>
      </div>
    );
  }

  if (!topic) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <main className="max-w-3xl mx-auto px-4 py-12 text-center space-y-4">
          <p className="text-muted-foreground">
            Topic not found, or you don't have access.
          </p>
          <Link to="/"><Button variant="outline">Back home</Button></Link>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-3 sm:py-4 space-y-4">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate('/')}
          className="-ml-2 h-7 text-xs"
        >
          <ArrowLeft className="w-3.5 h-3.5 mr-1" /> Back
        </Button>

        {/* ===== Header — compact single-row identity ===== */}
        <header className="space-y-2">
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <div className="w-9 h-9 rounded-lg bg-gradient-electric flex items-center justify-center shrink-0">
                <BookOpen className="w-4.5 h-4.5 text-primary-foreground" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  {editingName && isOwner ? (
                    <Input
                      autoFocus
                      value={nameDraft}
                      onChange={(e) => setNameDraft(e.target.value)}
                      onBlur={handleSaveName}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSaveName();
                        if (e.key === 'Escape') setEditingName(false);
                      }}
                      className="text-xl sm:text-2xl font-semibold h-auto px-2 py-0.5 max-w-sm"
                      style={{ fontFamily: "'Merriweather', Georgia, serif" }}
                    />
                  ) : (
                    <h1
                      className="text-xl sm:text-2xl font-bold tracking-tight truncate"
                      style={{ fontFamily: "'Merriweather', Georgia, serif" }}
                      onClick={() => {
                        if (isOwner) {
                          setNameDraft(topic.name);
                          setEditingName(true);
                        }
                      }}
                    >
                      {topic.name}
                    </h1>
                  )}
                  {/* Audience badge — owner: hover to change channel type */}
                  {isOwner ? (
                    <HoverCard openDelay={120} closeDelay={120}>
                      <HoverCardTrigger asChild>
                        <button
                          type="button"
                          className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-card/40 hover:bg-card/80 text-[9px] uppercase tracking-wider px-1.5 h-5 transition"
                          aria-label="Change channel audience"
                        >
                          {audience === 'personal' ? (
                            <><Lock className="w-2.5 h-2.5" /> Personal</>
                          ) : audience === 'one_to_one' ? (
                            <><Users className="w-2.5 h-2.5" /> 1-to-1</>
                          ) : audience === 'group' ? (
                            <><Users className="w-2.5 h-2.5" /> Group</>
                          ) : (
                            <><Globe className="w-2.5 h-2.5" /> Public</>
                          )}
                        </button>
                      </HoverCardTrigger>
                      <HoverCardContent align="start" className="w-64 p-2 space-y-2">
                        <div className="text-[10px] uppercase tracking-wider text-muted-foreground px-1">
                          Channel type
                        </div>
                        <div className="grid grid-cols-2 gap-1.5">
                          {(
                            [
                              { key: 'personal', label: 'Personal', hint: 'Only me' },
                              { key: 'one_to_one', label: '1-to-1', hint: 'Me + one' },
                              { key: 'group', label: 'Group', hint: 'With code' },
                              { key: 'public', label: 'Public', hint: 'Signed in' },
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.key}
                              type="button"
                              onClick={() => handleSetAudience(opt.key)}
                              className={cn(
                                'text-left rounded-lg border px-2 py-1.5 transition',
                                audience === opt.key
                                  ? 'border-primary bg-primary/10'
                                  : 'border-border/60 bg-card/40 hover:bg-card/70',
                              )}
                            >
                              <div className="text-xs font-medium">{opt.label}</div>
                              <div className="text-[10px] text-muted-foreground">
                                {opt.hint}
                              </div>
                            </button>
                          ))}
                        </div>
                        {isShared && topic.invite_code && (
                          <div className="pt-1 space-y-1.5 border-t border-border/40">
                            <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                              Invite code
                            </div>
                            <Badge
                              variant="outline"
                              className="font-mono text-xs uppercase tracking-wider px-2 py-0.5 cursor-pointer"
                              onClick={copyCode}
                            >
                              {topic.invite_code}
                            </Badge>
                          </div>
                        )}
                      </HoverCardContent>
                    </HoverCard>
                  ) : (
                    <Badge
                      variant="outline"
                      className="text-[9px] uppercase tracking-wider gap-1 px-1.5 py-0 h-5"
                    >
                      {audience === 'personal' ? (
                        <><Lock className="w-2.5 h-2.5" /> Personal</>
                      ) : audience === 'one_to_one' ? (
                        <><Users className="w-2.5 h-2.5" /> 1-to-1</>
                      ) : audience === 'group' ? (
                        <><Users className="w-2.5 h-2.5" /> Group</>
                      ) : (
                        <><Globe className="w-2.5 h-2.5" /> Public</>
                      )}
                    </Badge>
                  )}
                </div>
                <div className="flex items-center gap-3 text-[11px] text-muted-foreground flex-wrap mt-0.5">
                  <button
                    type="button"
                    onClick={slugOutOfSync ? openSlugDialog : undefined}
                    disabled={!slugOutOfSync || slugBusy}
                    title={
                      !isOwner
                        ? `/t/${topic.slug}`
                        : slugOutOfSync
                        ? 'URL is out of sync with the name — click to update'
                        : 'URL matches the name'
                    }
                    className={cn(
                      'inline-flex items-center gap-1 truncate max-w-[28ch] rounded transition',
                      slugOutOfSync
                        ? 'text-amber-600 dark:text-amber-400 hover:bg-amber-500/10 cursor-pointer px-1'
                        : 'cursor-default',
                    )}
                  >
                    <span className="truncate">/t/{topic.slug}</span>
                    {slugOutOfSync && <Link2 className="w-3 h-3 shrink-0" />}
                  </button>
                  <span className="tabular-nums">
                    {visibleAssets.length} {visibleAssets.length === 1 ? 'asset' : 'assets'}
                  </span>

                  {/* Smart tags chip — owner: hover to edit */}
                  {isOwner ? (
                    <HoverCard openDelay={120} closeDelay={120}>
                      <HoverCardTrigger asChild>
                        <button
                          type="button"
                          className="inline-flex items-center gap-1 rounded hover:text-foreground transition"
                          aria-label="Smart tags"
                        >
                          <TagIcon className="w-3 h-3" /> {tags.length}
                        </button>
                      </HoverCardTrigger>
                      <HoverCardContent align="start" className="w-64 p-2 space-y-2">
                        <div className="text-[10px] uppercase tracking-wider text-muted-foreground px-1">
                          Smart tags
                        </div>
                        <div className="flex flex-wrap gap-1 px-1 min-h-[1.5rem]">
                          {tagsLoading ? (
                            <span className="text-[11px] text-muted-foreground">Loading…</span>
                          ) : tags.length === 0 ? (
                            <span className="text-[11px] text-muted-foreground">
                              No tag rules yet.
                            </span>
                          ) : (
                            tags.map((t) => (
                              <Link key={t} to={`/tag/${encodeURIComponent(t)}`}>
                                <Badge
                                  variant="secondary"
                                  className="cursor-pointer text-[10px] px-1.5 py-0 hover:bg-secondary/80"
                                >
                                  #{t}
                                </Badge>
                              </Link>
                            ))
                          )}
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setTagEditorOpen(true)}
                          className="w-full h-7 text-xs"
                        >
                          <Pencil className="w-3 h-3 mr-1" /> Edit tags
                        </Button>
                      </HoverCardContent>
                    </HoverCard>
                  ) : (
                    <span className="flex items-center gap-1">
                      <TagIcon className="w-3 h-3" /> {tags.length}
                    </span>
                  )}

                  {/* Subscribers chip — owner: hover to manage / share invite */}
                  {isShared && (
                    isOwner ? (
                      <HoverCard openDelay={120} closeDelay={120}>
                        <HoverCardTrigger asChild>
                          <button
                            type="button"
                            className="inline-flex items-center gap-1 rounded hover:text-foreground transition"
                            aria-label="Subscribers"
                          >
                            <Users className="w-3 h-3" /> {topic.subscriber_count}
                          </button>
                        </HoverCardTrigger>
                        <HoverCardContent align="start" className="w-72 p-2 space-y-2">
                          <div className="text-[10px] uppercase tracking-wider text-muted-foreground px-1">
                            Subscribers ({subscribers.length})
                          </div>
                          {topic.invite_code && (
                            <div className="space-y-1.5 px-1">
                              <div className="flex items-center gap-2">
                                <Badge
                                  variant="outline"
                                  className="font-mono text-xs uppercase tracking-wider px-2 py-0.5 cursor-pointer"
                                  onClick={copyCode}
                                  title="Copy code"
                                >
                                  {topic.invite_code}
                                </Badge>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={copyInvite}
                                  className="h-7 text-xs flex-1"
                                >
                                  <Copy className="w-3 h-3 mr-1" /> Invite link
                                </Button>
                              </div>
                            </div>
                          )}
                          <div className="max-h-56 overflow-auto px-1">
                            {subscribers.length === 0 ? (
                              <p className="text-[11px] text-muted-foreground py-1">
                                No one's joined yet. Share the invite link above.
                              </p>
                            ) : (
                              <ul className="divide-y divide-border/50">
                                {subscribers.map((s) => (
                                  <li
                                    key={s.id}
                                    className="py-1.5 flex items-center justify-between gap-2 text-xs"
                                  >
                                    <span
                                      className="font-mono text-[10px] text-muted-foreground truncate"
                                      title={s.user_id}
                                    >
                                      {s.user_id.slice(0, 8)}…
                                    </span>
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      className="h-6 px-2 text-[11px]"
                                      onClick={async () => {
                                        const ok = await removeSubscriber(s.id);
                                        if (ok) {
                                          setSubscribers((prev) =>
                                            prev.filter((x) => x.id !== s.id),
                                          );
                                        }
                                      }}
                                    >
                                      Remove
                                    </Button>
                                  </li>
                                ))}
                              </ul>
                            )}
                          </div>
                        </HoverCardContent>
                      </HoverCard>
                    ) : (
                      <span className="flex items-center gap-1">
                        <Users className="w-3 h-3" /> {topic.subscriber_count}
                      </span>
                    )
                  )}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1.5 flex-wrap">

              <Button
                size="sm"
                onClick={() => {
                  if (!visibleAssets.length) {
                    return toast.error('Nothing to play');
                  }
                  setSlideshowStart(0);
                  setSlideshowOpen(true);
                }}
                className="gap-1.5 rounded-full"
              >
                <Play className="w-4 h-4" /> Play
              </Button>
              {isOwner ? (
                <>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setAddAssetsOpen(true)}
                    className="gap-1.5"
                  >
                    <Plus className="w-4 h-4" /> Add assets
                  </Button>
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="outline" size="sm" className="gap-1.5">
                        <Trash2 className="w-4 h-4" /> Delete
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Delete this channel?</AlertDialogTitle>
                        <AlertDialogDescription>
                          {isShared
                            ? 'Subscribers will lose access to files shared via this channel. Your original files are not deleted.'
                            : 'The topic will be removed. Your original files are not deleted.'}
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDelete}>
                          Delete
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </>
              ) : (
                <Button variant="outline" size="sm" onClick={handleUnsubscribe}>
                  <LogOut className="w-4 h-4 mr-1.5" /> Leave
                </Button>
              )}
            </div>
          </div>

          {/* Description — compact, click to edit */}
          {editingDesc && isOwner ? (
            <div className="space-y-1.5">
              <Textarea
                value={descDraft}
                onChange={(e) => setDescDraft(e.target.value)}
                placeholder="Describe what this channel is about…"
                rows={2}
                className="resize-none text-sm"
              />
              <div className="flex gap-2">
                <Button size="sm" onClick={handleSaveDesc} className="h-7 text-xs">Save</Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => setEditingDesc(false)}
                  className="h-7 text-xs"
                >
                  Cancel
                </Button>
              </div>
            </div>
          ) : topic.description ? (
            <p
              className={cn(
                'text-xs text-muted-foreground leading-snug max-w-2xl line-clamp-2',
                isOwner && 'cursor-text hover:text-foreground transition'
              )}
              onClick={() => {
                if (isOwner) {
                  setDescDraft(topic.description ?? '');
                  setEditingDesc(true);
                }
              }}
            >
              {topic.description}
            </p>
          ) : isOwner ? (
            <button
              type="button"
              onClick={() => {
                setDescDraft('');
                setEditingDesc(true);
              }}
              className="text-[11px] italic text-muted-foreground/70 inline-flex items-center gap-1 hover:text-foreground transition"
            >
              <Pencil className="w-3 h-3" /> Add a description
            </button>
          ) : null}
        </header>


        {/* ===== Body: compact settings aside (owner) + content ===== */}
        <div
          className={cn(
            'grid gap-6',
            isOwner && settingsOpen
              ? 'lg:grid-cols-[240px_minmax(0,1fr)]'
              : 'grid-cols-1',
          )}
        >
          {isOwner && (
            <aside className="space-y-2 lg:sticky lg:top-4 lg:self-start">
              <button
                type="button"
                onClick={() => setSettingsOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition"
                title={settingsOpen ? 'Hide channel settings' : 'Show channel settings'}
              >
                <SettingsIcon className="w-3.5 h-3.5" />
                {settingsOpen ? 'Hide settings' : 'Channel settings'}
              </button>

              {settingsOpen && (
                <Card className="p-2 glass-card">
                  <Accordion type="multiple" className="w-full">
                    <AccordionItem
                      value="audience"
                      className="border-b border-border/40 last:border-b-0"
                    >
                      <AccordionTrigger className="py-2 px-1 text-xs font-medium hover:no-underline">
                        <span className="flex items-center gap-1.5">
                          {audience === 'personal' ? (
                            <Lock className="w-3.5 h-3.5 text-muted-foreground" />
                          ) : audience === 'public' ? (
                            <Globe className="w-3.5 h-3.5 text-primary" />
                          ) : (
                            <Users className="w-3.5 h-3.5 text-primary" />
                          )}
                          {audience === 'personal'
                            ? 'Personal'
                            : audience === 'one_to_one'
                            ? '1-to-1'
                            : audience === 'group'
                            ? 'Group'
                            : 'Public'}
                        </span>
                      </AccordionTrigger>
                      <AccordionContent className="px-1 pb-3 space-y-2">
                        <div className="grid grid-cols-2 gap-1.5">
                          {(
                            [
                              { key: 'personal', label: 'Personal', hint: 'Only me' },
                              { key: 'one_to_one', label: '1-to-1', hint: 'Me + one' },
                              { key: 'group', label: 'Group', hint: 'With code' },
                              { key: 'public', label: 'Public', hint: 'Signed in' },
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.key}
                              type="button"
                              onClick={() => handleSetAudience(opt.key)}
                              className={cn(
                                'text-left rounded-lg border px-2 py-1.5 transition',
                                audience === opt.key
                                  ? 'border-primary bg-primary/10'
                                  : 'border-border/60 bg-card/40 hover:bg-card/70',
                              )}
                            >
                              <div className="text-xs font-medium">{opt.label}</div>
                              <div className="text-[10px] text-muted-foreground">
                                {opt.hint}
                              </div>
                            </button>
                          ))}
                        </div>
                        {isShared && topic.invite_code && (
                          <div className="space-y-1.5 pt-1">
                            <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                              Invite code
                            </div>
                            <Badge
                              variant="outline"
                              className="font-mono text-xs uppercase tracking-wider px-2 py-0.5 cursor-pointer"
                              onClick={copyCode}
                            >
                              {topic.invite_code}
                            </Badge>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={copyInvite}
                              className="w-full h-7 text-xs"
                            >
                              <Copy className="w-3 h-3 mr-1" /> Copy invite link
                            </Button>
                          </div>
                        )}
                      </AccordionContent>
                    </AccordionItem>

                    <AccordionItem
                      value="tags"
                      className="border-b border-border/40 last:border-b-0"
                    >
                      <AccordionTrigger className="py-2 px-1 text-xs font-medium hover:no-underline">
                        <span className="flex items-center gap-1.5">
                          <TagIcon className="w-3.5 h-3.5" />
                          Smart tags ({tags.length})
                        </span>
                      </AccordionTrigger>
                      <AccordionContent className="px-1 pb-3 space-y-2">
                        <div className="flex flex-wrap gap-1">
                          {tagsLoading ? (
                            <span className="text-[11px] text-muted-foreground">Loading…</span>
                          ) : tags.length === 0 ? (
                            <span className="text-[11px] text-muted-foreground">
                              No tag rules yet.
                            </span>
                          ) : (
                            tags.map((t) => (
                              <Link key={t} to={`/tag/${encodeURIComponent(t)}`}>
                                <Badge
                                  variant="secondary"
                                  className="cursor-pointer text-[10px] px-1.5 py-0 hover:bg-secondary/80"
                                >
                                  #{t}
                                </Badge>
                              </Link>
                            ))
                          )}
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setTagEditorOpen(true)}
                          className="w-full h-7 text-xs"
                        >
                          <Pencil className="w-3 h-3 mr-1" /> Edit tags
                        </Button>
                      </AccordionContent>
                    </AccordionItem>

                    {isShared && (
                      <AccordionItem value="subs" className="border-b-0">
                        <AccordionTrigger className="py-2 px-1 text-xs font-medium hover:no-underline">
                          <span className="flex items-center gap-1.5">
                            <Users className="w-3.5 h-3.5" />
                            Subscribers ({subscribers.length})
                          </span>
                        </AccordionTrigger>
                        <AccordionContent className="px-1 pb-3">
                          {subscribers.length === 0 ? (
                            <p className="text-[11px] text-muted-foreground">
                              No one's joined yet.
                            </p>
                          ) : (
                            <ul className="divide-y divide-border/50">
                              {subscribers.map((s) => (
                                <li
                                  key={s.id}
                                  className="py-1.5 flex items-center justify-between gap-2 text-xs"
                                >
                                  <span
                                    className="font-mono text-[10px] text-muted-foreground truncate"
                                    title={s.user_id}
                                  >
                                    {s.user_id.slice(0, 8)}…
                                  </span>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="h-6 px-2 text-[11px]"
                                    onClick={async () => {
                                      const ok = await removeSubscriber(s.id);
                                      if (ok) {
                                        setSubscribers((prev) =>
                                          prev.filter((x) => x.id !== s.id),
                                        );
                                      }
                                    }}
                                  >
                                    Remove
                                  </Button>
                                </li>
                              ))}
                            </ul>
                          )}
                        </AccordionContent>
                      </AccordionItem>
                    )}
                  </Accordion>
                </Card>
              )}
            </aside>
          )}

          <div className="space-y-6 min-w-0">


        {/* Subscriber view: read-only tag list */}
        {!isOwner && tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {tags.map((t) => (
              <Link key={t} to={`/tag/${encodeURIComponent(t)}`}>
                <Badge variant="secondary" className="cursor-pointer hover:bg-secondary/80">
                  #{t}
                </Badge>
              </Link>
            ))}
          </div>
        )}

        {/* ===== Asset gallery ===== */}
        <section className="space-y-3">
          <h2 className="text-lg font-medium">
            Assets
            <span className="text-muted-foreground text-sm ml-2 tabular-nums">
              ({visibleAssets.length})
            </span>
          </h2>
          {visibleAssets.length === 0 ? (
            <Card className="p-10 text-center glass-card space-y-3">
              <p className="text-sm text-muted-foreground">
                {tags.length === 0 && manualIds.length === 0
                  ? isOwner
                    ? 'Nothing here yet. Add files manually or set up a tag rule.'
                    : "Nothing here yet — check back soon."
                  : isOwner
                  ? "You don't have any matching files yet."
                  : 'Nothing here yet.'}
              </p>
              {isOwner && (
                <Button size="sm" onClick={() => setAddAssetsOpen(true)} className="gap-1.5">
                  <Plus className="w-4 h-4" /> Add assets
                </Button>
              )}
            </Card>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {visibleAssets.map((file, index) => {
                const isManual = manualIds.includes(file.id);
                return (
                  <div
                    key={file.id}
                    draggable={isOwner && isManual}
                    onDragStart={() => isOwner && isManual && setDragId(file.id)}
                    onDragOver={isOwner && isManual ? handleDragOver : undefined}
                    onDrop={
                      isOwner && isManual ? () => handleDrop(file.id) : undefined
                    }
                    className={cn(
                      'relative',
                      dragId === file.id && 'opacity-50'
                    )}
                  >
                    {isOwner && isManual && (
                      <span
                        className="absolute top-1.5 left-1.5 z-10 rounded-md bg-background/70 backdrop-blur p-1 opacity-0 group-hover:opacity-100 hover:opacity-100"
                        title="Drag to reorder"
                      >
                        <GripVertical className="w-3.5 h-3.5 text-muted-foreground" />
                      </span>
                    )}
                    <FileCard
                      file={file}
                      onToggleFavorite={
                        isOwner ? (f) => toggleFavorite(f.id, f.favorite) : undefined
                      }
                      onDownload={handleDownload}
                      onShare={handleShare}
                      onDelete={isOwner ? (f) => deleteFile(f.id) : undefined}
                      onRename={
                        isOwner
                          ? (f, name) => renameFile(f.id, name)
                          : undefined
                      }
                      onUpdateTags={
                        isOwner
                          ? (f, tagsNext) => updateTags(f.id, tagsNext)
                          : undefined
                      }
                      onPreview={(f) => setPreviewFile(f)}
                    />
                    {isOwner && isManual && (
                      <button
                        onClick={() => handleRemoveAsset(file.id)}
                        className="absolute bottom-1.5 right-1.5 z-10 rounded-md bg-background/80 backdrop-blur px-2 py-1 text-[10px] text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100"
                        title="Remove from topic"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
          </div>
        </div>
      </main>

      {/* Slideshow */}
      <Slideshow
        files={visibleAssets}
        startIndex={slideshowStart}
        open={slideshowOpen}
        onClose={() => setSlideshowOpen(false)}
        getPreviewUrl={getPreviewUrl}
      />

      {/* Asset preview modal */}
      <AssetPreviewDialog
        file={previewFile}
        open={!!previewFile}
        onOpenChange={(o) => !o && setPreviewFile(null)}
      />

      {/* Tag editor */}
      <TagEditor
        open={tagEditorOpen}
        onOpenChange={setTagEditorOpen}
        initialTags={tags}
        suggestions={allUserTags}
        title="Topic tag rules"
        subtitle="Files of yours tagged with any of these will appear in this channel."
        onSave={handleSaveTags}
      />

      {/* Add files dialog */}
      {isOwner && topic && (
        <AddFilesToTopicDialog
          open={addAssetsOpen}
          onOpenChange={setAddAssetsOpen}
          files={files}
          existingIds={manualIds}
          onAdd={handleAddAssets}
          channelName={topic.name}
          enforcedTag={enforcedTag}
          onAssetCreated={async () => {
            // Re-pull files (the new asset just got created) and the topic's
            // tag rules (the enforced tag may have been seeded just-in-time),
            // so the new asset appears in the visible list immediately.
            await refetchFiles();
            if (topic) {
              const fresh = await getTopicTags(topic.id);
              setTags(fresh);
            }
            refetch();
          }}
        />
      )}

      <AlertDialog open={slugDialogOpen} onOpenChange={setSlugDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Update URL to match the name?</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm">
                <p>
                  Any existing links, bookmarks, or invite-code previews
                  pointing to the old URL will stop working. The channel name
                  itself won't change.
                </p>
                <div className="rounded-md border border-border bg-muted/40 p-2 font-mono text-xs space-y-1">
                  <div className="text-muted-foreground line-through">
                    /t/{topic?.slug}
                  </div>
                  <div className="text-foreground">/t/{proposedSlug}</div>
                </div>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={slugBusy}>Keep current URL</AlertDialogCancel>
            <AlertDialogAction onClick={confirmSlugChange} disabled={slugBusy}>
              {slugBusy ? 'Updating…' : 'Update URL'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default TopicHub;
