import { Link, useLocation } from 'react-router-dom';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { useSidebarCollapsed, sidebarStore } from '@/hooks/useSidebarCollapsed';
import { useTopics } from '@/hooks/useTopics';
import { useTags } from '@/hooks/useTags';
import { useWorkspaceMode } from '@/hooks/useWorkspaceMode';
import {
  Home as HomeIcon,
  Library,
  Tag as TagIcon,
  Settings as SettingsIcon,
  Heart,
} from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * GlobalLeftSidebar — a slide-out navigation panel available on every page.
 * Mirrors the right-hand HomeTray pattern. Toggled via the navbar
 * "PanelLeft" button or the global ⌘\ shortcut.
 *
 * `sidebarStore` uses collapsed semantics: `true` = hidden, `false` = open.
 */
export const GlobalLeftSidebar = () => {
  const [collapsed] = useSidebarCollapsed();
  const open = !collapsed;
  const setOpen = (v: boolean) => sidebarStore.set(!v);
  const { pathname } = useLocation();
  const { topics } = useTopics();
  const { tags } = useTags();
  const { isHorizon } = useWorkspaceMode();

  // Whisper mode = personal workspace only. Hide every shared, group or
  // public channel — including ones the viewer merely subscribes to.
  const visibleTopics = isHorizon
    ? topics
    : topics.filter((t: any) => t.is_owner && t.audience === 'personal');

  // Content pages render their own rich ContentSidebar — don't double up.
  if (pathname.startsWith('/c/')) return null;



  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent
        side="left"
        className="p-0 overflow-y-auto w-[300px] sm:w-[320px]"
        aria-label="Navigation"
      >
        <SheetHeader className="sr-only">
          <SheetTitle>Navigation</SheetTitle>
        </SheetHeader>
        <div className="p-4 space-y-5">
          <nav className="space-y-1">
            <NavItem to="/" icon={<HomeIcon className="w-4 h-4" />} label="Home" active={pathname === '/'} />
            <NavItem
              to="/playlist/smart-favorites"
              icon={<Heart className="w-4 h-4" />}
              label="Favourites"
              active={pathname === '/playlist/smart-favorites'}
            />
            <NavItem
              to="/playlist/smart-all"
              icon={<Library className="w-4 h-4" />}
              label="All files"
              active={pathname === '/playlist/smart-all'}
            />
            <NavItem
              to="/settings/tags"
              icon={<SettingsIcon className="w-4 h-4" />}
              label="Tag rules"
              active={pathname === '/settings/tags'}
            />
          </nav>

          <section className="space-y-1.5">
            <h3 className="px-2 text-[11px] font-medium text-muted-foreground uppercase tracking-wide">
              Channels
            </h3>
            {visibleTopics.length === 0 ? (
              <p className="px-2 text-xs text-muted-foreground">No channels yet.</p>
            ) : (
              <ul className="space-y-0.5">
                {visibleTopics.slice(0, 20).map((t) => {
                  const to = `/t/${t.slug || t.id}`;
                  return (
                    <li key={t.id}>
                      <NavItem
                        to={to}
                        icon={<Library className="w-4 h-4" />}
                        label={t.name}
                        active={pathname === to}
                      />
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section className="space-y-1.5">
            <h3 className="px-2 text-[11px] font-medium text-muted-foreground uppercase tracking-wide">
              Tags
            </h3>
            {tags.length === 0 ? (
              <p className="px-2 text-xs text-muted-foreground">No tags yet.</p>
            ) : (
              <ul className="flex flex-wrap gap-1.5 px-2">
                {tags.slice(0, 30).map((tag) => (
                  <li key={tag.id}>
                    <Link
                      to={`/tag/${encodeURIComponent(tag.name)}`}
                      className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-card/60 hover:bg-card px-2 py-0.5 text-[11px] transition-colors"
                    >
                      <TagIcon className="w-3 h-3" />
                      {tag.name}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </SheetContent>
    </Sheet>
  );
};

interface NavItemProps {
  to: string;
  icon: React.ReactNode;
  label: string;
  active: boolean;
}

const NavItem = ({ to, icon, label, active }: NavItemProps) => (
  <Link
    to={to}
    className={cn(
      'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors',
      active ? 'bg-primary/10 text-primary font-medium' : 'hover:bg-muted/60 text-foreground/90'
    )}
  >
    <span className="shrink-0">{icon}</span>
    <span className="truncate">{label}</span>
  </Link>
);

export default GlobalLeftSidebar;
