import { useMemo } from "react";
import { useApp } from "@/context/AppContext";
import { Button } from "@/components/ui/button";
import { X, Plus, Trash2, Paintbrush } from "lucide-react";
import type { WidgetConfig, ChartType, WidgetStyle } from "@/pages/BiStudio";
import { cn } from "@/lib/utils";
import { Slider } from "@/components/ui/slider";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const colorSchemes = [
  { id: "default", label: "Défaut", colors: ["hsl(215,60%,50%)", "hsl(152,56%,39%)", "hsl(38,92%,50%)", "hsl(0,72%,51%)"] },
  { id: "ocean", label: "Océan", colors: ["hsl(200,80%,50%)", "hsl(180,60%,40%)", "hsl(220,70%,55%)", "hsl(190,50%,60%)"] },
  { id: "sunset", label: "Coucher", colors: ["hsl(15,85%,55%)", "hsl(35,90%,50%)", "hsl(50,85%,55%)", "hsl(0,70%,50%)"] },
  { id: "forest", label: "Forêt", colors: ["hsl(140,50%,40%)", "hsl(120,40%,50%)", "hsl(160,45%,45%)", "hsl(100,35%,55%)"] },
  { id: "mono", label: "Mono", colors: ["hsl(220,15%,30%)", "hsl(220,15%,45%)", "hsl(220,15%,60%)", "hsl(220,15%,75%)"] },
];

const chartTypes: { type: ChartType; label: string }[] = [
  { type: "bar", label: "Barres" },
  { type: "line", label: "Lignes" },
  { type: "area", label: "Aires" },
  { type: "pie", label: "Camembert" },
  { type: "scatter", label: "Nuage" },
  { type: "table", label: "Tableau" },
  { type: "kpi", label: "KPI" },
  { type: "geo", label: "Geo Map" },
];

const aggregations = [
  { value: "none", label: "Aucune" },
  { value: "sum", label: "Somme" },
  { value: "avg", label: "Moyenne" },
  { value: "count", label: "Comptage" },
  { value: "min", label: "Min" },
  { value: "max", label: "Max" },
];

const presetBgColors = [
  { label: "Aucun", value: "" },
  { label: "Blanc", value: "hsl(0,0%,100%)" },
  { label: "Gris clair", value: "hsl(220,14%,96%)" },
  { label: "Bleu pâle", value: "hsl(215,80%,96%)" },
  { label: "Vert pâle", value: "hsl(152,40%,95%)" },
  { label: "Rose pâle", value: "hsl(340,60%,96%)" },
  { label: "Jaune pâle", value: "hsl(48,80%,96%)" },
  { label: "Sombre", value: "hsl(220,20%,14%)" },
];

interface Props {
  widget: WidgetConfig;
  onUpdate: (updates: Partial<WidgetConfig>) => void;
  onClose: () => void;
  dashboardDataSources?: any[];
}

export default function WidgetConfigurator({ widget, onUpdate, onClose, dashboardDataSources = [] }: Props) {
  const { datasets } = useApp();
  
  // Utiliser les sources du dashboard si disponibles, sinon les datasets globaux
  const dataSources = dashboardDataSources && dashboardDataSources.length > 0 ? dashboardDataSources : datasets;
  const selectedDs = dataSources.find((d) => d.id === widget.datasetId);

  const adaptedDs = useMemo(() => {
    if (!selectedDs) return null;

    const coerceValue = (value: any, type: string) => {
      if (value === null || value === undefined || value === "" || value === "NULL") {
        return value;
      }
      if (type === "number") {
        const num = Number(value);
        return Number.isNaN(num) ? value : num;
      }
      if (type === "boolean") {
        const normalized = String(value).trim().toLowerCase();
        if (normalized === "true" || normalized === "1") return true;
        if (normalized === "false" || normalized === "0") return false;
      }
      return value;
    };

    const normalizeDashboardSource = (source: any) => {
      if (!source) return null;
      const headers = source.headers || (source.columns ? source.columns.map((c: any) => c.name) : []);
      const types = source.types || (source.columns ? source.columns.map((c: any) => c.type || "string") : []);

      if (source.rows) {
        const normalizedRows = types.length > 0
          ? source.rows.map((row: any[]) => row.map((value: any, i: number) => coerceValue(value, types[i] || "string")))
          : source.rows;
        return { ...source, headers, rows: normalizedRows, types };
      }

      if (source.data && source.columns) {
        const rows = source.data.map((row: any) => headers.map((h: string, i: number) => coerceValue(row[h], types[i] || "string")));
        return { ...source, headers, rows, types };
      }
      return source;
    };

    return normalizeDashboardSource(selectedDs);
  }, [selectedDs]);

  const columns = adaptedDs?.headers || [];

  const style: WidgetStyle = widget.style || {
    backgroundColor: "",
    borderRadius: 12,
    opacity: 100,
    borderColor: "",
    borderWidth: 1,
    borderStyle: "solid",
    shadow: "sm",
    titleColor: "",
    titleAlign: "left",
  };

  const updateStyle = (updates: Partial<WidgetStyle>) => {
    onUpdate({ style: { ...style, ...updates } });
  };

  const updateConfig = (updates: Partial<any>) => {
    onUpdate(updates);
  };

  // Smart filter: detect column types
  const columnTypes = useMemo(() => {
    if (!adaptedDs) return {};
    const types: Record<string, "numeric" | "text" | "date"> = {};
    adaptedDs.headers.forEach((h, i) => {
      const declaredType = adaptedDs.types?.[i];
      if (declaredType) {
        if (declaredType === "number") types[h] = "numeric";
        else if (declaredType === "date") types[h] = "date";
        else types[h] = "text";
        return;
      }
      const sample = adaptedDs.rows.slice(0, 20).map(r => r[i]);
      const allNumbers = sample.every(v => v === null || v === undefined || !isNaN(Number(v)));
      const isDate = sample.some(v => typeof v === "string" && /^\d{4}-\d{2}/.test(v));
      types[h] = isDate ? "date" : allNumbers ? "numeric" : "text";
    });
    return types;
  }, [adaptedDs]);

  // Smart values for filter suggestions
  const getSmartValues = (column: string) => {
    if (!adaptedDs) return [];
    const idx = adaptedDs.headers.indexOf(column);
    if (idx < 0) return [];
    const vals = new Set<string>();
    adaptedDs.rows.forEach(r => {
      const v = String(r[idx]);
      if (v && v !== "undefined" && v !== "null") vals.add(v);
    });
    return Array.from(vals).sort().slice(0, 100);
  };

  const smartOperators = (column: string) => {
    const type = columnTypes[column];
    if (type === "numeric") return [
      { v: "=", l: "=" }, { v: "!=", l: "≠" }, { v: ">", l: ">" }, { v: "<", l: "<" },
      { v: ">=", l: "≥" }, { v: "<=", l: "≤" },
    ];
    return [
      { v: "=", l: "=" }, { v: "!=", l: "≠" },
      { v: "contains", l: "contient" }, { v: "not_contains", l: "ne contient pas" },
    ];
  };

  return (
    <div className="surface-elevated rounded-lg h-full flex flex-col">
      <div className="flex items-center justify-between px-3 py-2.5 border-b border-border">
        <span className="text-xs font-semibold text-foreground">Configuration</span>
        <button onClick={onClose} className="p-1 rounded hover:bg-muted">
          <X className="w-3.5 h-3.5 text-muted-foreground" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto">
        <Tabs defaultValue="data" className="w-full">
          <TabsList className="w-full grid grid-cols-3 mx-3 mt-2" style={{ width: "calc(100% - 1.5rem)" }}>
            <TabsTrigger value="data" className="text-[10px]">Données</TabsTrigger>
            <TabsTrigger value="style" className="text-[10px]">Style</TabsTrigger>
            <TabsTrigger value="filters" className="text-[10px]">Filtres</TabsTrigger>
          </TabsList>

          {/* Data tab */}
          <TabsContent value="data" className="p-3 space-y-4">
            {/* Title */}
            <Field label="Titre">
              <input
                value={widget.title}
                onChange={(e) => onUpdate({ title: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-md border border-border bg-card text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
              />
            </Field>

            {/* Chart Type */}
            <Field label="Type de graphique">
              <div className="grid grid-cols-4 gap-1">
                {chartTypes.map((ct) => (
                  <button
                    key={ct.type}
                    onClick={() => onUpdate({ chartType: ct.type })}
                    className={cn(
                      "px-2 py-1.5 rounded text-[10px] font-medium transition-colors border",
                      widget.chartType === ct.type
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-card text-muted-foreground border-border hover:bg-muted"
                    )}
                  >
                    {ct.label}
                  </button>
                ))}
              </div>
            </Field>

            {/* Dataset */}
            <Field label="Jeu de données">
              <select
                value={widget.datasetId}
                onChange={(e) => onUpdate({ datasetId: e.target.value, xColumn: "", yColumns: [] })}
                className="w-full px-2.5 py-1.5 rounded-md border border-border bg-card text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
              >
                <option value="">Sélectionner...</option>
                {dataSources.map((ds) => (
                  <option key={ds.id} value={ds.id}>{ds.name || ds.fileName}</option>
                ))}
              </select>
            </Field>

            {/* Axis mappings */}
            {adaptedDs && widget.chartType !== "kpi" && (
              <>
                <Field label={widget.chartType === "pie" ? "Catégorie" : "Axe X"}>
                  <select
                    value={widget.xColumn}
                    onChange={(e) => onUpdate({ xColumn: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-md border border-border bg-card text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                  >
                    <option value="">Sélectionner...</option>
                    {columns.map((c) => (
                      <option key={c} value={c}>
                        {c} {columnTypes[c] === "numeric" ? "🔢" : columnTypes[c] === "date" ? "📅" : "🔤"}
                      </option>
                    ))}
                  </select>
                </Field>

                <Field label={widget.chartType === "pie" ? "Valeur" : "Axe Y (mesures)"}>
                  <div className="space-y-1">
                    {widget.yColumns.map((col, i) => (
                      <div key={i} className="flex gap-1">
                        <select
                          value={col}
                          onChange={(e) => {
                            const next = [...widget.yColumns];
                            next[i] = e.target.value;
                            onUpdate({ yColumns: next });
                          }}
                          className="flex-1 px-2.5 py-1.5 rounded-md border border-border bg-card text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                        >
                          {columns.map((c) => (
                            <option key={c} value={c}>
                              {c} {columnTypes[c] === "numeric" ? "🔢" : columnTypes[c] === "date" ? "📅" : "🔤"}
                            </option>
                          ))}
                        </select>
                        <button
                          onClick={() => onUpdate({ yColumns: widget.yColumns.filter((_, j) => j !== i) })}
                          className="p-1 rounded hover:bg-destructive/10"
                        >
                          <Trash2 className="w-3 h-3 text-muted-foreground" />
                        </button>
                      </div>
                    ))}
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs w-full"
                      onClick={() => onUpdate({ yColumns: [...widget.yColumns, columns[0] || ""] })}
                    >
                      <Plus className="w-3 h-3 mr-1" />
                      Ajouter mesure
                    </Button>
                  </div>
                </Field>
              </>
            )}

            {/* KPI column */}
            {adaptedDs && widget.chartType === "kpi" && (
              <Field label="Colonne de mesure">
                <select
                  value={widget.yColumns[0] || ""}
                  onChange={(e) => onUpdate({ yColumns: [e.target.value] })}
                  className="w-full px-2.5 py-1.5 rounded-md border border-border bg-card text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                >
                  <option value="">Sélectionner...</option>
                  {columns.map((c) => (
                    <option key={c} value={c}>
                      {c} {columnTypes[c] === "numeric" ? "🔢" : columnTypes[c] === "date" ? "📅" : "🔤"}
                    </option>
                  ))}
                </select>
              </Field>
            )}

            {/* Aggregation */}
            {adaptedDs && (
              <Field label="Agrégation">
                <select
                  value={widget.aggregation}
                  onChange={(e) => onUpdate({ aggregation: e.target.value as any })}
                  className="w-full px-2.5 py-1.5 rounded-md border border-border bg-card text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                >
                  {aggregations.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}
                </select>
              </Field>
            )}

            {/* Color scheme */}
            <Field label="Palette de couleurs">
              <div className="space-y-1.5">
                {colorSchemes.map((scheme) => (
                  <button
                    key={scheme.id}
                    onClick={() => onUpdate({ colorScheme: scheme.id })}
                    className={cn(
                      "w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md border transition-colors",
                      widget.colorScheme === scheme.id
                        ? "border-primary bg-accent/50"
                        : "border-border hover:bg-muted"
                    )}
                  >
                    <div className="flex gap-0.5">
                      {scheme.colors.map((c, i) => (
                        <div key={i} className="w-3 h-3 rounded-sm" style={{ backgroundColor: c }} />
                      ))}
                    </div>
                    <span className="text-[10px] font-medium text-foreground">{scheme.label}</span>
                  </button>
                ))}
              </div>
            </Field>

            <Field label="Légende">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => updateConfig({ showLegend: !(widget.showLegend ?? true) })}
                  className={cn(
                    "px-2 py-1.5 rounded text-[10px] font-medium border transition-colors",
                    (widget.showLegend ?? true)
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-card text-muted-foreground border-border hover:bg-muted"
                  )}
                >
                  Afficher
                </button>
                <span className="text-[10px] text-muted-foreground">{(widget.showLegend ?? true) ? 'Visible' : 'Masquée'}</span>
              </div>
            </Field>

            <Field label="Empilement (Barres/Aires)">
              <div className="flex items-center gap-2">
                <button
                  onClick={() => updateConfig({ stack: !widget.stack })}
                  className={cn(
                    "px-2 py-1.5 rounded text-[10px] font-medium border transition-colors",
                    widget.stack
                      ? "bg-primary text-primary-foreground border-primary"
                      : "bg-card text-muted-foreground border-border hover:bg-muted"
                  )}
                >
                  {widget.stack ? 'Activé' : 'Désactivé'}
                </button>
                <span className="text-[10px] text-muted-foreground">Permet d'empiler les séries</span>
              </div>
            </Field>

            <Field label="Format des valeurs">
              <div className="grid grid-cols-3 gap-2">
                <input
                  placeholder="Préfixe"
                  value={widget.valueFormat?.prefix || ''}
                  onChange={(e) => updateConfig({ valueFormat: { ...(widget.valueFormat || { decimals: 0, prefix: '', suffix: '' }), prefix: e.target.value } })}
                  className="px-2 py-1.5 rounded-md border border-border bg-card text-xs"
                />
                <input
                  placeholder="Suffixe"
                  value={widget.valueFormat?.suffix || ''}
                  onChange={(e) => updateConfig({ valueFormat: { ...(widget.valueFormat || { decimals: 0, prefix: '', suffix: '' }), suffix: e.target.value } })}
                  className="px-2 py-1.5 rounded-md border border-border bg-card text-xs"
                />
                <div>
                  <label className="text-[10px] text-muted-foreground">Décimales</label>
                  <Slider
                    value={[widget.valueFormat?.decimals || 0]}
                    onValueChange={([v]) => updateConfig({ valueFormat: { ...(widget.valueFormat || { decimals: 0, prefix: '', suffix: '' }), decimals: v } })}
                    min={0}
                    max={6}
                    step={1}
                  />
                </div>
              </div>
            </Field>

            <Field label="Tri des données">
              <select
                value={widget.sortBy || 'none'}
                onChange={(e) => updateConfig({ sortBy: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-md border border-border bg-card text-xs text-foreground"
              >
                <option value="none">Aucun</option>
                <option value="x">Axe X</option>
                <option value="y">Valeur (première mesure)</option>
              </select>
            </Field>

            {/* Size */}
            <Field label="Taille">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] text-muted-foreground">Largeur</label>
                  <select
                    value={widget.width}
                    onChange={(e) => onUpdate({ width: Number(e.target.value) })}
                    className="w-full px-2 py-1 rounded border border-border bg-card text-xs text-foreground"
                  >
                    <option value={1}>1 col</option>
                    <option value={2}>2 cols</option>
                    <option value={3}>3 cols</option>
                    <option value={4}>4 cols</option>
                  </select>
                </div>
                <div>
                  <label className="text-[10px] text-muted-foreground">Hauteur</label>
                  <select
                    value={widget.height}
                    onChange={(e) => onUpdate({ height: Number(e.target.value) })}
                    className="w-full px-2 py-1 rounded border border-border bg-card text-xs text-foreground"
                  >
                    <option value={1}>1 row</option>
                    <option value={2}>2 rows</option>
                    <option value={3}>3 rows</option>
                  </select>
                </div>
              </div>
            </Field>
          </TabsContent>

          {/* Style tab */}
          <TabsContent value="style" className="p-3 space-y-4">
            <Field label="Arrière-plan">
              <div className="grid grid-cols-4 gap-1.5">
                {presetBgColors.map((c) => (
                  <button
                    key={c.value}
                    onClick={() => updateStyle({ backgroundColor: c.value })}
                    className={cn(
                      "h-8 rounded-md border text-[9px] font-medium transition-all",
                      style.backgroundColor === c.value
                        ? "ring-2 ring-primary border-primary"
                        : "border-border hover:border-primary/30"
                    )}
                    style={{ backgroundColor: c.value || undefined }}
                    title={c.label}
                  >
                    {!c.value && <span className="text-muted-foreground">—</span>}
                  </button>
                ))}
              </div>
            </Field>

            <Field label="Couleur du titre">
              <input
                type="color"
                value={style.titleColor || "#000000"}
                onChange={(e) => updateStyle({ titleColor: e.target.value })}
                className="w-full h-10 p-0 border border-border rounded-md bg-card"
              />
            </Field>

            <Field label="Alignement du titre">
              <div className="grid grid-cols-3 gap-1">
                {(["left", "center", "right"] as const).map((align) => (
                  <button
                    key={align}
                    onClick={() => updateStyle({ titleAlign: align })}
                    className={cn(
                      "px-2 py-1.5 rounded text-[10px] font-medium border transition-colors",
                      style.titleAlign === align
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-card text-muted-foreground border-border hover:bg-muted"
                    )}
                  >
                    {align}
                  </button>
                ))}
              </div>
            </Field>

            <Field label={`Coins arrondis (${style.borderRadius}px)`}>
              <Slider
                value={[style.borderRadius]}
                onValueChange={([v]) => updateStyle({ borderRadius: v })}
                min={0} max={32} step={2}
              />
            </Field>

            <Field label={`Opacité (${style.opacity}%)`}>
              <Slider
                value={[style.opacity]}
                onValueChange={([v]) => updateStyle({ opacity: v })}
                min={20} max={100} step={5}
              />
            </Field>

            <Field label="Ombre">
              <div className="grid grid-cols-4 gap-1">
                {(["none", "sm", "md", "lg"] as const).map((s) => (
                  <button
                    key={s}
                    onClick={() => updateStyle({ shadow: s })}
                    className={cn(
                      "px-2 py-1.5 rounded text-[10px] font-medium border transition-colors",
                      style.shadow === s
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-card text-muted-foreground border-border hover:bg-muted"
                    )}
                  >
                    {s === "none" ? "Aucune" : s.toUpperCase()}
                  </button>
                ))}
              </div>
            </Field>

            <Field label="Bordure">
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { label: "Aucune", value: "" },
                  { label: "Gris", value: "hsl(220,14%,80%)" },
                  { label: "Bleu", value: "hsl(215,60%,50%)" },
                  { label: "Vert", value: "hsl(152,56%,39%)" },
                ].map((c) => (
                  <button
                    key={c.value}
                    onClick={() => updateStyle({ borderColor: c.value })}
                    className={cn(
                      "h-7 rounded-md border-2 text-[9px] font-medium transition-all",
                      style.borderColor === c.value
                        ? "ring-2 ring-primary"
                        : "hover:ring-1 hover:ring-primary/30"
                    )}
                    style={{ borderColor: c.value || "hsl(220,14%,90%)" }}
                    title={c.label}
                  >
                    {!c.value && <span className="text-muted-foreground text-[9px]">—</span>}
                  </button>
                ))}
              </div>
            </Field>

            <Field label={`Épaisseur de bordure (${style.borderWidth}px)`}>
              <Slider
                value={[style.borderWidth]}
                onValueChange={([v]) => updateStyle({ borderWidth: v })}
                min={0}
                max={8}
                step={1}
              />
            </Field>

            <Field label="Style de bordure">
              <div className="grid grid-cols-4 gap-1">
                {(["solid", "dashed", "dotted", "double"] as const).map((s) => (
                  <button
                    key={s}
                    onClick={() => updateStyle({ borderStyle: s })}
                    className={cn(
                      "px-2 py-1.5 rounded text-[10px] font-medium border transition-colors",
                      style.borderStyle === s
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-card text-muted-foreground border-border hover:bg-muted"
                    )}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </Field>

            <Field label="Séries">
              {widget.yColumns.length === 0 ? (
                <div className="text-[11px] text-muted-foreground">Aucune série configurée</div>
              ) : (
                <div className="space-y-2">
                  {widget.yColumns.map((col) => {
                    const entry = (widget.series || {})[col] || {};
                    return (
                      <div key={col} className="flex items-center gap-2">
                        <div className="flex-1 text-[11px] truncate">{col}</div>
                        <input
                          type="color"
                          value={entry.color || "#000000"}
                          onChange={(e) => updateConfig({ series: { ...(widget.series || {}), [col]: { ...(widget.series?.[col] || {}), color: e.target.value } } })}
                          className="w-8 h-8 p-0 border border-border rounded-md bg-card"
                        />
                        <button
                          onClick={() => updateConfig({ series: { ...(widget.series || {}), [col]: { ...(widget.series?.[col] || {}), visible: !(widget.series?.[col]?.visible ?? true) } } })}
                          className={cn(
                            "px-2 py-1 rounded text-[10px] border transition-colors",
                            (widget.series?.[col]?.visible ?? true) ? "bg-primary text-primary-foreground border-primary" : "bg-card text-muted-foreground border-border hover:bg-muted"
                          )}
                        >
                          {(widget.series?.[col]?.visible ?? true) ? 'Visible' : 'Masquée'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </Field>
          </TabsContent>

          {/* Filters tab */}
          <TabsContent value="filters" className="p-3 space-y-4">
            {adaptedDs ? (
              <div className="space-y-2">
                {widget.filters.map((f, i) => {
                  const ops = smartOperators(f.column);
                  const suggestions = getSmartValues(f.column);
                  const colType = columnTypes[f.column];
                  return (
                    <div key={i} className="p-2 rounded-md border border-border bg-card space-y-1.5">
                      <div className="flex items-center gap-1">
                        <select
                          value={f.column}
                          onChange={(e) => {
                            const next = [...widget.filters];
                            next[i] = { ...next[i], column: e.target.value, value: "" };
                            onUpdate({ filters: next });
                          }}
                          className="flex-1 px-1.5 py-1 rounded border-0 bg-transparent text-[11px] font-medium text-foreground focus:outline-none"
                        >
                          {columns.map((c) => (
                            <option key={c} value={c}>
                              {c} {columnTypes[c] === "numeric" ? "🔢" : "🔤"}
                            </option>
                          ))}
                        </select>
                        <button
                          onClick={() => onUpdate({ filters: widget.filters.filter((_, j) => j !== i) })}
                          className="p-0.5 rounded hover:bg-destructive/10"
                        >
                          <X className="w-3 h-3 text-muted-foreground" />
                        </button>
                      </div>
                      <div className="flex items-center gap-1">
                        <select
                          value={f.operator}
                          onChange={(e) => {
                            const next = [...widget.filters];
                            next[i] = { ...next[i], operator: e.target.value };
                            onUpdate({ filters: next });
                          }}
                          className="w-20 px-1 py-1 rounded border border-border bg-background text-[10px] text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                        >
                          {ops.map(o => (
                            <option key={o.v} value={o.v}>{o.l}</option>
                          ))}
                        </select>
                        <div className="flex-1 relative">
                          <input
                            value={f.value}
                            onChange={(e) => {
                              const next = [...widget.filters];
                              next[i] = { ...next[i], value: e.target.value };
                              onUpdate({ filters: next });
                            }}
                            list={`wf-${widget.id}-${i}`}
                            placeholder={colType === "numeric" ? "Nombre..." : "Valeur..."}
                            type={colType === "numeric" ? "number" : "text"}
                            className="w-full px-1.5 py-1 rounded border border-border bg-background text-[10px] text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                          />
                          <datalist id={`wf-${widget.id}-${i}`}>
                            {suggestions.slice(0, 30).map(v => (
                              <option key={v} value={v} />
                            ))}
                          </datalist>
                        </div>
                      </div>
                      {colType && (
                        <span className="text-[9px] text-muted-foreground">
                          Type détecté : {colType === "numeric" ? "Numérique" : colType === "date" ? "Date" : "Texte"}
                        </span>
                      )}
                    </div>
                  );
                })}
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-7 text-[10px] w-full"
                  onClick={() =>
                    onUpdate({
                      filters: [...widget.filters, { column: columns[0] || "", operator: "=", value: "" }],
                    })
                  }
                >
                  <Plus className="w-3 h-3 mr-1" />
                  Ajouter un filtre
                </Button>

                {widget.filters.length > 0 && (
                  <div className="p-2 rounded-md bg-muted/50 border border-border">
                    <p className="text-[10px] text-muted-foreground">
                      <strong>{widget.filters.length} filtre{widget.filters.length > 1 ? "s" : ""}</strong> actif{widget.filters.length > 1 ? "s" : ""} — 
                      Les filtres sont combinés avec AND
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-[11px] text-muted-foreground text-center py-4">
                Sélectionnez un dataset pour configurer les filtres
              </p>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider mb-1 block">
        {label}
      </label>
      {children}
    </div>
  );
}

export { colorSchemes };
