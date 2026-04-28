import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import { Navbar } from '@/components/Navbar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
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
import { NotePreviewDialog } from '@/components/notes/NotePreviewDialog';
import { useSubjects } from '@/hooks/useSubjects';
import { useFiles } from '@/hooks/useFiles';
import { supabase } from '@/integrations/supabase/client';
import {
  ArrowLeft,
  BookOpen,
  Copy,
  LogOut,
  Pencil,
  Tag as TagIcon,
  Trash2,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';

const SubjectDetail = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const {
    owned,
    subscribed,
    loading,
    updateSubject,
    deleteSubject,
    getSubjectTags,
    setSubjectTags,
    getSubscribers,
    removeSubscriber,
    unsubscribe,
  } = useSubjects();
  const { files, toggleFavorite, getDownloadUrl, getShareUrl } = useFiles();

  const subject = useMemo(
    () => [...owned, ...subscribed].find((s) => s.id === id) || null,
    [owned, subscribed, id]
  );
  const isOwner = subject?.is_owner ?? false;

  const [tags, setTags] = useState<string[]>([]);
  const [tagsLoading, setTagsLoading] = useState(true);
  const [tagEditorOpen, setTagEditorOpen] = useState(false);
  const [subscribers, setSubscribers] = useState<{ id: string; user_id: string }[]>([]);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [allUserTags, setAllUserTags] = useState<string[]>([]);
  const [notePreviewId, setNotePreviewId] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    (async () => {
      setTagsLoading(true);
      const t = await getSubjectTags(id);
      if (cancelled) return;
      setTags(t);
      setTagsLoading(false);
      if (isOwner) {
        const subs = await getSubscribers(id);
        if (cancelled) return;
        setSubscribers(subs);
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, isOwner]);

  // Suggest tags from the user's own files for the editor
  useEffect(() => {
    if (!isOwner) return;
    const set = new Set<string>();
    files.forEach((f) => f.tags.forEach((t) => set.add(t)));
    setAllUserTags(Array.from(set).sort());
  }, [files, isOwner]);

  // Files visible inside this subject. For owner: their files matching tags.
  // For subscriber: all visible files (RLS already filters) whose owner = subject owner and tags overlap.
  const subjectFiles = useMemo<FileItem[]>(() => {
    if (!subject || tags.length === 0) return [];
    return files.filter((f) => f.tags.some((t) => tags.includes(t)));
  }, [files, tags, subject]);

  const copyInvite = () => {
    if (!subject) return;
    const link = `${window.location.origin}/join/${subject.invite_code}`;
    navigator.clipboard.writeText(link);
    toast.success('Invite link copied');
  };

  const copyCode = () => {
    if (!subject) return;
    navigator.clipboard.writeText(subject.invite_code);
    toast.success('Code copied');
  };

  const handleSaveName = async () => {
    if (!subject || !nameDraft.trim() || nameDraft === subject.name) {
      setEditingName(false);
      return;
    }
    await updateSubject(subject.id, { name: nameDraft.trim() });
    setEditingName(false);
  };

  const handleSaveTags = async (next: string[]) => {
    if (!subject) return;
    await setSubjectTags(subject.id, next);
    setTags(next.map((t) => t.trim().toLowerCase()).filter(Boolean));
  };

  const handleDelete = async () => {
    if (!subject) return;
    const ok = await deleteSubject(subject.id);
    if (ok) navigate('/subjects');
  };

  const handleUnsubscribe = async () => {
    if (!subject) return;
    const ok = await unsubscribe(subject.id);
    if (ok) navigate('/subjects');
  };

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
    if (navigator.share) {
      try { await navigator.share({ title: file.name, url }); return; } catch {}
    }
    navigator.clipboard.writeText(url);
    toast.success('Share link copied');
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <p className="text-center text-muted-foreground py-20">Loading…</p>
      </div>
    );
  }

  if (!subject) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <main className="max-w-3xl mx-auto px-4 py-12 text-center space-y-4">
          <p className="text-muted-foreground">Subject not found, or you don't have access.</p>
          <Link to="/subjects"><Button variant="outline">Back to subjects</Button></Link>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-8">
        <Button variant="ghost" size="sm" onClick={() => navigate('/subjects')} className="-ml-2">
          <ArrowLeft className="w-4 h-4 mr-1.5" /> All subjects
        </Button>

        {/* Header */}
        <header className="space-y-3">
          <div className="flex items-start justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="w-10 h-10 rounded-lg bg-gradient-electric flex items-center justify-center shrink-0">
                <BookOpen className="w-5 h-5 text-primary-foreground" />
              </div>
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
                  className="text-2xl sm:text-3xl font-semibold h-auto px-2 py-1"
                />
              ) : (
                <h1
                  className="text-2xl sm:text-3xl font-semibold tracking-tight truncate"
                  onClick={() => {
                    if (isOwner) {
                      setNameDraft(subject.name);
                      setEditingName(true);
                    }
                  }}
                >
                  {subject.name}
                </h1>
              )}
              {isOwner && !editingName && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => {
                    setNameDraft(subject.name);
                    setEditingName(true);
                  }}
                  title="Rename"
                >
                  <Pencil className="w-4 h-4" />
                </Button>
              )}
            </div>
            <div className="flex items-center gap-2">
              {isOwner ? (
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button variant="outline" size="sm">
                      <Trash2 className="w-4 h-4 mr-1.5" /> Delete
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Delete this subject?</AlertDialogTitle>
                      <AlertDialogDescription>
                        Subscribers will lose access to files shared via this subject. Your original files are not deleted.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                      <AlertDialogAction onClick={handleDelete}>Delete</AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              ) : (
                <Button variant="outline" size="sm" onClick={handleUnsubscribe}>
                  <LogOut className="w-4 h-4 mr-1.5" /> Leave
                </Button>
              )}
            </div>
          </div>
          {subject.description && (
            <p className="text-muted-foreground">{subject.description}</p>
          )}
        </header>

        {/* Owner controls: invite + tags + subscribers */}
        {isOwner && (
          <>
            <Card className="p-4 sm:p-5 glass-card space-y-3">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div>
                  <p className="text-sm font-medium">Invite code</p>
                  <p className="text-xs text-muted-foreground">Share this with people who should see your tagged content.</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant="outline" className="font-mono text-sm uppercase tracking-wider px-3 py-1">
                    {subject.invite_code}
                  </Badge>
                  <Button size="sm" variant="outline" onClick={copyCode}>
                    <Copy className="w-3.5 h-3.5 mr-1.5" /> Code
                  </Button>
                  <Button size="sm" onClick={copyInvite}>
                    <Copy className="w-3.5 h-3.5 mr-1.5" /> Link
                  </Button>
                </div>
              </div>
            </Card>

            <Card className="p-4 sm:p-5 glass-card space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-medium flex items-center gap-1.5">
                    <TagIcon className="w-4 h-4" /> Tags in this subject
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Any of your files tagged with these will be visible to subscribers.
                  </p>
                </div>
                <Button size="sm" variant="outline" onClick={() => setTagEditorOpen(true)}>
                  <Pencil className="w-3.5 h-3.5 mr-1.5" /> Edit tags
                </Button>
              </div>
              <div className="flex flex-wrap gap-1.5 min-h-[28px]">
                {tagsLoading ? (
                  <span className="text-xs text-muted-foreground">Loading…</span>
                ) : tags.length === 0 ? (
                  <span className="text-xs text-muted-foreground">No tags yet — subscribers won't see anything until you add some.</span>
                ) : (
                  tags.map((t) => <Badge key={t} variant="secondary">#{t}</Badge>)
                )}
              </div>
            </Card>

            <Card className="p-4 sm:p-5 glass-card space-y-3">
              <p className="text-sm font-medium flex items-center gap-1.5">
                <Users className="w-4 h-4" /> Subscribers ({subscribers.length})
              </p>
              {subscribers.length === 0 ? (
                <p className="text-xs text-muted-foreground">No one's joined yet. Share your invite code above.</p>
              ) : (
                <ul className="divide-y divide-border/50">
                  {subscribers.map((s) => (
                    <li key={s.id} className="py-2 flex items-center justify-between text-sm">
                      <span className="font-mono text-xs text-muted-foreground truncate">{s.user_id}</span>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={async () => {
                          const ok = await removeSubscriber(s.id);
                          if (ok) setSubscribers((prev) => prev.filter((x) => x.id !== s.id));
                        }}
                      >
                        Remove
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </>
        )}

        {/* Subscriber view: show tags read-only */}
        {!isOwner && tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {tags.map((t) => <Badge key={t} variant="secondary">#{t}</Badge>)}
          </div>
        )}

        {/* Files */}
        <section className="space-y-3">
          <h2 className="text-lg font-medium">
            {isOwner ? 'Files in this subject' : 'Library'}
            <span className="text-muted-foreground text-sm ml-2">({subjectFiles.length})</span>
          </h2>
          {subjectFiles.length === 0 ? (
            <Card className="p-8 text-center glass-card">
              <p className="text-sm text-muted-foreground">
                {tags.length === 0
                  ? 'No tags configured yet.'
                  : isOwner
                  ? 'You don\'t have any files with these tags yet.'
                  : 'Nothing here yet — check back soon.'}
              </p>
            </Card>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {subjectFiles.map((f) => (
                <FileCard
                  key={f.id}
                  file={f}
                  onToggleFavorite={isOwner ? () => toggleFavorite(f.id, f.favorite) : undefined}
                  onDownload={handleDownload}
                  onShare={handleShare}
                  onPreview={(file) => {
                    if (file.type === 'note' || file.type === 'canvas') {
                      setNotePreviewId(file.id);
                    }
                  }}
                />
              ))}
            </div>
          )}
        </section>
      </main>

      <TagEditor
        open={tagEditorOpen}
        onOpenChange={setTagEditorOpen}
        initialTags={tags}
        suggestions={allUserTags}
        title="Subject tags"
        subtitle="Files of yours tagged with any of these will appear in this subject."
        onSave={handleSaveTags}
      />

      <NotePreviewDialog
        noteId={notePreviewId}
        open={!!notePreviewId}
        onOpenChange={(o) => !o && setNotePreviewId(null)}
      />
    </div>
  );
};

export default SubjectDetail;
