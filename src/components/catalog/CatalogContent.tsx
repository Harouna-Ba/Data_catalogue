import { useMemo, useState, useCallback, useEffect } from "react";
import { useApp } from "@/context/AppContext";
import { DB_TYPES } from "@/context/dbTypes";
import { useNavigate } from "react-router-dom";
import { FileCode2, FileSpreadsheet, ChevronRight, Download, BookOpen, Upload, Columns3, ChevronDown, RotateCcw } from "lucide-react";
import DatasetWorkbench from "./DatasetWorkbench";
import AnalysisVersionsButton from "./AnalysisVersionsButton";
import FileActionsMenu, { type FileKind } from "./FileActionsMenu";

interface Props {
  selectedFolder: string | null;
  sortMode?: "name" | "date" | "type";
  onImport?: (files: FileList | null) => void;
  searchQuery?: string;
  onOpenDbtFile?: (file: { name: string; path: string; content: string; type: string }) => void;
}

type CatalogItem = {
  type: "dataset" | "notebook" | "query" | "export";
  id: string;
  name: string;
  date: Date;
  meta: string;
  onDelete?: () => void;
  onClick?: () => void;
};

export default function CatalogContent({ selectedFolder, sortMode = "name", onImport, searchQuery = "", onOpenDbtFile }: Props) {
  const {
    datasets, datasetFolders, queries, removeQuery, notebooks, removeNotebook,
    exportedFiles, folders, columnTypeOverrides, setColumnTypeOverride,
    activeProjectId, projectFolderIds,
    activeDatasetId, setActiveDataset,
    activeNotebookId, setActiveNotebook,
    activeQueryId, setActiveQueryId,
  } = useApp();
  const navigate = useNavigate();
  const [dragOver, setDragOver] = useState(false);
  const [expandedSchema, setExpandedSchema] = useState<Set<string>>(new Set());
  const [openDatasetId, setOpenDatasetId] = useState<string | null>(null);

  // Check if the current project is a DBT project
  const isDbtProject = useMemo(() => {
    // Start from selected folder or active project
    let currentFolder = selectedFolder || activeProjectId;
    if (!currentFolder) return false;

    // DBT folder names (case-insensitive check)
    const dbtFolderNames = ["models", "tests", "macros", "snapshots", "analyses", "dbt_packages"];
    
    // Keep going up the folder tree to find a project with DBT folders
    let depth = 0;
    while (currentFolder && depth < 10) {
      // Check if this folder has any DBT subfolder
      const hasDbtFolder = folders.some(f => 
        f.parentId === currentFolder && 
        dbtFolderNames.some(dbtName => f.name.toLowerCase() === dbtName.toLowerCase())
      );
      if (hasDbtFolder) return true;

      // Also check for dbt_project.yml file
      const hasDbfConfig = folders.some(f =>
        f.parentId === currentFolder && 
        f.name.toLowerCase() === "dbt_project.yml"
      );
      if (hasDbfConfig) return true;

      // Move to parent folder
      const parent = folders.find(f => f.id === currentFolder);
      currentFolder = parent?.parentId || null;
      depth++;
    }

    return false;
  }, [selectedFolder, activeProjectId, folders]);

  // Helper function to check if a file is part of a DBT project
  const isFileDbtFile = (folderId: string | undefined): boolean => {
    if (!folderId) return false;
    
    // Get the folder of this file
    const fileFolder = folders.find(f => f.id === folderId);
    if (!fileFolder) return false;

    // First check: is the file itself in a DBT-specific folder like "models", "tests", etc.?
    const dbtFolders = ["models", "tests", "macros", "snapshots", "analyses", "dbt_packages"];
    if (dbtFolders.some(name => fileFolder.name.toLowerCase() === name.toLowerCase())) {
      return true;
    }

    // Second check: is the file in a subfolder OF a DBT folder?
    let currentId: string | undefined = fileFolder.parentId;
    let depth = 0;
    
    while (currentId && depth < 10) {
      const folder = folders.find(f => f.id === currentId);
      if (!folder) break;
      
      if (dbtFolders.some(name => folder.name.toLowerCase() === name.toLowerCase())) {
        return true;
      }
      
      // Move to parent
      currentId = folder.parentId;
      depth++;
    }

    // Third check: is the file at the root of a project that has DBT subfolders?
    const projectHasDbMfolders = folders.some(f => 
      f.parentId === folderId && 
      dbtFolders.some(name => f.name.toLowerCase() === name.toLowerCase())
    );
    if (projectHasDbMfolders) return true;

    return false;
  };

  useEffect(() => {
    if (activeDatasetId && activeDatasetId !== openDatasetId) {
      setOpenDatasetId(activeDatasetId);
    }
  }, [activeDatasetId, openDatasetId]);

  const toggleSchema = (id: string) => {
    setExpandedSchema(prev => {
      const n = new Set(prev);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  };

  const inferDbType = (rows: any[][], colIndex: number): string => {
    if (rows.length === 0) return "TEXT";
    const sample = rows.slice(0, 30).map(r => r[colIndex]).filter(v => v != null && v !== "");
    if (sample.length === 0) return "NULL";
    if (sample.every(v => v === true || v === false || v === "true" || v === "false")) return "BOOLEAN";
    if (sample.every(v => !isNaN(Number(v)))) {
      return sample.some(v => String(v).includes(".")) ? "DOUBLE" : "BIGINT";
    }
    if (sample.every(v => !isNaN(Date.parse(String(v))))) return "TIMESTAMP";
    return "VARCHAR";
  };

  const typeColor = (t: string): string => {
    if (t === "BIGINT" || t === "DOUBLE") return "text-blue-400 bg-blue-500/10";
    if (t === "VARCHAR" || t === "TEXT") return "text-emerald-400 bg-emerald-500/10";
    if (t === "TIMESTAMP") return "text-purple-400 bg-purple-500/10";
    if (t === "BOOLEAN") return "text-orange-400 bg-orange-500/10";
    return "text-muted-foreground bg-muted";
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (onImport && e.dataTransfer.files.length > 0) {
      onImport(e.dataTransfer.files);
    }
  }, [onImport]);

  const getDescendantFolderIds = (folderId: string) => {
    const ids = new Set<string>();
    const walk = (id: string) => {
      ids.add(id);
      folders.filter((f) => f.parentId === id).forEach((child) => walk(child.id));
    };
    walk(folderId);
    return ids;
  };

  const items = useMemo(() => {
    const all: CatalogItem[] = [];
    const inProject = (fid: string | undefined) =>
      !activeProjectId ? true : !!fid && projectFolderIds.has(fid);

    const selectedFolderIds = selectedFolder ? getDescendantFolderIds(selectedFolder) : null;
    const isInSelectedFolder = (fid: string | undefined) =>
      selectedFolderIds ? (!!fid && selectedFolderIds.has(fid)) : true;

    const filteredDatasets = selectedFolder
      ? datasets.filter((ds) => isInSelectedFolder(datasetFolders[ds.id]))
      : datasets.filter((ds) => inProject(datasetFolders[ds.id]));
    filteredDatasets.forEach((ds) =>
      all.push({
        type: "dataset", id: ds.id, name: ds.name,
        date: new Date(), meta: `${ds.headers.length} colonnes · ${ds.rows.length} lignes`,
        onClick: () => { setActiveDataset(ds.id); setOpenDatasetId(ds.id); },
      })
    );

    const filteredNotebooks = selectedFolder
      ? notebooks.filter((nb) => isInSelectedFolder(nb.folderId))
      : notebooks.filter((nb) => inProject(nb.folderId));
    filteredNotebooks.forEach((nb) => {
      // Check if this is a DBT file - by file pattern, folder structure, or project type
      const isDbtFileByPattern = /\.(sql|yml|yaml|jinja2)$/.test(nb.name) && 
        (nb.name.startsWith("dbt_") || nb.name.includes(".sql") || nb.name.includes(".yml"));
      const isDbtFileByFolder = isFileDbtFile(nb.folderId);
      const isShouldBeDBT = isDbtProject || isDbtFileByPattern || isDbtFileByFolder;
      
      const handleClick = isShouldBeDBT && onOpenDbtFile
        ? () => onOpenDbtFile({ name: nb.name, path: nb.name, content: nb.cells.map(c => c.content).join("\n"), type: "model" })
        : () => { setActiveNotebook(nb.id); navigate("/sql-editor"); };
      all.push({
        type: "notebook", id: nb.id, name: nb.name,
        date: nb.updatedAt, meta: `${nb.cells.length} cellules · modifié ${nb.updatedAt.toLocaleDateString("fr-FR")}`,
        onClick: handleClick,
      });
    });

    const filteredQueries = selectedFolder
      ? queries.filter((q) => isInSelectedFolder(q.folderId))
      : queries.filter((q) => inProject(q.folderId));
    filteredQueries.forEach((q) => {
      // Check if this is a DBT file - by file pattern, folder structure, or project type
      const isDbtFileByPattern = /\.(sql|yml|yaml|jinja2|json)$/.test(q.name) && 
        (q.name.startsWith("dbt_") || q.name.includes(".sql") || q.name.includes(".yml"));
      const isDbtFileByFolder = isFileDbtFile(q.folderId);
      const isShouldBeDBT = isDbtProject || isDbtFileByPattern || isDbtFileByFolder;
      
      console.log(`[CatalogContent] Query: ${q.name}`);
      console.log(`  - isDbtProject: ${isDbtProject}`);
      console.log(`  - isDbtFileByPattern: ${isDbtFileByPattern}`);
      console.log(`  - isDbtFileByFolder: ${isDbtFileByFolder}`);
      console.log(`  - isShouldBeDBT: ${isShouldBeDBT}`);
      console.log(`  - onOpenDbtFile: ${!!onOpenDbtFile}`);
      console.log(`  - Will open DBT: ${isShouldBeDBT && onOpenDbtFile}`);
      
      const handleClick = isShouldBeDBT && onOpenDbtFile
        ? () => {
            console.log(`[DBT] Opening file: ${q.name}, hasContent: ${!!q.sql}, contentLength: ${q.sql?.length || 0}`);
            onOpenDbtFile({ name: q.name, path: q.name, content: q.sql, type: "model" });
          }
        : () => { setActiveQueryId(q.id); setActiveNotebook(null); navigate("/sql-editor"); };
      all.push({
        type: "query", id: q.id, name: q.name,
        date: q.createdAt, meta: q.sql.slice(0, 60) + "...",
        onClick: handleClick,
      });
    });

    const filteredExports = selectedFolder
      ? exportedFiles.filter((ef) => isInSelectedFolder(ef.folderId))
      : exportedFiles.filter((ef) => inProject(ef.folderId));
    filteredExports.forEach((ef) => {
      const folder = folders.find((f) => f.id === ef.folderId);
      const linkedDataset = datasets.find((d) => ef.datasetId ? d.id === ef.datasetId : d.name === ef.name);
      all.push({
        type: "export", id: ef.id, name: ef.name,
        date: ef.createdAt,
        meta: `${ef.data.length} lignes · ${ef.columns.length} cols · ${ef.format.toUpperCase()}${folder ? ` · ${folder.name}` : ""}`,
        onClick: linkedDataset ? () => { setActiveDataset(linkedDataset.id); setOpenDatasetId(linkedDataset.id); } : undefined,
      });
    });

    const q = searchQuery.trim().toLowerCase();
    let filtered = q ? all.filter(i => i.name.toLowerCase().includes(q) || i.meta.toLowerCase().includes(q)) : all;

    if (sortMode === "name") filtered.sort((a, b) => a.name.localeCompare(b.name));
    else if (sortMode === "date") filtered.sort((a, b) => b.date.getTime() - a.date.getTime());
    else if (sortMode === "type") filtered.sort((a, b) => a.type.localeCompare(b.type));

    return filtered;
  }, [selectedFolder, datasets, datasetFolders, notebooks, queries, exportedFiles, folders, sortMode, navigate, removeNotebook, removeQuery, searchQuery, activeProjectId, projectFolderIds, setActiveNotebook, isDbtProject, onOpenDbtFile]);

  const iconMap: Record<string, React.ReactNode> = {
    dataset: <FileSpreadsheet className="w-4 h-4 text-accent-foreground" />,
    notebook: <BookOpen className="w-4 h-4 text-primary" />,
    query: <FileCode2 className="w-4 h-4 text-accent-foreground" />,
    export: <Download className="w-4 h-4 text-[hsl(var(--success))]" />,
  };

  const bgMap: Record<string, string> = {
    dataset: "bg-accent",
    notebook: "bg-primary/10",
    query: "bg-accent",
    export: "bg-[hsl(var(--success)/0.15)]",
  };

  const labelMap: Record<string, string> = {
    dataset: "Dataset",
    notebook: "Notebook",
    query: "Requête",
    export: "Export",
  };

  if (items.length === 0) {
    return (
      <div
        className={`flex flex-col items-center justify-center py-16 text-center rounded-lg border-2 border-dashed transition-colors ${dragOver ? "border-primary bg-primary/5" : "border-border"}`}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
      >
        <Upload className="w-8 h-8 text-muted-foreground mb-3" />
        <p className="text-sm font-medium text-foreground mb-1">Ce dossier est vide</p>
        <p className="text-xs text-muted-foreground">Glissez des fichiers CSV/XLSX ici pour les importer</p>
      </div>
    );
  }

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
      className="space-y-4"
    >
      {openDatasetId && (
        <DatasetWorkbench datasetId={openDatasetId} onClose={() => {
          setOpenDatasetId(null);
          setActiveDataset(null);
        }} />
      )}
      {dragOver && (
        <div className="mb-3 p-4 rounded-lg border-2 border-dashed border-primary bg-primary/5 text-center">
          <p className="text-sm text-primary font-medium">Déposez vos fichiers ici</p>
        </div>
      )}
      {activeDatasetId && (() => {
        const ds = datasets.find(d => d.id === activeDatasetId);
        if (!ds) return null;
        return (
          <div className="rounded-lg border border-primary/40 bg-primary/5 px-4 py-2 flex items-center justify-between">
            <div className="text-xs">
              <span className="font-semibold text-primary">Dataset actif</span>{" "}
              <span className="text-foreground">{ds.name}</span>{" "}
              <span className="text-muted-foreground">· {ds.headers.length} colonnes · {ds.rows.length} lignes</span>
            </div>
            <button onClick={() => setActiveDataset(null)} className="text-[11px] text-muted-foreground hover:text-foreground">
              désactiver
            </button>
          </div>
        );
      })()}
      <div className="surface-elevated rounded-lg">
        <div className="px-4 py-3 border-b border-border">
          <h3 className="text-sm font-semibold text-foreground">
            {items.length} élément{items.length > 1 ? "s" : ""}
          </h3>
        </div>
        <div className="divide-y divide-border">
          {items.map((item) => {
            const ds = item.type === "dataset" ? datasets.find(d => d.id === item.id) : null;
            const isSchemaOpen = ds && expandedSchema.has(ds.id);
            const isActive = ds && ds.id === activeDatasetId;
            return (
              <div key={`${item.type}-${item.id}`}>
                <div
                  className={`flex items-center gap-3 px-4 py-3 hover:bg-accent/30 transition-colors cursor-pointer ${isActive ? "bg-primary/5 border-l-2 border-primary" : ""}`}
                  onClick={item.onClick}
                >
                  <div className={`w-8 h-8 rounded flex items-center justify-center shrink-0 ${bgMap[item.type]}`}>
                    {iconMap[item.type]}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground">{item.name}</p>
                    <p className="text-xs text-muted-foreground">{item.meta}</p>
                  </div>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground font-medium">
                    {labelMap[item.type]}
                  </span>
                  {ds && (
                    <button
                      onClick={(e) => { e.stopPropagation(); toggleSchema(ds.id); }}
                      className="flex items-center gap-1 text-[11px] px-2 py-1 rounded border border-border text-muted-foreground hover:text-foreground hover:bg-accent/50"
                      title="Voir le schéma de la table (types Databricks-compatibles)"
                    >
                      <Columns3 className="w-3 h-3" />
                      Schéma
                      {isSchemaOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                    </button>
                  )}
                  {(item.type === "notebook" || item.type === "query") && (
                    <div onClick={(e) => e.stopPropagation()}>
                      <AnalysisVersionsButton itemType={item.type} itemId={item.id} itemName={item.name} />
                    </div>
                  )}
                  <FileActionsMenu
                    kind={item.type as FileKind}
                    id={item.id}
                    name={item.name}
                    onOpen={item.onClick}
                  />
                  {item.onClick && !ds && <ChevronRight className="w-4 h-4 text-muted-foreground" />}
                </div>
                {ds && isSchemaOpen && (
                  <div className="bg-muted/30 px-4 py-3 border-t border-border">
                    <div className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold mb-2 flex items-center gap-2">
                      <Columns3 className="w-3 h-3" /> Schéma de la table · {ds.headers.length} colonnes
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
                      {ds.headers.map((col, i) => {
                        const inferred = inferDbType(ds.rows, i);
                        const overridden = columnTypeOverrides[ds.id]?.[col];
                        const t = overridden || inferred;
                        const isOverride = !!overridden && overridden !== inferred;
                        return (
                          <div key={i} className="flex items-center gap-1.5 px-2 py-1 rounded bg-background border border-border/50">
                            <span className="text-xs font-mono text-foreground truncate flex-1" title={col}>{col}</span>
                            <select
                              value={t}
                              onChange={(e) => setColumnTypeOverride(ds.id, col, e.target.value === inferred ? null : e.target.value)}
                              className={`text-[9px] font-mono px-1 py-0.5 rounded border-0 cursor-pointer ${typeColor(t)} ${isOverride ? "ring-1 ring-primary/40" : ""}`}
                              title={isOverride ? `Type override (inféré: ${inferred})` : "Type inféré — modifiez si besoin"}
                            >
                              {DB_TYPES.map(dt => (
                                <option key={dt} value={dt}>{dt}</option>
                              ))}
                            </select>
                            {isOverride && (
                              <button
                                onClick={() => setColumnTypeOverride(ds.id, col, null)}
                                title="Réinitialiser au type inféré"
                                className="text-muted-foreground hover:text-foreground"
                              >
                                <RotateCcw className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                    <div className="text-[10px] text-muted-foreground mt-2">
                      💡 Corrigez le type d'une colonne avant de lancer une requête ou d'entraîner un modèle. Les overrides sont sauvegardés.
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
