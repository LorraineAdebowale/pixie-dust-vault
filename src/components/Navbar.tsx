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
  Menu,
  Eye,
  EyeOff,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/contexts/AuthContext";
import { GlobalSearch } from "@/components/GlobalSearch";
import { AddNewDialog } from "@/components/AddNewDialog";
import { Kickstarter } from "@/components/Kickstarter";
import { HomeTray } from "@/components/HomeTray";
import { useTrayOpen } from "@/hooks/useTrayOpen";
import { useAdminMode } from "@/hooks/useAdminMode";
import { useSidebarCollapsed, sidebarStore } from "@/hooks/useSidebarCollapsed";
import { useOverloadMode, overloadStore } from "@/hooks/useOverloadMode";
import { Leaf, ShieldCheck } from "lucide-react";


// Calm nav: Home is the hub for everything (channels live there). Other views
// are reachable via search (⌘K). Notes/canvases are part of unified content.
const navItems = [
  { href: "/", icon: HomeIcon, label: "Home" },
];

export const Navbar = () => {
  const location = useLocation();
  const { signOut } = useAuth();
  const [searchOpen, setSearchOpen] = useState(false);
  const [addNewOpen, setAddNewOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(false);
  const { adminMode, setAdminMode } = useAdminMode();
  const [, setTrayOpen] = useTrayOpen();
  const [sidebarCollapsed, , toggleSidebar] = useSidebarCollapsed();
  const [overload, , toggleOverload] = useOverloadMode();

  // Switching filter modes applies smart view defaults, but every other
  // control (hamburger, Panorama toggle) remains a free manual override.
  const handleAdminToggle = () => {
    const next = !adminMode;
    setAdminMode(next);
    if (next) {
      // Admin → Panorama defaults: sidebar open, everything expanded.
      sidebarStore.set(false);
      overloadStore.set("empire");
    } else {
      // Sanctuary → Focus defaults: sidebar tucked away, trees collapsed.
      sidebarStore.set(true);
      overloadStore.set("sanctuary");
    }
  };

  // ⌘K opens search; pressing "T" anywhere (outside inputs) toggles the tray
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((v) => !v);
        return;
      }
      if (e.key.toLowerCase() === "t" && !e.metaKey && !e.ctrlKey && !e.altKey) {
        const target = e.target as HTMLElement | null;
        const tag = target?.tagName;
        if (
          tag === "INPUT" ||
          tag === "TEXTAREA" ||
          tag === "SELECT" ||
          target?.isContentEditable
        ) return;
        e.preventDefault();
        setTrayOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [setTrayOpen]);


  return (

    <>
      <nav className="glass-card border-b border-glass-border/50 px-3 sm:px-6 py-3 sm:py-4">
        <div className="flex items-center justify-between gap-2 max-w-7xl mx-auto">
          <div className="flex items-center gap-3 sm:gap-8 min-w-0 flex-1">
            <Button
              variant="ghost"
              size="sm"
              onClick={toggleSidebar}
              className="px-2 shrink-0"
              title={sidebarCollapsed ? "Show library sidebar" : "Hide library sidebar"}
              aria-label="Toggle sidebar"
            >
              <Menu className="w-5 h-5" />
            </Button>
            <Link to="/" className="flex items-center space-x-2 shrink-0">
              <div className="w-8 h-8 rounded-lg bg-gradient-electric flex items-center justify-center">
                <Sparkles className="w-5 h-5 text-primary-foreground" />
              </div>
              <span className="hidden sm:inline text-xl font-bold bg-gradient-electric bg-clip-text text-transparent">
                File Studio
              </span>
            </Link>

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
          </div>

          <div className="flex items-center gap-1 sm:gap-3 shrink-0">
            <Button
              variant="ghost"
              size="sm"
              onClick={toggleOverload}
              className={cn(
                "gap-1.5 px-2 sm:px-3 border",
                overload === "empire"
                  ? "border-amber-500/60 text-amber-500"
                  : "border-sky-500/40 text-sky-500"
              )}
              title={
                overload === "empire"
                  ? "Panorama View ON — full library expanded. Click to return to Sanctuary."
                  : "Sanctuary ON — calm, minimal view. Click to open Panorama View."
              }
              aria-pressed={overload === "empire"}
            >
              {overload === "empire" ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              <span className="hidden md:inline text-xs">
                {overload === "empire" ? "Panorama View" : "Sanctuary"}
              </span>
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleAdminToggle}
              className={cn(
                "gap-1.5 px-2 sm:px-3 border",
                adminMode
                  ? "border-primary/40 text-primary"
                  : "border-emerald-500/50 text-emerald-500"
              )}
              title={
                adminMode
                  ? "Admin Mode — all channels visible. Click to enter Sanctuary."
                  : "Sanctuary Mode — work channels hidden. Click to return to Admin."
              }
            >
              {adminMode ? <ShieldCheck className="w-4 h-4" /> : <Leaf className="w-4 h-4" />}
              <span className="hidden md:inline text-xs">
                {adminMode ? "Admin" : "Sanctuary"}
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
              onClick={() => setTrayOpen(true)}
              className="gap-1.5 px-2 sm:px-3"
              title="Open your tray (press T)"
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
        </div>
      </nav>

      <GlobalSearch open={searchOpen} onOpenChange={setSearchOpen} />
      <AddNewDialog open={addNewOpen} onOpenChange={setAddNewOpen} />
      <Kickstarter open={tourOpen || undefined} onOpenChange={setTourOpen} />
      <HomeTray />
    </>

  );
};
