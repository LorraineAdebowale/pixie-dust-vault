import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Loader2, Users } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
}

/**
 * Redeem a Channel invite code. Channels with an audience of 1-to-1, group
 * or public have an invite code; pasting it here calls `redeem_channel_invite`
 * to grant membership.
 */
export const JoinSpaceDialog = ({ open, onOpenChange }: Props) => {
  const navigate = useNavigate();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const clean = code.trim().toUpperCase();
    if (!clean) return;
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc('redeem_channel_invite', { _code: clean });
      if (error) throw error;
      const row: any = Array.isArray(data) ? data[0] : data;
      if (!row) throw new Error('No channel found for that code');
      toast.success(
        row.already_subscribed ? `Already a member of ${row.name}` : `Joined ${row.name}`
      );
      onOpenChange(false);
      setCode('');
      navigate(`/t/${row.slug || row.channel_id}`);
    } catch (e: any) {
      toast.error(e.message ?? 'Could not join — check the code');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Users className="w-4 h-4 text-primary" /> Join a channel
          </DialogTitle>
          <DialogDescription>
            Paste the invite code someone shared with you. Looks like{' '}
            <span className="font-mono">ABC-1234</span>.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="ABC-1234"
            className="font-mono uppercase tracking-wide"
            onKeyDown={(e) => e.key === 'Enter' && submit()}
            disabled={busy}
            autoFocus
          />
          <Button onClick={submit} disabled={busy || !code.trim()} className="w-full">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Join channel'}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default JoinSpaceDialog;
