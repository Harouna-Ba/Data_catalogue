import { createContext, useContext, ReactNode, useState, useCallback, useMemo, useEffect } from "react";
import { useDataStore, DataSet } from "@/hooks/useDataStore";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { toast } from "@/hooks/use-toast";
import { secureFetch } from "@/lib/api";
import alasql from "alasql";
import { registerDatasets as duckRegister, runDuckSql } from "@/lib/duckdbEngine";
import { useRemoteAnalyses, type RemoteAnalysis, type RemoteSnapshot } from "@/hooks/useSupabaseAnalyses";
import { executeNotebookJob, pollNotebookJobStatus, fetchNotebookJobResult } from "@/integrations/executor";

interface SavedQuery {
  id: string;
  name: string;
  sql: string;
  folderId?: string;
  datasetId?: string;
  createdAt: Date;
}

interface SavedNotebook {
  id: string;
  name: string;
  cells: NotebookCellData[];
  folderId?: string;
  createdAt: Date;
  updatedAt: Date;
}

interface NotebookCellData {
  id: string;
  language: "sql" | "python" | "markdown";
  code: string;
}

interface CatalogFolder {
  id: string;
  name: string;
  parentId?: string;
  disabled?: boolean;
}

interface Pipeline {
  id: string;
  name: string;
  steps: PipelineStep[];
  status: "idle" | "running" | "success" | "failed";
  lastRun?: Date;
}

interface PipelineStep {
  id: string;
  type: "source" | "transform" | "query" | "export" | "pipeline" | "python" | "spark";
  label: string;
  config: Record<string, any>;
  status: "pending" | "running" | "success" | "failed";
  position: { x: number; y: number };
  connections: string[];
}

interface JobLogEntry {
  ts: Date;
  level: "info" | "warn" | "error";
  message: string;
}

interface JobRunRecord {
  id: string;
  startedAt: Date;
  finishedAt?: Date;
  status: "running" | "success" | "failed";
  pipelineResults: { pipelineId: string; status: "success" | "failed"; error?: string }[];
  logs?: JobLogEntry[];
  attempt?: number;
}

interface JobSchedule {
  enabled: boolean;
  preset: "every5m" | "every15m" | "hourly" | "daily" | "weekly" | "custom";
  cronExpression?: string;
  intervalMs?: number; // for custom
  nextRun?: Date;
  maxRetries?: number;
  backoffMs?: number;
  alertEmail?: string;
}

interface Job {
  id: string;
  name: string;
  pipelineIds: string[];
  status: "idle" | "running" | "success" | "failed";
  lastRun?: Date;
  createdAt: Date;
  schedule?: JobSchedule;
  history: JobRunRecord[];
}

interface ExportedFile {
  id: string;
  name: string;
  folderId: string;
  format: "csv" | "json";
  data: any[];
  columns: string[];
  datasetId?: string;
  sourceSql?: string;
  createdAt: Date;
}

export interface QueryHistoryEntry {
  id: string;
  sql: string;
  status: "success" | "error";
  rows: number;
  error?: string | null;
  durationMs: number;
  ranAt: Date;
}

export interface AnalysisVersion {
  id: string;
  itemType: "notebook" | "query";
  itemId: string;
  message: string;
  createdAt: Date;
  // Snapshot of the analysis (notebook cells or sql)
  snapshot: { cells?: NotebookCellData[]; sql?: string; name: string };
}

import { type ColumnTypeOverrides } from "./dbTypes";

interface AppContextType {
  datasets: DataSet[];
  addDataset: (file: File) => Promise<DataSet>;
  removeDataset: (id: string) => void;
  renameDataset: (id: string, newName: string) => void;
  duplicateDataset: (id: string) => DataSet | null;
  downloadDataset: (id: string, format: "csv" | "json") => void;
  exportDatasetToFolder: (id: string, format: "csv" | "json", data?: any[], columns?: string[]) => void;
  assignDatasetToFolder: (datasetId: string, folderId: string) => void;
  datasetFolders: Record<string, string>;
  queries: SavedQuery[];
  addQuery: (q: Omit<SavedQuery, "id" | "createdAt">) => void;
  updateQuery: (id: string, updates: Partial<Omit<SavedQuery, "id" | "createdAt">>) => void;
  removeQuery: (id: string) => void;
  notebooks: SavedNotebook[];
  addNotebook: (notebook: Omit<SavedNotebook, "id" | "createdAt" | "updatedAt">) => SavedNotebook;
  updateNotebook: (id: string, updates: Partial<Omit<SavedNotebook, "id" | "createdAt">>) => void;
  removeNotebook: (id: string) => void;
  folders: CatalogFolder[];
  addFolder: (name: string, parentId?: string) => string;
  removeFolder: (id: string) => void;
  renameFolder: (id: string, name: string) => void;
  toggleProjectDisabled: (id: string, disabled: boolean) => void;
  moveToFolder: (itemType: "query" | "notebook" | "dataset" | "exportedFile", itemId: string, folderId: string) => void;
  exportedFiles: ExportedFile[];
  addExportedFile: (name: string, folderId: string, format: "csv" | "json", data: any[], columns: string[], options?: { datasetId?: string; sourceSql?: string }) => void;
  removeExportedFile: (id: string) => void;
  remoteAnalyses: RemoteAnalysis[];
  remoteSnapshots: RemoteSnapshot[];
  pipelines: Pipeline[];
  addPipeline: (name: string) => Pipeline;
  updatePipeline: (id: string, updates: Partial<Pipeline>) => void;
  removePipeline: (id: string) => void;
  jobs: Job[];
  addJob: (name: string, pipelineIds: string[]) => Job;
  updateJob: (id: string, updates: Partial<Job>) => void;
  removeJob: (id: string) => void;
  executePipeline: (pipelineId: string) => Promise<{ status: "success" | "failed"; error?: string | null }>;
  registerDatasets: () => void;
  runSql: (sql: string) => { result: any[]; columns: string[]; error: string | null };
  queryHistory: QueryHistoryEntry[];
  addQueryHistory: (entry: Omit<QueryHistoryEntry, "id" | "ranAt">) => void;
  clearQueryHistory: () => void;
  columnTypeOverrides: ColumnTypeOverrides;
  setColumnTypeOverride: (datasetId: string, column: string, type: string | null) => void;

  // ===== Project isolation =====
  activeProjectId: string | null;
  setActiveProjectId: (id: string | null) => void;
  projects: CatalogFolder[];
  projectFolderIds: Set<string>; // all folder ids belonging to active project subtree
  importToActiveProject: (file: File, targetFolderId?: string) => Promise<{ dataset: DataSet; folderId: string; duplicate: boolean }>;
  importDatabaseToActiveProject: (sourceType: string, config: Record<string, any>, alias?: string) => Promise<{ imported: number; folders: string[]; tables: number }>;

  // ===== Active dataset per project =====
  activeDatasetId: string | null;
  setActiveDataset: (datasetId: string | null) => void;

  // ===== Active notebook (SQL Editor session) =====
  activeNotebookId: string | null;
  setActiveNotebook: (notebookId: string | null) => void;
  activeQueryId: string | null;
  setActiveQueryId: (queryId: string | null) => void;

  // ===== Engine =====
  sqlEngine: "duckdb" | "alasql";
  setSqlEngine: (e: "duckdb" | "alasql") => void;
  runSqlAsync: (sql: string) => Promise<{ result: any[]; columns: string[]; error: string | null }>;

  // ===== Versioning =====
  analysisVersions: AnalysisVersion[];
  commitVersion: (itemType: "notebook" | "query", itemId: string, message: string) => AnalysisVersion | null;
  restoreVersion: (versionId: string) => boolean;
  removeVersion: (versionId: string) => void;
  versionsForItem: (itemType: "notebook" | "query", itemId: string) => AnalysisVersion[];
}

const AppContext = createContext<AppContextType | null>(null);

// ---------- helpers ----------
function normalizeName(raw: string): string {
  // remove diacritics, replace spaces with _, lowercase, strip weird chars (keep extension)
  const base = raw.replace(/\.[^.]+$/, "");
  const ext = raw.match(/\.[^.]+$/)?.[0] ?? "";
  const clean = base
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "")
    .toLowerCase();
  return `${clean || "dataset"}${ext.toLowerCase()}`;
}

function isoDate(d: Date) {
  return d.toISOString().slice(0, 10);
}

function fileTypeBucket(name: string): string {
  const ext = name.split(".").pop()?.toLowerCase() ?? "other";
  if (ext === "csv") return "csv";
  if (ext === "xlsx" || ext === "xls") return "excel";
  if (ext === "json") return "json";
  return ext || "other";
}

function normalizeExportedData(data: any[], columns: string[]) {
  const rows = Array.isArray(data) ? data : [];
  if (rows.length === 0) {
    return { data: [], columns: Array.isArray(columns) ? columns : [] };
  }

  const firstRow = rows[0];
  const hasColumns = Array.isArray(columns) && columns.length > 0;

  if (Array.isArray(firstRow)) {
    const normalizedColumns = hasColumns
      ? columns
      : firstRow.map((_, index) => `col_${index}`);
    return {
      data: rows.map((row) => Object.fromEntries(normalizedColumns.map((col, index) => [col, row[index]]))),
      columns: normalizedColumns,
    };
  }

  if (firstRow === null || typeof firstRow !== "object") {
    const normalizedColumns = hasColumns && columns.length > 0 ? columns : ["value"];
    return {
      data: rows.map((value) => ({ [normalizedColumns[0]]: value })),
      columns: normalizedColumns,
    };
  }

  const normalizedColumns = hasColumns
    ? columns
    : Array.from(rows.reduce((set, row) => {
        if (row && typeof row === "object") {
          Object.keys(row).forEach((key) => set.add(key));
        }
        return set;
      }, new Set<string>()));

  return {
    data: rows.map((row) => (row && typeof row === "object" ? { ...row } : {})),
    columns: normalizedColumns,
  };
}

export function AppProvider({ children }: { children: ReactNode }) {
  const {
    user, overrides: remoteOverrides, saveSnapshot, upsertOverride, refresh: refreshRemote,
    remoteProjects, remoteDatasets,
    analyses: remoteAnalyses, snapshots: remoteSnapshots,
    upsertProject, deleteProject: deleteRemoteProject,
    upsertProjectDataset, deleteProjectDataset,
  } = useRemoteAnalyses();
  const storageKey = user?.id ?? "anon";
  const { datasets, addDataset, removeDataset, setDatasets } = useDataStore(storageKey);
  const [queries, setQueries] = useLocalStorage<SavedQuery[]>(`app_queries_${storageKey}`, []);
  const [notebooks, setNotebooks] = useLocalStorage<SavedNotebook[]>(`app_notebooks_${storageKey}`, []);
  const [folders, setFolders] = useLocalStorage<CatalogFolder[]>(`app_folders_${storageKey}`, [
    { id: "default", name: "Général" },
    { id: "imports", name: "Imports" },
  ]);
  const [pipelines, setPipelines] = useLocalStorage<Pipeline[]>(`app_pipelines_${storageKey}`, []);
  const [jobs, setJobs] = useLocalStorage<Job[]>(`app_jobs_${storageKey}`, []);
  const [exportedFiles, setExportedFiles] = useLocalStorage<ExportedFile[]>(`app_exported_files_${storageKey}`, []);
  const [datasetFolders, setDatasetFolders] = useLocalStorage<Record<string, string>>(`app_dataset_folders_${storageKey}`, {});
  const [activeProjectId, setActiveProjectId] = useLocalStorage<string | null>(`app_active_project_${storageKey}`, null);
  const [activeNotebookId, setActiveNotebookId] = useLocalStorage<string | null>(`app_active_notebook_${storageKey}`, null);
  const [activeQueryId, setActiveQueryStorage] = useLocalStorage<string | null>(`app_active_query_${storageKey}`, null);
  const [analysisVersions, setAnalysisVersions] = useLocalStorage<AnalysisVersion[]>(`app_analysis_versions_${storageKey}`, []);
  const [projectConfigs, setProjectConfigs] = useLocalStorage<Record<string, { activeDatasetId?: string | null }>>(`app_project_configs_${storageKey}`, {});
  const [deletedRemoteProjects, setDeletedRemoteProjects] = useLocalStorage<string[]>(`app_deleted_projects_${storageKey}`, []);
  const [sqlEngine, setSqlEngine] = useLocalStorage<"duckdb" | "alasql">(`app_sql_engine_${storageKey}`, "duckdb");

  const activeDatasetId = (activeProjectId && projectConfigs[activeProjectId]?.activeDatasetId) || null;
  const setActiveDataset = (datasetId: string | null) => {
    if (!activeProjectId) return;
    setProjectConfigs(prev => ({ ...prev, [activeProjectId]: { ...(prev[activeProjectId] || {}), activeDatasetId: datasetId } }));
  };

  // Wrapper for activeNotebookId to match interface
  const setActiveNotebook = (notebookId: string | null) => {
    setActiveNotebookId(notebookId);
  };

  const setActiveQueryId = (queryId: string | null) => {
    setActiveQueryStorage(queryId);
  };

  // Projects = root folders excluding system ones
  const projects = useMemo(
    () => folders.filter(f => !f.parentId && f.id !== "default" && f.id !== "imports"),
    [folders]
  );

  // All folder ids that belong to the active project subtree
  const projectFolderIds = useMemo(() => {
    const set = new Set<string>();
    if (!activeProjectId) return set;
    set.add(activeProjectId);
    let changed = true;
    while (changed) {
      changed = false;
      folders.forEach(f => {
        if (f.parentId && set.has(f.parentId) && !set.has(f.id)) {
          set.add(f.id);
          changed = true;
        }
      });
    }
    return set;
  }, [folders, activeProjectId]);

  const addQuery = (q: Omit<SavedQuery, "id" | "createdAt">) => {
    let folderId = q.folderId;
    if (!folderId && activeProjectId) {
      folderId = ensureSubFolder(activeProjectId, "queries");
    }
    setQueries((prev) => [
      ...prev,
      { ...q, folderId, id: crypto.randomUUID(), createdAt: new Date() },
    ]);
  };

  const updateQuery = (id: string, updates: Partial<Omit<SavedQuery, "id" | "createdAt">>) => {
    setQueries((prev) => prev.map((q) => (q.id === id ? { ...q, ...updates } : q)));
  };

  const removeQuery = (id: string) => {
    setQueries((prev) => prev.filter((q) => q.id !== id));
  };

  // Find or create a child folder by name under parentId. Returns folder id.
  // NOTE: reads current folders state via setFolders(updater) to avoid stale closures.
  const ensureSubFolder = (parentId: string, name: string): string => {
    let foundId: string | null = null;
    setFolders(prev => {
      const existing = prev.find(f => f.parentId === parentId && f.name.toLowerCase() === name.toLowerCase());
      if (existing) { foundId = existing.id; return prev; }
      const id = crypto.randomUUID();
      foundId = id;
      return [...prev, { id, name, parentId }];
    });
    return foundId!;
  };

  const ensurePath = (rootId: string, segments: string[]): string => {
    let current = rootId;
    for (const seg of segments) current = ensureSubFolder(current, seg);
    return current;
  };

  const addNotebook = (nb: Omit<SavedNotebook, "id" | "createdAt" | "updatedAt">): SavedNotebook => {
    const now = new Date();
    let folderId = nb.folderId;
    if (!folderId) {
      if (activeProjectId) {
        folderId = ensureSubFolder(activeProjectId, "notebooks");
      } else {
        // Legacy fallback
        const candidates = folders.filter(f => f.name.toLowerCase() === "notebooks");
        folderId = candidates[candidates.length - 1]?.id;
      }
    }
    const saved: SavedNotebook = { ...nb, folderId, id: crypto.randomUUID(), createdAt: now, updatedAt: now };
    setNotebooks((prev) => [...prev, saved]);
    return saved;
  };

  const updateNotebook = (id: string, updates: Partial<Omit<SavedNotebook, "id" | "createdAt">>) => {
    setNotebooks((prev) =>
      prev.map((nb) => (nb.id === id ? { ...nb, ...updates, updatedAt: new Date() } : nb))
    );
  };

  const removeNotebook = (id: string) => {
    setNotebooks((prev) => prev.filter((nb) => nb.id !== id));
  };

  const removeExportedFile = (id: string) => {
    setExportedFiles((prev) => prev.filter((ef) => ef.id !== id));
  };

  const addFolder = (name: string, parentId?: string): string => {
    const trimmedName = name.trim();
    const duplicate = folders.find(
      (f) => f.parentId === parentId && f.name.toLowerCase() === trimmedName.toLowerCase()
    );

    if (duplicate) {
      if (!parentId) {
        setActiveProjectId(duplicate.id);
      }
      return duplicate.id;
    }

    const id = crypto.randomUUID();
    // New root projects are disabled by default
    setFolders((prev) => [...prev, { id, name: trimmedName, parentId, disabled: !parentId }]);

    if (!parentId) {
      // Don't auto-activate disabled projects
      upsertProject({ id, name: trimmedName, disabled: true }).catch(() => {});
    }

    return id;
  };

  const removeFolder = async (id: string) => {
    if (id === "default" || id === "imports") return;

    const rootFolder = folders.find((f) => f.id === id);
    const isRootProject = rootFolder ? !rootFolder.parentId : false;

    if (isRootProject) {
      try {
        // Attempt remote deletion first to ensure persistent removal
        await deleteRemoteProject(id);
        // mark as deleted to avoid re-hydration
        setDeletedRemoteProjects(prev => Array.from(new Set([...prev, id])));
      } catch (err) {
        toast({ title: "Erreur", description: "La suppression distante a échoué. Opération annulée.", variant: "destructive" });
        return;
      }
    }

    // Collect subtree ids to remove
    const folderIdsToRemove = (() => {
      const ids = new Set<string>([id]);
      let changed = true;
      while (changed) {
        changed = false;
        folders.forEach((f) => {
          if (f.parentId && ids.has(f.parentId) && !ids.has(f.id)) {
            ids.add(f.id);
            changed = true;
          }
        });
      }
      return ids;
    })();

    setFolders((prev) => prev.filter((f) => !folderIdsToRemove.has(f.id)));
    setDatasets((prev) => prev.filter((d) => !folderIdsToRemove.has(datasetFolders[d.id])));
    setQueries((prev) => prev.filter((q) => !q.folderId || !folderIdsToRemove.has(q.folderId)));
    setNotebooks((prev) => prev.filter((nb) => !nb.folderId || !folderIdsToRemove.has(nb.folderId)));
    setExportedFiles((prev) => prev.filter((ef) => !ef.folderId || !folderIdsToRemove.has(ef.folderId)));
    setDatasetFolders((prev) => {
      const next: Record<string, string> = {};
      Object.entries(prev).forEach(([dsId, fid]) => {
        if (!folderIdsToRemove.has(fid)) next[dsId] = fid;
      });
      return next;
    });

    if (isRootProject) {
      setProjectConfigs((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
    }
    if (activeProjectId && folderIdsToRemove.has(activeProjectId)) {
      setActiveProjectId(null);
    }

    // Delete remote datasets that belonged to the removed folders
    const removedDatasetIds = datasets
      .filter((d) => folderIdsToRemove.has(datasetFolders[d.id]))
      .map((d) => d.id);
    removedDatasetIds.forEach((datasetId) => deleteProjectDataset(datasetId).catch(() => {}));
  };

  const renameFolder = (id: string, name: string) => {
    setFolders((prev) => prev.map((f) => (f.id === id ? { ...f, name } : f)));
  };

  const toggleProjectDisabled = (id: string, disabled: boolean) => {
    setFolders((prev) => prev.map((f) => (f.id === id ? { ...f, disabled } : f)));
    // Update remote project
    const folder = folders.find(f => f.id === id);
    if (folder && !folder.parentId) {
      upsertProject({ id, name: folder.name, disabled }).catch(() => {});
    }
  };

  const assignDatasetToFolder = (datasetId: string, folderId: string) => {
    setDatasetFolders((prev) => ({ ...prev, [datasetId]: folderId }));
  };

  const moveToFolder = (itemType: string, itemId: string, folderId: string) => {
    if (itemType === "query") {
      setQueries((prev) => prev.map((q) => (q.id === itemId ? { ...q, folderId } : q)));
    } else if (itemType === "notebook") {
      setNotebooks((prev) => prev.map((nb) => (nb.id === itemId ? { ...nb, folderId } : nb)));
    } else if (itemType === "dataset") {
      assignDatasetToFolder(itemId, folderId);
    } else if (itemType === "exportedFile") {
      setExportedFiles((prev) => prev.map((ef) => (ef.id === itemId ? { ...ef, folderId } : ef)));
    }
  };

  const renameDataset = (id: string, newName: string) => {
    const clean = newName.trim();
    if (!clean) return;
    setDatasets((prev) => prev.map((d) => (d.id === id ? { ...d, name: clean } : d)));
  };

  const duplicateDataset = (id: string): DataSet | null => {
    const src = datasets.find((d) => d.id === id);
    if (!src) return null;
    const base = src.name.replace(/\.[^.]+$/, "");
    const ext = src.name.match(/\.[^.]+$/)?.[0] ?? "";
    const copy: DataSet = {
      ...src,
      id: crypto.randomUUID(),
      name: `${base}_copy${ext}`,
      rows: src.rows.map((r) => [...r]),
      headers: [...src.headers],
      types: [...src.types],
      uploadedAt: new Date(),
    };
    setDatasets((prev) => [...prev, copy]);
    const folderId = datasetFolders[id];
    if (folderId) setDatasetFolders((prev) => ({ ...prev, [copy.id]: folderId }));
    return copy;
  };

  const datasetToText = (ds: DataSet, format: "csv" | "json"): string => {
    return exportedDataToText(ds.rows.map((r) => Object.fromEntries(ds.headers.map((h, i) => [h, r[i]]))), ds.headers, format);
  };

  const exportedDataToText = (data: any[], columns: string[], format: "csv" | "json"): string => {
    if (format === "json") return JSON.stringify(data, null, 2);
    const esc = (v: any) => {
      const s = v == null ? "" : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const rows = data.map((d) => columns.map((c) => esc(d[c])));
    return [columns.join(","), ...rows.map((r) => r.join(","))].join("\n");
  };

  const downloadDataset = (id: string, format: "csv" | "json") => {
    const ds = datasets.find((d) => d.id === id);
    if (!ds) return;
    const blob = new Blob([datasetToText(ds, format)], {
      type: format === "json" ? "application/json" : "text/csv",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const base = ds.name.replace(/\.[^.]+$/, "");
    a.download = `${base}.${format}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const exportDatasetToFolder = (id: string, format: "csv" | "json", data?: any[], columns?: string[], sourceSql?: string) => {
    const ds = datasets.find((d) => d.id === id);
    if (!ds) return;

    const useData = data && columns && Array.isArray(data) && columns.length > 0
      ? data
      : ds.rows.map((r) => Object.fromEntries(ds.headers.map((h, i) => [h, r[i]])));
    const useColumns = columns && columns.length > 0 ? columns : ds.headers;

    const folderId = activeProjectId
      ? ensureSubFolder(activeProjectId, "exports")
      : (datasetFolders[id] || "imports");
    const base = ds.name.replace(/\.[^.]+$/, "");
    const stamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-");
    addExportedFile(`${base}_${stamp}.${format}`, folderId, format, useData, useColumns, { datasetId: ds.id, sourceSql });

    // Persistance snapshot via backend (silencieuse si non connecté)
    try {
      const rowsForBackend = useData.map((obj) => useColumns.map((c) => obj[c]));
      saveSnapshot({ dataset_id: ds.id, label: `${base}_${stamp}`, headers: useColumns, rows: rowsForBackend, project_id: activeProjectId }).catch(() => {});
    } catch (e) {
      // ignore
    }
  };


  const addExportedFile = (name: string, folderId: string, format: "csv" | "json", data: any[], columns: string[], options?: { datasetId?: string; sourceSql?: string }) => {
    const normalized = normalizeExportedData(data, columns);
    let target = folderId;
    if (activeProjectId && !projectFolderIds.has(target)) {
      target = ensureSubFolder(activeProjectId, "exports");
    }
    setExportedFiles((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        name,
        folderId: target,
        format,
        data: normalized.data,
        columns: normalized.columns,
        datasetId: options?.datasetId,
        sourceSql: options?.sourceSql,
        createdAt: new Date(),
      },
    ]);
    // Also create a dataset representation so the exported snapshot can be used
    // directly in dashboards (registered as a normal dataset).
    try {
      const dsRows = normalized.data.map((obj) => normalized.columns.map((c) => obj[c]));
      const types = normalized.columns.map((c, i) => {
        const sample = dsRows.find((r) => r[i] != null && r[i] !== "")?.[i];
        return typeof sample === "number" ? "number" : (!isNaN(Number(sample)) ? "number" : "string");
      });
      const ds = {
        id: crypto.randomUUID(),
        name,
        headers: normalized.columns,
        rows: dsRows,
        types,
        uploadedAt: new Date(),
      } as unknown as import("@/hooks/useDataStore").DataSet;
      setDatasets((prev) => [...prev, ds]);
    } catch (e) {
      // ignore if dataset creation fails
    }
  };

  const addPipeline = (name: string): Pipeline => {
    const p: Pipeline = { id: crypto.randomUUID(), name, steps: [], status: "idle" };
    setPipelines((prev) => [...prev, p]);
    return p;
  };

  const updatePipeline = (id: string, updates: Partial<Pipeline>) => {
    setPipelines((prev) => prev.map((p) => (p.id === id ? { ...p, ...updates } : p)));
  };

  const removePipeline = (id: string) => {
    setPipelines((prev) => prev.filter((p) => p.id !== id));
  };

  const addJob = (name: string, pipelineIds: string[]): Job => {
    const j: Job = { id: crypto.randomUUID(), name, pipelineIds, status: "idle", createdAt: new Date(), history: [] };
    setJobs((prev) => [...prev, j]);
    return j;
  };

  const updateJob = (id: string, updates: Partial<Job>) => {
    setJobs((prev) => prev.map((j) => (j.id === id ? { ...j, ...updates } : j)));
  };

  const removeJob = (id: string) => {
    setJobs((prev) => prev.filter((j) => j.id !== id));
  };

  const registerDatasets = useCallback(() => {
    datasets.forEach((ds) => {
      const tableName = ds.name
        .replace(/\.(csv|xlsx|xls|json|txt|pdf)$/i, "")
        .replace(/[^a-zA-Z0-9_.]/g, "_");
      const rows = ds.rows.map((r) => {
        const obj: Record<string, any> = {};
        ds.headers.forEach((h, i) => { obj[h] = r[i]; });
        return obj;
      });
      try {
        alasql(`DROP TABLE IF EXISTS [${tableName}]`);
        alasql(`CREATE TABLE [${tableName}]`);
        alasql(`INSERT INTO [${tableName}] SELECT * FROM ?`, [rows]);
      } catch (e) { /* silent */ }
    });
  }, [datasets]);

  const runSql = useCallback((sql: string) => {
    registerDatasets();
    try {
      const raw = alasql(sql);
      const result = Array.isArray(raw) ? raw : [];
      const columns = result.length > 0 ? Object.keys(result[0]) : [];
      return { result, columns, error: null };
    } catch (e: any) {
      return { result: [], columns: [], error: e.message };
    }
  }, [registerDatasets]);

  const runSqlAsync = useCallback(async (sql: string) => {
    if (sqlEngine === "duckdb") {
      try {
        await duckRegister(
          datasets.map(d => ({ id: d.id, name: d.name, headers: d.headers, rows: d.rows })),
          columnTypeOverrides
        );
        return await runDuckSql(sql);
      } catch (e: any) {
        return runSql(sql);
      }
    }
    return runSql(sql);
  }, [sqlEngine, datasets, runSql]);

  function getParentSteps(step: PipelineStep, steps: PipelineStep[]) {
    return steps.filter((parent) => parent.connections.includes(step.id));
  }

  function topoSortSteps(steps: PipelineStep[]) {
    const inDegree = new Map<string, number>();
    const adj = new Map<string, string[]>();
    steps.forEach((step) => {
      inDegree.set(step.id, 0);
      adj.set(step.id, []);
    });
    steps.forEach((step) => {
      step.connections.forEach((targetId) => {
        adj.get(step.id)?.push(targetId);
        inDegree.set(targetId, (inDegree.get(targetId) || 0) + 1);
      });
    });
    const queue = steps.filter((step) => (inDegree.get(step.id) || 0) === 0).map((step) => step.id);
    const sorted: PipelineStep[] = [];
    while (queue.length > 0) {
      const id = queue.shift()!;
      const step = steps.find((s) => s.id === id);
      if (!step) continue;
      sorted.push(step);
      for (const neighbor of adj.get(id) || []) {
        inDegree.set(neighbor, (inDegree.get(neighbor) || 1) - 1);
        if (inDegree.get(neighbor) === 0) queue.push(neighbor);
      }
    }
    return sorted.length === steps.length ? sorted : steps;
  }

  function deriveExportFileName(step: PipelineStep, steps: PipelineStep[]) {
    const fmt = step.config?.format || "csv";
    const candidate =
      step.config?.name ||
      step.config?.datasetName ||
      step.config?.notebookName ||
      steps.find((s) => s.connections.includes(step.id) && (s.config?.datasetName || s.config?.notebookName))?.config?.datasetName ||
      steps.find((s) => s.connections.includes(step.id) && s.config?.notebookName)?.config?.notebookName ||
      step.label ||
      "export";
    const base = String(candidate).replace(/\.[^.]+$/, "");
    return `${base}.${fmt}`;
  }

  const executePipeline = useCallback(
    async (pipelineId: string): Promise<{ status: "success" | "failed"; error?: string | null }> => {
      const pipeline = pipelines.find((p) => p.id === pipelineId);
      if (!pipeline) {
        return { status: "failed", error: "Pipeline introuvable" };
      }

      updatePipeline(pipelineId, { status: "running" });
      const sortedSteps = topoSortSteps(pipeline.steps);
      const stepResults = new Map<string, any[]>();

      for (const step of sortedSteps) {
        updatePipeline(pipelineId, {
          steps: pipeline.steps.map((s) =>
            s.id === step.id
              ? { ...s, status: "running", config: { ...s.config, jobStatus: "pending", jobId: undefined, error: undefined } }
              : s
          ),
        });

        const parents = getParentSteps(step, pipeline.steps);
        const parentData = parents.flatMap((parent) => stepResults.get(parent.id) || []);

        try {
          let lastResult: any[] | null = null;

          if (step.type === "source") {
            const kind = step.config?.sourceKind || "dataset";
            if (kind === "dataset") {
              const ds = datasets.find((d) => d.id === step.config?.datasetId);
              if (!ds) throw new Error("Dataset introuvable");
              lastResult = ds.rows.map((r) => Object.fromEntries(ds.headers.map((h, i) => [h, r[i]])));
            } else if (kind === "notebook") {
              const nb = notebooks.find((n) => n.id === step.config?.notebookId);
              if (!nb) throw new Error("Notebook introuvable");
              const sqlCell = nb.cells.find((c) => c.language === "sql");
              if (sqlCell && sqlCell.code.trim()) {
                const resp = await runSqlAsync(sqlCell.code);
                if (resp.error) throw new Error(resp.error);
                lastResult = resp.result;
              } else {
                const pythonCells = nb.cells.filter((c) => c.language === "python" && c.code?.trim());
                if (pythonCells.length === 0) {
                  throw new Error("Notebook ne contient pas de cellule SQL ou Python exécutable");
                }
                const notebookPayload = {
                  id: crypto.randomUUID(),
                  name: nb.name,
                  cells: pythonCells.map((cell) => ({ language: "python", code: cell.code })),
                };
                const jobId = await executeNotebookJob(notebookPayload, "csv");
                updatePipeline(pipelineId, {
                  steps: pipeline.steps.map((s) =>
                    s.id === step.id ? { ...s, config: { ...s.config, jobStatus: "running", jobId } } : s
                  ),
                });
                const status = await pollNotebookJobStatus(jobId);
                updatePipeline(pipelineId, {
                  steps: pipeline.steps.map((s) =>
                    s.id === step.id ? { ...s, config: { ...s.config, jobStatus: status.status, jobId } } : s
                  ),
                });
                if (status.status !== "success") throw new Error(status.error || "L'exécution backend du notebook a échoué");
                const resultData = await fetchNotebookJobResult(jobId);
                if (!resultData || !Array.isArray(resultData.result)) throw new Error("Résultat invalide du backend");
                lastResult = resultData.result;
              }
            } else if (kind === "mysql" || kind === "postgres") {
              const q = step.config?.query || step.config?.sql || "SELECT 1";
              const resp = await runSqlAsync(q);
              if (resp.error) throw new Error(resp.error);
              lastResult = resp.result;
            } else {
              throw new Error(`Source non supportée: ${kind}`);
            }
          } else if (step.type === "transform" || step.type === "query") {
            const sql = step.config?.query || step.config?.sql || "";
            if (!sql) throw new Error("SQL requis pour cette étape");
            if (parentData.length > 0 && /\?/.test(sql)) {
              const res = alasql(sql, [parentData]);
              lastResult = Array.isArray(res) ? res : [];
            } else {
              const resp = await runSqlAsync(sql);
              if (resp.error) throw new Error(resp.error);
              lastResult = resp.result;
            }
          } else if (step.type === "python" || step.type === "spark") {
            if (parentData.length === 0) throw new Error("Aucune donnée en entrée pour exécution Python/Spark");
            const inputRows = parentData;
            let notebookPayload;
            if (step.type === "python") {
              const code = step.config?.code || "result = df_input.to_dict(orient='records')";
              notebookPayload = {
                id: crypto.randomUUID(),
                name: "python-job",
                cells: [
                  {
                    language: "python",
                    code: `import pandas as pd\ninput_rows = ${JSON.stringify(inputRows)}\ndf_input = pd.DataFrame(input_rows)\n${code}`,
                  },
                ],
              };
            } else {
              const sql = step.config?.sql || "SELECT * FROM input_table";
              notebookPayload = {
                id: crypto.randomUUID(),
                name: "spark-job",
                cells: [
                  {
                    language: "python",
                    code: `import pandas as pd\nimport duckdb\ninput_rows = ${JSON.stringify(inputRows)}\ndf_input = pd.DataFrame(input_rows)\nduckdb.register('input_table', df_input)\nresult = duckdb.sql(${JSON.stringify(sql)}).to_df()`,
                  },
                ],
              };
            }
            const jobId = await executeNotebookJob(notebookPayload, "csv");
            updatePipeline(pipelineId, {
              steps: pipeline.steps.map((s) =>
                s.id === step.id ? { ...s, config: { ...s.config, jobStatus: "running", jobId } } : s
              ),
            });
            const status = await pollNotebookJobStatus(jobId);
            updatePipeline(pipelineId, {
              steps: pipeline.steps.map((s) =>
                s.id === step.id ? { ...s, config: { ...s.config, jobStatus: status.status, jobId } } : s
              ),
            });
            if (status.status !== "success") throw new Error(status.error || "L'exécution backend a échoué");
            const resultData = await fetchNotebookJobResult(jobId);
            if (!resultData || !Array.isArray(resultData.result)) throw new Error("Résultat invalide du backend");
            lastResult = resultData.result;
          } else if (step.type === "export") {
            if (parentData.length === 0) throw new Error("Aucun résultat à exporter");
            const fmt: "csv" | "json" = step.config?.format || "csv";
            const name = deriveExportFileName(step, pipeline.steps);
            const columns = parentData.length > 0 ? Object.keys(parentData[0]) : [];
            addExportedFile(name, "default", fmt, parentData, columns);
            lastResult = parentData;
          }

          stepResults.set(step.id, lastResult || []);
          updatePipeline(pipelineId, {
            steps: pipeline.steps.map((s) =>
              s.id === step.id
                ? {
                    ...s,
                    status: "success",
                    config: {
                      ...s.config,
                      lastResult,
                      resultCount: Array.isArray(lastResult) ? lastResult.length : undefined,
                      error: undefined,
                    },
                  }
                : s
            ),
          });
        } catch (err: any) {
          updatePipeline(pipelineId, {
            steps: pipeline.steps.map((s) =>
              s.id === step.id
                ? {
                    ...s,
                    status: "failed",
                    config: { ...s.config, error: err?.message || String(err), jobStatus: "failed" },
                  }
                : s
            ),
            status: "failed",
          });
          toast({ title: "Erreur pipeline", description: err?.message || String(err), variant: "destructive" });
          return { status: "failed", error: err?.message || String(err) };
        }
      }

      updatePipeline(pipelineId, { status: "success", lastRun: new Date() });
      toast({ title: "Pipeline terminé", description: `${pipeline.name} a fini avec succès.`, variant: "success" });
      return { status: "success" };
    },
    [pipelines, datasets, notebooks, runSqlAsync, updatePipeline, addExportedFile]
  );

  const [queryHistory, setQueryHistory] = useLocalStorage<QueryHistoryEntry[]>("app_query_history", []);
  const addQueryHistory = (entry: Omit<QueryHistoryEntry, "id" | "ranAt">) => {
    setQueryHistory((prev) => [
      { ...entry, id: crypto.randomUUID(), ranAt: new Date() },
      ...prev,
    ].slice(0, 100));
  };
  const clearQueryHistory = () => setQueryHistory([]);

  const [columnTypeOverrides, setColumnTypeOverrides] = useLocalStorage<ColumnTypeOverrides>("app_column_type_overrides", {});

  // Mirror remote → local when user signs in (backend persistence des types modifiés)
  useEffect(() => {
    if (!user || remoteOverrides.length === 0) return;
    setColumnTypeOverrides(prev => {
      const next = { ...prev };
      remoteOverrides.forEach(o => {
        next[o.dataset_id] = { ...(next[o.dataset_id] || {}), [o.column_name]: o.override_type };
      });
      return next;
    });
  }, [user, remoteOverrides]);

  const setColumnTypeOverride = (datasetId: string, column: string, type: string | null) => {
    setColumnTypeOverrides((prev) => {
      const dsMap = { ...(prev[datasetId] || {}) };
      if (type == null) delete dsMap[column];
      else dsMap[column] = type;
      return { ...prev, [datasetId]: dsMap };
    });
    // Persistance backend (silencieuse si non connecté)
    upsertOverride(datasetId, column, type).catch(() => {});
  };

  // ===== Smart import =====
  // Tous les fichiers atterrissent désormais dans un dossier UNIQUE `/datasets`
  // du projet actif (plus de classement par format/date).
  const importToActiveProject = useCallback(async (file: File, targetFolderId?: string) => {
    const ds = await addDataset(file);
    const normalized = normalizeName(file.name);
    if (normalized !== ds.name) ds.name = normalized;

    let folderId: string;
    if (targetFolderId && targetFolderId !== "imports" && targetFolderId !== "default") {
      // Respect the folder the user is currently viewing (e.g. a custom sub-folder)
      folderId = targetFolderId;
    } else if (activeProjectId) {
      folderId = ensureSubFolder(activeProjectId, "datasets");
    } else {
      folderId = "imports";
    }

    // Dedup: same normalized name + same row count + same column count already present in project
    const projectDatasetIds = Object.entries(datasetFolders)
      .filter(([_, fid]) => activeProjectId ? projectFolderIds.has(fid) : fid === "imports")
      .map(([dsid]) => dsid);
    const duplicate = datasets.some(d =>
      projectDatasetIds.includes(d.id) &&
      d.id !== ds.id &&
      d.name.toLowerCase() === normalized.toLowerCase() &&
      d.rows.length === ds.rows.length &&
      d.headers.length === ds.headers.length
    );

    assignDatasetToFolder(ds.id, folderId);
    if (activeProjectId) {
      setProjectConfigs(prev => ({ ...prev, [activeProjectId]: { ...(prev[activeProjectId] || {}), activeDatasetId: ds.id } }));
    }
    // Persistance Supabase (silencieuse si non connecté)
    upsertProjectDataset({
      id: ds.id, project_id: activeProjectId, folder_id: folderId,
      name: ds.name, headers: ds.headers, rows: ds.rows, types: ds.types,
    }).catch(() => {});
    return { dataset: ds, folderId, duplicate };
  }, [addDataset, activeProjectId, datasets, datasetFolders, projectFolderIds, upsertProjectDataset]);

  const importDatabaseToActiveProject = useCallback(async (sourceType: string, config: Record<string, any>, alias?: string) => {
    if (!activeProjectId) {
      throw new Error("Aucun projet actif pour l'import de base de données.");
    }

    const response = await secureFetch("/api/datasource/schema", {
      method: "POST",
      body: JSON.stringify({ sourceType, config }),
    });
    const json = await response.json();
    if (!response.ok || json.error) {
      throw new Error(json.error || "Impossible de récupérer le schéma de la base de données.");
    }

    const dbTables: Array<{
      schema: string;
      name: string;
      columns: Array<{ name: string; dataType: string; nullable: boolean; primary: boolean }>;
    }> = json.schema || [];
    const foreignKeys = json.relations || [];

    const databaseName = alias?.trim() || config.database || sourceType || "database-import";
    const databaseFolderName = databaseName.replace(/[^a-zA-Z0-9_-]/g, "_");
    const metadataRoot = ensureSubFolder(activeProjectId, "metadata");
    const databaseRoot = ensureSubFolder(metadataRoot, databaseFolderName);
    const importedTables: DataSet[] = [];
    const foldersCreated = new Set<string>([databaseFolderName]);

    const normalizeType = (dbType: string) => {
      const lower = dbType.toLowerCase();
      if (lower.includes("int") || lower.includes("numeric") || lower.includes("decimal") || lower.includes("number") || lower.includes("float") || lower.includes("double")) return "number";
      if (lower.includes("bool")) return "boolean";
      if (lower.includes("time") || lower.includes("date") || lower.includes("timestamp")) return "string";
      return "string";
    };

    for (const table of dbTables) {
      const datasetName = `${table.schema}.${table.name}`;
      const tableDataResponse = await secureFetch("/api/datasource/table", {
        method: "POST",
        body: JSON.stringify({ sourceType, config, table: `${table.schema}.${table.name}`, limit: 200 }),
      });
      const tableJson = await tableDataResponse.json();
      if (!tableDataResponse.ok || tableJson.error) {
        continue;
      }
      const rowsRaw: any[] = tableJson.data?.rows || [];
      const headers = table.columns.map((c) => c.name);
      const rows = rowsRaw.map((row) => headers.map((header) => (row?.[header] ?? null)));
      const types = table.columns.map((c) => normalizeType(c.dataType));
      const ds: DataSet = {
        id: crypto.randomUUID(),
        name: datasetName,
        headers,
        rows,
        types,
        uploadedAt: new Date(),
        meta: {
          sourceType,
          origin: "database-import",
          dbImportName: databaseName,
          dbSchema: table.schema,
          dbTable: table.name,
          columns: table.columns.map((c) => ({ name: c.name, type: c.dataType, nullable: c.nullable, primary: c.primary })),
          foreignKeys: foreignKeys
            .filter((fk: any) => fk.fromSchema === table.schema && fk.fromTable === table.name)
            .map((fk: any) => ({ fromColumn: fk.fromColumn, toTable: `${fk.toSchema}.${fk.toTable}`, toColumn: fk.toColumn, constraint: fk.constraint })),
        },
      };

      setDatasets((prev) => [...prev, ds]);
      assignDatasetToFolder(ds.id, databaseRoot);
      upsertProjectDataset({
        id: ds.id,
        project_id: activeProjectId,
        folder_id: databaseRoot,
        name: ds.name,
        headers: ds.headers,
        rows: ds.rows,
        types: ds.types,
      }).catch(() => {});
      importedTables.push(ds);
    }

    if (importedTables.length > 0) {
      setProjectConfigs(prev => ({ ...prev, [activeProjectId]: { ...(prev[activeProjectId] || {}), activeDatasetId: importedTables[0].id } }));
    }

    return { imported: importedTables.length, folders: Array.from(foldersCreated), tables: dbTables.length };
  }, [activeProjectId, assignDatasetToFolder, ensurePath, ensureSubFolder, setDatasets, upsertProjectDataset, setProjectConfigs]);

  // Wrapper de suppression : retire localement + en base + nettoie le mapping de dossier
  const removeDatasetEverywhere = useCallback((id: string) => {
    removeDataset(id);
    setDatasetFolders(prev => { const { [id]: _, ...rest } = prev; return rest; });
    deleteProjectDataset(id).catch(() => {});
  }, [removeDataset, deleteProjectDataset, setDatasetFolders]);

  // Restauration au login : hydrate les projets + datasets depuis le backend
  useEffect(() => {
    if (!user) return;
    if (remoteProjects.length > 0) {
      setFolders(prev => {
        const existingIds = new Set(prev.map(f => f.id));
        const missing = remoteProjects
          .filter(p => !existingIds.has(p.id) && !deletedRemoteProjects.includes(p.id))
          .map(p => ({ id: p.id, name: p.name } as CatalogFolder));
        return missing.length ? [...prev, ...missing] : prev;
      });
    }
    if (remoteDatasets.length > 0) {
      setDatasets(prev => {
        const existingIds = new Set(prev.map(d => d.id));
        const missing = remoteDatasets
          .filter(rd => !existingIds.has(rd.id) && !(rd.project_id && deletedRemoteProjects.includes(rd.project_id)))
          .map(rd => ({
            id: rd.id, name: rd.name,
            headers: rd.headers || [], rows: rd.rows || [], types: rd.types || [],
            uploadedAt: new Date(rd.created_at),
          } as DataSet));
        return missing.length ? [...prev, ...missing] : prev;
      });
      setDatasetFolders(prev => {
        const next = { ...prev };
        remoteDatasets.forEach(rd => { if (rd.folder_id && !next[rd.id] && !(rd.project_id && deletedRemoteProjects.includes(rd.project_id))) next[rd.id] = rd.folder_id; });
        return next;
      });
    }
  }, [user, remoteProjects, remoteDatasets, deletedRemoteProjects, setFolders, setDatasets, setDatasetFolders]);


  // ===== Versioning =====
  const commitVersion = (itemType: "notebook" | "query", itemId: string, message: string): AnalysisVersion | null => {
    let snapshot: AnalysisVersion["snapshot"] | null = null;
    if (itemType === "notebook") {
      const nb = notebooks.find(n => n.id === itemId);
      if (!nb) return null;
      snapshot = { cells: JSON.parse(JSON.stringify(nb.cells)), name: nb.name };
    } else {
      const q = queries.find(qq => qq.id === itemId);
      if (!q) return null;
      snapshot = { sql: q.sql, name: q.name };
    }
    const v: AnalysisVersion = {
      id: crypto.randomUUID(),
      itemType, itemId,
      message: message.trim() || "Sans message",
      createdAt: new Date(),
      snapshot,
    };
    setAnalysisVersions(prev => [v, ...prev]);
    return v;
  };

  const restoreVersion = (versionId: string): boolean => {
    const v = analysisVersions.find(x => x.id === versionId);
    if (!v) return false;
    if (v.itemType === "notebook" && v.snapshot.cells) {
      updateNotebook(v.itemId, { cells: v.snapshot.cells, name: v.snapshot.name });
    } else if (v.itemType === "query" && v.snapshot.sql !== undefined) {
      updateQuery(v.itemId, { sql: v.snapshot.sql, name: v.snapshot.name });
    }
    return true;
  };

  const removeVersion = (versionId: string) => {
    setAnalysisVersions(prev => prev.filter(v => v.id !== versionId));
  };

  const versionsForItem = (itemType: "notebook" | "query", itemId: string) =>
    analysisVersions.filter(v => v.itemType === itemType && v.itemId === itemId);

  return (
    <AppContext.Provider
      value={{
        datasets, addDataset, removeDataset: removeDatasetEverywhere,
        renameDataset, duplicateDataset, downloadDataset, exportDatasetToFolder,
        assignDatasetToFolder, datasetFolders,
        queries, addQuery, updateQuery, removeQuery,
        notebooks, addNotebook, updateNotebook, removeNotebook,
        folders, addFolder, removeFolder, renameFolder, toggleProjectDisabled, moveToFolder,
        exportedFiles, addExportedFile, removeExportedFile,
        remoteAnalyses, remoteSnapshots,
        pipelines, addPipeline, updatePipeline, removePipeline,
        jobs, addJob, updateJob, removeJob,
        registerDatasets, runSql,
        queryHistory, addQueryHistory, clearQueryHistory,
        columnTypeOverrides, setColumnTypeOverride,
        activeProjectId, setActiveProjectId, projects, projectFolderIds,
        importToActiveProject, importDatabaseToActiveProject,
        activeDatasetId, setActiveDataset,
        activeNotebookId, setActiveNotebook,
        activeQueryId, setActiveQueryId,
        sqlEngine, setSqlEngine, runSqlAsync,
        analysisVersions, commitVersion, restoreVersion, removeVersion, versionsForItem,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp must be used within AppProvider");
  return ctx;
}

export type { SavedQuery, CatalogFolder, Pipeline, PipelineStep, ExportedFile, SavedNotebook, NotebookCellData, Job, JobSchedule, JobRunRecord, JobLogEntry };
