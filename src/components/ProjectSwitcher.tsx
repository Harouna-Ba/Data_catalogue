import { useApp } from "@/context/AppContext";
import { FolderTree, Check, CircleDot, Lock } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator, DropdownMenuLabel } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

export default function ProjectSwitcher() {
  const { projects, activeProjectId, setActiveProjectId } = useApp();
  const active = projects.find(p => p.id === activeProjectId);
  const enabledProjects = projects.filter(p => !p.disabled);
  const disabledProjects = projects.filter(p => p.disabled);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className={cn(
            "flex items-center gap-1.5 h-8 px-2.5 rounded-md border text-xs font-medium transition-colors",
            active
              ? "border-primary/40 bg-primary/5 text-foreground hover:bg-primary/10"
              : "border-dashed border-border text-muted-foreground hover:text-foreground hover:bg-accent"
          )}
          title={active ? `Projet actif : ${active.name}` : "Aucun projet actif"}
        >
          {active ? <CircleDot className="w-3.5 h-3.5 text-primary" /> : <FolderTree className="w-3.5 h-3.5" />}
          <span className="max-w-[160px] truncate">
            {active ? active.name : "Aucun projet"}
          </span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel className="text-[10px] uppercase tracking-wider text-muted-foreground">
          Projet actif
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {projects.length === 0 && (
          <div className="px-2 py-3 text-xs text-muted-foreground">
            Aucun projet créé. Va dans Catalogue → « Nouveau Projet ».
          </div>
        )}
        {enabledProjects.map(p => (
          <DropdownMenuItem key={p.id} onClick={() => setActiveProjectId(p.id)} className="text-xs">
            <span className="flex-1 truncate">{p.name}</span>
            {activeProjectId === p.id && <Check className="w-3.5 h-3.5 text-primary" />}
          </DropdownMenuItem>
        ))}
        {disabledProjects.length > 0 && enabledProjects.length > 0 && <DropdownMenuSeparator />}
        {disabledProjects.length > 0 && (
          <>
            <DropdownMenuLabel className="text-[10px] uppercase tracking-wider text-muted-foreground py-1">
              Projets désactivés
            </DropdownMenuLabel>
            {disabledProjects.map(p => (
              <DropdownMenuItem key={p.id} disabled className="text-xs text-muted-foreground/60 cursor-not-allowed">
                <Lock className="w-3 h-3 mr-1.5 shrink-0" />
                <span className="flex-1 truncate">{p.name}</span>
              </DropdownMenuItem>
            ))}
          </>
        )}
        {projects.length > 0 && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onClick={() => setActiveProjectId(null)} className="text-xs text-muted-foreground">
              Désactiver
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
