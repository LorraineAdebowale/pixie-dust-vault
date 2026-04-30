import { useMemo, useRef, useState } from 'react';
import { useTags } from '@/hooks/useTags';
import { Badge } from '@/components/ui/badge';
import { X, Plus, Tag as TagIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface TagMultiSelectProps {
  value: string[];
  onChange: (next: string[]) => void;
  placeholder?: string;
  className?: string;
  /** Optional hint pill shown alongside the input (e.g. suggested tags). */
  suggestions?: string[];
}

/**
 * TagMultiSelect — minimal, keyboard-friendly multi-select bound to the
 * user's tag library (public.tags). Type to filter; Enter creates a new tag.
 */
export const TagMultiSelect = ({
  value,
  onChange,
  placeholder = 'Add tags…',
  className,
  suggestions = [],
}: TagMultiSelectProps) => {
  const { tags } = useTags();
  const [input, setInput] = useState('');
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const normalized = useMemo(() => value.map((t) => t.toLowerCase()), [value]);

  const filtered = useMemo(() => {
    const q = input.trim().toLowerCase();
    const pool = tags
      .map((t) => t.name)
      .filter((n) => !normalized.includes(n));
    if (!q) return pool.slice(0, 10);
    return pool.filter((n) => n.includes(q)).slice(0, 10);
  }, [tags, normalized, input]);

  const addTag = (raw: string) => {
    const v = raw.trim().toLowerCase();
    if (!v) return;
    if (normalized.includes(v)) return;
    onChange([...value, v]);
    setInput('');
  };

  const removeTag = (t: string) => {
    onChange(value.filter((x) => x !== t));
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if ((e.key === 'Enter' || e.key === ',') && input.trim()) {
      e.preventDefault();
      addTag(input);
    } else if (e.key === 'Backspace' && !input && value.length) {
      e.preventDefault();
      removeTag(value[value.length - 1]);
    }
  };

  const showCreate =
    input.trim() && !filtered.some((n) => n === input.trim().toLowerCase());

  const unusedSuggestions = suggestions.filter(
    (s) => !normalized.includes(s.toLowerCase())
  );

  return (
    <div className={cn('space-y-2', className)}>
      <div
        className={cn(
          'flex flex-wrap items-center gap-1.5 rounded-md border bg-background px-2 py-1.5 min-h-[2.5rem] transition',
          focused ? 'ring-2 ring-ring border-input' : 'border-input'
        )}
        onClick={() => inputRef.current?.focus()}
      >
        <TagIcon className="w-3.5 h-3.5 text-muted-foreground shrink-0 ml-0.5" />
        {value.map((t) => (
          <Badge
            key={t}
            variant="secondary"
            className="gap-1 pr-1 text-xs font-normal"
          >
            {t}
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                removeTag(t);
              }}
              className="hover:text-destructive"
              aria-label={`Remove ${t}`}
            >
              <X className="w-3 h-3" />
            </button>
          </Badge>
        ))}
        <input
          ref={inputRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={onKeyDown}
          onFocus={() => setFocused(true)}
          onBlur={() => setTimeout(() => setFocused(false), 120)}
          placeholder={value.length === 0 ? placeholder : ''}
          className="flex-1 min-w-[8ch] bg-transparent outline-none text-sm py-1"
        />
      </div>

      {/* Suggestions row — existing tags & create-on-the-fly */}
      {focused && (filtered.length > 0 || showCreate) && (
        <div className="rounded-md border bg-popover text-popover-foreground p-1.5 max-h-48 overflow-y-auto shadow-sm">
          {filtered.map((n) => (
            <button
              key={n}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                addTag(n);
              }}
              className="w-full text-left text-sm px-2 py-1 rounded hover:bg-accent/50 flex items-center gap-2"
            >
              <TagIcon className="w-3 h-3 text-muted-foreground" />
              {n}
            </button>
          ))}
          {showCreate && (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                addTag(input);
              }}
              className="w-full text-left text-sm px-2 py-1 rounded hover:bg-accent/50 flex items-center gap-2 text-primary"
            >
              <Plus className="w-3 h-3" />
              Create "{input.trim().toLowerCase()}"
            </button>
          )}
        </div>
      )}

      {!focused && unusedSuggestions.length > 0 && (
        <div className="flex flex-wrap gap-1">
          <span className="text-[11px] text-muted-foreground py-1">
            Suggestions:
          </span>
          {unusedSuggestions.slice(0, 8).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => addTag(s)}
              className="text-xs px-2 py-0.5 rounded-full border border-border/60 text-muted-foreground hover:text-foreground hover:border-foreground/40 transition"
            >
              + {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
