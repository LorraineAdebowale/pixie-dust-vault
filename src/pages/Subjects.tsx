import { useState } from 'react';
import { Link } from 'react-router-dom';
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
import {
  BookOpen,
  Plus,
  Users,
  Tag as TagIcon,
  ChevronRight,
  Sparkles,
  Link2,
} from 'lucide-react';
import { toast } from 'sonner';

const Subjects = () => {
  const { owned, subscribed, loading, createSubject, redeemInvite } = useSubjects();
  const [createOpen, setCreateOpen] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleCreate = async () => {
    if (!newName.trim()) return toast.error('Give it a name');
    setSubmitting(true);
    const subj = await createSubject({ name: newName.trim(), description: newDesc.trim() || undefined });
    setSubmitting(false);
    if (subj) {
      setCreateOpen(false);
      setNewName('');
      setNewDesc('');
    }
  };

  const handleJoin = async () => {
    if (!joinCode.trim()) return;
    setSubmitting(true);
    await redeemInvite(joinCode);
    setSubmitting(false);
    setJoinCode('');
  };

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-8">
        <header className="space-y-2">
          <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight">Subjects</h1>
          <p className="text-muted-foreground">
            Share content by tag. Create a subject, attach tags, hand out an invite code, and your subscribers see new files instantly.
          </p>
        </header>

        {/* Join by code */}
        <Card className="p-4 sm:p-5 glass-card">
          <div className="flex flex-col sm:flex-row sm:items-end gap-3">
            <div className="flex-1 space-y-1.5">
              <Label htmlFor="join-code" className="text-sm">Have an invite code?</Label>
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
              Subjects you publish
            </h2>
            <Dialog open={createOpen} onOpenChange={setCreateOpen}>
              <DialogTrigger asChild>
                <Button size="sm">
                  <Plus className="w-4 h-4 mr-1.5" /> New subject
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Create a subject</DialogTitle>
                  <DialogDescription>
                    A subject is a shareable bundle of tags. Anything you tag with these will be visible to people who join.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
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
                      rows={3}
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
                  <Button onClick={handleCreate} disabled={submitting}>Create</Button>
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
              <p className="text-sm text-muted-foreground mt-1">
                Create one to start sharing your tagged content.
              </p>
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
                Use an invite code above to start receiving content.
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
                  <Badge variant="outline" className="font-mono text-[10px] uppercase tracking-wider">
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
          </div>
          <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-foreground transition-colors shrink-0" />
        </div>
      </Card>
    </Link>
  );
};

export default Subjects;
