import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Navbar } from '@/components/Navbar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { useSubjects } from '@/hooks/useSubjects';
import { useFiles } from '@/hooks/useFiles';
import {
  BookOpen,
  Plus,
  Users,
  Tag as TagIcon,
  ChevronRight,
  Sparkles,
  Link2,
  Check,
  X,
  HelpCircle,
} from 'lucide-react';
import { toast } from 'sonner';

const Subjects = () => {
  const { owned, subscribed, loading, createSubject, redeemInvite } = useSubjects();
  const { files } = useFiles();
  const navigate = useNavigate();

  const [createOpen, setCreateOpen] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newTags, setNewTags] = useState<string[]>([]);
  const [tagDraft, setTagDraft] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Suggest tags from the user's existing files so creation is one click.
  const suggestedTags = useMemo(() => {
    const set = new Set<string>();
    files.forEach((f) => f.tags.forEach((t) => set.add(t)));
    return Array.from(set).sort();
  }, [files]);

  const resetForm = () => {
    setNewName('');
    setNewDesc('');
    setNewTags([]);
    setTagDraft('');
  };

  const toggleTag = (tag: string) => {
    const t = tag.trim().toLowerCase();
    if (!t) return;
    setNewTags((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));
  };

  const addTagDraft = () => {
    const t = tagDraft.trim().toLowerCase();
    if (!t) return;
    if (!newTags.includes(t)) setNewTags((prev) => [...prev, t]);
    setTagDraft('');
  };

  const handleCreate = async () => {
    if (!newName.trim()) return toast.error('Give your subject a name');
    setSubmitting(true);
    const subj = await createSubject({
      name: newName.trim(),
      description: newDesc.trim() || undefined,
      tags: newTags,
    });
    setSubmitting(false);
    if (subj) {
      setCreateOpen(false);
      resetForm();
      navigate(`/subjects/${subj.id}`);
    }
  };

  const handleJoin = async () => {
    if (!joinCode.trim()) return;
    setSubmitting(true);
    const res = await redeemInvite(joinCode);
    setSubmitting(false);
    setJoinCode('');
    if (res) navigate(`/subjects/${res.subjectId}`);
  };

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-8">
        <header className="space-y-2">
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight">Subjects</h1>
          <p className="text-muted-foreground">
            Bundle your tags into a “subject”, share one short code, and the people you
            invite see every file you tag with it — automatically.
          </p>
        </header>

        {/* How it works */}
        <Card className="p-4 sm:p-5 glass-card">
          <div className="flex items-start gap-3">
            <div className="w-8 h-8 rounded-md bg-primary/10 flex items-center justify-center shrink-0">
              <HelpCircle className="w-4 h-4 text-primary" />
            </div>
            <div className="space-y-2 text-sm">
              <p className="font-medium">How it works in 3 steps</p>
              <ol className="space-y-1 text-muted-foreground list-decimal list-inside">
                <li>Pick the tags you want to share (e.g. <code className="text-foreground">psychology</code>, <code className="text-foreground">macbeth</code>).</li>
                <li>Create a subject — you instantly get a short invite code like <code className="text-foreground">ENG-4F7K</code>.</li>
                <li>Anyone who joins with that code sees every file you tag with those tags. Tag a new file later → it appears for them automatically.</li>
              </ol>
            </div>
          </div>
        </Card>

        {/* Join by code */}
        <Card className="p-4 sm:p-5 glass-card">
          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex-1 space-y-1.5">
              <Label htmlFor="join-code" className="text-sm">Got an invite code? Paste it here</Label>
              <Input
                id="join-code"
                placeholder="e.g. ENG-4F7K"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                onKeyDown={(e) => e.key === 'Enter' && handleJoin()}
                className="font-mono uppercase tracking-wider"
              />
            </div>
            <Button onClick={handleJoin} disabled={submitting || !joinCode.trim()}>
              <Link2 className="w-4 h-4 mr-2" /> Join
            </Button>
          </div>
        </Card>

        {/* Owned */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-medium flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-primary" />
              Subjects you share
            </h2>
            <Dialog open={createOpen} onOpenChange={(o) => { setCreateOpen(o); if (!o) resetForm(); }}>
              <DialogTrigger asChild>
                <Button size="sm">
                  <Plus className="w-4 h-4 mr-1.5" /> New subject
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-lg max-h-[90vh] flex flex-col p-0 gap-0">
                <DialogHeader className="px-6 pt-6 pb-2 shrink-0">
                  <DialogTitle>Create a subject</DialogTitle>
                  <DialogDescription>
                    Name it and choose which tags to share. You'll get a code to hand out straight away.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 overflow-y-auto px-6 py-4 flex-1 min-h-0">
                  <div className="space-y-1.5">
                    <Label htmlFor="subj-name">Name</Label>
                    <Input
                      id="subj-name"
                      placeholder="e.g. English Literature"
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      autoFocus
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="subj-desc">Description (optional)</Label>
                    <Textarea
                      id="subj-desc"
                      placeholder="What's in this subject?"
                      value={newDesc}
                      onChange={(e) => setNewDesc(e.target.value)}
                      rows={2}
                    />
                  </div>

                  {/* Tags — always visible */}
                  <div className="space-y-2 rounded-lg border border-primary/20 bg-primary/5 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <Label className="text-sm font-medium flex items-center gap-1.5">
                        <TagIcon className="w-4 h-4 text-primary" /> Tags to share
                      </Label>
                      <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                        {newTags.length} selected
                      </span>
                    </div>

                    {/* Selected tags */}
                    {newTags.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {newTags.map((t) => (
                          <Badge
                            key={t}
                            variant="default"
                            className="gap-1 cursor-pointer"
                            onClick={() => toggleTag(t)}
                          >
                            #{t}
                            <X className="w-3 h-3" />
                          </Badge>
                        ))}
                      </div>
                    )}

                    {/* Add custom */}
                    <div className="flex gap-2">
                      <Input
                        placeholder="Type a tag and press Enter"
                        value={tagDraft}
                        onChange={(e) => setTagDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addTagDraft();
                          }
                        }}
                      />
                      <Button type="button" variant="outline" onClick={addTagDraft} disabled={!tagDraft.trim()}>
                        Add
                      </Button>
                    </div>

                    {/* Suggestions from existing files */}
                    {suggestedTags.length > 0 ? (
                      <div className="space-y-1.5 pt-1">
                        <p className="text-xs text-muted-foreground">From your files — tap to include:</p>
                        <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto">
                          {suggestedTags.map((t) => {
                            const active = newTags.includes(t);
                            return (
                              <Badge
                                key={t}
                                variant={active ? 'default' : 'outline'}
                                className="cursor-pointer gap-1"
                                onClick={() => toggleTag(t)}
                              >
                                {active && <Check className="w-3 h-3" />}#{t}
                              </Badge>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        No existing tags found — type one above to create the first.
                      </p>
                    )}

                    {newTags.length === 0 && (
                      <p className="text-xs text-muted-foreground">
                        Tip: you can add tags later — but subscribers won't see anything until you do.
                      </p>
                    )}
                  </div>
                </div>
                <DialogFooter className="px-6 py-4 border-t border-border/50 shrink-0">
                  <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
                  <Button onClick={handleCreate} disabled={submitting || !newName.trim()}>
                    {submitting ? 'Creating…' : 'Create subject'}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>

          {loading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : owned.length === 0 ? (
            <Card className="p-8 text-center glass-card">
              <BookOpen className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
              <p className="font-medium">No subjects yet</p>
              <p className="text-sm text-muted-foreground mt-1 mb-4">
                Create one to start sharing your tagged content with others.
              </p>
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="w-4 h-4 mr-1.5" /> Create your first subject
              </Button>
            </Card>
          ) : (
            <div className="grid sm:grid-cols-2 gap-3">
              {owned.map((s) => (
                <SubjectCard key={s.id} subject={s} role="owner" />
              ))}
            </div>
          )}
        </section>

        {/* Subscribed */}
        <section className="space-y-3">
          <h2 className="text-lg font-medium flex items-center gap-2">
            <Users className="w-4 h-4 text-accent" />
            Subjects you've joined
          </h2>
          {loading ? (
            <p className="text-sm text-muted-foreground">Loading…</p>
          ) : subscribed.length === 0 ? (
            <Card className="p-8 text-center glass-card">
              <Users className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
              <p className="font-medium">Nothing joined yet</p>
              <p className="text-sm text-muted-foreground mt-1">
                Paste an invite code above to start receiving someone else's content.
              </p>
            </Card>
          ) : (
            <div className="grid sm:grid-cols-2 gap-3">
              {subscribed.map((s) => (
                <SubjectCard key={s.id} subject={s} role="subscriber" />
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
};

const SubjectCard = ({
  subject,
  role,
}: {
  subject: ReturnType<typeof useSubjects>['owned'][number];
  role: 'owner' | 'subscriber';
}) => {
  const copyLink = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const link = `${window.location.origin}/join/${subject.invite_code}`;
    navigator.clipboard.writeText(link);
    toast.success('Invite link copied');
  };
  const copyCode = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    navigator.clipboard.writeText(subject.invite_code);
    toast.success(`Code ${subject.invite_code} copied`);
  };
  return (
    <Link to={`/subjects/${subject.id}`}>
      <Card className="p-4 glass-card hover:border-primary/40 transition-colors group">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-1">
              <BookOpen className="w-4 h-4 text-primary shrink-0" />
              <h3 className="font-medium truncate">{subject.name}</h3>
            </div>
            {subject.description && (
              <p className="text-sm text-muted-foreground line-clamp-2 mb-2">
                {subject.description}
              </p>
            )}
            <div className="flex items-center gap-3 text-xs text-muted-foreground flex-wrap">
              <span className="flex items-center gap-1">
                <TagIcon className="w-3 h-3" /> {subject.tag_count ?? 0} tags
              </span>
              {role === 'owner' && (
                <>
                  <span className="flex items-center gap-1">
                    <Users className="w-3 h-3" /> {subject.subscriber_count ?? 0}
                  </span>
                  <Badge
                    variant="outline"
                    className="font-mono text-[10px] uppercase tracking-wider cursor-pointer"
                    onClick={copyCode}
                    title="Copy code"
                  >
                    {subject.invite_code}
                  </Badge>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-6 px-2 text-[11px] gap-1"
                    onClick={copyLink}
                  >
                    <Link2 className="w-3 h-3" /> Copy link
                  </Button>
                </>
              )}
            </div>
            {role === 'owner' && (subject.tag_count ?? 0) === 0 && (
              <p className="text-[11px] text-destructive mt-2">
                ⚠ No tags yet — open to add some so subscribers can see your files.
              </p>
            )}
          </div>
          <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-foreground transition-colors shrink-0" />
        </div>
      </Card>
    </Link>
  );
};

export default Subjects;
