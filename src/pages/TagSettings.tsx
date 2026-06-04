import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTagRules } from '@/hooks/useTagRules';
import { useTags } from '@/hooks/useTags';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  ArrowRight,
  ChevronLeft,
  Plus,
  Settings as SettingsIcon,
  Trash2,
  Tag as TagIcon,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';

/**
 * TagSettings — administrative page for mapping child → parent tag
 * relationships. The rules defined here drive automatic tag inheritance
 * everywhere assets are created.
 */
const TagSettings = () => {
  const { rules, loading, addRule, removeRule } = useTagRules();
  const { tags } = useTags();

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

  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

  const commitParentInput = () => {
    const n = norm(parent);
    if (!n) return;
    setParents((prev) => (prev.includes(n) ? prev : [...prev, n]));
    setParent('');
  };

  const removeParentChip = (p: string) =>
    setParents((prev) => prev.filter((x) => x !== p));

  const handleAdd = async () => {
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

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main className="max-w-4xl mx-auto px-4 py-8 space-y-6">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Link to="/" className="hover:underline inline-flex items-center gap-1">
            <ChevronLeft className="w-3.5 h-3.5" /> Workspace
          </Link>
        </div>

        <header className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
            <SettingsIcon className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">Tag Settings &amp; Rules</h1>
            <p className="text-sm text-muted-foreground">
              Map parent → child relationships once. New assets created
              anywhere — quick notes, uploads, links — will automatically
              inherit the parent tags in the background.
            </p>
          </div>
        </header>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Add a rule</CardTitle>
            <CardDescription>
              When the <strong>child</strong> tag is applied, the{' '}
              <strong>parent</strong> tag is auto-applied too.{' '}
              <span className="text-xs italic">
                e.g. “Blood Brothers” → “Paper 1” &amp; “English Literature”.
              </span>
            </CardDescription>
          </CardHeader>
          <CardContent>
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
                        onClick={() => removeParentChip(p)}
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
                      parents.length
                        ? 'Add another…'
                        : 'english literature, paper 1'
                    }
                    list="known-tags"
                    disabled={busy}
                    className="flex-1 min-w-[8rem] bg-transparent outline-none text-sm py-0.5"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ',') {
                        e.preventDefault();
                        if (parent.trim()) commitParentInput();
                        else handleAdd();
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
                <p className="text-[11px] text-muted-foreground">
                  Press <kbd className="px-1 rounded bg-muted">Enter</kbd> or{' '}
                  <kbd className="px-1 rounded bg-muted">,</kbd> to add another
                  parent.
                </p>
              </div>
              <Button
                onClick={handleAdd}
                disabled={
                  busy ||
                  !child.trim() ||
                  (parents.length === 0 && !parent.trim())
                }
                className="sm:mb-0"
              >
                <Plus className="w-4 h-4 mr-1" />
                Add rule{parents.length + (parent.trim() ? 1 : 0) > 1 ? 's' : ''}
              </Button>
            </div>
            <datalist id="known-tags">
              {knownTagNames.map((n) => (
                <option key={n} value={n} />
              ))}
            </datalist>
          </CardContent>
        </Card>


        <Card>
          <CardHeader>
            <CardTitle className="text-base">Current rules</CardTitle>
            <CardDescription>
              {grouped.length === 0
                ? 'No rules yet — add your first one above.'
                : `${rules.length} rule${rules.length === 1 ? '' : 's'} across ${grouped.length} child tag${grouped.length === 1 ? '' : 's'}.`}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {loading && (
              <p className="text-sm text-muted-foreground">Loading…</p>
            )}
            {!loading && grouped.length === 0 && (
              <div className="text-xs text-muted-foreground border border-dashed border-border/60 rounded-lg p-4">
                <p className="mb-2 font-medium text-foreground">Examples</p>
                <ul className="space-y-1 list-disc pl-4">
                  <li>
                    <code>blood brothers</code> → <code>paper 1</code>,{' '}
                    <code>english literature</code>
                  </li>
                  <li>
                    <code>linkedin</code> → <code>social media</code>,{' '}
                    <code>marketing</code>, <code>business</code>
                  </li>
                </ul>
              </div>
            )}
            {grouped.map(([childTag, parents]) => (
              <div
                key={childTag}
                className="border border-border/60 rounded-lg p-3 space-y-2"
              >
                <div className="flex items-center gap-2 text-sm">
                  <TagIcon className="w-3.5 h-3.5 text-primary" />
                  <span className="font-semibold">{childTag}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-muted-foreground" />
                  <div className="flex flex-wrap gap-1.5">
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
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </main>
    </div>
  );
};

export default TagSettings;
