import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import LineageGraph from "./LineageGraph";
import LineageWithSchema from "./LineageWithSchema";
import { useApp } from "@/context/AppContext";
import CodeMirrorEditor, { type SqlSchema } from "@/components/notebook/CodeMirrorEditor";
import { useSqlIntelligence } from "@/hooks/useSqlIntelligence";
import { useDataQuality, type DataQualityScore, type ValidationRule } from "@/hooks/useDataQuality";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import {
  Play, X, Bookmark, MoreHorizontal, BarChart3, LineChart as LineIcon,
  PieChart as PieIcon, Table2, Info, Sparkles, CheckCircle2, AlertCircle,
  Download, Settings, Save, FileDown, FolderTree, BookOpen, FileCode2, ChevronRight,
  TrendingUp, Zap, Shield, AlertTriangle,
} from "lucide-react";
import FileActionsMenu from "./FileActionsMenu";
import {
  ResponsiveContainer, LineChart, Line, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend,
} from "recharts";

type TabKey = "results" | "details" | "chart" | "insights" | "validity" | "lineage";
type ChartKind = "line" | "bar" | "pie";

interface EditableValidityRule {
  label: string;
  action: string;
  note: string;
  status: "Pass" | "Warning" | "Fail";
  fails: number;
}

interface Props {
  datasetId: string;
  onClose: () => void;
}

const PIE_COLORS = ["hsl(215 60% 42%)", "hsl(152 56% 39%)", "hsl(38 92% 50%)", "hsl(280 60% 50%)", "hsl(0 72% 51%)", "hsl(190 70% 45%)"];

function inferType(values: any[]): string {
  const samples = values.filter(v => v != null && v !== "").slice(0, 50);
  if (samples.length === 0) return "VARCHAR";
  if (samples.every(v => Number.isInteger(Number(v)) && !isNaN(Number(v)))) return "BIGINT";
  if (samples.every(v => !isNaN(Number(v)))) return "DOUBLE";
  if (samples.every(v => !isNaN(Date.parse(String(v))))) return "TIMESTAMP";
  return "VARCHAR";
}

function stripFileExtension(name: string): string {
  return String(name).trim().replace(/\.(csv|xlsx|xls|json|txt|pdf)$/i, "");
}

function normalizeTableName(name: string): string {
  return stripFileExtension(String(name)).replace(/[^a-zA-Z0-9_.]/g, "_").toLowerCase();
}

function extractSqlTableNames(sql: string): string[] {
  const normalized = sql.replace(/\n/g, " ").replace(/\s+/g, " ");
  const tables = new Set<string>();
  const regex = /\b(?:from|join|update|into)\s+(?:\[([A-Za-z0-9_.]+)\]|"([A-Za-z0-9_.]+)"|`([A-Za-z0-9_.]+)`|([A-Za-z0-9_.]+))/gi;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(normalized)) !== null) {
    const tableName = match[1] || match[2] || match[3] || match[4] || "";
    const normalizedName = normalizeTableName(tableName);
    if (normalizedName) tables.add(normalizedName);
  }
  return Array.from(tables);
}

export default function DatasetWorkbench({ datasetId, onClose }: Props) {
  const { datasets, runSql, addQueryHistory, addQuery, updateQuery, folders, datasetFolders, notebooks, queries, exportedFiles, exportDatasetToFolder, removeExportedFile, setActiveDataset, columnTypeOverrides, setColumnTypeOverride, activeProjectId } = useApp();
  const { toast } = useToast();
  const dataset = useMemo(() => datasets.find(d => d.id === datasetId), [datasets, datasetId]);

  const tableName = useMemo(() => {
    if (!dataset) return "";
    return normalizeTableName(dataset.name);
  }, [dataset]);

  const folderPath = useMemo(() => {
    if (!dataset) return "";
    const fid = datasetFolders[dataset.id];
    if (!fid) return "—";
    const segments: string[] = [];
    let cur = folders.find(f => f.id === fid);
    while (cur) {
      segments.unshift(cur.name);
      cur = cur.parentId ? folders.find(f => f.id === cur!.parentId) : undefined;
    }
    return "/" + segments.join("/");
  }, [dataset, datasetFolders, folders]);

  const queryTableRefs = useMemo(() => {
    return new Map(queries.map((q) => [q.id, extractSqlTableNames(q.sql)] as const));
  }, [queries]);

  const relatedAnalyses = useMemo(() => {
    if (!dataset) return [] as { kind: "notebook" | "query"; id: string; name: string }[];
    const tn = tableName.toLowerCase();
    const r: { kind: "notebook" | "query"; id: string; name: string }[] = [];
    queries.forEach(q => {
      const tables = queryTableRefs.get(q.id) ?? [];
      if (tables.includes(tn) || q.sql.toLowerCase().includes(tn)) {
        r.push({ kind: "query", id: q.id, name: q.name });
      }
    });
    notebooks.forEach(nb => {
      if (nb.cells.some(c => c.code.toLowerCase().includes(tn))) r.push({ kind: "notebook", id: nb.id, name: nb.name });
    });
    return r.slice(0, 8);
  }, [dataset, tableName, queries, notebooks, queryTableRefs]);

  const joinedSourceTables = useMemo(() => {
    if (!dataset) return [] as string[];
    const tn = tableName.toLowerCase();
    const sources = new Set<string>();
    queries.forEach(q => {
      const tables = queryTableRefs.get(q.id) ?? [];
      if (tables.includes(tn)) {
        tables.forEach((t) => {
          if (t !== tn) sources.add(t);
        });
      }
    });
    return Array.from(sources);
  }, [dataset, tableName, queries, queryTableRefs]);

  const linkedQuery = useMemo(() => {
    if (!dataset) return null;
    return queries.find((q) => q.datasetId === dataset.id || q.name.startsWith(`Analyse · ${dataset.name} ·`));
  }, [queries, dataset]);

  const initialSql = useMemo(
    () => linkedQuery?.sql ?? `-- Exploration de ${dataset?.name ?? ""}\nSELECT *\nFROM [${tableName}]\nLIMIT 100;`,
    [dataset, tableName, linkedQuery]
  );

  const [sql, setSql] = useState(initialSql);
  const sqlRef = useRef(initialSql);
  const handleSqlChange = useCallback((v: string) => { sqlRef.current = v; setSql(v); }, []);
  const [result, setResult] = useState<any[] | null>(null);
  const [columns, setColumns] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [elapsed, setElapsed] = useState<number | null>(null);
  const [running, setRunning] = useState(false);
  const [tab, setTab] = useState<TabKey>("results");
  const [chartKind, setChartKind] = useState<ChartKind>("line");
  const [validityEvaluationDate, setValidityEvaluationDate] = useState<Date>(new Date());
  const [xCol, setXCol] = useState<string>("");
  const [yCol, setYCol] = useState<string>("");
  const [ruleEdits, setRuleEdits] = useState<EditableValidityRule[]>([]);
  const [manualValidityComment, setManualValidityComment] = useState<string>("");

  useEffect(() => { sqlRef.current = initialSql; setSql(initialSql); setResult(null); setColumns([]); setError(null); setElapsed(null); }, [initialSql]);

  const runQuery = useCallback(() => {
    const currentSql = sqlRef.current;
    if (!currentSql.trim()) return;
    setRunning(true);
    setError(null);
    const start = performance.now();
    const { result: r, columns: c, error: err } = runSql(currentSql);
    const dur = performance.now() - start;
    setRunning(false);
    setElapsed(dur);
    if (err) { setError(err); setResult(null); setColumns([]); }
    else { setResult(r); setColumns(c); setTab("results"); }
    addQueryHistory({ sql: currentSql, status: err ? "error" : "success", rows: err ? 0 : r.length, error: err, durationMs: dur });
  }, [runSql, addQueryHistory]);

  const saveAsTemplate = useCallback(() => {
    const currentSql = sqlRef.current.trim();
    if (!currentSql || !dataset) return;
    const activeQueriesFolder = folders.find((f) => f.name.toLowerCase() === "queries" && (!activeProjectId || f.parentId === activeProjectId));
    const rootQueriesFolder = folders.find((f) => f.name.toLowerCase() === "queries" && !f.parentId);
    const folderId = activeQueriesFolder?.id ?? rootQueriesFolder?.id ?? folders[0]?.id;
    const queryName = `Analyse · ${dataset.name} · ${new Date().toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}`;

    const isQueryFolder = (id?: string) => {
      if (!id) return false;
      const folder = folders.find((f) => f.id === id);
      return folder?.name.toLowerCase() === "queries" && (!activeProjectId || folder.parentId === activeProjectId || !folder.parentId);
    };

    const existingQuery = queries.find((q) => q.datasetId === dataset.id && isQueryFolder(q.folderId));
    if (existingQuery) {
      updateQuery(existingQuery.id, { name: queryName, sql: currentSql, folderId, datasetId: dataset.id });
      toast({ title: "Analyse mise à jour", description: "La requête a été enregistrée et pourra être rouverte depuis le catalogue." });
    } else {
      addQuery({ name: queryName, sql: currentSql, folderId, datasetId: dataset.id });
      toast({ title: "Analyse enregistrée", description: "La requête a été enregistrée dans le catalogue pour reprise ultérieure." });
    }
  }, [dataset, folders, addQuery, updateQuery, toast, activeProjectId, queries]);

  // Auto-run on first mount and when dataset changes
  useEffect(() => {
    const t = setTimeout(() => runQuery(), 50);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datasetId]);

  // Auto-detect chart axes
  useEffect(() => {
    if (!result || result.length === 0 || columns.length === 0) return;
    const types: Record<string, string> = {};
    columns.forEach(c => { types[c] = inferType(result.map(r => r[c])); });
    const numeric = columns.filter(c => types[c] === "BIGINT" || types[c] === "DOUBLE");
    const cat = columns.filter(c => !numeric.includes(c));
    setXCol(prev => prev && columns.includes(prev) ? prev : (cat[0] || columns[0]));
    setYCol(prev => prev && columns.includes(prev) ? prev : (numeric[0] || columns[1] || columns[0]));
  }, [result, columns]);

  const intel = useSqlIntelligence();
  const sqlSchema: SqlSchema = useMemo(() => {
    // Merge: full project schema + ensure current dataset present
    const base: SqlSchema = { ...intel.schema };
    if (dataset && !base[tableName]) base[tableName] = dataset.headers;
    return base;
  }, [intel.schema, dataset, tableName]);

  // Insights computation
  const insights = useMemo(() => {
    if (!dataset) return null;
    const rows = dataset.rows;
    const cols = dataset.headers.map((h, i) => {
      const vals = rows.map(r => r[i]);
      const nulls = vals.filter(v => v == null || v === "").length;
      const distinct = new Set(vals.map(v => String(v))).size;
      const type = inferType(vals);
      let min: any = null, max: any = null, mean: any = null;
      if (type === "BIGINT" || type === "DOUBLE") {
        const nums = vals.map(Number).filter(n => !isNaN(n));
        if (nums.length) {
          min = Math.min(...nums); max = Math.max(...nums);
          mean = nums.reduce((a, b) => a + b, 0) / nums.length;
        }
      }
      return { name: h, type, nulls, nullPct: rows.length ? (nulls / rows.length) * 100 : 0, distinct, min, max, mean };
    });
    const totalCells = rows.length * dataset.headers.length || 1;
    const totalNulls = cols.reduce((a, c) => a + c.nulls, 0);
    const completeness = 100 - (totalNulls / totalCells) * 100;
    const dupCols = cols.filter(c => c.distinct === 1).length;
    const score = Math.max(0, Math.min(100, Math.round(completeness - dupCols * 5)));
    return { cols, completeness, score, totalNulls, dupCols };
  }, [dataset]);

  // Real production-grade data quality evaluation
  const dataQuality = useDataQuality(dataset, insights);

  const validity = useMemo(() => {
    if (!dataQuality) return null;

    // Map the real quality score data to the legacy validity format for UI compatibility
    return {
      score: dataQuality.overallScore,
      status: dataQuality.reliability === 'Excellent' ? 'success' 
        : dataQuality.reliability === 'Good' ? 'success'
        : dataQuality.reliability === 'Fair' ? 'warning'
        : dataQuality.reliability === 'Poor' ? 'warning'
        : 'fail',
      reliability: dataQuality.reliability,
      lastEvaluated: dataQuality.lastEvaluated,
      rules: dataQuality.rules.map(rule => ({
        label: rule.label,
        status: rule.passed ? 'Pass' as const : rule.severity === 'warning' ? 'Warning' as const : 'Fail' as const,
        fails: rule.affectedRows,
        action: rule.suggestion,
      })),
      metrics: dataQuality.metrics,
      anomalies: dataQuality.anomalies,
      regionCol: null,
      allowedValues: [] as string[],
    };
  }, [dataQuality]);

  useEffect(() => {
    if (!validity) {
      setRuleEdits([]);
      return;
    }
    setRuleEdits(validity.rules.map((rule) => ({ ...rule, note: "" })));
  }, [datasetId, validity]);

  const updateRuleEdit = useCallback((index: number, field: keyof EditableValidityRule, value: string) => {
    setRuleEdits((prev) => prev.map((rule, idx) => (idx === index ? { ...rule, [field]: value } : rule)));
  }, []);

  const lineageGraph = useMemo(() => {
    if (!dataset) return null;

    const dbFkRelations = datasets.flatMap((ds) => (ds.meta?.foreignKeys ?? []).map((fk) => ({
      from: normalizeTableName(ds.name),
      fromCol: fk.fromColumn,
      to: normalizeTableName(fk.toTable),
      toCol: fk.toColumn,
      confidence: 1,
    })));

    const relations = [...intel.relations, ...dbFkRelations].map((rel) => ({
      from: normalizeTableName(rel.from),
      to: normalizeTableName(rel.to),
      fromCol: rel.fromCol,
      toCol: rel.toCol,
      confidence: rel.confidence ?? 1,
    }));

    const incoming = new Map<string, Set<string>>();
    const outgoing = new Map<string, Set<string>>();
    relations.forEach((rel) => {
      if (rel.from === rel.to) return;
      if (!outgoing.has(rel.from)) outgoing.set(rel.from, new Set());
      outgoing.get(rel.from)!.add(rel.to);
      if (!incoming.has(rel.to)) incoming.set(rel.to, new Set());
      incoming.get(rel.to)!.add(rel.from);
    });

    const upstream = new Set<string>();
    const upstreamQueue = [tableName];
    while (upstreamQueue.length > 0) {
      const current = upstreamQueue.shift()!;
      const parents = incoming.get(current) ?? new Set();
      parents.forEach((parent) => {
        if (parent !== tableName && !upstream.has(parent)) {
          upstream.add(parent);
          upstreamQueue.push(parent);
        }
      });
    }

    const downstream = new Set<string>();
    const downstreamQueue = [tableName];
    while (downstreamQueue.length > 0) {
      const current = downstreamQueue.shift()!;
      const children = outgoing.get(current) ?? new Set();
      children.forEach((child) => {
        if (child !== tableName && !downstream.has(child)) {
          downstream.add(child);
          downstreamQueue.push(child);
        }
      });
    }

    const originalNames = new Map<string, string>();
    datasets.forEach((ds) => originalNames.set(normalizeTableName(ds.name), ds.name));
    originalNames.set(tableName, dataset.name);

    const allNodes = new Set<string>([tableName, ...upstream, ...downstream]);
    const nodes = Array.from(allNodes).map((name) => {
      let type: "source" | "current" | "output" | "default" = "default";
      if (name === tableName) type = "current";
      else if (upstream.has(name) && downstream.has(name)) type = "default";
      else if (upstream.has(name)) type = "source";
      else if (downstream.has(name)) type = "output";
      return {
        id: `node-${name}`,
        label: originalNames.get(name) ?? name,
        type,
        name,
      };
    });

    const nodeIds = new Set(nodes.map((n) => n.name));
    const edges = relations
      .filter((rel) => nodeIds.has(rel.from) && nodeIds.has(rel.to))
      .map((rel) => ({
        from: `node-${rel.from}`,
        to: `node-${rel.to}`,
        label: `FK ${rel.fromCol} → ${rel.toCol}`,
      }));

    return {
      nodes,
      edges,
      upstreamCount: upstream.size,
      downstreamCount: downstream.size,
    };
  }, [dataset, datasets, intel.relations, tableName]);

  // === Real evaluator state ===
  const evaluateValidity = useCallback(() => {
    setValidityEvaluationDate(new Date());
  }, []);

  useEffect(() => {
    // initial evaluation on open
    evaluateValidity();
  }, [evaluateValidity]);


  const lineage = useMemo(() => {
    if (!dataset) return null;
    return lineageGraph;
  }, [dataset, lineageGraph]);

  const serviceFlow = useMemo(() => {
    if (!dataset || !lineage) return [] as { title: string; detail: string }[];
    return [
      { title: "Source", detail: dataset.name },
      { title: "Catalogue", detail: folderPath || "—" },
      { title: "Analyse downstream", detail: lineage.downstreamCount > 0 ? `${lineage.downstreamCount} artefact${lineage.downstreamCount > 1 ? "s" : ""}` : "Aucun artefact lié" },
    ];
  }, [dataset, folderPath, lineage]);

  const datasetSnapshots = useMemo(() => {
    if (!dataset) return [] as typeof exportedFiles;
    const baseName = stripFileExtension(dataset.name);
    return exportedFiles.filter((ef) => ef.datasetId === dataset.id || ef.name.startsWith(`${baseName}_`));
  }, [exportedFiles, dataset]);

  const [highlightedTables, setHighlightedTables] = useState<string[]>([]);

  useEffect(() => {
    const handler = (e: any) => {
      const d = e.detail || {};
      const labels: string[] = [];
      if (d.from) labels.push(d.from);
      if (d.to) labels.push(d.to);
      setHighlightedTables(labels);
      setTimeout(() => setHighlightedTables([]), 4000);
    };
    window.addEventListener("join-inserted", handler as EventListener);
    return () => window.removeEventListener("join-inserted", handler as EventListener);
  }, []);

  if (!dataset) return null;

  return (
    <div className="surface-elevated rounded-lg border border-border overflow-hidden flex flex-col">
      {/* Tabs header (file tabs row) */}
      <div className="flex items-center justify-between bg-muted/30 border-b border-border px-2">
        <div className="flex items-center">
          <div className="flex items-center gap-2 px-3 py-2 bg-card border-x border-border -mb-px">
            <Table2 className="w-3.5 h-3.5 text-primary" />
            <span className="text-xs font-medium text-foreground">{dataset.name}</span>
            <button onClick={onClose} className="text-muted-foreground hover:text-foreground ml-1">
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>
        <div className="flex items-center gap-1.5 py-1.5">
          <Button variant="outline" size="sm" className="h-7" onClick={saveAsTemplate} title="Enregistrer la requête SQL actuelle comme analyse réutilisable">
            <Save className="w-3.5 h-3.5 mr-1.5" />Enregistrer
          </Button>
          <Button variant="outline" size="sm" className="h-7" onClick={() => { exportDatasetToFolder(dataset.id, "csv", result ?? undefined, columns ?? undefined, sqlRef.current); toast({ title: "Snapshot exporté", description: "Le résultat actuel a été enregistré en CSV dans /exports." }); }} title="Enregistrer le résultat actuel en CSV">
            <FileDown className="w-3.5 h-3.5 mr-1.5" />Snapshot
          </Button>
          <FileActionsMenu kind="dataset" id={dataset.id} name={dataset.name} />
          <Button size="sm" className="h-7 bg-[hsl(173_58%_39%)] hover:bg-[hsl(173_58%_34%)] text-white" onClick={runQuery} disabled={running}>
            <Play className="w-3.5 h-3.5 mr-1.5 fill-white" />Run
          </Button>
        </div>
      </div>

      {/* Metadata bar */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-1.5 bg-muted/20 border-b border-border text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1"><FolderTree className="w-3 h-3" /><span className="font-mono text-foreground">{folderPath}</span></span>
        <span>· {dataset.headers.length} colonnes · {dataset.rows.length} lignes</span>
        <span>· importé {new Date(dataset.uploadedAt).toLocaleDateString("fr-FR")}</span>
        <span className="font-mono">· table: <span className="text-foreground">{tableName}</span></span>
        {relatedAnalyses.length > 0 && (
          <span className="flex items-center gap-1 ml-auto">
            <Sparkles className="w-3 h-3 text-primary" />
            {relatedAnalyses.length} analyse{relatedAnalyses.length > 1 ? "s" : ""} liée{relatedAnalyses.length > 1 ? "s" : ""}
          </span>
        )}
      </div>

      {relatedAnalyses.length > 0 && (
        <div className="flex flex-wrap gap-1.5 px-3 py-2 bg-primary/5 border-b border-border">
          {relatedAnalyses.map(a => (
            <span key={`${a.kind}-${a.id}`} className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-border bg-card text-[10px] text-foreground" title={`Analyse ${a.kind} mentionnant ${tableName}`}>
              {a.kind === "notebook" ? <BookOpen className="w-3 h-3 text-primary" /> : <FileCode2 className="w-3 h-3 text-blue-400" />}
              {a.name}
            </span>
          ))}
        </div>
      )}

      {/* SQL Editor */}
      <div className="bg-card border-b border-border">
        <CodeMirrorEditor
          code={sql}
          language="sql"
          onChange={handleSqlChange}
          onRun={runQuery}
          schema={sqlSchema}
          defaultTable={tableName}
          columnTypes={intel.columnTypes}
          snippets={intel.snippets}
          relations={intel.relations}
          views={intel.views.map((v) => v.name)}
        />
      </div>

      {/* Results section */}
      <div className="flex flex-col bg-card">
        {/* Tabs */}
        <div className="flex items-center justify-between border-b border-border px-3">
          <div className="flex items-center">
            {([
              { k: "results", label: "Results" },
              { k: "details", label: "Details" },
              { k: "chart", label: "Chart" },
              { k: "insights", label: "Insights" },
              { k: "validity", label: "Validity" },
              { k: "lineage", label: "Lineage" },
            ] as { k: TabKey; label: string }[]).map(t => (
              <button
                key={t.k}
                onClick={() => setTab(t.k)}
                className={`px-3 py-2 text-xs font-medium border-b-2 -mb-px transition-colors ${
                  tab === t.k
                    ? "border-foreground text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2 text-[11px]">
            {error ? (
              <span className="flex items-center gap-1 text-destructive">
                <AlertCircle className="w-3 h-3" /> Erreur
              </span>
            ) : elapsed != null ? (
              <span className="flex items-center gap-1 text-[hsl(var(--success))]">
                <CheckCircle2 className="w-3 h-3" /> Query completed in {(elapsed / 1000).toFixed(1)}s
              </span>
            ) : null}
            <Button variant="ghost" size="sm" className="h-6 w-6 p-0">
              <MoreHorizontal className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>

        {/* Tab content */}
        <div className="min-h-[280px] max-h-[420px] overflow-auto">
          {running && (
            <div className="flex items-center gap-2 px-4 py-6 text-xs text-muted-foreground">
              <div className="w-3 h-3 border-2 border-primary border-t-transparent rounded-full animate-spin" />
              Exécution...
            </div>
          )}

          {!running && error && (
            <div className="px-4 py-3 text-sm text-destructive font-mono whitespace-pre-wrap">❌ {error}</div>
          )}

          {!running && !error && tab === "results" && result && (
            <table className="w-full text-xs">
              <thead className="bg-muted/40 sticky top-0">
                <tr>
                  {columns.map(c => (
                    <th key={c} className="text-left px-3 py-2 font-medium text-muted-foreground border-b border-border">{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.slice(0, 200).map((row, i) => (
                  <tr key={i} className="border-b border-border/50 hover:bg-accent/20">
                    {columns.map(c => (
                      <td key={c} className="px-3 py-1.5 font-mono text-foreground truncate max-w-[280px]">{String(row[c] ?? "")}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {!running && !error && tab === "details" && (
            <div className="p-4 text-xs space-y-3">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <Stat label="Lignes" value={result?.length ?? 0} />
                <Stat label="Colonnes" value={columns.length} />
                <Stat label="Durée" value={elapsed != null ? `${elapsed.toFixed(0)}ms` : "—"} />
                <Stat label="Source" value={tableName} />
              </div>
              <div className="border border-border rounded">
                <div className="px-3 py-2 bg-muted/30 text-[11px] font-semibold text-muted-foreground border-b border-border">
                  Schéma de résultat
                </div>
                <table className="w-full text-[11px]">
                  <thead>
                    <tr className="text-muted-foreground">
                      <th className="text-left px-3 py-1.5">Colonne</th>
                      <th className="text-left px-3 py-1.5">Type</th>
                      <th className="text-left px-3 py-1.5">Échantillon</th>
                    </tr>
                  </thead>
                  <tbody>
                    {columns.map(c => {
                      const vals = (result ?? []).map(r => r[c]);
                      const t = inferType(vals);
                      const sample = vals.find(v => v != null && v !== "");
                      return (
                        <tr key={c} className="border-t border-border/50">
                          <td className="px-3 py-1 font-mono text-foreground">{c}</td>
                          <td className="px-3 py-1"><span className="px-1.5 py-0.5 rounded bg-muted font-mono text-[10px]">{t}</span></td>
                          <td className="px-3 py-1 font-mono text-muted-foreground truncate max-w-[260px]">{String(sample ?? "—")}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {!running && !error && tab === "chart" && result && result.length > 0 && (
            <div className="flex h-[360px]">
              <div className="flex-1 p-3">
                <ChartView kind={chartKind} data={result} xCol={xCol} yCol={yCol} />
              </div>
              <div className="w-44 border-l border-border p-3 space-y-3 bg-muted/20">
                <div>
                  <div className="text-[10px] uppercase font-semibold text-muted-foreground mb-1.5">Type</div>
                  <div className="grid grid-cols-3 gap-1">
                    <ChartBtn active={chartKind === "line"} onClick={() => setChartKind("line")} icon={<LineIcon className="w-3.5 h-3.5" />} label="Line" />
                    <ChartBtn active={chartKind === "bar"} onClick={() => setChartKind("bar")} icon={<BarChart3 className="w-3.5 h-3.5" />} label="Bar" />
                    <ChartBtn active={chartKind === "pie"} onClick={() => setChartKind("pie")} icon={<PieIcon className="w-3.5 h-3.5" />} label="Pie" />
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase font-semibold text-muted-foreground mb-1">Axe X / Catégorie</div>
                  <select value={xCol} onChange={e => setXCol(e.target.value)} className="w-full h-7 text-xs px-2 rounded border border-border bg-card">
                    {columns.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <div className="text-[10px] uppercase font-semibold text-muted-foreground mb-1">Axe Y / Valeur</div>
                  <select value={yCol} onChange={e => setYCol(e.target.value)} className="w-full h-7 text-xs px-2 rounded border border-border bg-card">
                    {columns.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div className="text-[10px] text-muted-foreground flex items-start gap-1 pt-1 border-t border-border">
                  <Sparkles className="w-3 h-3 mt-0.5 text-primary shrink-0" />
                  Visualisation auto-générée à partir du résultat.
                </div>
              </div>
            </div>
          )}

          {!running && !error && tab === "insights" && insights && (
            <div className="p-4 space-y-3 text-xs">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <Stat label="Score qualité" value={`${insights.score}/100`} highlight={insights.score >= 80 ? "success" : insights.score >= 50 ? "warning" : "destructive"} />
                <Stat label="Complétude" value={`${insights.completeness.toFixed(1)}%`} />
                <Stat label="Valeurs nulles" value={insights.totalNulls} />
                <Stat label="Colonnes constantes" value={insights.dupCols} />
              </div>
              <div className="border border-border rounded">
                <div className="px-3 py-2 bg-muted/30 text-[11px] font-semibold text-muted-foreground border-b border-border flex items-center gap-1">
                  <Info className="w-3 h-3" /> Profil par colonne
                </div>
                <table className="w-full text-[11px]">
                  <thead>
                    <tr className="text-muted-foreground">
                      <th className="text-left px-3 py-1.5">Colonne</th>
                      <th className="text-left px-3 py-1.5">Type</th>
                      <th className="text-left px-3 py-1.5">Null %</th>
                      <th className="text-left px-3 py-1.5">Distinct</th>
                      <th className="text-left px-3 py-1.5">Min</th>
                      <th className="text-left px-3 py-1.5">Max</th>
                      <th className="text-left px-3 py-1.5">Moy.</th>
                    </tr>
                  </thead>
                  <tbody>
                    {insights.cols.map(c => (
                      <tr key={c.name} className="border-t border-border/50">
                        <td className="px-3 py-1 font-mono text-foreground">{c.name}</td>
                        <td className="px-3 py-1"><span className="px-1.5 py-0.5 rounded bg-muted font-mono text-[10px]">{c.type}</span></td>
                        <td className={`px-3 py-1 font-mono ${c.nullPct > 20 ? "text-destructive" : "text-muted-foreground"}`}>{c.nullPct.toFixed(1)}%</td>
                        <td className="px-3 py-1 font-mono text-muted-foreground">{c.distinct}</td>
                        <td className="px-3 py-1 font-mono text-muted-foreground">{c.min ?? "—"}</td>
                        <td className="px-3 py-1 font-mono text-muted-foreground">{c.max ?? "—"}</td>
                        <td className="px-3 py-1 font-mono text-muted-foreground">{c.mean != null ? Number(c.mean).toFixed(2) : "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {!running && !error && tab === "validity" && validity && (
            <div className="p-4 space-y-4 text-xs">
              {/* Header with reliability status */}
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Production Data Reliability</div>
                  <div className="flex items-baseline gap-3 mt-2">
                    <div className="text-4xl font-bold text-foreground">{validity.score}</div>
                    <div>
                      <div className={`text-sm font-semibold ${
                        validity.reliability === 'Excellent' ? 'text-green-600' :
                        validity.reliability === 'Good' ? 'text-emerald-600' :
                        validity.reliability === 'Fair' ? 'text-amber-600' :
                        validity.reliability === 'Poor' ? 'text-orange-600' :
                        'text-red-600'
                      }`}>
                        {validity.reliability}
                      </div>
                      <div className="text-[10px] text-muted-foreground">Reliability Score</div>
                    </div>
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-2">
                    Last evaluation: {validity.lastEvaluated.toLocaleDateString("fr-FR")} {validity.lastEvaluated.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button variant="outline" size="sm" className="h-8 text-[11px]" onClick={() => setValidityEvaluationDate(new Date())}>Re-evaluate</Button>
                  <Button variant="default" size="sm" className="h-8 text-[11px]" onClick={evaluateValidity}>Scan Now</Button>
                </div>
              </div>

              {/* Metrics Grid */}
              {validity.metrics && validity.metrics.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                  {validity.metrics.map((metric, idx) => (
                    <div key={idx} className="rounded-xl border border-border bg-card p-3">
                      <div className="flex items-center justify-between mb-2">
                        <div className="text-[10px] font-semibold text-muted-foreground">{metric.name}</div>
                        <div className={`text-xs font-bold ${
                          metric.severity === 'info' ? 'text-blue-600' :
                          metric.severity === 'warning' ? 'text-amber-600' :
                          'text-red-600'
                        }`}>
                          {metric.value.toFixed(0)}%
                        </div>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-muted overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            metric.severity === 'info' ? 'bg-blue-500' :
                            metric.severity === 'warning' ? 'bg-amber-500' :
                            'bg-red-500'
                          }`}
                          style={{ width: `${metric.value}%` }}
                        />
                      </div>
                      <div className="text-[10px] text-muted-foreground mt-2">{metric.description}</div>
                    </div>
                  ))}
                </div>
              )}

              {/* Anomalies Summary */}
              {validity.anomalies && validity.anomalies.total > 0 && (
                <div className="rounded-xl border border-border/50 bg-red-50/30 dark:bg-red-950/10 p-4">
                  <div className="flex items-start gap-3">
                    <AlertTriangle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
                    <div>
                      <div className="text-[11px] font-semibold text-red-700 dark:text-red-400">
                        {validity.anomalies.total} Data Quality Issues Found
                      </div>
                      <div className="text-[10px] text-muted-foreground mt-1 space-y-0.5">
                        {Object.entries(validity.anomalies.byType).map(([type, count]) => (
                          <div key={type}>• {type.replace(/_/g, ' ')}: {count} issues</div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Validation Rules */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-xl border border-border bg-card p-4">
                  <div className="text-[10px] uppercase font-semibold tracking-wider text-muted-foreground mb-4 flex items-center gap-2">
                    <Shield className="w-4 h-4" />
                    Validation Rules
                  </div>
                  <div className="space-y-3">
                    {(validity?.rules ?? []).map((rule: any, idx: number) => (
                      <div
                        key={`${rule.label}-${idx}`}
                        className={`rounded-lg border p-3 transition-colors ${
                          rule.status === 'Pass'
                            ? 'border-green-200/50 bg-green-50/30 dark:bg-green-950/20'
                            : rule.status === 'Warning'
                            ? 'border-amber-200/50 bg-amber-50/30 dark:bg-amber-950/20'
                            : 'border-red-200/50 bg-red-50/30 dark:bg-red-950/20'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="text-[11px] font-semibold text-foreground">{rule.label}</div>
                            <div className="text-[10px] text-muted-foreground mt-1">{rule.action}</div>
                          </div>
                          <div className={`text-[10px] font-bold px-2 py-1 rounded ${
                            rule.status === 'Pass' ? 'text-green-700 dark:text-green-400' :
                            rule.status === 'Warning' ? 'text-amber-700 dark:text-amber-400' :
                            'text-red-700 dark:text-red-400'
                          }`}>
                            {rule.status}
                          </div>
                        </div>
                        {rule.fails > 0 && (
                          <div className="text-[10px] text-muted-foreground mt-2 pt-2 border-t border-border/50">
                            {rule.fails} issue{rule.fails !== 1 ? 's' : ''} affected
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Quality Insights */}
                <div className="rounded-xl border border-border bg-card p-4">
                  <div className="text-[10px] uppercase font-semibold tracking-wider text-muted-foreground mb-4 flex items-center gap-2">
                    <TrendingUp className="w-4 h-4" />
                    Quality Insights
                  </div>
                  <div className="space-y-3">
                    {/* Duplicate summary */}
                    {validity.anomalies?.byType?.duplicates > 0 && (
                      <div className="rounded-lg border border-amber-200/50 bg-amber-50/30 dark:bg-amber-950/20 p-3">
                        <div className="text-[10px] font-semibold text-amber-700 dark:text-amber-400 mb-1">
                          {validity.anomalies.byType.duplicates} Duplicates Found
                        </div>
                        <div className="text-[10px] text-muted-foreground">
                          Consider deduplication before analysis or modeling
                        </div>
                      </div>
                    )}

                    {/* Outlier summary */}
                    {validity.anomalies?.byType?.outliers > 0 && (
                      <div className="rounded-lg border border-orange-200/50 bg-orange-50/30 dark:bg-orange-950/20 p-3">
                        <div className="text-[10px] font-semibold text-orange-700 dark:text-orange-400 mb-1">
                          {validity.anomalies.byType.outliers} Outliers Detected
                        </div>
                        <div className="text-[10px] text-muted-foreground">
                          Domain expert review recommended
                        </div>
                      </div>
                    )}

                    {/* Type mismatch summary */}
                    {validity.anomalies?.byType?.type_mismatches > 0 && (
                      <div className="rounded-lg border border-blue-200/50 bg-blue-50/30 dark:bg-blue-950/20 p-3">
                        <div className="text-[10px] font-semibold text-blue-700 dark:text-blue-400 mb-1">
                          {validity.anomalies.byType.type_mismatches} Type Issues
                        </div>
                        <div className="text-[10px] text-muted-foreground">
                          Data type standardization needed
                        </div>
                      </div>
                    )}

                    {validity.anomalies?.total === 0 && (
                      <div className="rounded-lg border border-green-200/50 bg-green-50/30 dark:bg-green-950/20 p-3">
                        <div className="text-[10px] font-semibold text-green-700 dark:text-green-400 flex items-center gap-2">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          No Critical Issues
                        </div>
                        <div className="text-[10px] text-muted-foreground mt-1">
                          Data quality is within acceptable parameters
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {!running && !error && tab === "lineage" && lineage && (
            <div className="p-4 space-y-4 text-xs">
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">Data Lineage</div>
                  <div className="text-sm font-semibold text-foreground mt-2">Flux de dépendance</div>
                </div>
                <div className="text-[11px] text-muted-foreground">{lineage.downstreamCount} artefact{lineage.downstreamCount > 1 ? "s" : ""} downstream</div>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-3">Service traversal</div>
                <div className="grid gap-3 sm:grid-cols-3">
                  {serviceFlow.map((step) => (
                    <div key={`${step.title}-${step.detail}`} className="rounded-md border border-border/60 bg-muted/50 p-3">
                      <div className="text-[10px] uppercase text-muted-foreground">{step.title}</div>
                      <div className="mt-1 text-sm font-medium text-foreground truncate">{step.detail}</div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <div className="text-[10px] uppercase tracking-wider text-muted-foreground mb-3">Data Lineage</div>
                <div className="text-sm font-semibold text-foreground mb-3">Flux de dépendance</div>
                <LineageWithSchema
                  nodes={lineage.nodes}
                  edges={lineage.edges}
                  highlighted={highlightedTables}
                  schema={insights?.cols?.map(col => ({
                    name: col.name,
                    type: col.type,
                    nullPct: col.nullPct,
                    distinct: col.distinct,
                  }))}
                  datasetName={dataset?.name}
                />
              </div>
            </div>
          )}

          {!running && !error && !result && (
            <div className="px-4 py-10 text-center text-xs text-muted-foreground">
              Appuyez sur <kbd className="px-1.5 py-0.5 rounded bg-muted font-mono">Run</kbd> pour exécuter la requête.
            </div>
          )}
        </div>
      </div>

      {/* Snapshot strip */}
      <div className="border-t border-border bg-muted/20 px-3 py-3">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <FileDown className="w-3.5 h-3.5 text-primary" />
            <span className="text-xs font-semibold text-foreground">Snapshots</span>
            <span className="text-[10px] text-muted-foreground">— versions figées du dataset</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Button variant="ghost" size="sm" className="h-6 text-[11px]">Compare Snapshots</Button>
            <Button variant="ghost" size="sm" className="h-6 text-[11px]">Rollback to Snapshot</Button>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
          {datasetSnapshots.map((snapshot) => {
            const snapshotDataset = snapshot.datasetId ? datasets.find((d) => d.id === snapshot.datasetId) : null;
            return (
              <div
                key={snapshot.id}
                className="rounded-md border border-border bg-card p-3 text-[11px]"
              >
                <div className="flex items-center gap-2 mb-2">
                  <Table2 className="w-3.5 h-3.5 text-muted-foreground" />
                  <div className="min-w-0">
                    <div className="font-medium text-foreground truncate">{snapshot.name}</div>
                    <div className="text-[10px] text-muted-foreground">{snapshot.format.toUpperCase()} · {snapshot.columns.length} cols</div>
                  </div>
                </div>
                <div className="text-[10px] text-muted-foreground mb-3">
                  Créé le {new Date(snapshot.createdAt).toLocaleDateString("fr-FR")} à {new Date(snapshot.createdAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                </div>
                <div className="flex flex-wrap gap-2">
                  {snapshotDataset && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-7"
                      onClick={() => {
                        setActiveDataset(snapshotDataset.id);
                      }}
                    >
                      Ouvrir
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7"
                    onClick={() => {
                      removeExportedFile(snapshot.id);
                      toast({ title: "Snapshot supprimé", description: snapshot.name });
                    }}
                  >
                    Supprimer
                  </Button>
                </div>
              </div>
            );
          })}
          <button onClick={() => { exportDatasetToFolder(dataset.id, "csv", result ?? undefined, columns ?? undefined); toast({ title: "Snapshot créé" }); }} className="rounded-md border border-dashed border-border p-3 text-[11px] text-muted-foreground hover:text-foreground hover:border-primary hover:bg-accent/30 flex flex-col items-center justify-center gap-2">
            <FileDown className="w-4 h-4" />
            <span className="font-medium">Nouveau snapshot</span>
            <span className="text-[10px]">Enregistrer le résultat actuel</span>
          </button>
        </div>
      </div>

      {/* Schema editor */}
      <div className="border-t border-border bg-card">
        <div className="flex items-center justify-between px-3 py-2 bg-muted/30">
          <div className="flex items-center gap-2">
            <Settings className="w-3.5 h-3.5 text-primary" />
            <span className="text-xs font-semibold text-foreground">Schéma de la table</span>
          </div>
          <Button variant="ghost" size="sm" className="h-6 text-[11px]">Save Schema Changes</Button>
        </div>
        <div className="overflow-x-auto max-h-[260px] overflow-y-auto">
          <table className="w-full text-xs">
            <thead className="bg-muted/20 sticky top-0">
              <tr className="text-muted-foreground">
                <th className="text-left px-3 py-1.5 font-medium">Nom de la Colonne</th>
                <th className="text-left px-3 py-1.5 font-medium">Type d'Origine (Détecté)</th>
                <th className="text-left px-3 py-1.5 font-medium">Type Modifié (Persistant)</th>
                <th className="text-left px-3 py-1.5 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {dataset.headers.map((h, i) => {
                const detected = inferType(dataset.rows.map(r => r[i]));
                const ov = columnTypeOverrides[dataset.id]?.[h];
                const DB = ["VARCHAR", "TEXT", "BIGINT", "INT", "DOUBLE", "TIMESTAMP", "DATE", "BOOLEAN"];
                return (
                  <tr key={h} className="border-t border-border/50">
                    <td className="px-3 py-1.5 font-mono text-foreground">{h}</td>
                    <td className="px-3 py-1.5">
                      <span className="px-1.5 py-0.5 rounded bg-muted font-mono text-[10px]">{detected}</span>
                    </td>
                    <td className="px-3 py-1.5">
                      <select
                        value={ov || detected}
                        onChange={(e) => setColumnTypeOverride(dataset.id, h, e.target.value === detected ? null : e.target.value)}
                        className="h-7 text-[11px] px-2 rounded border border-border bg-card font-mono"
                      >
                        {DB.map(t => <option key={t} value={t}>{t}</option>)}
                      </select>
                    </td>
                    <td className="px-3 py-1.5">
                      <div className="flex items-center gap-1">
                        {ov && (
                          <button onClick={() => setColumnTypeOverride(dataset.id, h, null)} className="text-[10px] text-muted-foreground hover:text-destructive">Reset</button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div className="px-3 py-1.5 border-t border-border bg-muted/10 text-[10px] text-muted-foreground flex items-center gap-1">
          <AlertCircle className="w-3 h-3 text-[hsl(var(--warning))]" />
          Corrigez le type d'une colonne avant de lancer une requête ou d'entraîner un modèle. Les overrides sont sauvegardées.
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, highlight }: { label: string; value: any; highlight?: "success" | "warning" | "destructive" }) {
  const color =
    highlight === "success" ? "text-[hsl(var(--success))]" :
    highlight === "warning" ? "text-[hsl(var(--warning))]" :
    highlight === "destructive" ? "text-destructive" : "text-foreground";
  return (
    <div className="border border-border rounded px-3 py-2 bg-card">
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className={`text-sm font-semibold ${color}`}>{value}</div>
    </div>
  );
}

function ChartBtn({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return (
    <button
      onClick={onClick}
      className={`flex flex-col items-center gap-0.5 py-1.5 rounded border text-[10px] ${
        active ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:bg-accent/30"
      }`}
    >
      {icon}{label}
    </button>
  );
}

function ChartView({ kind, data, xCol, yCol }: { kind: ChartKind; data: any[]; xCol: string; yCol: string }) {
  if (!xCol || !yCol) return <div className="text-xs text-muted-foreground p-4">Sélectionnez des colonnes.</div>;

  if (kind === "pie") {
    const agg = new Map<string, number>();
    data.forEach(r => {
      const k = String(r[xCol] ?? "—");
      const v = Number(r[yCol]) || 0;
      agg.set(k, (agg.get(k) ?? 0) + v);
    });
    const pieData = Array.from(agg.entries()).slice(0, 8).map(([name, value]) => ({ name, value }));
    return (
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={pieData} dataKey="value" nameKey="name" outerRadius={110} label>
            {pieData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
          </Pie>
          <Tooltip />
          <Legend />
        </PieChart>
      </ResponsiveContainer>
    );
  }

  const chartData = data.slice(0, 200).map(r => ({ x: r[xCol], y: Number(r[yCol]) || 0 }));
  if (kind === "bar") {
    return (
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData}>
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(220 14% 89%)" />
          <XAxis dataKey="x" tick={{ fontSize: 10 }} />
          <YAxis tick={{ fontSize: 10 }} />
          <Tooltip />
          <Legend formatter={() => yCol.toUpperCase()} />
          <Bar dataKey="y" fill="hsl(215 60% 42%)" name={yCol} />
        </BarChart>
      </ResponsiveContainer>
    );
  }
  return (
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={chartData}>
        <CartesianGrid strokeDasharray="3 3" stroke="hsl(220 14% 89%)" />
        <XAxis dataKey="x" tick={{ fontSize: 10 }} />
        <YAxis tick={{ fontSize: 10 }} />
        <Tooltip />
        <Legend formatter={() => yCol.toUpperCase()} />
        <Line type="monotone" dataKey="y" stroke="hsl(215 60% 42%)" strokeWidth={2} dot={{ r: 3 }} name={yCol} />
      </LineChart>
    </ResponsiveContainer>
  );
}
