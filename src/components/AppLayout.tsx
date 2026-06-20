import { ReactNode } from "react";
import AppLogo from "./AppLogo";
import AppSidebar from "./AppSidebar";
import ProjectSwitcher from "./ProjectSwitcher";

interface AppLayoutProps {
  children: ReactNode;
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}

export default function AppLayout({ children, title, subtitle, actions }: AppLayoutProps) {
  return (
    <div className="flex min-h-screen bg-background">
      <AppSidebar />
      <main className="flex-1 flex flex-col min-w-0">
        <header className="h-14 border-b border-border bg-card flex items-center justify-between px-4 sm:px-6 shrink-0">
          <div className="flex items-center gap-3 min-w-0 pl-10 lg:pl-0">
            <div className="flex shrink-0 items-center justify-center w-12 h-12 rounded-2xl bg-muted/10">
              <AppLogo className="w-8 h-8" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm font-semibold text-foreground truncate">{title}</h1>
              {subtitle && (
                <p className="text-xs text-muted-foreground truncate hidden sm:block">{subtitle}</p>
              )}
            </div>
            <div className="hidden md:block">
              <ProjectSwitcher />
            </div>
          </div>
          {actions && (
            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 overflow-x-auto">
              {actions}
            </div>
          )}
        </header>
        <div className="flex-1 overflow-auto p-3 sm:p-4 lg:p-6">{children}</div>
      </main>
    </div>
  );
}
