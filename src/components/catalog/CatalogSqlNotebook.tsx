import { useCallback, useMemo, useState } from "react";
import { useApp } from "@/context/AppContext";
import { Button } from "@/components/ui/button";
import { Plus, PlayCircle, History, Trash2, ChevronRight, X, Database, ChevronLeft, Info, RotateCcw, FileDown } from "lucide-react";
import CodeMirrorEditor, { type SqlSchema } from "@/components/notebook/CodeMirrorEditor";
import { useSqlIntelligence } from "@/hooks/useSqlIntelligence";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { Play, Clock } from "lucide-react";

interface SqlCell {
  id: string;
  code: string;
  result: any[] | null;
  columns: string[];
  error: string | null;
  executionTime: number | null;
  isRunning: boolean;
  page: number;
  appliedTypes: Record<string, string>;
}

const PAGE_SIZE = 20;

function newCell(code = ""): SqlCell {
  return {
    id: crypto.randomUUID(),
    code,
    result: null,
    columns: [],
    error: null,
    executionTime: null,
    isRunning: false,
    page: 0,
    appliedTypes: {},
  };
}

function inferType(values: any[]): string {
  const samples = values.filter(v => v != null && v !== "").slice(0, 50);
  if (samples.length === 0) return "VARCHAR";
  if (samples.every(v => typeof v === "boolean" || v === "true" || v === "false")) return "BOOLEAN";
  if (samples.every(v => Number.isInteger(Number(v)) && !isNaN(Number(v)))) return "BIGINT";
  if (samples.every(v => !isNaN(Number(v)))) return "DOUBLE";
  if (samples.every(v => !isNaN(Date.parse(String(v))))) return "TIMESTAMP";
  return "VARCHAR";
}

function validateValue(value: any, type: string): boolean {
  if (value == null || value === "") return true;
  switch (type) {
    case "BIGINT": return Number.isInteger(Number(value)) && !isNaN(Number(value));
    case "DOUBLE": return !isNaN(Number(value));
    case "BOOLEAN": return typeof value === "boolean" || ["true","false","0","1"].includes(String(value).toLowerCase());
    case "TIMESTAMP":
    case "DATE": return !isNaN(Date.parse(String(value)));
    case "VARCHAR":
    case "TEXT": return true;
    default: return true;
  }
}

export default function CatalogSqlNotebook({ onClose }: { onClose?: () => void }) {
  const { datasets, runSql, runSqlAsync, queryHistory, addQueryHistory, clearQueryHistory, columnTypeOverrides, setColumnTypeOverride, addExportedFile, activeProjectId } = useApp();
  const [cells, setCells] = useState<SqlCell[]>([newCell("-- Cellule SQL · Ctrl+Entrée pour exécuter\nSELECT 1 AS demo;")]);
  const [active, setActive] = useState(cells[0].id);
  const [showHistory, setShowHistory] = useState(false);
  const [activeDatasetId, setActiveDatasetId] = useState<string>(datasets[0]?.id ?? "");

  const activeDataset = useMemo(
    () => datasets.find(d => d.id === activeDatasetId) ?? null,
    [datasets, activeDatasetId]
  );

  const activeTableName = useMemo(() => {
    if (!activeDataset) return "";
    return activeDataset.name.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_]/g, "_");
  }, [activeDataset]);

  // schema: full project schema, prioritizing active dataset table
  const intel = useSqlIntelligence();
  const sqlSchema: SqlSchema = useMemo(() => {
    const base: SqlSchema = { ...intel.schema };
    if (activeDataset && !base[activeTableName]) base[activeTableName] = activeDataset.headers;
    return base;
  }, [intel.schema, activeDataset, activeTableName]);

  // resolved column types for active dataset (override > inferred)
  const resolvedTypes = useMemo(() => {
    if (!activeDataset) return {} as Record<string, string>;
    const ov = columnTypeOverrides[activeDataset.id] ?? {};
    const out: Record<string, string> = {};
    activeDataset.headers.forEach((h, i) => {
      const colVals = activeDataset.rows.map(r => r[i]);
      out[h] = ov[h] ?? inferType(colVals);
    });
    return out;
  }, [activeDataset, columnTypeOverrides]);

  // Validate overrides against actual data — returns null if ok, else message
  const validateOverrides = useCallback((): string | null => {
    if (!activeDataset) return null;
    const ov = columnTypeOverrides[activeDataset.id] ?? {};
    for (const [col, type] of Object.entries(ov)) {
      const colIdx = activeDataset.headers.indexOf(col);
      if (colIdx < 0) {
        return `Override invalide : la colonne "${col}" n'existe pas dans le dataset "${activeDataset.name}".`;
      }
      const bad = activeDataset.rows.find(r => !validateValue(r[colIdx], String(type)));
      if (bad !== undefined) {
        const sample = bad[colIdx];
        return `Type "${type}" incompatible pour la colonne "${col}" — valeur "${sample}" ne peut pas être convertie.`;
      }
    }
    return null;
  }, [activeDataset, columnTypeOverrides]);

  const resetActiveTypes = useCallback(() => {
    if (!activeDataset) return;
    activeDataset.headers.forEach((col) => {
      setColumnTypeOverride(activeDataset.id, col, null);
    });
  }, [activeDataset, setColumnTypeOverride]);

  const runCell = useCallback(async (id: string) => {
    const cell = cells.find(c => c.id === id);
    if (!cell) return;

    // 1. Validate type overrides BEFORE running
    const validationError = validateOverrides();
    if (validationError) {
      setCells(prev => prev.map(c => c.id === id ? {
        ...c, error: `⚠️ Validation des types : ${validationError}`,
        result: null, columns: [], executionTime: 0, isRunning: false, appliedTypes: {},
      } : c));
      addQueryHistory({ sql: cell.code, status: "error", rows: 0, error: validationError, durationMs: 0 });
      return;
    }

    setCells(prev => prev.map(c => c.id === id ? { ...c, isRunning: true, error: null } : c));
    const start = performance.now();
    const { result, columns, error } = await runSqlAsync(cell.code);
    const elapsed = performance.now() - start;

    // Map applied types for result columns from active dataset's resolved types
    const applied: Record<string, string> = {};
    columns.forEach(c => { if (resolvedTypes[c]) applied[c] = resolvedTypes[c]; });

    setCells(prev => prev.map(c => c.id === id ? {
      ...c, result: error ? null : result, columns: error ? [] : columns,
      error, executionTime: elapsed, isRunning: false, page: 0, appliedTypes: applied,
    } : c));
    addQueryHistory({
      sql: cell.code, status: error ? "error" : "success",
      rows: error ? 0 : result.length, error, durationMs: elapsed,
    });
  }, [cells, runSqlAsync, addQueryHistory, validateOverrides, resolvedTypes]);

  const runAll = () => cells.forEach(c => runCell(c.id));
  const addCell = () => { const c = newCell(); setCells(p => [...p, c]); setActive(c.id); };
  const removeCell = (id: string) => { if (cells.length > 1) setCells(p => p.filter(c => c.id !== id)); };
  const updateCode = (id: string, code: string) => setCells(p => p.map(c => c.id === id ? { ...c, code } : c));
  const setPage = (id: string, page: number) => setCells(p => p.map(c => c.id === id ? { ...c, page } : c));

  return (
    <div className="surface-elevated rounded-lg border border-border">
      <div className="flex items-center justify-between px-4 py-2.5 border-b border-border">
        <div className="flex items-center gap-2">
          <h3 className="text-sm font-semibold text-foreground">SQL Notebook</h3>
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-primary/10 text-primary">{cells.length} cellules</span>
        </div>
        <div className="flex items-center gap-1.5">
          <Button variant="outline" size="sm" onClick={() => setShowHistory(s => !s)}>
            <History className="w-3.5 h-3.5 mr-1.5" />
            Historique
            {queryHistory.length > 0 && (
              <span className="ml-1.5 px-1.5 py-0.5 text-[10px] bg-muted rounded">{queryHistory.length}</span>
            )}
          </Button>
          <Button variant="outline" size="sm" onClick={runAll}>
            <PlayCircle className="w-3.5 h-3.5 mr-1.5" />Run All
          </Button>
          <Button variant="outline" size="sm" onClick={addCell}>
            <Plus className="w-3.5 h-3.5 mr-1.5" />Cellule
          </Button>
          {onClose && (
            <Button variant="ghost" size="sm" onClick={onClose}>
              <X className="w-3.5 h-3.5" />
            </Button>
          )}
        </div>
      </div>

      {/* Active dataset selector */}
      <div className="px-4 py-2 border-b border-border flex items-center gap-2 flex-wrap text-xs bg-muted/20">
        <Database className="w-3.5 h-3.5 text-primary" />
        <span className="text-muted-foreground">Dataset actif :</span>
        <select
          value={activeDatasetId}
          onChange={(e) => setActiveDatasetId(e.target.value)}
          className="h-7 px-2 rounded border border-border bg-card text-foreground text-xs"
        >
          <option value="">— Aucun —</option>
          {datasets.map(ds => (
            <option key={ds.id} value={ds.id}>{ds.name}</option>
          ))}
        </select>
        {activeDataset && (
          <>
            <code className="px-1.5 py-0.5 rounded bg-card border border-border font-mono text-foreground">
              {activeTableName}
            </code>
            <span className="text-[10px] text-muted-foreground">
              {activeDataset.headers.length} colonnes · {activeDataset.rows.length} lignes
            </span>
          </>
        )}
        <span className="text-[10px] text-muted-foreground ml-auto">Ctrl+Espace pour autocomplétion</span>
      </div>

      {activeDataset && (
        <details className="border-b border-border bg-card/30" open>
          <summary className="px-4 py-2 text-xs font-semibold text-foreground cursor-pointer flex items-center gap-2 hover:bg-accent/20">
            <Info className="w-3.5 h-3.5 text-primary" />
            Récapitulatif du schéma — {activeDataset.headers.length} colonnes
            {(() => {
              const ovCount = Object.keys(columnTypeOverrides[activeDataset.id] ?? {}).length;
              return ovCount > 0 ? (
                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 text-[10px]">
                  {ovCount} override{ovCount > 1 ? "s" : ""}
                </span>
              ) : null;
            })()}
            {(() => {
              const hasOverrides = Object.keys(columnTypeOverrides[activeDataset.id] ?? {}).length > 0;
              return hasOverrides ? (
                <button
                  onClick={(e) => { e.preventDefault(); resetActiveTypes(); }}
                  className="ml-auto flex items-center gap-1 text-[10px] px-2 py-1 rounded border border-border text-muted-foreground hover:text-destructive hover:border-destructive/40 hover:bg-destructive/5 transition-colors"
                  title="Réinitialiser tous les types au schéma inféré"
                >
                  <RotateCcw className="w-3 h-3" />
                  Réinitialiser les types
                </button>
              ) : null;
            })()}
          </summary>
          <div className="px-4 pb-3 max-h-[180px] overflow-auto">
            <table className="w-full text-[11px]">
              <thead className="sticky top-0 bg-card">
                <tr className="text-muted-foreground border-b border-border">
                  <th className="text-left py-1 font-medium">Colonne</th>
                  <th className="text-left py-1 font-medium">Type inféré</th>
                  <th className="text-left py-1 font-medium">Override</th>
                  <th className="text-left py-1 font-medium">Type appliqué</th>
                </tr>
              </thead>
              <tbody>
                {activeDataset.headers.map((h, i) => {
                  const inferred = (() => {
                    const colVals = activeDataset.rows.map(r => r[i]);
                    return inferType(colVals);
                  })();
                  const ov = (columnTypeOverrides[activeDataset.id] ?? {})[h];
                  const applied = ov ?? inferred;
                  return (
                    <tr key={h} className="border-b border-border/50">
                      <td className="py-1 font-mono text-foreground">{h}</td>
                      <td className="py-1"><span className="px-1.5 py-0.5 rounded bg-muted text-muted-foreground font-mono text-[10px]">{inferred}</span></td>
                      <td className="py-1">{ov ? <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 font-mono text-[10px]">{ov}</span> : <span className="text-muted-foreground">—</span>}</td>
                      <td className="py-1"><span className="px-1.5 py-0.5 rounded bg-primary/10 text-primary font-mono text-[10px]">{applied}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </details>
      )}
      {showHistory && (
        <div className="border-b border-border bg-muted/20 max-h-[200px] overflow-y-auto">
          <div className="flex items-center justify-between px-4 py-2 sticky top-0 bg-muted/40 backdrop-blur">
            <span className="text-xs font-semibold">Historique des requêtes</span>
            {queryHistory.length > 0 && (
              <button onClick={clearQueryHistory} className="text-[11px] text-muted-foreground hover:text-destructive flex items-center gap-1">
                <Trash2 className="w-3 h-3" />Vider
              </button>
            )}
          </div>
          {queryHistory.length === 0 ? (
            <p className="px-4 py-4 text-xs text-muted-foreground text-center">Aucune requête exécutée</p>
          ) : (
            <div className="divide-y divide-border">
              {queryHistory.map(h => (
                <button
                  key={h.id}
                  onClick={() => { const c = newCell(h.sql); setCells(p => [...p, c]); setActive(c.id); setShowHistory(false); }}
                  className="w-full text-left px-4 py-2 hover:bg-accent/30 flex items-start gap-2"
                >
                  <ChevronRight className={`w-3 h-3 mt-1 ${h.status === "success" ? "text-emerald-500" : "text-destructive"}`} />
                  <div className="flex-1 min-w-0">
                    <code className="text-[11px] font-mono text-foreground truncate block">{h.sql.slice(0, 120)}</code>
                    <span className="text-[10px] text-muted-foreground">
                      {h.status === "success" ? `${h.rows} lignes` : `❌ ${h.error}`} · {h.durationMs.toFixed(0)}ms · {new Date(h.ranAt).toLocaleTimeString("fr-FR")}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="p-3 space-y-3">
        {cells.map((cell, i) => {
          const totalPages = cell.result ? Math.max(1, Math.ceil(cell.result.length / PAGE_SIZE)) : 1;
          const pageRows = cell.result ? cell.result.slice(cell.page * PAGE_SIZE, (cell.page + 1) * PAGE_SIZE) : [];
          return (
            <motion.div
              key={cell.id}
              layout
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className={cn("notebook-cell", active === cell.id && "active")}
              onClick={() => setActive(cell.id)}
            >
              <div className="flex items-center justify-between px-3 py-1.5 border-b border-[hsl(var(--notebook-cell-border))]">
                <div className="flex items-center gap-2">
                  <Button variant="ghost" size="sm" className="h-7 gap-1 px-2 text-primary hover:bg-primary/10"
                    onClick={(e) => { e.stopPropagation(); runCell(cell.id); }}>
                    <Play className="w-3.5 h-3.5 fill-primary" />
                  </Button>
                  <span className="text-[11px] font-mono text-muted-foreground">[{i + 1}]</span>
                  <span className="px-1.5 py-0.5 text-[10px] rounded bg-muted text-muted-foreground">SQL</span>
                </div>
                <div className="flex items-center gap-1.5">
                  {cell.executionTime != null && (
                    <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                      <Clock className="w-3 h-3" />{cell.executionTime.toFixed(0)}ms
                    </span>
                  )}
                  <Button variant="ghost" size="sm" className="h-6 w-6 p-0"
                    onClick={(e) => { e.stopPropagation(); removeCell(cell.id); }}
                    disabled={cells.length <= 1}>
                    <Trash2 className="w-3 h-3 text-muted-foreground" />
                  </Button>
                </div>
              </div>

              <CodeMirrorEditor
                code={cell.code}
                language="sql"
                onChange={(code) => updateCode(cell.id, code)}
                onRun={() => runCell(cell.id)}
                onFocus={() => setActive(cell.id)}
                schema={sqlSchema}
                defaultTable={activeTableName || undefined}
                columnTypes={{ ...intel.columnTypes, ...resolvedTypes }}
                snippets={intel.snippets}
                relations={intel.relations}
                views={intel.views.map((v) => v.name)}
              />

              {cell.isRunning && (
                <div className="px-4 py-2 border-t border-[hsl(var(--notebook-cell-border))]">
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <div className="w-3 h-3 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                    Exécution...
                  </div>
                </div>
              )}

              {!cell.isRunning && cell.error && (
                <div className="notebook-output">
                  <div className="px-4 py-3 text-sm text-destructive font-mono whitespace-pre-wrap">
                    ❌ {cell.error}
                  </div>
                </div>
              )}

              {!cell.isRunning && cell.result && cell.columns.length > 0 && (
                <div className="notebook-output">
                  <div className="overflow-auto">
                    <table className="data-grid w-full">
                      <thead>
                        <tr>
                          {cell.columns.map((col) => (
                            <th key={col} className="text-left">
                              <div className="flex flex-col items-start gap-0.5">
                                <span>{col}</span>
                                {cell.appliedTypes[col] && (
                                  <span className="text-[9px] font-mono px-1 py-0 rounded bg-primary/10 text-primary normal-case">
                                    {cell.appliedTypes[col]}
                                  </span>
                                )}
                              </div>
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {pageRows.map((row, ri) => (
                          <tr key={ri}>
                            {cell.columns.map((col) => (
                              <td key={col} className="max-w-[240px] truncate">
                                {row[col] != null ? String(row[col]) : <span className="text-muted-foreground italic">NULL</span>}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="flex items-center justify-between px-4 py-2 border-t border-border text-[11px] text-muted-foreground">
                    <span>
                      {cell.result.length} lignes · {cell.columns.length} colonnes
                      {Object.keys(cell.appliedTypes).length > 0 && ` · types appliqués : ${Object.keys(cell.appliedTypes).length}`}
                    </span>
                    <div className="flex items-center gap-2">
                      <Button variant="outline" size="sm" onClick={() => {
                        if (!cell.result || !cell.columns) return;
                        const base = `query_result`;
                        const stamp = new Date().toISOString().slice(0,19).replace(/[T:]/g, "-");
                        const name = `${base}_${stamp}.csv`;
                        try {
                          addExportedFile(name, activeProjectId || "imports", "csv", cell.result, cell.columns);
                        } catch (e) {}
                      }}>
                        <FileDown className="w-3.5 h-3.5 mr-1" />Export CSV
                      </Button>
                    </div>
                    {totalPages > 1 && (
                      <div className="flex items-center gap-1">
                        <Button size="sm" variant="ghost" className="h-6 w-6 p-0"
                          disabled={cell.page === 0}
                          onClick={(e) => { e.stopPropagation(); setPage(cell.id, cell.page - 1); }}>
                          <ChevronLeft className="w-3 h-3" />
                        </Button>
                        <span>Page {cell.page + 1} / {totalPages}</span>
                        <Button size="sm" variant="ghost" className="h-6 w-6 p-0"
                          disabled={cell.page >= totalPages - 1}
                          onClick={(e) => { e.stopPropagation(); setPage(cell.id, cell.page + 1); }}>
                          <ChevronRight className="w-3 h-3" />
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {!cell.isRunning && cell.result && cell.columns.length === 0 && !cell.error && (
                <div className="notebook-output">
                  <div className="px-4 py-3 text-sm text-muted-foreground font-mono">✓ Exécuté avec succès</div>
                </div>
              )}
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
