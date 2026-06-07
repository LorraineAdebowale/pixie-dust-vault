import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  Home as HomeIcon,
  Search,
  LogOut,
  Sparkles,
  Plus,
  Settings as SettingsIcon,
  HelpCircle,
  PanelRight,
  PanelLeft,
  Menu,
  Leaf,
  ShieldCheck,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/contexts/AuthContext";
import { GlobalSearch } from "@/components/GlobalSearch";
import { AddNewDialog } from "@/components/AddNewDialog";
import { Kickstarter } from "@/components/Kickstarter";
import { HomeTray } from "@/components/HomeTray";
import { GlobalLeftSidebar } from "@/components/GlobalLeftSidebar";
import { trayStore } from "@/hooks/useTrayOpen";
import { useWorkspaceMode } from "@/hooks/useWorkspaceMode";
import { sidebarStore } from "@/hooks/useSidebarCollapsed";
import { useTopMenuOpen, topMenuStore } from "@/hooks/useTopMenuOpen";
import { overloadStore } from "@/hooks/useOverloadMode";
import { useGlobalShortcuts } from "@/hooks/useGlobalShortcuts";

const navItems = [
  { href: "/", icon: HomeIcon, label: "Home" },
];

export const Navbar = () => {
  const location = useLocation();
  const { signOut } = useAuth();
  const [searchOpen, setSearchOpen] = useState(false);
  const [addNewOpen, setAddNewOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const { mode, toggleMode, isHorizon } = useWorkspaceMode();
  const [topMenuOpen, , toggleTopMenu] = useTopMenuOpen();

  // Master mode change → smart layout defaults. Effect deps are [mode] only,
  // so subsequent manual hamburger / shortcut / button clicks DO NOT snap
  // back. Manual overrides are preserved exactly as designed.
  useEffect(() => {
    // Sidebar + tray default OFF in both modes — user toggles them on.
    sidebarStore.set(true);
    trayStore.set(false);
    if (mode === 'horizon') {
      overloadStore.set('empire');
      topMenuStore.set(true);
    } else {
      overloadStore.set('sanctuary');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  // One global keydown listener for the whole app.
  useGlobalShortcuts({ onOpenSearch: () => setSearchOpen(true) });

  return (
    <>
      <nav className="glass-card border-b border-glass-border/50 px-3 sm:px-6 py-3 sm:py-4">
        <div className="flex items-center justify-between gap-2 max-w-7xl mx-auto">
          <div className="flex items-center gap-3 sm:gap-8 min-w-0 flex-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={toggleTopMenu}
              className="px-2 shrink-0"
              title={topMenuOpen ? "Hide top menu" : "Show top menu"}
              aria-label="Toggle top menu"
              aria-expanded={topMenuOpen}
            >
              <Menu className="w-5 h-5" />
            </Button>
            <Link to="/" className="flex items-center space-x-2 shrink-0">
              <div className="w-8 h-8 rounded-lg bg-gradient-electric flex items-center justify-center">
                <Sparkles className="w-5 h-5 text-primary-foreground" />
              </div>
              <span className="hidden sm:inline text-lg font-bold bg-gradient-electric bg-clip-text text-transparent">
                Pixie Dust Vault
              </span>
              <span className="sm:hidden text-base font-bold bg-gradient-electric bg-clip-text text-transparent">
                PDV
              </span>
            </Link>

            {topMenuOpen && (
            <div className="flex items-center gap-1 overflow-x-auto scrollbar-none -mx-1 px-1 min-w-0">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = location.pathname === item.href;
                return (
                  <Link key={item.href} to={item.href} className="shrink-0">
                    <Button
                      variant={isActive ? "default" : "ghost"}
                      size="sm"
                      className={cn(
                        "transition-all duration-300 px-2 sm:px-3",
                        isActive ? "bg-primary electric-glow" : "hover:bg-secondary/50"
                      )}
                      title={item.label}
                    >
                      <Icon className="w-4 h-4 sm:mr-2" />
                      <span className="hidden sm:inline">{item.label}</span>
                    </Button>
                  </Link>
                );
              })}
            </div>
            )}
          </div>

          {topMenuOpen && (
          <div className="flex items-center gap-1 sm:gap-3 shrink-0">
            <Button
              variant="ghost"
              size="sm"
              onClick={toggleMode}
              className={cn(
                "gap-1.5 px-2 sm:px-3 border",
                isHorizon
                  ? "border-primary/40 text-primary"
                  : "border-emerald-500/50 text-emerald-500"
              )}
              title={
                isHorizon
                  ? "Horizon Mode — every channel visible. Click for Whisper."
                  : "Whisper Mode — only your private workspace. Click for Horizon."
              }
              aria-label={isHorizon ? "Horizon Mode" : "Whisper Mode"}
            >
              {isHorizon ? <ShieldCheck className="w-4 h-4" /> : <Leaf className="w-4 h-4" />}
              <span className="hidden md:inline text-xs">
                {isHorizon ? "Horizon" : "Whisper"}
              </span>
            </Button>
            <Button
              size="sm"
              onClick={() => setAddNewOpen(true)}
              className="gap-1.5 px-2.5 sm:px-3 electric-glow"
              title="Add new — write, draw, upload or link"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">Add new</span>
            </Button>
            <Link to="/settings/tags" className="shrink-0">
              <Button
                variant={location.pathname === "/settings/tags" ? "default" : "ghost"}
                size="sm"
                className="gap-1.5 px-2 sm:px-3"
                title="Tag Settings & Rules"
              >
                <SettingsIcon className="w-4 h-4" />
                <span className="hidden lg:inline">Tag rules</span>
              </Button>
            </Link>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setSearchOpen(true)}
              className="gap-2 px-2 sm:px-3"
              title="Search (⌘K)"
            >
              <Search className="w-4 h-4" />
              <span className="hidden md:inline text-muted-foreground text-xs">
                Search
              </span>
              <kbd className="hidden md:inline-flex items-center gap-1 rounded border border-border bg-muted/40 px-1.5 py-0.5 text-[10px] text-muted-foreground">
                ⌘K
              </kbd>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => sidebarStore.toggle()}
              className="gap-1.5 px-2 sm:px-3"
              title="Toggle sidebar (⌘\)"
            >
              <PanelLeft className="w-4 h-4" />
              <span className="hidden md:inline text-xs">Sidebar</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => trayStore.set(true)}
              className="gap-1.5 px-2 sm:px-3"
              title="Open tray (⌘/ or T)"
            >
              <PanelRight className="w-4 h-4" />
              <span className="hidden md:inline text-xs">Tray</span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setTourOpen(true)}
              className="px-2 sm:px-3"
              title="How to use this app"
            >
              <HelpCircle className="w-4 h-4" />
            </Button>

            <Button variant="ghost" size="sm" onClick={signOut} className="px-2 sm:px-3" title="Sign Out">
              <LogOut className="w-4 h-4 sm:mr-2" />
              <span className="hidden sm:inline">Sign Out</span>
            </Button>
          </div>
          )}
        </div>
      </nav>

      <GlobalSearch open={searchOpen} onOpenChange={setSearchOpen} />
      <AddNewDialog open={addNewOpen} onOpenChange={setAddNewOpen} />
      <Kickstarter open={tourOpen || undefined} onOpenChange={setTourOpen} />
      <HomeTray />
      <GlobalLeftSidebar />
    </>
  );
};
