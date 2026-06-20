import { useMemo, useState, useEffect } from "react";
import { type PipelineStep } from "@/context/AppContext";
import { Button } from "@/components/ui/button";
import { Link2, Link2Off, AlertTriangle, ArrowRight, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "@/hooks/use-toast";

interface EdgesPanelProps {
  steps: PipelineStep[];
  onConnect: (fromId: string, toId: string) => void;
  onDisconnect: (fromId: string, toId: string) => void;
}

interface Edge { from: string; to: string; }

/** Detect a cycle if `extra` edge were added (or after current edges). */
function hasCycle(steps: PipelineStep[], extra?: Edge): boolean {
  const adj = new Map<string, string[]>();
  steps.forEach(s => adj.set(s.id, [...s.connections]));
  if (extra) adj.set(extra.from, [...(adj.get(extra.from) || []), extra.to]);
  const WHITE = 0, GRAY = 1, BLACK = 2;
  const color = new Map<string, number>();
  steps.forEach(s => color.set(s.id, WHITE));
  const dfs = (id: string): boolean => {
    color.set(id, GRAY);
    for (const n of adj.get(id) || []) {
      const c = color.get(n) ?? WHITE;
      if (c === GRAY) return true;
      if (c === WHITE && dfs(n)) return true;
    }
    color.set(id, BLACK);
    return false;
  };
  for (const s of steps) {
    if ((color.get(s.id) ?? WHITE) === WHITE && dfs(s.id)) return true;
  }
  return false;
}

export default function EdgesPanel({ steps, onConnect, onDisconnect }: EdgesPanelProps) {
  const edges: Edge[] = useMemo(() => {
    const list: Edge[] = [];
    steps.forEach(s => s.connections.forEach(c => list.push({ from: s.id, to: c })));
    return list;
  }, [steps]);

  const stepName = (id: string) => steps.find(s => s.id === id)?.label || id.slice(0, 6);

  const [newFrom, setNewFrom] = useState("");
  const [newTo, setNewTo] = useState("");

  const cycleNow = useMemo(() => hasCycle(steps), [steps]);

  // Keyboard helper: focus listing
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setNewFrom(""); setNewTo("");
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const tryAdd = () => {
    if (!newFrom || !newTo || newFrom === newTo) {
      toast({ title: "Sélection invalide", description: "Choisissez deux nœuds différents.", variant: "destructive" });
      return;
    }
    const exists = edges.some(e => e.from === newFrom && e.to === newTo);
    if (exists) {
      toast({ title: "Connexion déjà présente", variant: "destructive" });
      return;
    }
    if (hasCycle(steps, { from: newFrom, to: newTo })) {
      toast({ title: "Cycle détecté", description: "Cette connexion créerait un cycle dans le DAG.", variant: "destructive" });
      return;
    }
    onConnect(newFrom, newTo);
    setNewFrom(""); setNewTo("");
  };

  const reconnect = (oldEdge: Edge, newToId: string) => {
    if (newToId === oldEdge.to) return;
    if (newToId === oldEdge.from) {
      toast({ title: "Cible invalide", description: "Une arête ne peut pas pointer vers son origine.", variant: "destructive" });
      return;
    }
    // Disconnect then reconnect, but check cycle on the resulting graph
    const stepsAfterDisconnect = steps.map(s =>
      s.id === oldEdge.from ? { ...s, connections: s.connections.filter(c => c !== oldEdge.to) } : s
    );
    if (hasCycle(stepsAfterDisconnect, { from: oldEdge.from, to: newToId })) {
      toast({ title: "Cycle détecté", description: "Reconnexion annulée.", variant: "destructive" });
      return;
    }
    onDisconnect(oldEdge.from, oldEdge.to);
    onConnect(oldEdge.from, newToId);
  };

  return (
    <div className="surface-elevated rounded-lg p-3 space-y-3 border border-border">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Link2 className="w-3.5 h-3.5 text-primary" />
          <h4 className="text-xs font-semibold uppercase tracking-wider text-foreground">
            Connexions ({edges.length})
          </h4>
        </div>
        {cycleNow && (
          <span className="flex items-center gap-1 text-[10px] text-destructive">
            <AlertTriangle className="w-3 h-3" /> Cycle dans le DAG
          </span>
        )}
      </div>

      {edges.length === 0 ? (
        <p className="text-[11px] text-muted-foreground italic">Aucune connexion. Glissez depuis un port ou utilisez le formulaire ci-dessous.</p>
      ) : (
        <div className="max-h-64 overflow-y-auto space-y-1 pr-1">
          {edges.map((e, i) => (
            <div key={`${e.from}-${e.to}-${i}`} className="flex items-center gap-1.5 text-[11px] bg-card border border-border/50 rounded px-2 py-1.5">
              <span className="font-medium text-foreground truncate flex-1" title={stepName(e.from)}>{stepName(e.from)}</span>
              <ArrowRight className="w-3 h-3 text-muted-foreground shrink-0" />
              <select
                value={e.to}
                onChange={(ev) => reconnect(e, ev.target.value)}
                className="flex-1 min-w-0 bg-transparent border-0 text-foreground font-medium focus:outline-none focus:ring-1 focus:ring-ring rounded px-1 truncate"
                title="Reconnecter à un autre nœud"
              >
                {steps.filter(s => s.id !== e.from).map(s => (
                  <option key={s.id} value={s.id}>{s.label}</option>
                ))}
              </select>
              <button
                onClick={() => onDisconnect(e.from, e.to)}
                className="text-muted-foreground hover:text-destructive transition-colors p-0.5"
                title="Supprimer cette connexion (Suppr quand sélectionnée dans le graphe)"
              >
                <Link2Off className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Manual add */}
      <div className="border-t border-border/50 pt-2 space-y-1.5">
        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Ajouter une connexion</p>
        <div className="flex items-center gap-1.5">
          <select value={newFrom} onChange={(e) => setNewFrom(e.target.value)} className="flex-1 min-w-0 text-[11px] bg-card border border-border rounded px-1.5 py-1 text-foreground">
            <option value="">De…</option>
            {steps.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
          <ArrowRight className="w-3 h-3 text-muted-foreground" />
          <select value={newTo} onChange={(e) => setNewTo(e.target.value)} className="flex-1 min-w-0 text-[11px] bg-card border border-border rounded px-1.5 py-1 text-foreground">
            <option value="">Vers…</option>
            {steps.map(s => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
          <Button size="sm" variant="outline" onClick={tryAdd} className="h-7 px-2">
            <Plus className="w-3 h-3" />
          </Button>
        </div>
        <p className="text-[10px] text-muted-foreground">
          Raccourcis : <kbd className="px-1 bg-muted rounded">Suppr</kbd> supprime l'arête sélectionnée · <kbd className="px-1 bg-muted rounded">Échap</kbd> annule la saisie.
        </p>
      </div>
    </div>
  );
}

export { hasCycle };
