import { Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { 
  Grid3X3, 
  Clock, 
  Cloud, 
  List, 
  Layout,
  Search,
  LogOut,
  Sparkles
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/contexts/AuthContext";

const navItems = [
  { href: "/", icon: Grid3X3, label: "Gallery" },
  { href: "/timeline", icon: Clock, label: "Timeline" },
  { href: "/tags", icon: Cloud, label: "Tags" },
  { href: "/list", icon: List, label: "List" },
  { href: "/board", icon: Layout, label: "Board" },
];

export const Navbar = () => {
  const location = useLocation();
  const { signOut } = useAuth();

  return (
    <nav className="glass-card border-b border-glass-border/50 px-6 py-4">
      <div className="flex items-center justify-between max-w-7xl mx-auto">
        <div className="flex items-center space-x-8">
          <Link to="/" className="flex items-center space-x-2">
            <div className="w-8 h-8 rounded-lg bg-gradient-electric flex items-center justify-center">
              <Sparkles className="w-5 h-5 text-primary-foreground" />
            </div>
            <span className="text-xl font-bold bg-gradient-electric bg-clip-text text-transparent">
              File Studio
            </span>
          </Link>
          
          <div className="flex items-center space-x-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = location.pathname === item.href;
              
              return (
                <Link key={item.href} to={item.href}>
                  <Button
                    variant={isActive ? "default" : "ghost"}
                    size="sm"
                    className={cn(
                      "transition-all duration-300",
                      isActive 
                        ? "bg-primary electric-glow" 
                        : "hover:bg-secondary/50"
                    )}
                  >
                    <Icon className="w-4 h-4 mr-2" />
                    {item.label}
                  </Button>
                </Link>
              );
            })}
          </div>
        </div>

        <div className="flex items-center space-x-3">
          <Button variant="ghost" size="sm">
            <Search className="w-4 h-4" />
          </Button>
          <Button variant="ghost" size="sm" onClick={signOut}>
            <LogOut className="w-4 h-4 mr-2" />
            Sign Out
          </Button>
        </div>
      </div>
    </nav>
  );
};
