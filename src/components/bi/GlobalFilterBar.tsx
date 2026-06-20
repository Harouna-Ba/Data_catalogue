import { useMemo } from "react";
import { useApp } from "@/context/AppContext";
import { Button } from "@/components/ui/button";
import { Plus, X, Filter, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";

export interface GlobalFilter {
  id: string;
  column: string;
  operator: "=" | "!=" | ">" | "<" | "contains" | "not_contains";
  value: string;
  enabled: boolean;
}

interface Props {
  filters: GlobalFilter[];
  onChange: (filters: GlobalFilter[]) => void;
  datasetIds: string[];
  dashboardDataSources?: Array<{ id: string; headers?: string[]; rows?: any[][]; columns?: Array<{ name: string; type: string }>; data?: any[] }>;
}

const operatorLabels: Record<string, string> = {
  "=": "=",
  "!=": "≠",
  ">": ">",
  "<": "<",
  contains: "contient",
  not_contains: "ne contient pas",
};

export default function GlobalFilterBar({ filters, onChange, datasetIds, dashboardDataSources }: Props) {
  const { datasets } = useApp();

  const effectiveSources = useMemo(() => {
    const sourcesById = new Map<string, any>();
    const appSources = datasets.filter((ds) => datasetIds.includes(ds.id));
    appSources.forEach((ds) => sourcesById.set(ds.id, ds));
    (dashboardDataSources || [])
      .filter((ds) => datasetIds.includes(ds.id))
      .forEach((ds) => sourcesById.set(ds.id, ds));
    return Array.from(sourcesById.values());
  }, [datasets, datasetIds, dashboardDataSources]);

  // Collect all unique columns from datasets used in the dashboard
  const allColumns = useMemo(() => {
    const cols = new Set<string>();
    effectiveSources.forEach((ds) => {
      const headers = ds.headers || (ds.columns ? ds.columns.map((c: any) => c.name) : []);
      headers.forEach((h: string) => cols.add(h));
    });
    return Array.from(cols).sort();
  }, [effectiveSources]);

  // Collect unique values for a given column across all relevant datasets
  const getColumnValues = (column: string): string[] => {
    const vals = new Set<string>();
    effectiveSources.forEach((ds) => {
      const headers = ds.headers || (ds.columns ? ds.columns.map((c: any) => c.name) : []);
      const rows = ds.rows || (ds.data ? ds.data.map((row: any) => headers.map((h: string) => row[h])) : []);
      const idx = headers.indexOf(column);
      if (idx >= 0) {
        rows.forEach((r: any[]) => {
          const v = String(r[idx]);
          if (v && v !== "undefined" && v !== "null") vals.add(v);
        });
      }
    });
    return Array.from(vals).sort().slice(0, 200);
  };

  const addFilter = () => {
    onChange([
      ...filters,
      {
        id: crypto.randomUUID(),
        column: allColumns[0] || "",
        operator: "=",
        value: "",
        enabled: true,
      },
    ]);
  };

  const updateFilter = (id: string, updates: Partial<GlobalFilter>) => {
    onChange(filters.map((f) => (f.id === id ? { ...f, ...updates } : f)));
  };

  const removeFilter = (id: string) => {
    onChange(filters.filter((f) => f.id !== id));
  };

  const clearAll = () => onChange([]);

  const activeCount = filters.filter((f) => f.enabled && f.value).length;

  return (
    <div className="surface-elevated rounded-lg border border-border/60">
      {/* Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-border/40">
        <div className="flex items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-muted-foreground" />
          <span className="text-xs font-semibold text-foreground">Filtres globaux</span>
          {activeCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-bold">
              {activeCount}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1">
          {filters.length > 0 && (
            <Button
              size="sm"
              variant="ghost"
              className="h-6 px-2 text-[10px] text-muted-foreground hover:text-destructive"
              onClick={clearAll}
            >
              <RotateCcw className="w-3 h-3 mr-1" />
              Réinitialiser
            </Button>
          )}
          <Button size="sm" variant="ghost" className="h-6 px-2 text-[10px]" onClick={addFilter}>
            <Plus className="w-3 h-3 mr-1" />
            Filtre
          </Button>
        </div>
      </div>

      {/* Filter rows */}
      {filters.length > 0 && (
        <div className="p-2 flex flex-wrap gap-2">
          {filters.map((f) => {
            const columnValues = f.column ? getColumnValues(f.column) : [];
            return (
              <div
                key={f.id}
                className={cn(
                  "flex items-center gap-1.5 px-2 py-1.5 rounded-md border transition-all",
                  f.enabled
                    ? "border-primary/30 bg-primary/5"
                    : "border-border bg-muted/30 opacity-60"
                )}
              >
                {/* Toggle */}
                <button
                  onClick={() => updateFilter(f.id, { enabled: !f.enabled })}
                  className={cn(
                    "w-3 h-3 rounded-sm border-2 transition-colors shrink-0",
                    f.enabled ? "bg-primary border-primary" : "border-muted-foreground/40"
                  )}
                />

                {/* Column */}
                <select
                  value={f.column}
                  onChange={(e) => updateFilter(f.id, { column: e.target.value, value: "" })}
                  className="px-1.5 py-0.5 rounded border-0 bg-transparent text-[11px] font-medium text-foreground focus:outline-none focus:ring-1 focus:ring-ring cursor-pointer"
                >
                  <option value="">Colonne...</option>
                  {allColumns.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>

                {/* Operator */}
                <select
                  value={f.operator}
                  onChange={(e) => updateFilter(f.id, { operator: e.target.value as GlobalFilter["operator"] })}
                  className="px-1 py-0.5 rounded border-0 bg-transparent text-[11px] text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ring cursor-pointer"
                >
                  {Object.entries(operatorLabels).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>

                {/* Value — show datalist for suggestions */}
                <div className="relative">
                  <input
                    value={f.value}
                    onChange={(e) => updateFilter(f.id, { value: e.target.value })}
                    list={`vals-${f.id}`}
                    placeholder="Valeur..."
                    className="w-24 px-1.5 py-0.5 rounded border border-border/50 bg-card text-[11px] text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                  />
                  <datalist id={`vals-${f.id}`}>
                    {columnValues.slice(0, 50).map((v) => (
                      <option key={v} value={v} />
                    ))}
                  </datalist>
                </div>

                {/* Remove */}
                <button
                  onClick={() => removeFilter(f.id)}
                  className="p-0.5 rounded hover:bg-destructive/10 transition-colors"
                >
                  <X className="w-3 h-3 text-muted-foreground hover:text-destructive" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Apply global filters to a dataset's rows */
export function applyGlobalFilters(
  rows: any[][],
  headers: string[],
  filters: GlobalFilter[]
): any[][] {
  const active = filters.filter((f) => f.enabled && f.column && f.value);
  if (!active.length) return rows;

  return rows.filter((row) =>
    active.every((f) => {
      const idx = headers.indexOf(f.column);
      if (idx < 0) return true;
      const v = String(row[idx]);
      const fv = f.value;
      switch (f.operator) {
        case "=": return v === fv;
        case "!=": return v !== fv;
        case ">": return Number(v) > Number(fv);
        case "<": return Number(v) < Number(fv);
        case "contains": return v.toLowerCase().includes(fv.toLowerCase());
        case "not_contains": return !v.toLowerCase().includes(fv.toLowerCase());
        default: return true;
      }
    })
  );
}
