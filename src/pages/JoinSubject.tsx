import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Navbar } from '@/components/Navbar';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useTopics } from '@/hooks/useTopics';
import { useSubjects } from '@/hooks/useSubjects';
import { BookOpen, Tag as TagIcon, Users } from 'lucide-react';

/**
 * Universal invite redemption page at /join/:code.
 *
 * Tries the new Topic invite system first (preview_topic_by_code +
 * redeem_topic_invite). Falls back to the legacy Subject invite flow only
 * when the code isn't found as a topic, so old subject invite links keep
 * working until they're fully migrated.
 */
const JoinSubject = () => {
  const { code } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const { previewByCode: previewTopic, redeemInvite: redeemTopic } = useTopics();
  const { previewByCode: previewSubject, redeemInvite: redeemSubject } = useSubjects();

  const [preview, setPreview] = useState<any>(null);
  const [source, setSource] = useState<'topic' | 'subject' | null>(null);
  const [loading, setLoading] = useState(true);
  const [joining, setJoining] = useState(false);

  useEffect(() => {
    (async () => {
      if (!code) return;
      // Try the new Topic system first.
      const t = await previewTopic(code);
      if (t) {
        setPreview(t);
        setSource('topic');
        setLoading(false);
        return;
      }
      // Fall back to legacy Subject invites.
      const s = await previewSubject(code);
      if (s) {
        setPreview(s);
        setSource('subject');
      }
      setLoading(false);
    })();
  }, [code, previewTopic, previewSubject]);

  const handleJoin = async () => {
    if (!code) return;
    setJoining(true);
    try {
      if (source === 'topic') {
        const res = await redeemTopic(code);
        if (!res) return;
        navigate(`/t/${res.slug || res.topicId}`);
        return;
      }
      if (source === 'subject') {
        const res = await redeemSubject(code);
        if (!res) return;
        // Resolve the migrated Topic for this legacy subject and route there.
        const { data: topic } = await supabase
          .from('topics')
          .select('slug, id')
          .eq('legacy_subject_id', res.subjectId)
          .maybeSingle();
        if (topic) navigate(`/t/${topic.slug || topic.id}`);
        else navigate('/');
      }
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="max-w-xl mx-auto px-4 sm:px-6 py-12">
        <Card className="p-6 sm:p-8 glass-card space-y-5">
          {loading ? (
            <p className="text-muted-foreground text-center">Looking up invite…</p>
          ) : !preview ? (
            <>
              <h1 className="text-xl font-semibold">Invite not found</h1>
              <p className="text-sm text-muted-foreground">
                The code <span className="font-mono">{code}</span> isn't valid. Double-check and try again.
              </p>
              <Button onClick={() => navigate('/')} variant="outline">
                Go home
              </Button>
            </>
          ) : (
            <>
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-lg bg-gradient-electric flex items-center justify-center">
                  <BookOpen className="w-6 h-6 text-primary-foreground" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs uppercase tracking-wider text-muted-foreground">You've been invited to</p>
                  <h1 className="text-2xl font-semibold truncate">{preview.name}</h1>
                </div>
              </div>
              {preview.description && (
                <p className="text-sm text-muted-foreground">{preview.description}</p>
              )}
              <div className="flex items-center gap-4 text-sm text-muted-foreground">
                {source === 'topic' ? (
                  <span className="flex items-center gap-1.5">
                    <TagIcon className="w-4 h-4" /> {preview.asset_count ?? 0} items
                  </span>
                ) : (
                  <span className="flex items-center gap-1.5">
                    <TagIcon className="w-4 h-4" /> {preview.tag_count ?? 0} tags
                  </span>
                )}
                <span className="flex items-center gap-1.5">
                  <Users className="w-4 h-4" /> {preview.subscriber_count ?? 0} members
                </span>
              </div>
              <div className="flex gap-2 pt-2">
                <Button onClick={handleJoin} disabled={joining} className="flex-1">
                  {joining ? 'Joining…' : 'Join topic'}
                </Button>
                <Button variant="outline" onClick={() => navigate('/')}>
                  Cancel
                </Button>
              </div>
            </>
          )}
        </Card>
      </main>
    </div>
  );
};

export default JoinSubject;
