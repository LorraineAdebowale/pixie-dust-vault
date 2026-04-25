import { useEffect, useMemo, useRef, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tag as TagIcon, X, Plus, Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

interface TagEditorProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialTags: string[];
  /** All tags that already exist in the user's library, used for autocomplete. */
  suggestions?: string[];
  /** Title shown on the dialog. */
  title?: string;
  /** Optional subtitle (e.g. file name). */
  subtitle?: string;
  /** Called when user clicks Save. */
  onSave: (tags: string[]) => void | Promise<void>;
}

const normalize = (t: string) => t.trim().toLowerCase();

export const TagEditor = ({
  open,
  onOpenChange,
  initialTags,
  suggestions = [],
  title = "Manage tags",
  subtitle,
  onSave,
}: TagEditorProps) => {
  const [tags, setTags] = useState<string[]>([]);
  const [input, setInput] = useState("");
  const [saving, setSaving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Reset whenever the dialog opens
  useEffect(() => {
    if (open) {
      setTags(Array.from(new Set(initialTags.map(normalize).filter(Boolean))));
      setInput("");
      // Focus on next tick after Radix mounts content
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [open, initialTags]);

  const addTag = (raw: string) => {
    const t = normalize(raw);
    if (!t) return;
    setTags((prev) => (prev.includes(t) ? prev : [...prev, t]));
    setInput("");
  };

  const removeTag = (tag: string) => {
    setTags((prev) => prev.filter((t) => t !== tag));
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      if (input.trim()) addTag(input);
    } else if (e.key === "Backspace" && !input && tags.length > 0) {
      e.preventDefault();
      setTags((prev) => prev.slice(0, -1));
    }
  };

  const filteredSuggestions = useMemo(() => {
    const lower = input.trim().toLowerCase();
    return suggestions
      .filter((s) => !tags.includes(s))
      .filter((s) => (lower ? s.includes(lower) : true))
      .slice(0, 12);
  }, [suggestions, tags, input]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(tags);
      onOpenChange(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <TagIcon className="w-5 h-5 text-primary" />
            {title}
          </DialogTitle>
          {subtitle && (
            <DialogDescription className="truncate">{subtitle}</DialogDescription>
          )}
        </DialogHeader>

        {/* Current tags + input */}
        <div
          className={cn(
            "flex flex-wrap items-center gap-1.5 min-h-[3rem] rounded-lg border border-input",
            "bg-background/50 px-2 py-2 focus-within:ring-2 focus-within:ring-ring transition-shadow"
          )}
          onClick={() => inputRef.current?.focus()}
        >
          {tags.map((tag) => (
            <Badge
              key={tag}
              variant="default"
              className="bg-primary/15 text-primary border-primary/30 hover:bg-primary/25 gap-1 pr-1"
            >
              {tag}
              <button
                type="button"
                aria-label={`Remove ${tag}`}
                onClick={(e) => {
                  e.stopPropagation();
                  removeTag(tag);
                }}
                className="rounded-full hover:bg-primary/20 p-0.5"
              >
                <X className="w-3 h-3" />
              </button>
            </Badge>
          ))}
          <input
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={tags.length === 0 ? "Add a tag and press Enter" : "Add another…"}
            className="flex-1 min-w-[8rem] bg-transparent outline-none text-sm py-0.5"
          />
          {input.trim() && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 px-2"
              onClick={() => addTag(input)}
            >
              <Plus className="w-3.5 h-3.5 mr-1" />
              Add
            </Button>
          )}
        </div>

        {/* Suggestions */}
        {filteredSuggestions.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Sparkles className="w-3.5 h-3.5" />
              {input.trim() ? "Matching tags" : "Your existing tags"}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {filteredSuggestions.map((s) => (
                <Badge
                  key={s}
                  variant="outline"
                  className="cursor-pointer hover:bg-secondary transition-colors"
                  onClick={() => addTag(s)}
                >
                  + {s}
                </Badge>
              ))}
            </div>
          </div>
        )}

        <p className="text-xs text-muted-foreground">
          Tip: press <kbd className="px-1 py-0.5 rounded bg-muted text-[10px]">Enter</kbd> or
          <kbd className="px-1 py-0.5 rounded bg-muted text-[10px] ml-1">,</kbd> to add a tag,
          <kbd className="px-1 py-0.5 rounded bg-muted text-[10px] ml-1">Backspace</kbd> to
          remove the last one.
        </p>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving ? "Saving…" : "Save tags"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
