import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { X, ChevronRight, Sparkles } from 'lucide-react';

const KEY = 'kickstarter-done';

interface Step {
  title: string;
  body: string;
}

const STEPS: Step[] = [
  {
    title: 'Welcome — this is your calm home.',
    body:
      'No grids, no noise. Just a search box and one button. Everything else lives in a tray you can pull open whenever you want.',
  },
  {
    title: 'Add new = anything.',
    body:
      'Press "Add new" to upload a file, paste a link, write a note, or draw on a canvas — one place for all of it. Drop files anywhere on the page, too.',
  },
  {
    title: 'Tags do the filing for you.',
    body:
      'Tag once and forget. Type #idea in a note and it auto-tags itself. Set up parent → child rules (Tag Settings) so tagging "react" also tags "code" and "learning" — your stuff finds its own home.',
  },
  {
    title: 'Spaces group things automatically.',
    body:
      'A "Space" is any group of files. Give it a tag rule (e.g. tag = "project-x") and every matching file shows up — no manual filing. Pin the ones you live in.',
  },
  {
    title: 'Press Play — sit back and graze.',
    body:
      'Open any space or tag and hit Play. It auto-advances through your notes, links and media like a slideshow. Spacebar pauses, ← → skip, Esc exits. Great for review or just vibing.',
  },
  {
    title: 'Sanctuary, Vault, and Shared Spaces.',
    body:
      'Top-right toggles Sanctuary mode (hides everything shared — only your private workspace). The Vault blurs locked tags & files until you type your PIN. To collaborate, mark a Space as "shared" and send the invite code — that\'s how anyone joins (Tray → Join a shared space).',
  },
];

/**
 * Kickstarter — a five-step, soft floating coach card. Auto-shows on first
 * visit, persistable via localStorage. Re-openable from the Navbar "?" icon
 * by passing open prop. Never blocks the UI: always skippable.
 */
export const Kickstarter = ({
  open,
  onOpenChange,
}: {
  open?: boolean;
  onOpenChange?: (v: boolean) => void;
}) => {
  const [internalOpen, setInternalOpen] = useState(false);
  const [step, setStep] = useState(0);
  const visible = open ?? internalOpen;

  useEffect(() => {
    if (open !== undefined) return;
    if (typeof window === 'undefined') return;
    if (!window.localStorage.getItem(KEY)) {
      const t = setTimeout(() => setInternalOpen(true), 600);
      return () => clearTimeout(t);
    }
  }, [open]);

  const close = () => {
    window.localStorage.setItem(KEY, '1');
    setInternalOpen(false);
    onOpenChange?.(false);
    setStep(0);
  };

  if (!visible) return null;
  const s = STEPS[step];
  const isLast = step === STEPS.length - 1;

  return (
    <div className="fixed bottom-6 right-6 z-[60] max-w-sm w-[calc(100vw-3rem)] sm:w-96 animate-in fade-in slide-in-from-bottom-4">
      <div className="glass-card rounded-2xl border border-primary/30 bg-card/95 backdrop-blur p-5 shadow-2xl">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-gradient-electric flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 text-primary-foreground" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-xs text-muted-foreground mb-1">
              Quick tour · {step + 1} / {STEPS.length}
            </div>
            <h4 className="font-semibold text-base leading-tight">{s.title}</h4>
            <p className="text-sm text-muted-foreground mt-2">{s.body}</p>
          </div>
          <button
            onClick={close}
            aria-label="Skip tour"
            className="text-muted-foreground hover:text-foreground"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="mt-4 flex items-center justify-between">
          <div className="flex gap-1">
            {STEPS.map((_, i) => (
              <span
                key={i}
                className={
                  'h-1.5 rounded-full transition-all ' +
                  (i === step ? 'w-6 bg-primary' : 'w-1.5 bg-muted')
                }
              />
            ))}
          </div>
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={close}>
              Skip
            </Button>
            <Button
              size="sm"
              onClick={() => (isLast ? close() : setStep((n) => n + 1))}
              className="gap-1"
            >
              {isLast ? 'Got it' : 'Next'}
              {!isLast && <ChevronRight className="w-3.5 h-3.5" />}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Kickstarter;
