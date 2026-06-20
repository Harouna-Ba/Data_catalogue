import { useState } from "react";
import type { DataSet } from "@/hooks/useDataStore";
import AppLayout from "@/components/AppLayout";
import { useApp } from "@/context/AppContext";
import { Button } from "@/components/ui/button";
import { Plus, BarChart3, TrendingUp, Hash, Percent, Target } from "lucide-react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

interface KPI {
  id: string;
  name: string;
  formula: string;
  type: "count" | "sum" | "avg" | "ratio" | "custom";
  dataset?: string;
  column?: string;
  value?: number;
}

interface SuggestedKPI {
  name: string;
  type: KPI["type"];
  formula: string;
  description: string;
  icon: typeof Hash;
}

const suggestedKpis: SuggestedKPI[] = [
  {
    name: "Chiffre d'affaires total",
    type: "sum",
    formula: "SUM(revenue)",
    description: "Totalisez les ventes sur une période pour suivre la performance commerciale.",
    icon: TrendingUp,
  },
  {
    name: "Panier moyen",
    type: "ratio",
    formula: "SUM(revenue) / COUNT(order_id)",
    description: "Mesurez la valeur moyenne d’une commande pour piloter l’upsell et le pricing.",
    icon: BarChart3,
  },
  {
    name: "Taux de conversion",
    type: "ratio",
    formula: "SUM(conversion) / SUM(visits) * 100",
    description: "Évaluez la performance commerciale en pourcentage.",
    icon: Percent,
  },
  {
    name: "Marge brute %",
    type: "custom",
    formula: "(SUM(revenue) - SUM(cost)) / SUM(revenue) * 100",
    description: "Surveillez la rentabilité immédiate avant charges fixes.",
    icon: Target,
  },
  {
    name: "Clients uniques",
    type: "count",
    formula: "COUNT(DISTINCT customer_id)",
    description: "Suivez le nombre de clients uniques pour mesurer la base active.",
    icon: Hash,
  },
];

function getNumericColumnValues(ds: DataSet, column: string) {
  const idx = ds.headers.indexOf(column);
  if (idx < 0) return [];
  return ds.rows.map((row) => Number(row[idx])).filter((value) => !Number.isNaN(value));
}

function evaluateKpiFormula(formula: string, ds?: DataSet) {
  if (!ds) return NaN;

  let expr = formula.trim();

  expr = expr.replace(/COUNT\s*\(\s*\*\s*\)/gi, String(ds.rows.length));
  expr = expr.replace(/COUNT\s*\(\s*DISTINCT\s+([^\)]+)\)/gi, (_, col) => {
    const column = col.trim();
    const idx = ds.headers.indexOf(column);
    if (idx < 0) return "NaN";
    const unique = new Set(ds.rows.map((row) => String(row[idx] ?? "")).filter((v) => v !== ""));
    return String(unique.size);
  });
  expr = expr.replace(/COUNT\s*\(\s*([^\)]+)\)/gi, (_, col) => {
    const column = col.trim();
    if (column === "*") return String(ds.rows.length);
    const idx = ds.headers.indexOf(column);
    if (idx < 0) return "NaN";
    return String(ds.rows.filter((row) => row[idx] !== null && row[idx] !== "" && row[idx] !== undefined).length);
  });
  expr = expr.replace(/SUM\s*\(\s*([^\)]+)\)/gi, (_, col) => {
    const column = col.trim();
    const values = getNumericColumnValues(ds, column);
    return String(values.reduce((sum, v) => sum + v, 0));
  });
  expr = expr.replace(/AVG\s*\(\s*([^\)]+)\)/gi, (_, col) => {
    const column = col.trim();
    const values = getNumericColumnValues(ds, column);
    return values.length ? String(values.reduce((sum, v) => sum + v, 0) / values.length) : "NaN";
  });
  expr = expr.replace(/MIN\s*\(\s*([^\)]+)\)/gi, (_, col) => {
    const column = col.trim();
    const values = getNumericColumnValues(ds, column);
    return values.length ? String(Math.min(...values)) : "NaN";
  });
  expr = expr.replace(/MAX\s*\(\s*([^\)]+)\)/gi, (_, col) => {
    const column = col.trim();
    const values = getNumericColumnValues(ds, column);
    return values.length ? String(Math.max(...values)) : "NaN";
  });

  if (!/^[0-9+\-*/(). ]+$/.test(expr)) return NaN;

  try {
    // eslint-disable-next-line no-new-func
    return Number(new Function(`return ${expr}`)());
  } catch {
    return NaN;
  }
}

export default function KpiBuilder() {
  const { datasets } = useApp();
  const [kpis, setKpis] = useState<KPI[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ name: "", formula: "", type: "count" as KPI["type"], dataset: "", column: "" });

  const addKpi = () => {
    if (!form.name || !form.formula) return;
    const ds = datasets.find((d) => d.id === form.dataset);
    const computedValue = ds ? evaluateKpiFormula(form.formula, ds) : NaN;
    const kpi: KPI = {
      id: crypto.randomUUID(),
      ...form,
      value: Number.isFinite(computedValue) ? computedValue : undefined,
    };
    setKpis((prev) => [...prev, kpi]);
    setForm({ name: "", formula: "", type: "count", dataset: "", column: "" });
    setShowForm(false);
  };

  const applySuggestion = (s: (typeof suggestedKpis)[0]) => {
    setForm({ ...form, name: s.name, formula: s.formula, type: s.type });
    setShowForm(true);
  };

  return (
    <AppLayout
      title="KPI Builder"
      subtitle="Créez et suivez vos indicateurs clés"
      actions={
        <Button variant="outline" size="sm" onClick={() => setShowForm(!showForm)}>
          <Plus className="w-3.5 h-3.5 mr-1.5" />
          Nouveau KPI
        </Button>
      }
    >
      <div className="max-w-5xl space-y-6">
        <section className="surface-elevated rounded-lg p-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-4">
            <div>
              <h3 className="text-sm font-semibold text-foreground">KPI simples, utiles et prêts à l'emploi</h3>
              <p className="text-sm text-muted-foreground mt-1">
                Choisissez un KPI métier, adaptez la formule à vos colonnes et obtenez un vrai indicateur calculé sur vos données.
              </p>
            </div>
            <Button size="sm" onClick={() => setShowForm(true)} className="gap-1.5">
              <Plus className="w-3.5 h-3.5" />
              Définir un KPI personnalisé
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {suggestedKpis.map((s) => (
              <button
                key={s.name}
                onClick={() => applySuggestion(s)}
                className="group flex flex-col justify-between p-4 rounded-lg border border-border hover:border-primary/70 hover:bg-accent/50 transition-colors text-left"
              >
                <div className="flex items-center gap-3 mb-3">
                  <s.icon className="w-5 h-5 text-primary" />
                  <div>
                    <p className="text-sm font-semibold text-foreground">{s.name}</p>
                    <p className="text-[11px] text-muted-foreground">{s.description}</p>
                  </div>
                </div>
                <div className="flex items-center justify-between mt-4 pt-3 border-t border-border/70">
                  <code className="text-[11px] text-muted-foreground font-mono">{s.formula}</code>
                  <span className="text-[10px] text-primary font-semibold">Choisir</span>
                </div>
              </button>
            ))}
          </div>
        </section>

        {showForm && (
          <motion.section
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            className="surface-elevated rounded-lg p-4 space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-foreground">Définition d’un nouveau KPI</h3>
                <p className="text-sm text-muted-foreground mt-1">
                  Créez un KPI sur-mesure en choisissant un dataset, une colonne, puis la formule qui correspond à votre objectif.
                </p>
              </div>
              <Button size="sm" variant="ghost" onClick={() => setShowForm(false)}>
                Fermer
              </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Nom du KPI"
                className="px-3 py-2 rounded-md border border-border bg-card text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
              />
              <input
                value={form.formula}
                onChange={(e) => setForm({ ...form, formula: e.target.value })}
                placeholder="Formule SQL (ex. SUM(revenue) / COUNT(order_id))"
                className="px-3 py-2 rounded-md border border-border bg-card text-sm font-mono text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
              />
              <select
                value={form.dataset}
                onChange={(e) => setForm({ ...form, dataset: e.target.value })}
                className="px-3 py-2 rounded-md border border-border bg-card text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
              >
                <option value="">Choisir un dataset</option>
                {datasets.map((ds) => (
                  <option key={ds.id} value={ds.id}>{ds.name}</option>
                ))}
              </select>
              {form.dataset && (
                <select
                  value={form.column}
                  onChange={(e) => setForm({ ...form, column: e.target.value })}
                  className="px-3 py-2 rounded-md border border-border bg-card text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                >
                  <option value="">Choisir une colonne</option>
                  {datasets
                    .find((d) => d.id === form.dataset)
                    ?.headers.map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                </select>
              )}
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <Button size="sm" onClick={addKpi}>Créer</Button>
              <Button size="sm" variant="ghost" onClick={() => setShowForm(false)}>Annuler</Button>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Astuce : utilisez <code>SUM(col)</code>, <code>COUNT(*)</code>, <code>AVG(col)</code>, <code>COUNT(DISTINCT col)</code> et <code>*100</code> pour vos pourcentages.
            </p>
          </motion.section>
        )}

        {/* KPI Cards */}
        {kpis.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {kpis.map((kpi) => (
              <motion.div
                key={kpi.id}
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                className="surface-elevated rounded-lg p-4"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                    {kpi.type}
                  </span>
                  <button
                    onClick={() => setKpis((prev) => prev.filter((k) => k.id !== kpi.id))}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <span className="text-xs">✕</span>
                  </button>
                </div>
                <h4 className="text-sm font-semibold text-foreground mb-3">{kpi.name}</h4>
                {kpi.value != null ? (
                  <div className="flex items-center gap-4">
                    {(kpi.type === "ratio" || /\*100/.test(kpi.formula)) && Number.isFinite(kpi.value) ? (
                      <div className="relative w-20 h-20 rounded-full bg-muted/60 overflow-hidden">
                        <div
                          className="absolute inset-0"
                          style={{
                            background: `conic-gradient(var(--primary) ${Math.min(100, Math.max(0, kpi.value)) * 3.6}deg, rgba(255,255,255,0.12) 0)`,
                          }}
                        />
                        <div className="absolute inset-4 rounded-full bg-background flex items-center justify-center">
                          <span className="text-xs font-semibold text-foreground">{kpi.value.toFixed(1)}%</span>
                        </div>
                      </div>
                    ) : (
                      <p className="text-3xl font-bold text-foreground">
                        {kpi.type === "avg" ? kpi.value.toFixed(2) : kpi.value.toLocaleString("fr-FR")}
                      </p>
                    )}
                    <div className="flex-1">
                      <code className="text-[11px] text-muted-foreground font-mono block mb-2">{kpi.formula}</code>
                      {kpi.dataset && (
                        <p className="text-[11px] text-muted-foreground">Base : {datasets.find((d) => d.id === kpi.dataset)?.name}</p>
                      )}
                    </div>
                  </div>
                ) : (
                  <>
                    <p className="text-sm text-muted-foreground">Impossible de calculer ce KPI avec les données sélectionnées.</p>
                    <code className="text-[11px] text-muted-foreground font-mono block mt-2">{kpi.formula}</code>
                  </>
                )}
              </motion.div>
            ))}
          </div>
        )}

        {kpis.length === 0 && !showForm && (
          <div className="text-center py-12 text-muted-foreground text-sm">
            <BarChart3 className="w-8 h-8 mx-auto mb-3 opacity-40" />
            <p>Aucun KPI configuré</p>
            <p className="text-xs mt-1">Utilisez les suggestions ci-dessus ou créez un KPI personnalisé</p>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
