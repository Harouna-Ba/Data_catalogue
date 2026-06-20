import { type PipelineStep, type Pipeline } from "@/context/AppContext";
import { type DataSet } from "@/hooks/useDataStore";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { useApp } from "@/context/AppContext";
import { useState, useEffect, forwardRef } from "react";
import { toast } from "@/hooks/use-toast";
import { Database, Code2, Download, Filter, GitBranch, Notebook, Server, Loader2, CheckCircle2, FileCode2, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import type { MergeMode } from "@/lib/parentMerge";
import type { DataSource } from "@/components/bi/DataSourceManager";

interface StepConfiguratorProps {
  step: PipelineStep;
  datasets: DataSet[];
  pipelines?: Pipeline[];
  parents?: PipelineStep[];
  dataSources?: DataSource[];
  fetchSourceTables?: (source: DataSource) => Promise<string[]>;
  onUpdate: (config: Record<string, any>, label?: string) => void;
}

const StepConfigurator = forwardRef<HTMLDivElement, StepConfiguratorProps>(
  ({ step, datasets, pipelines = [], parents = [], dataSources = [], fetchSourceTables, onUpdate }, ref) => {
  const { notebooks } = useApp();
  const [stepLabel, setStepLabel] = useState(step.label || "");
  const [sql, setSql] = useState(step.config?.query ?? (step.config?.sql || ""));
  const [selectedDataset, setSelectedDataset] = useState(step.config?.datasetId || "");
  const [exportFormat, setExportFormat] = useState(step.config?.format || "csv");
  const [selectedPipelineId, setSelectedPipelineId] = useState(step.config?.pipelineId || "");
  const [sourceKind, setSourceKind] = useState<"dataset" | "notebook" | "mysql" | "postgres">(step.config?.sourceKind || "dataset");
  const selectedSourceId = step.config?.sourceId || "";
  const availableDbSources = dataSources.filter((ds) =>
    ds.type === (sourceKind === "postgres" ? "postgresql" : sourceKind === "mysql" ? "mysql" : "")
  );
  const selectedDataSource = availableDbSources.find((ds) => ds.id === selectedSourceId);
  const [availableTables, setAvailableTables] = useState<string[]>([]);
  const [tablesLoading, setTablesLoading] = useState(false);
  const [tablesError, setTablesError] = useState<string | null>(null);

  useEffect(() => {
    setStepLabel(step.label || "");
    setSql(step.config?.query ?? (step.config?.sql || ""));
    setSelectedDataset(step.config?.datasetId || "");
    setExportFormat(step.config?.format || "csv");
    setSelectedPipelineId(step.config?.pipelineId || "");
    setSourceKind(step.config?.sourceKind || "dataset");
    setAvailableTables([]);
    setTablesError(null);
  }, [step.id]);

  // Multi-parent merge config (used by python/spark)
  const mergeMode: MergeMode = step.config?.mergeMode || "concat";
  const parentOrder: string[] = step.config?.parentOrder || parents.map((p) => p.id);
  const joinKey: string = step.config?.joinKey || "";
  const allColumns = Array.from(new Set(parents.flatMap((p) => Object.keys((p.config?.lastResult?.[0] || {})))));

  const MergeConfigBlock = parents.length > 0 ? (
    <div className="space-y-1.5 p-2 rounded border border-border bg-muted/30">
      <p className="text-[11px] font-semibold text-foreground flex items-center gap-1">
        <GitBranch className="w-3 h-3" /> Fusion des parents ({parents.length})
      </p>
      <div className="flex items-center gap-1.5">
        <label className="text-[10px] text-muted-foreground shrink-0">Mode :</label>
        <select
          value={mergeMode}
          onChange={(e) => onUpdate({ mergeMode: e.target.value as MergeMode })}
          className="text-[11px] bg-card border border-border rounded px-1.5 py-0.5 flex-1 text-foreground"
        >
          <option value="concat">concat (empilement)</option>
          <option value="union">union (dédupliqué)</option>
          <option value="intersect">intersect (lignes communes)</option>
          <option value="joinByKey">join par clé</option>
        </select>
      </div>
      {mergeMode === "joinByKey" && (
        <div className="flex items-center gap-1.5">
          <label className="text-[10px] text-muted-foreground shrink-0">Clé :</label>
          <select
            value={joinKey}
            onChange={(e) => onUpdate({ joinKey: e.target.value })}
            className="text-[11px] bg-card border border-border rounded px-1.5 py-0.5 flex-1 text-foreground"
          >
            <option value="">— sélectionner —</option>
            {allColumns.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
      )}
      <div>
        <p className="text-[10px] text-muted-foreground mb-0.5">Ordre de priorité (drag) :</p>
        <ol className="space-y-0.5">
          {parentOrder.filter((id) => parents.some((p) => p.id === id)).concat(parents.filter((p) => !parentOrder.includes(p.id)).map((p) => p.id)).map((id, idx, arr) => {
            const p = parents.find((x) => x.id === id);
            if (!p) return null;
            return (
              <li key={id} className="flex items-center gap-1 text-[10px] bg-card border border-border/50 rounded px-1.5 py-0.5">
                <span className="text-muted-foreground w-4">{idx + 1}.</span>
                <span className="flex-1 truncate text-foreground">{p.label}</span>
                <button
                  disabled={idx === 0}
                  onClick={() => {
                    const next = [...arr];
                    [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                    onUpdate({ parentOrder: next });
                  }}
                  className="text-muted-foreground hover:text-foreground disabled:opacity-20"
                >↑</button>
                <button
                  disabled={idx === arr.length - 1}
                  onClick={() => {
                    const next = [...arr];
                    [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                    onUpdate({ parentOrder: next });
                  }}
                  className="text-muted-foreground hover:text-foreground disabled:opacity-20"
                >↓</button>
              </li>
            );
          })}
        </ol>
      </div>
      {allColumns.length > 0 && (
        <p className="text-[10px] text-muted-foreground">
          Schéma fusionné : {allColumns.slice(0, 6).join(", ")}{allColumns.length > 6 ? `, +${allColumns.length - 6}` : ""}
        </p>
      )}
      {step.config?.mergeInfo && (
        <p className="text-[10px] text-[hsl(var(--success))]">✓ Dernière exécution : {step.config.mergeInfo}</p>
      )}
    </div>
  ) : null;

  const getTableName = (ds: DataSet) =>
    ds.name.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_]/g, "_");

  if (step.type === "source") {
    const KIND_TABS: { id: typeof sourceKind; label: string; icon: typeof Database }[] = [
      { id: "dataset", label: "Catalogue", icon: Database },
      { id: "notebook", label: "Notebook", icon: Notebook },
      { id: "mysql", label: "MySQL", icon: Server },
      { id: "postgres", label: "PostgreSQL", icon: Server },
    ];

    const setKind = (k: typeof sourceKind) => {
      setSourceKind(k);
      onUpdate({ sourceKind: k }, `Source ${k}`);
    };

    const fetchTablesForSelectedSource = async () => {
      if (!selectedDataSource || !fetchSourceTables) return;
      setTablesLoading(true);
      setTablesError(null);
      try {
        const tables = await fetchSourceTables(selectedDataSource);
        setAvailableTables(tables);
      } catch (error: any) {
        setTablesError(error?.message || "Impossible de charger les tables");
      } finally {
        setTablesLoading(false);
      }
    };

    return (
      <div ref={ref} className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-medium text-foreground">
            <Database className="w-4 h-4 text-[hsl(var(--info))]" />
            Source de données
          </div>
          <span className="text-xs uppercase tracking-[0.24em] text-muted-foreground">{KIND_TABS.find((t) => t.id === sourceKind)?.label}</span>
        </div>
        <div className="rounded-2xl border border-border bg-card/50 p-4 space-y-4">
          <div className="grid grid-cols-2 gap-2 border-b border-border pb-2 sm:grid-cols-4">
            {KIND_TABS.map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  onClick={() => setKind(t.id)}
                  className={cn(
                    "flex items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
                    sourceKind === t.id
                      ? "bg-primary text-primary-foreground"
                      : "bg-background text-muted-foreground hover:bg-muted"
                  )}
                >
                  <Icon className="w-3 h-3" />
                  {t.label}
                </button>
              );
            })}
          </div>

          <div className="space-y-3">
            {sourceKind === "dataset" && (
              datasets.length === 0 ? (
                <div className="rounded-lg border border-border/50 bg-muted/30 p-3 text-sm text-muted-foreground">
                  Aucun dataset importé. Allez dans Data Import pour charger vos fichiers.
                </div>
              ) : (
                <div className="space-y-1">
                  {datasets.map((ds) => (
                    <button
                      key={ds.id}
                      onClick={() => {
                        setSelectedDataset(ds.id);
                        onUpdate(
                          { sourceKind: "dataset", datasetId: ds.id, datasetName: ds.name, columns: ds.headers, tableName: getTableName(ds) },
                          `Source: ${ds.name}`
                        );
                      }}
                      className={cn(
                        "w-full flex items-center gap-2 px-3 py-2.5 rounded-md text-sm transition-colors text-left border",
                        selectedDataset === ds.id ? "border-primary bg-[hsl(var(--primary)/0.05)] text-foreground" : "border-border bg-card text-muted-foreground hover:bg-accent/50"
                      )}
                    >
                      <Database className="w-3.5 h-3.5 shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className="font-medium truncate">{ds.name}</p>
                        <p className="text-[11px] text-muted-foreground">{ds.headers.length} colonnes · {ds.rows.length} lignes · Schéma réel</p>
                      </div>
                    </button>
                  ))}
                </div>
              )
            )}

            {sourceKind === "notebook" && (
              notebooks.length === 0 ? (
                <div className="rounded-lg border border-border/50 bg-muted/30 p-3 text-sm text-muted-foreground">
                  Aucun notebook disponible.
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-[11px] text-muted-foreground">Sélectionnez le notebook source. Les résultats seront publiés en CSV avec le même nom.</p>
                  {notebooks.map((nb) => {
                    const sqlCell = nb.cells.find((c) => c.language === "sql");
                    const isSel = step.config?.notebookId === nb.id;
                    return (
                      <button
                        key={nb.id}
                        onClick={() => onUpdate({ sourceKind: "notebook", notebookId: nb.id, notebookName: nb.name, sql: sqlCell?.code || "" }, `Notebook: ${nb.name}`)}
                        className={cn(
                          "w-full flex items-center gap-2 px-3 py-2 rounded-md text-sm border text-left transition-colors",
                          isSel ? "border-primary bg-[hsl(var(--primary)/0.05)] text-foreground" : "border-border bg-card text-muted-foreground hover:bg-accent/50"
                        )}
                      >
                        <Notebook className="w-3.5 h-3.5 shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="font-medium truncate">{nb.name}</p>
                          <p className="text-[11px] text-muted-foreground">{nb.cells.length} cellules · {sqlCell ? "SQL trouvé" : "Pas de SQL"}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )
            )}

            {(sourceKind === "mysql" || sourceKind === "postgres") && (
              <div className="space-y-3">
                {availableDbSources.length > 0 ? (
                  <div className="space-y-3">
                    <p className="text-[11px] text-muted-foreground">Sélectionnez une source de données enregistrée.</p>
                    <div className="grid gap-2">
                      {availableDbSources.map((ds) => (
                        <button
                          key={ds.id}
                          onClick={() =>
                            onUpdate(
                              {
                                sourceKind,
                                sourceId: ds.id,
                                sourceName: ds.name,
                                columns: ds.config.columns || [],
                                tableName: `ext_${sourceKind}_${((ds.config.database || ds.config.host || "db") as string).replace(/[^a-z0-9_]/gi, "_")}`,
                              },
                              `${sourceKind.toUpperCase()}: ${ds.name}`
                            )
                          }
                          className={cn(
                            "w-full text-left rounded-md border p-3 transition-colors",
                            selectedSourceId === ds.id
                              ? "border-primary bg-[hsl(var(--primary)/0.08)] text-foreground"
                              : "border-border bg-card text-muted-foreground hover:border-primary hover:bg-[hsl(var(--primary)/0.03)]"
                          )}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <p className="font-medium text-sm truncate">{ds.name}</p>
                              <p className="text-[11px] text-muted-foreground truncate">{ds.type.toUpperCase()} · {ds.config.host || ds.config.database}</p>
                            </div>
                            {selectedSourceId === ds.id && <CheckCircle2 className="w-4 h-4 text-[hsl(var(--success))]" />}
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-lg border border-border/50 bg-muted/30 p-3 text-sm text-muted-foreground">
                    Aucune source {sourceKind === "mysql" ? "MySQL" : "PostgreSQL"} enregistrée. Ajoutez-en une dans le gestionnaire de sources.
                  </div>
                )}

                {selectedDataSource ? (
                  <div className="space-y-4 pt-2 border-t border-border/50">
                    <div className="space-y-2">
                      <p className="text-[11px] font-semibold text-foreground flex items-center gap-1">
                        <Server className="w-3 h-3" /> Source : {selectedDataSource.name}
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        Chargement du schéma disponible depuis la source préconfigurée.
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button size="sm" onClick={fetchTablesForSelectedSource} disabled={tablesLoading} className="gap-2">
                        {tablesLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Database className="w-3.5 h-3.5" />}
                        Charger les tables
                      </Button>
                      <span className="text-[11px] text-muted-foreground">Source enregistrée</span>
                    </div>

                    {tablesError && (
                      <div className="rounded-md border border-destructive/50 bg-destructive/10 p-2 text-[11px] text-destructive">
                        {tablesError}
                      </div>
                    )}

                    {availableTables.length > 0 && (
                      <div className="space-y-2 rounded-lg border border-border/60 bg-muted/40 p-3">
                        <p className="text-[11px] font-semibold text-foreground">Sélectionner une table</p>
                        <div className="grid gap-2 max-h-48 overflow-y-auto">
                          {availableTables.map((table) => (
                            <button
                              key={table}
                              onClick={() => onUpdate(
                                {
                                  sourceKind,
                                  sourceId: selectedDataSource.id,
                                  sourceName: selectedDataSource.name,
                                  tableName: table,
                                },
                                `Source: ${selectedDataSource.name}.${table}`
                              )}
                              className={cn(
                                "w-full text-left rounded-md border px-3 py-2 text-sm transition-colors",
                                step.config?.tableName === table
                                  ? "border-primary bg-[hsl(var(--primary)/0.08)] text-foreground"
                                  : "border-border bg-card text-muted-foreground hover:border-primary hover:bg-[hsl(var(--primary)/0.03)]"
                              )}
                            >
                              <div className="flex items-center justify-between gap-3">
                                <span className="truncate">{table}</span>
                                {step.config?.tableName === table && <CheckCircle2 className="w-4 h-4 text-[hsl(var(--success))]" />}
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <Textarea
                      defaultValue={step.config?.query || "SELECT * FROM ma_table LIMIT 1000"}
                      onBlur={(e) => onUpdate({ query: e.target.value })}
                      placeholder="SELECT * FROM ma_table LIMIT 1000"
                      className="font-mono text-xs min-h-[100px]"
                    />
                    <p className="text-[10px] text-muted-foreground">
                      La requête s'exécute via le backend sur la source sélectionnée pour produire un résultat réel.
                    </p>
                  </div>
                ) : null}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (step.type === "transform" || step.type === "query") {
    return (
      <div className="space-y-4">
        <div className="space-y-2">
          <label className="block text-xs font-medium text-muted-foreground">Nom de l’étape</label>
          <Input
            value={stepLabel}
            onChange={(e) => setStepLabel(e.target.value)}
            onBlur={() => {
              if (stepLabel !== step.label) onUpdate({}, stepLabel || step.label);
            }}
            placeholder="Ex: Filtrer les clients actifs"
            className="text-sm"
          />
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-foreground">Éditeur SQL</p>
            <span className="text-[11px] text-muted-foreground">{step.type === "transform" ? "Transform" : "Query"}</span>
          </div>
          <Textarea
            value={sql}
            onChange={(e) => setSql(e.target.value)}
            onBlur={(e) =>
              onUpdate(
                { query: e.target.value },
                stepLabel ||
                  (step.type === "transform"
                    ? `Transform: ${e.target.value.slice(0, 40)}...`
                    : `Query: ${e.target.value.slice(0, 40)}...`)
              )
            }
            placeholder="SELECT * FROM table WHERE ..."
            className="font-mono text-xs min-h-[180px]"
          />
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <Button
            size="sm"
            onClick={() =>
              onUpdate(
                { query: sql },
                stepLabel ||
                  (step.type === "transform"
                    ? `Transform: ${sql.slice(0, 40)}...`
                    : `Query: ${sql.slice(0, 40)}...`)
              )
            }
          >
            Enregistrer
          </Button>
          {datasets.length > 0 && (
            <span className="text-[11px] text-muted-foreground">
              Tables: {datasets.map((ds) => getTableName(ds)).join(", ")}
            </span>
          )}
        </div>
      </div>
    );
  }

  if (step.type === "pipeline") {
    const otherPipelines = pipelines;
    return (
      <div ref={ref} className="space-y-3">
        <div className="flex items-center gap-2 text-sm font-medium text-foreground">
          <GitBranch className="w-4 h-4 text-[hsl(var(--info))]" />
          Brancher un pipeline
        </div>
        <p className="text-xs text-muted-foreground">
          Sélectionnez un pipeline à exécuter comme sous-étape de ce pipeline.
        </p>
        {otherPipelines.length === 0 ? (
          <p className="text-xs text-muted-foreground/60">Aucun autre pipeline disponible.</p>
        ) : (
          <div className="space-y-1">
            {otherPipelines.map((p) => (
              <button
                key={p.id}
                onClick={() => {
                  setSelectedPipelineId(p.id);
                  onUpdate({ pipelineId: p.id, pipelineName: p.name }, `Pipeline: ${p.name}`);
                }}
                className={cn(
                  "w-full flex items-center gap-2 px-3 py-2.5 rounded-md text-sm transition-colors text-left border",
                  selectedPipelineId === p.id
                    ? "border-primary bg-[hsl(var(--primary)/0.05)] text-foreground"
                    : "border-border bg-card text-muted-foreground hover:bg-accent/50"
                )}
              >
                <GitBranch className="w-3.5 h-3.5 shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="font-medium truncate">{p.name}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {p.steps.length} étapes · {p.status}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (step.type === "python") {
    const code = step.config?.code ?? "# df_input est un DataFrame pandas issu du nœud parent\n# Renvoyez une liste de dicts via la dernière expression\nresult = df_input.head(10).to_dict(orient='records') if df_input is not None else []\nresult";
    return (
      <div ref={ref} className="space-y-3">
        <div className="flex items-center gap-2 text-sm font-medium text-foreground">
          <FileCode2 className="w-4 h-4 text-[hsl(var(--warning))]" />
          Script Python (backend)
        </div>
        {step.config?.jobStatus && (
          <p className="text-[11px] text-muted-foreground">
            Statut du job : <span className="font-semibold text-foreground">{step.config.jobStatus}</span>
            {step.config.jobId && <span> · ID = {step.config.jobId}</span>}
          </p>
        )}
        <p className="text-[11px] text-muted-foreground">
          Variables exposées : <code>input_rows</code> (rows fusionnées selon le mode ci-dessous), <code>df_input</code> (DataFrame),
          <code>inputs</code> (dict par parent : label → rows), <code>df_inputs</code> (dict par parent → DataFrame).
        </p>
        {MergeConfigBlock}
        <Textarea
          defaultValue={code}
          onBlur={(e) => onUpdate({ code: e.target.value }, `Python: ${e.target.value.split("\n")[0].slice(0, 30)}…`)}
          className="font-mono text-xs min-h-[180px]"
          spellCheck={false}
        />
        {step.config?.stdout && (
          <pre className="text-[10px] bg-muted/50 border border-border rounded p-2 max-h-32 overflow-auto whitespace-pre-wrap">{step.config.stdout}</pre>
        )}
      </div>
    );
  }

  if (step.type === "spark") {
    const sql = step.config?.sql ?? "SELECT col1, COUNT(*) AS n FROM ? GROUP BY col1";
    const partitions = step.config?.partitions ?? 4;
    return (
      <div ref={ref} className="space-y-3">
        <div className="flex items-center gap-2 text-sm font-medium text-foreground">
          <Zap className="w-4 h-4 text-primary" />
          Spark — exécution distribuée
        </div>
        {step.config?.jobStatus && (
          <p className="text-[11px] text-muted-foreground">
            Statut du job : <span className="font-semibold text-foreground">{step.config.jobStatus}</span>
            {step.config.jobId && <span> · ID = {step.config.jobId}</span>}
          </p>
        )}
        <p className="text-[11px] text-muted-foreground">
          Partitionne les données en entrée et exécute la requête en parallèle sur chaque partition (table source = <code>?</code>),
          puis fusionne les résultats. Pour une exécution Spark réelle (cluster), branchez un endpoint Livy / Databricks via une fonction backend.
        </p>
        {MergeConfigBlock}
        <div className="flex items-center gap-2">
          <label className="text-[11px] text-muted-foreground">Partitions :</label>
          <Input
            type="number"
            min={1}
            max={16}
            defaultValue={partitions}
            onBlur={(e) => onUpdate({ partitions: Number(e.target.value) || 4 }, `Spark × ${e.target.value}`)}
            className="w-20 h-7 text-xs"
          />
        </div>
        <Textarea
          defaultValue={sql}
          onBlur={(e) => onUpdate({ sql: e.target.value, partitions }, `Spark: ${e.target.value.slice(0, 30)}…`)}
          className="font-mono text-xs min-h-[120px]"
          spellCheck={false}
        />
      </div>
    );
  }

  if (step.type === "export") {
    return (
      <div ref={ref} className="space-y-3">
        <div className="flex items-center gap-2 text-sm font-medium text-foreground">
          <Download className="w-4 h-4 text-[hsl(var(--success))]" />
          Configuration de l'export
        </div>
        <p className="text-xs text-muted-foreground">
          L'export créera automatiquement un dossier dans le Catalogue et téléchargera le fichier.
        </p>
        <div className="space-y-3">
          <div className="flex gap-2">
            {(["csv", "json"] as const).map((fmt) => (
              <button
                key={fmt}
                onClick={() => {
                  setExportFormat(fmt);
                  onUpdate({ format: fmt }, `Export: ${fmt.toUpperCase()}`);
                }}
                className={cn(
                  "px-4 py-2 rounded-md text-sm font-medium border transition-colors",
                  exportFormat === fmt
                    ? "border-primary bg-[hsl(var(--primary)/0.05)] text-foreground"
                    : "border-border bg-card text-muted-foreground hover:bg-accent/50"
                )}
              >
                {fmt.toUpperCase()}
              </button>
            ))}
          </div>
          <div className="space-y-1">
            <label className="text-[11px] text-muted-foreground">Nom de fichier</label>
            <Input
              defaultValue={step.config?.name || step.config?.notebookName || ""}
              placeholder={step.config?.notebookName ? undefined : "nom_export"}
              onBlur={(e) => onUpdate({ name: e.target.value }, `Export: ${e.target.value || "export"}`)}
              className="text-sm"
            />
          </div>
        </div>
      </div>
    );
  }

  return null;
});

StepConfigurator.displayName = "StepConfigurator";

export default StepConfigurator;
