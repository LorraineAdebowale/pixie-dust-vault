import { useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Lock } from 'lucide-react';
import { useVault } from '@/hooks/useVault';

/**
 * Global Vault PIN dialog — handles both first-time setup and unlock.
 * Mounted once at the app root by VaultProvider's consumer.
 */
export const VaultDialog = () => {
  const { dialogMode, setDialogMode, setupPin, unlock } = useVault();
  const [pin, setPin] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (dialogMode) {
      setPin('');
      setConfirm('');
    }
  }, [dialogMode]);

  const open = dialogMode !== null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    if (dialogMode === 'setup') {
      if (pin !== confirm) {
        setBusy(false);
        return;
      }
      await setupPin(pin);
    } else if (dialogMode === 'enter') {
      await unlock(pin);
    }
    setBusy(false);
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && setDialogMode(null)}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <div className="mx-auto w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center mb-2">
            <Lock className="w-6 h-6" />
          </div>
          <DialogTitle className="text-center">
            {dialogMode === 'setup' ? 'Set your Vault PIN' : 'Enter Vault PIN'}
          </DialogTitle>
          <DialogDescription className="text-center">
            {dialogMode === 'setup'
              ? 'Choose a 4-digit PIN to lock and unlock confidential files.'
              : 'Unlock confidential files for this session. The vault auto-locks after 5 minutes of inactivity or when the window loses focus.'}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3">
          <Input
            type="password"
            inputMode="numeric"
            pattern="[0-9]{4}"
            maxLength={4}
            placeholder="••••"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
            className="text-center text-2xl tracking-[0.6em] font-mono h-14"
            autoFocus
          />
          {dialogMode === 'setup' && (
            <Input
              type="password"
              inputMode="numeric"
              pattern="[0-9]{4}"
              maxLength={4}
              placeholder="Confirm PIN"
              value={confirm}
              onChange={(e) =>
                setConfirm(e.target.value.replace(/\D/g, '').slice(0, 4))
              }
              className="text-center text-2xl tracking-[0.6em] font-mono h-14"
            />
          )}
          {dialogMode === 'setup' && pin && confirm && pin !== confirm && (
            <p className="text-xs text-destructive text-center">
              PINs don't match.
            </p>
          )}
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setDialogMode(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={
                busy ||
                pin.length !== 4 ||
                (dialogMode === 'setup' && confirm.length !== 4)
              }
            >
              {dialogMode === 'setup' ? 'Save & Unlock' : 'Unlock'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
