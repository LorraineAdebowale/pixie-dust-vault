import { useMemo } from 'react';
import { Navbar } from '@/components/Navbar';
import { useAuth } from '@/contexts/AuthContext';
import { HomeTray } from '@/components/HomeTray';
import { Kickstarter } from '@/components/Kickstarter';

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

      <div className="flex flex-col lg:flex-row">
        <main className="flex-1 px-4 sm:px-6 py-16 sm:py-24 lg:pr-[22rem] xl:pr-[26rem]">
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
                Take your time. Everything you need is in your tray.
              </p>
            </header>
          </div>
        </main>

        <HomeTray />
      </div>

      <Kickstarter />
    </div>
  );
};

export default Home;
