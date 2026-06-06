import { useMemo, useState } from 'react';
import { Navbar } from '@/components/Navbar';
import { useAuth } from '@/contexts/AuthContext';
import { Kickstarter } from '@/components/Kickstarter';
import { Button } from '@/components/ui/button';
import { Search, Plus } from 'lucide-react';
import { GlobalSearch } from '@/components/GlobalSearch';
import { AddNewDialog } from '@/components/AddNewDialog';



const greetingFor = (date = new Date()) => {
  const h = date.getHours();
  if (h < 5) return 'Resting';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  if (h < 22) return 'Good evening';
  return 'Winding down';
};

/**
 * Home — calm landing with a permanently visible tray on the right that
 * holds search, "new", favourites, channels and recent files. The main
 * column stays minimal: greeting + a gentle reminder.
 */
export const Home = () => {
  const { user } = useAuth();
  const [searchOpen, setSearchOpen] = useState(false);
  const [addNewOpen, setAddNewOpen] = useState(false);

  const name = useMemo(() => {
    const meta: any = user?.user_metadata || {};
    const raw = meta.full_name || meta.name || (user?.email ? user.email.split('@')[0] : '');
    if (!raw) return '';
    return raw.charAt(0).toUpperCase() + raw.slice(1).split(/[._\s]/)[0];
  }, [user]);

  const greeting = greetingFor();

  return (
    <div className="min-h-screen bg-gradient-calm">
      <Navbar />

      <main className="px-4 sm:px-6 py-16 sm:py-24">
        <div className="max-w-xl mx-auto space-y-8">
          <header className="space-y-2 text-center">
            <p className="text-xs text-muted-foreground">
              {new Date().toLocaleDateString(undefined, {
                weekday: 'long',
                month: 'long',
                day: 'numeric',
              })}
            </p>
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight">
              {greeting}{name ? `, ${name}` : ''}.
            </h1>
            <p className="text-muted-foreground text-base">
              Take your time. Press <kbd className="px-1.5 py-0.5 rounded border border-border bg-muted/40 text-[11px]">T</kbd> to open your tray.
            </p>
          </header>

          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
            <Button
              variant="outline"
              size="lg"
              onClick={() => setSearchOpen(true)}
              className="gap-2"
            >
              <Search className="w-4 h-4" />
              Search
              <kbd className="ml-1 inline-flex items-center gap-1 rounded border border-border bg-muted/40 px-1.5 py-0.5 text-[10px] text-muted-foreground">
                ⌘K
              </kbd>
            </Button>
            <Button
              size="lg"
              onClick={() => setAddNewOpen(true)}
              className="gap-2 electric-glow"
            >
              <Plus className="w-4 h-4" />
              Create new
            </Button>
          </div>
        </div>
      </main>

      <GlobalSearch open={searchOpen} onOpenChange={setSearchOpen} />
      <AddNewDialog open={addNewOpen} onOpenChange={setAddNewOpen} />
      <Kickstarter />
    </div>
  );
};



export default Home;
