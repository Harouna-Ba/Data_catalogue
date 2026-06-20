import { useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import {
  LayoutDashboard, Upload, Code2, BarChart3, FolderOpen, GitBranch, PieChart, Activity,
  ChevronLeft, Search, Brain, Menu, X, Sparkles, Lightbulb,
  UserCircle, LogOut, LogIn, Code, Gitlab,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/useAuth";
import { useDeveloperMode } from "@/hooks/useDeveloperMode";
import { Switch } from "@/components/ui/switch";
import AppLogo from "@/components/AppLogo";

const navItems = [
  { to: "/dashboard", icon: LayoutDashboard, label: "Dashboard" },
  { to: "/upload", icon: Upload, label: "Data Import" },
  { to: "/sql-editor", icon: Code2, label: "SQL Editor" },
  { to: "/kpi", icon: BarChart3, label: "KPI Builder" },
  { to: "/catalog", icon: FolderOpen, label: "Catalogue" },
  { to: "/data-manip", icon: Search, label: "Data Manip" },
  { to: "/pipelines", icon: GitBranch, label: "Pipelines" },
  { to: "/dbt-studio", icon: Gitlab, label: "DBT Studio" },
  { to: "/activity", icon: Activity, label: "Activité" },
  { to: "/bi-studio", icon: PieChart, label: "BI Studio" },
  { to: "/analytics", icon: Sparkles, label: "Analytics" },
  { to: "/use-cases", icon: Lightbulb, label: "Cas d'usage" },
];

const bottomSections = [
  { to: "/ai-tools", icon: Brain, label: "Outils IA", desc: "ML & RAG" },
];

export default function AppSidebar() {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const { user, signOut } = useAuth();
  const { developerMode, toggleDeveloperMode } = useDeveloperMode();

  return (
    <>
      <button
        className="lg:hidden fixed top-3 left-3 z-50 p-2 rounded-md bg-card border border-border text-foreground"
        onClick={() => setMobileOpen(!mobileOpen)}
      >
        {mobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
      </button>

      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-40 bg-black/50" onClick={() => setMobileOpen(false)} />
      )}

      <aside
        className={cn(
          "h-screen bg-sidebar border-r border-sidebar-border flex flex-col transition-all duration-300 z-50",
          "fixed lg:sticky top-0",
          collapsed ? "lg:w-16" : "lg:w-64",
          mobileOpen ? "w-64 left-0" : "-left-64 lg:left-0"
        )}
      >
        <div className="flex items-center gap-2.5 px-4 h-14 border-b border-sidebar-border shrink-0">
          <div className="w-10 h-10 rounded-2xl bg-primary flex items-center justify-center shrink-0 overflow-hidden">
            <AppLogo className="w-8 h-8" />
          </div>
          {!collapsed && (
            <span className="font-semibold text-foreground text-sm tracking-tight">Sync Data Catalog</span>
          )}
        </div>

        {!collapsed && (
          <div className="px-3 py-3">
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-md bg-muted text-muted-foreground text-xs">
              <Search className="w-3.5 h-3.5" />
              <span>Rechercher...</span>
              <kbd className="ml-auto text-[10px] bg-background px-1.5 py-0.5 rounded border border-border">⌘K</kbd>
            </div>
          </div>
        )}

        <nav className="px-2 py-1 space-y-0.5">
          {navItems
            .filter((item) => {
              // hide Catalogue and Analytics links when developer mode is off
              if (!developerMode && (item.to === "/catalog" || item.to === "/analytics")) return false;
              return true;
            })
            .map((item) => {
              const isActive = location.pathname === item.to;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "flex items-center gap-2.5 px-3 py-2 rounded-md text-sm font-medium transition-colors",
                    isActive
                      ? "bg-sidebar-accent text-sidebar-accent-foreground"
                      : "text-sidebar-foreground hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground"
                  )}
                >
                  <item.icon className="w-4 h-4 shrink-0" />
                  {!collapsed && <span>{item.label}</span>}
                </NavLink>
              );
            })}
        </nav>

        <div className="flex-1" />

        {!collapsed && (
          <div className="border-t border-sidebar-border px-2 py-2 space-y-0.5">
            {bottomSections.map((s) => {
              const isActive = location.pathname === s.to;
              return (
                <NavLink
                  key={s.to}
                  to={s.to}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "flex items-center gap-2.5 px-3 py-2 rounded-md text-xs transition-colors",
                    isActive
                      ? "bg-sidebar-accent text-sidebar-accent-foreground"
                      : "text-sidebar-foreground hover:bg-sidebar-accent/60"
                  )}
                >
                  <s.icon className="w-4 h-4 shrink-0 text-primary" />
                  <div className="flex flex-col min-w-0">
                    <span className="font-medium text-sm">{s.label}</span>
                    <span className="text-[10px] text-muted-foreground truncate">{s.desc}</span>
                  </div>
                </NavLink>
              );
            })}
          </div>
        )}

        <div className="px-2 py-2 border-t border-sidebar-border space-y-0.5">
          {/* Developer Mode Toggle - visible even when not authenticated */}
          {!collapsed && (
            <div className="flex items-center justify-between px-3 py-2 rounded-md hover:bg-sidebar-accent/30 group">
              <div className="flex items-center gap-2">
                <Code className="w-4 h-4 shrink-0 text-muted-foreground" />
                <div className="flex flex-col gap-0.5">
                  <span className="text-xs font-medium text-sidebar-foreground">Dev Mode</span>
                  <span className="text-[10px] text-muted-foreground">Analytics & Sync</span>
                </div>
              </div>
              <Switch 
                checked={developerMode} 
                onCheckedChange={toggleDeveloperMode}
                className="h-4 w-7"
              />
            </div>
          )}

          {user ? (
            <>
              <NavLink
                to="/profile"
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "flex items-center gap-2.5 px-3 py-2 rounded-md text-sm transition-colors",
                  location.pathname === "/profile"
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-sidebar-foreground hover:bg-sidebar-accent/60"
                )}
              >
                <UserCircle className="w-4 h-4 shrink-0" />
                {!collapsed && <span className="truncate text-xs">{user.email}</span>}
              </NavLink>

              <button
                onClick={signOut}
                className="flex items-center gap-2.5 px-3 py-2 rounded-md text-sm text-sidebar-foreground hover:bg-destructive/10 hover:text-destructive w-full transition-colors"
              >
                <LogOut className="w-4 h-4 shrink-0" />
                {!collapsed && <span>Déconnexion</span>}
              </button>
            </>
          ) : (
            <div>
              <NavLink
                to="/auth"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2.5 px-3 py-2 rounded-md text-sm text-sidebar-foreground hover:bg-sidebar-accent/60 transition-colors"
              >
                <LogIn className="w-4 h-4 shrink-0" />
                {!collapsed && <span>Connexion (optionnelle)</span>}
              </NavLink>
            </div>
          )}
        </div>

        <div className="px-2 py-3 border-t border-sidebar-border hidden lg:block">
          <button
            onClick={() => setCollapsed(!collapsed)}
            className="flex items-center gap-2 px-3 py-2 rounded-md text-sm text-sidebar-foreground hover:bg-sidebar-accent/60 w-full transition-colors"
          >
            <ChevronLeft className={cn("w-4 h-4 transition-transform", collapsed && "rotate-180")} />
            {!collapsed && <span>Réduire</span>}
          </button>
        </div>
      </aside>
    </>
  );
}
