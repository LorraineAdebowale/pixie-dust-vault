import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTagRules } from '@/hooks/useTagRules';
import { useTags, type TagCategory } from '@/hooks/useTags';
import { useWorkspaceMode } from '@/hooks/useWorkspaceMode';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  ArrowRight,
  ChevronLeft,
  Plus,
  Settings as SettingsIcon,
  Trash2,
  Tag as TagIcon,
  Users,
  School,
  Megaphone,
  Leaf,
  MoreHorizontal,
  ShieldCheck,
  GripVertical,
  X,
  Lock,
  Unlock,
} from 'lucide-react';
import { useVault } from '@/hooks/useVault';
import { Navbar } from '@/components/Navbar';
import { toast } from 'sonner';

interface BracketDef {
  id: TagCategory;
  label: string;
  emoji: string;
  Icon: typeof Users;
  blurb: string;
  hint: string;
  ring: string;
}

const BRACKETS: BracketDef[] = [
  {
    id: 'one_to_one',
    label: '1:1 Hubs',
    emoji: '👥',
    Icon: Users,
    blurb: 'Ultra-private student / client tags',
    hint: 'e.g. Sam, Priya — only that one person ever sees these files.',
    ring: 'ring-rose-400/40',
  },
  {
    id: 'group',
    label: 'Group Channels',
    emoji: '🏫',
    Icon: School,
    blurb: 'Semi-private cohort & spec tags',
    hint: 'e.g. AQA English Lit 2026 — visible to subscribed group members.',
    ring: 'ring-sky-400/40',
  },
  {
    id: 'public',
    label: 'Public Libraries',
    emoji: '📢',
    Icon: Megaphone,
    blurb: 'Open, shareable resource pools',
    hint: 'e.g. Marketing Core — anyone with the channel link.',
    ring: 'ring-amber-400/40',
  },
  {
    id: 'personal',
    label: 'Personal Workspace',
    emoji: '🧘',
    Icon: Leaf,
    blurb: 'Your private space — only you',
    hint: 'Reading lists, journals, focus areas. Always visible in Sanctuary mode.',
    ring: 'ring-emerald-400/40',
  },
];

const TagSettings = () => {
  const { rules, loading: rulesLoading, addRule, removeRule } = useTagRules();
  const { tags, ensureTag, updateTagCategory, deleteTag, toggleTagLocked } = useTags();
  const { mode, setMode, isHorizon } = useWorkspaceMode();
  const { requireUnlock } = useVault();

  const [newTag, setNewTag] = useState<Record<TagCategory, string>>({
    one_to_one: '',
    group: '',
    public: '',
    personal: '',
  });

  // Bulk selection + drag state
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [dragTagId, setDragTagId] = useState<string | null>(null);
  const [dragOverBracket, setDragOverBracket] = useState<TagCategory | null>(null);

  // Rules form
  const [child, setChild] = useState('');
  const [parent, setParent] = useState('');
  const [parents, setParents] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const knownTagNames = useMemo(
    () => Array.from(new Set(tags.map((t) => t.name))).sort(),
    [tags]
  );

  const grouped = useMemo(() => {
    const m = new Map<string, string[]>();
    for (const r of rules) {
      if (!m.has(r.child_tag)) m.set(r.child_tag, []);
      m.get(r.child_tag)!.push(r.parent_tag);
    }
    return Array.from(m.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [rules]);

  const byBracket = useMemo(() => {
    const m: Record<TagCategory, typeof tags> = {
      one_to_one: [],
      group: [],
      public: [],
      personal: [],
    };
    for (const t of tags) m[t.category]?.push(t);
    return m;
  }, [tags]);

  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

  const commitParentInput = () => {
    const n = norm(parent);
    if (!n) return;
    setParents((prev) => (prev.includes(n) ? prev : [...prev, n]));
    setParent('');
  };

  const handleAddRule = async () => {
    const pending = [...parents];
    const trailing = norm(parent);
    if (trailing && !pending.includes(trailing)) pending.push(trailing);
    if (!child.trim() || pending.length === 0) return;
    setBusy(true);
    let anyOk = false;
    for (const p of pending) {
      const ok = await addRule(child, p);
      if (ok) anyOk = true;
    }
    setBusy(false);
    if (anyOk) {
      setChild('');
      setParent('');
      setParents([]);
    }
  };

  const handleCreateInBracket = async (cat: TagCategory) => {
    const name = newTag[cat];
    if (!name.trim()) return;
    const id = await ensureTag(name, cat);
    if (id) {
      // If the tag already existed in another bracket, move it here.
      const existing = tags.find((t) => t.id === id);
      if (existing && existing.category !== cat) {
        await updateTagCategory(id, cat);
      }
      setNewTag((p) => ({ ...p, [cat]: '' }));
    }
  };

  const toggleSelected = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const clearSelection = () => setSelected(new Set());

  const bulkMove = async (cat: TagCategory) => {
    const ids = Array.from(selected);
    await Promise.all(ids.map((id) => updateTagCategory(id, cat)));
    toast.success(`Moved ${ids.length} tag${ids.length === 1 ? '' : 's'}`);
    clearSelection();
  };

  const bulkDelete = async () => {
    const ids = Array.from(selected);
    if (!confirm(`Delete ${ids.length} tag${ids.length === 1 ? '' : 's'}?`)) return;
    await Promise.all(ids.map((id) => deleteTag(id)));
    toast.success(`Deleted ${ids.length} tag${ids.length === 1 ? '' : 's'}`);
    clearSelection();
  };

  const handleDropOnBracket = async (cat: TagCategory) => {
    setDragOverBracket(null);
    // If dragging a selection, move all selected. Otherwise just the dragged tag.
    const ids =
      dragTagId && selected.has(dragTagId)
        ? Array.from(selected)
        : dragTagId
        ? [dragTagId]
        : [];
    setDragTagId(null);
    if (!ids.length) return;
    const toMove = ids.filter((id) => tags.find((t) => t.id === id)?.category !== cat);
    if (!toMove.length) return;
    await Promise.all(toMove.map((id) => updateTagCategory(id, cat)));
    if (ids.length > 1) clearSelection();
  };

  const visibleBrackets = isHorizon
    ? BRACKETS
    : BRACKETS.filter((b) => b.id === 'personal');

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="max-w-5xl mx-auto px-4 py-8 space-y-6">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Link to="/" className="hover:underline inline-flex items-center gap-1">
            <ChevronLeft className="w-3.5 h-3.5" /> Workspace
          </Link>
        </div>

        <header className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
            <SettingsIcon className="w-5 h-5" />
          </div>
          <div className="flex-1">
            <h1 className="text-2xl font-bold">Channels</h1>
            <p className="text-sm text-muted-foreground">
              Group your tags into four privacy brackets. Every file can sit in
              as many channels as you like — adding one never removes another.
            </p>
          </div>
        </header>

        {/* Workspace mode toggle — Whisper vs Horizon */}
        <Card className={isHorizon ? '' : 'border-emerald-500/40 bg-emerald-500/5'}>
          <CardContent className="flex items-center gap-4 py-4">
            <div
              className={
                'w-10 h-10 rounded-lg flex items-center justify-center ' +
                (isHorizon
                  ? 'bg-primary/10 text-primary'
                  : 'bg-emerald-500/15 text-emerald-500')
              }
            >
              {isHorizon ? (
                <ShieldCheck className="w-5 h-5" />
              ) : (
                <Leaf className="w-5 h-5" />
              )}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold">
                {isHorizon ? 'Horizon Mode' : 'Whisper Mode'}
              </p>
              <p className="text-xs text-muted-foreground">
                {isHorizon
                  ? 'All four channel brackets are visible across the app.'
                  : 'Work channels are hidden. Only your Personal Workspace shows up — switch off without logging out.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] uppercase tracking-wider text-muted-foreground">
                {isHorizon ? 'Horizon' : 'Whisper'}
              </span>
              <Switch
                checked={isHorizon}
                onCheckedChange={(v) => setMode(v ? 'horizon' : 'whisper')}
                aria-label="Workspace Mode"
              />
            </div>
          </CardContent>
        </Card>

        {/* Bulk action bar */}
        {selected.size > 0 && (
          <div className="sticky top-2 z-30 flex flex-wrap items-center gap-2 rounded-lg border border-primary/40 bg-primary/10 backdrop-blur px-3 py-2 shadow-sm">
            <Badge className="bg-primary text-primary-foreground">
              {selected.size} selected
            </Badge>
            <span className="text-xs text-muted-foreground">Move to:</span>
            {BRACKETS.map((b) => (
              <Button
                key={b.id}
                size="sm"
                variant="outline"
                className="h-7"
                onClick={() => bulkMove(b.id)}
              >
                <span className="mr-1" aria-hidden>{b.emoji}</span>
                {b.label}
              </Button>
            ))}
            <div className="flex-1" />
            <Button size="sm" variant="destructive" className="h-7" onClick={bulkDelete}>
              <Trash2 className="w-3.5 h-3.5 mr-1" /> Delete
            </Button>
            <Button size="sm" variant="ghost" className="h-7" onClick={clearSelection}>
              <X className="w-3.5 h-3.5 mr-1" /> Clear
            </Button>
          </div>
        )}

        {/* Channel brackets */}
        <div className="grid gap-4 md:grid-cols-2">
          {visibleBrackets.map((b) => {
            const items = byBracket[b.id];
            const isDropTarget = dragOverBracket === b.id;
            return (
              <Card
                key={b.id}
                className={
                  'ring-1 transition-colors ' +
                  b.ring +
                  (isDropTarget ? ' ring-2 ring-primary bg-primary/5' : '')
                }
                onDragOver={(e) => {
                  if (dragTagId) {
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dragOverBracket !== b.id) setDragOverBracket(b.id);
                  }
                }}
                onDragLeave={(e) => {
                  // Only clear if leaving the card itself
                  if (e.currentTarget === e.target) setDragOverBracket(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  handleDropOnBracket(b.id);
                }}
              >
                <CardHeader className="pb-3">
                  <CardTitle className="text-base flex items-center gap-2">
                    <span aria-hidden>{b.emoji}</span>
                    <span>{b.label}</span>
                    <Badge variant="secondary" className="ml-auto">
                      {items.length}
                    </Badge>
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {b.blurb}
                    <span className="block text-[11px] text-muted-foreground/80 mt-1">
                      {b.hint}
                    </span>
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <form
                    className="flex gap-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleCreateInBracket(b.id);
                    }}
                  >
                    <Input
                      value={newTag[b.id]}
                      onChange={(e) =>
                        setNewTag((p) => ({ ...p, [b.id]: e.target.value }))
                      }
                      placeholder="New channel name — press Enter to save"
                      className="h-8 text-sm"
                    />
                    <Button
                      type="submit"
                      size="sm"
                      disabled={!newTag[b.id].trim()}
                    >
                      <Plus className="w-4 h-4" />
                    </Button>
                  </form>
                  {items.length === 0 ? (
                    <p className="text-xs text-muted-foreground italic min-h-[3rem] flex items-center justify-center border border-dashed border-border/60 rounded-md">
                      Drop tags here, or add one above.
                    </p>
                  ) : (
                    <ul className="space-y-1">
                      {items.map((t) => {
                        const isSelected = selected.has(t.id);
                        return (
                          <li
                            key={t.id}
                            draggable
                            onDragStart={(e) => {
                              setDragTagId(t.id);
                              e.dataTransfer.effectAllowed = 'move';
                              e.dataTransfer.setData('text/plain', t.id);
                            }}
                            onDragEnd={() => {
                              setDragTagId(null);
                              setDragOverBracket(null);
                            }}
                            className={
                              'flex items-center gap-2 px-2 py-1.5 rounded-md group cursor-grab active:cursor-grabbing ' +
                              (isSelected
                                ? 'bg-primary/15 ring-1 ring-primary/30'
                                : 'hover:bg-secondary/40') +
                              (dragTagId === t.id ? ' opacity-50' : '')
                            }
                          >
                            <Checkbox
                              checked={isSelected}
                              onCheckedChange={() => toggleSelected(t.id)}
                              aria-label={`Select ${t.name}`}
                            />
                            <GripVertical className="w-3.5 h-3.5 text-muted-foreground/60" />
                            <Link
                              to={`/tag/${encodeURIComponent(t.name)}`}
                              className="text-sm flex-1 truncate hover:underline"
                              onClick={(e) => {
                                // If user has a selection, suppress nav so they can keep selecting
                                if (selected.size > 0) e.preventDefault();
                              }}
                            >
                              {t.name}
                            </Link>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 w-7 p-0"
                              title={(t as any).locked ? 'Unlock tag' : 'Mark as locked'}
                              onClick={async (e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                if (!(t as any).locked) {
                                  const ok = await requireUnlock();
                                  if (!ok) return;
                                }
                                toggleTagLocked(t.id, !(t as any).locked);
                              }}
                            >
                              {(t as any).locked ? (
                                <Lock className="w-3.5 h-3.5 text-amber-500" />
                              ) : (
                                <Unlock className="w-3.5 h-3.5 text-muted-foreground/60" />
                              )}
                            </Button>
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-7 w-7 p-0 opacity-0 group-hover:opacity-100"
                                >
                                  <MoreHorizontal className="w-3.5 h-3.5" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                {BRACKETS.filter((x) => x.id !== t.category).map(
                                  (x) => (
                                    <DropdownMenuItem
                                      key={x.id}
                                      onClick={() =>
                                        updateTagCategory(t.id, x.id)
                                      }
                                    >
                                      Move to {x.emoji} {x.label}
                                    </DropdownMenuItem>
                                  )
                                )}
                                <DropdownMenuItem
                                  className="text-destructive"
                                  onClick={() => {
                                    if (confirm(`Delete tag "${t.name}"?`))
                                      deleteTag(t.id);
                                  }}
                                >
                                  <Trash2 className="w-3.5 h-3.5 mr-2" /> Delete
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>

        <p className="text-[11px] text-center text-muted-foreground italic">
          Tip: drag tags between cards to re-bracket, or tick the checkboxes to bulk-move or bulk-delete.
        </p>


        {!isHorizon && (
          <p className="text-xs text-center text-muted-foreground italic">
            Whisper mode is on — work channels are tucked away. Toggle Horizon
            Mode above to bring them back.
          </p>
        )}

        {/* Inheritance rules (only meaningful in Horizon Mode) */}
        {isHorizon && (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Tag inheritance rules</CardTitle>
              <CardDescription>
                When the <strong>child</strong> tag is applied, the{' '}
                <strong>parent</strong> tag is auto-applied too.{' '}
                <span className="text-xs italic">
                  e.g. “Blood Brothers” → “Paper 1” &amp; “English Literature”.
                </span>
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-col sm:flex-row gap-2 sm:items-end">
                <div className="flex-1 space-y-1">
                  <label className="text-xs font-medium text-muted-foreground">
                    Child tag
                  </label>
                  <Input
                    value={child}
                    onChange={(e) => setChild(e.target.value)}
                    placeholder="blood brothers"
                    list="known-tags"
                    disabled={busy}
                  />
                </div>
                <ArrowRight className="w-4 h-4 text-muted-foreground self-center hidden sm:block mb-2.5" />
                <div className="flex-1 space-y-1">
                  <label className="text-xs font-medium text-muted-foreground">
                    Parent tags (auto-applied)
                  </label>
                  <div
                    className="flex flex-wrap items-center gap-1.5 rounded-md border border-input bg-background px-2 py-1.5 min-h-10 focus-within:ring-2 focus-within:ring-ring"
                    onClick={(e) => {
                      const t = e.currentTarget.querySelector('input');
                      t && (t as HTMLInputElement).focus();
                    }}
                  >
                    {parents.map((p) => (
                      <Badge key={p} variant="secondary" className="gap-1 pr-1">
                        {p}
                        <button
                          type="button"
                          onClick={() =>
                            setParents((prev) => prev.filter((x) => x !== p))
                          }
                          className="ml-0.5 hover:text-destructive"
                          aria-label={`Remove ${p}`}
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </Badge>
                    ))}
                    <input
                      value={parent}
                      onChange={(e) => setParent(e.target.value)}
                      placeholder={
                        parents.length ? 'Add another…' : 'paper 1, english literature'
                      }
                      list="known-tags"
                      disabled={busy}
                      className="flex-1 min-w-[8rem] bg-transparent outline-none text-sm py-0.5"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ',') {
                          e.preventDefault();
                          if (parent.trim()) commitParentInput();
                          else handleAddRule();
                        } else if (
                          e.key === 'Backspace' &&
                          !parent &&
                          parents.length
                        ) {
                          e.preventDefault();
                          setParents((prev) => prev.slice(0, -1));
                        }
                      }}
                      onBlur={() => parent.trim() && commitParentInput()}
                    />
                  </div>
                </div>
                <Button
                  onClick={handleAddRule}
                  disabled={
                    busy ||
                    !child.trim() ||
                    (parents.length === 0 && !parent.trim())
                  }
                >
                  <Plus className="w-4 h-4 mr-1" /> Add rule
                </Button>
              </div>
              <datalist id="known-tags">
                {knownTagNames.map((n) => (
                  <option key={n} value={n} />
                ))}
              </datalist>

              <div className="space-y-2">
                {rulesLoading && (
                  <p className="text-sm text-muted-foreground">Loading…</p>
                )}
                {!rulesLoading && grouped.length === 0 && (
                  <p className="text-xs text-muted-foreground italic">
                    No inheritance rules yet.
                  </p>
                )}
                {grouped.map(([childTag, parents]) => (
                  <div
                    key={childTag}
                    className="border border-border/60 rounded-lg p-3 flex items-center gap-2 text-sm flex-wrap"
                  >
                    <TagIcon className="w-3.5 h-3.5 text-primary" />
                    <span className="font-semibold">{childTag}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-muted-foreground" />
                    {parents.map((p) => {
                      const rule = rules.find(
                        (r) => r.child_tag === childTag && r.parent_tag === p
                      );
                      return (
                        <Badge
                          key={p}
                          variant="secondary"
                          className="gap-1 pr-1"
                        >
                          {p}
                          <button
                            onClick={() => rule && removeRule(rule.id)}
                            className="ml-0.5 hover:text-destructive"
                            title="Remove parent"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </Badge>
                      );
                    })}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
};

export default TagSettings;
