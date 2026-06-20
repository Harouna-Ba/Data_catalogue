import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useApp } from "@/context/AppContext";
import {
  ChevronRight, ChevronDown, FolderOpen, FolderClosed, Table2,
  FileCode2, BookOpen, Download, Plus, Code2,
  Database, Eye, Minimize2, Terminal, Package, Cog, FileJson, FileText,
  GitFork, Trash2, Pencil, Lock, X
} from "lucide-react";
import { cn } from "@/lib/utils";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, DropdownMenuSeparator
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { PanelGroup, Panel, PanelResizeHandle } from "react-resizable-panels";

type ExplorerMode = "standard" | "compact" | "developer";

interface Props {
  onSelectFolder: (id: string | null) => void;
  selectedFolder: string | null;
  onOpenDbtFile?: (file: { name: string; path: string; content: string; type: string }) => void;
}

const PROJECT_STRUCTURE = {
  src: {
    type: "folder" as const,
    children: {
      datasets: { type: "folder" as const, desc: "Datasets & sources" },
      notebooks: { type: "folder" as const, desc: "Jupyter-style notebooks" },
      queries: { type: "folder" as const, desc: "SQL queries" },
      models: { type: "folder" as const, desc: "ML models & configs" },
      pipelines: { type: "folder" as const, desc: "ETL pipelines" },
      exports: { type: "folder" as const, desc: "Reports & exports" },
    },
  },
  config: {
    type: "folder" as const,
    children: {
      "connections.json": { type: "file" as const, icon: "json" },
      "settings.yaml": { type: "file" as const, icon: "config" },
    },
  },
  docs: {
    type: "folder" as const,
    children: {
      "README.md": { type: "file" as const, icon: "doc" },
    },
  },
};

export default function CatalogExplorer({ onSelectFolder, selectedFolder, onOpenDbtFile }: Props) {
  const {
    folders, datasets, queries, notebooks, exportedFiles, datasetFolders,
    addFolder, addQuery, addNotebook, pipelines, removeFolder, renameFolder, toggleProjectDisabled,
    removeDataset, removeQuery, removeNotebook, removeExportedFile,
    activeProjectId, projectFolderIds, setActiveQueryId, setActiveNotebook, setActiveDataset,
  } = useApp();
  const navigate = useNavigate();

  const [expanded, setExpanded] = useState<Set<string>>(new Set(["default", "imports", "src", "src/datasets", "src/notebooks", "src/queries"]));
  
  const [mode, setMode] = useState<ExplorerMode>("developer");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [creatingInFolder, setCreatingInFolder] = useState<string | null>(null);
  const [creatingType, setCreatingType] = useState<string | null>(null);
  const [creatingName, setCreatingName] = useState("");
  const [popoverOpen, setPopoverOpen] = useState(false);

  const toggle = (id: string, setter: React.Dispatch<React.SetStateAction<Set<string>>>) => {
    setter(prev => {
      const n = new Set(prev);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  };

  // Project isolation: when a project is active, only show its subtree.
  const inScope = (folderId: string | undefined) =>
    !activeProjectId ? true : !!folderId && projectFolderIds.has(folderId);

  const rootFolders = activeProjectId
    ? folders.filter(f => f.id === activeProjectId)
    : folders.filter(f => !f.parentId);
  const childFolders = (pid: string) => folders.filter(f => f.parentId === pid);
  const getFolderItems = (fid: string) => ({
    ds: datasets.filter(d => datasetFolders[d.id] === fid),
    qs: queries.filter(q => q.folderId === fid),
    nbs: notebooks.filter(nb => nb.folderId === fid),
    efs: exportedFiles.filter(ef => ef.folderId === fid),
  });

  // Calculate full path for a folder
  const getFolderPath = (folderId: string | undefined): string => {
    if (!folderId) return "";
    const path: string[] = [];
    let currentId: string | undefined = folderId;
    while (currentId) {
      const folder = folders.find(f => f.id === currentId);
      if (!folder) break;
      path.unshift(folder.name);
      currentId = folder.parentId;
    }
    return path.join(" > ");
  };

  // Project-scoped totals
  const scopedDatasets = activeProjectId ? datasets.filter(d => inScope(datasetFolders[d.id])) : datasets;
  const scopedNotebooks = activeProjectId ? notebooks.filter(n => inScope(n.folderId)) : notebooks;
  const scopedQueries = activeProjectId ? queries.filter(q => inScope(q.folderId)) : queries;
  const scopedExports = activeProjectId ? exportedFiles.filter(e => inScope(e.folderId)) : exportedFiles;

  const handleAdd = (folderId: string, type: string, name?: string) => {
    if (type === "folder") {
      addFolder(name || "Nouveau dossier", folderId);
    } else if (type === "sql") {
      addQuery({ name: name ? `${name}.sql` : "Nouvelle requête.sql", sql: "SELECT 1;", folderId });
    } else if (type === "notebook") {
      addNotebook({ name: name || "Nouveau notebook", cells: [{ id: crypto.randomUUID(), language: "sql", code: "" }], folderId });
    }
    setExpanded(prev => new Set(prev).add(folderId));
    setCreatingInFolder(null);
    setCreatingType(null);
    setCreatingName("");
    setPopoverOpen(false);
  };

  const startCreating = (folderId: string) => {
    setCreatingInFolder(folderId);
    setCreatingType(null);
    setCreatingName("");
    setPopoverOpen(true);
  };

  const selectType = (type: string) => {
    setCreatingType(type);
    setCreatingName("");
  };

  const handleRename = (id: string) => {
    if (editName.trim()) renameFolder(id, editName.trim());
    setEditingId(null);
  };

  // ===== FONCTIONS DE RENDU GÉNÉRALES POUR LA CRÉATION =====
  const renderTypeSelector = () => (
    <div className="flex flex-col gap-1.5">
      <button
        onClick={(e) => { e.stopPropagation(); selectType("folder"); }}
        className="flex items-center gap-2 px-2.5 py-1.5 rounded text-xs hover:bg-primary/20 text-foreground transition-colors text-left font-medium"
        title="Créer un dossier"
      >
        <FolderOpen className="w-3.5 h-3.5 text-primary shrink-0" />
        <span>Dossier</span>
      </button>
      <button
        onClick={(e) => { e.stopPropagation(); selectType("sql"); }}
        className="flex items-center gap-2 px-2.5 py-1.5 rounded text-xs hover:bg-blue-400/20 text-foreground transition-colors text-left font-medium"
        title="Créer un fichier SQL"
      >
        <Code2 className="w-3.5 h-3.5 text-blue-400 shrink-0" />
        <span>Fichier SQL</span>
      </button>
      <button
        onClick={(e) => { e.stopPropagation(); selectType("notebook"); }}
        className="flex items-center gap-2 px-2.5 py-1.5 rounded text-xs hover:bg-primary/20 text-foreground transition-colors text-left font-medium"
        title="Créer un notebook"
      >
        <BookOpen className="w-3.5 h-3.5 text-primary shrink-0" />
        <span>Notebook</span>
      </button>
      <button
        onClick={(e) => { e.stopPropagation(); setPopoverOpen(false); setCreatingInFolder(null); setCreatingType(null); }}
        className="flex items-center gap-2 px-2.5 py-1.5 rounded text-xs hover:bg-destructive/10 text-muted-foreground transition-colors text-left font-medium"
        title="Annuler"
      >
        <X className="w-3.5 h-3.5 shrink-0" />
        <span>Annuler</span>
      </button>
    </div>
  );

  const renderNameInput = (folderId: string, type: string, depth: number) => (
    <div className={cn("flex items-center gap-1.5 pr-2 border-l-2 border-primary bg-primary/5 rounded", itemPy, itemTextSize)} style={{ paddingLeft: `${8 + (depth + 1) * indentPx}px` }}>
      <Plus className="w-3.5 h-3.5 text-primary shrink-0" />
      <input
        type="text"
        placeholder="Nom..."
        value={creatingName}
        onChange={(e) => setCreatingName(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Enter" && creatingName.trim()) {
            handleAdd(folderId, type, creatingName.trim());
          } else if (e.key === "Escape") {
            setCreatingInFolder(null);
            setCreatingType(null);
            setCreatingName("");
          }
        }}
        className="flex-1 px-1 py-0 text-xs bg-transparent focus:outline-none border-b border-primary"
        autoFocus
        onClick={(e) => e.stopPropagation()}
      />
      <div className="flex items-center gap-1 shrink-0">
        <button
          onClick={(e) => {
            e.stopPropagation();
            if (creatingName.trim()) {
              handleAdd(folderId, type, creatingName.trim());
            }
          }}
          className="p-0.5 rounded hover:bg-primary/20 hover:text-primary text-primary text-[9px] font-semibold"
          title="Créer"
        >
          ✓
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation();
            setCreatingInFolder(null);
            setCreatingType(null);
            setCreatingName("");
          }}
          className="p-0.5 rounded hover:bg-destructive/20 hover:text-destructive text-[9px]"
          title="Annuler"
        >
          ✕
        </button>
      </div>
    </div>
  );

  const isCompact = mode === "compact";
  const isDev = mode === "developer";
  const itemPy = isCompact ? "py-0" : "py-1";
  const itemTextSize = isCompact ? "text-[10px]" : "text-xs";
  const indentPx = isCompact ? 10 : 14;

  const totalDs = scopedDatasets.length;
  const totalNb = scopedNotebooks.length;
  const totalQ = scopedQueries.length;
  const totalPl = pipelines.length;

  const fileIcon = (name: string) => {
    if (name.endsWith(".sql")) return <FileCode2 className="w-3 h-3 shrink-0 text-blue-400" />;
    if (name.endsWith(".json")) return <FileJson className="w-3 h-3 shrink-0 text-yellow-400" />;
    if (name.endsWith(".md")) return <FileText className="w-3 h-3 shrink-0 text-muted-foreground" />;
    if (name.endsWith(".yaml") || name.endsWith(".yml")) return <Cog className="w-3 h-3 shrink-0 text-muted-foreground" />;
    if (name.match(/\.(csv|xlsx|xls)$/i)) return <Download className="w-3 h-3 shrink-0 text-accent-foreground" />;
    return <FileText className="w-3 h-3 shrink-0 text-muted-foreground" />;
  };

  const formatDatasetLabel = (name: string) => {
    const extensionMatch = name.match(/\.(csv|xlsx|xls|json|txt|pdf)$/i);
    if (extensionMatch) return name.replace(/\.[^.]+$/, "");
    const segments = name.split(".");
    return segments.length > 1 ? segments.slice(-1)[0] : name;
  };

  const openDatasetByFileName = (fileName: string) => {
    const normalize = (name: string) => name.replace(/\.[^.]+$/, "").toLowerCase();
    const target = normalize(fileName);
    const match = datasets.find((ds) => normalize(ds.name) === target || ds.name.toLowerCase() === fileName.toLowerCase());
    if (!match) return false;
    setActiveDataset(match.id);
    setActiveQueryId(null);
    setActiveNotebook(null);
    navigate("/catalog");
    return true;
  };

  const renderProjectFolder = (name: string, path: string, depth: number, desc?: string, children?: Record<string, any>) => {
    const isExp = expanded.has(path);
    const hasChildren = children && Object.keys(children).length > 0;

    let realItems: React.ReactNode[] = [];
    if (path === "src/datasets") {
      // The developer overview shows the folder structure, but actual datasets
      // are rendered through the real project folders, not implicitly under src/datasets.
      realItems = [];
    } else if (path === "src/notebooks") realItems = scopedNotebooks.map(nb => renderLeaf(
      <BookOpen className="w-3 h-3 shrink-0 text-primary" />,
      nb.name,
      `${nb.cells.length} cells`,
      depth + 1,
      `nb-${nb.id}`,
      () => {
        setActiveNotebook(nb.id);
        setActiveQueryId(null);
        navigate("/sql-editor");
      },
      () => {
        setActiveNotebook(nb.id);
        setActiveQueryId(null);
        navigate("/sql-editor");
      },
      () => removeNotebook(nb.id),
    ));
    else if (path === "src/queries") realItems = scopedQueries.map(q => renderLeaf(
      <FileCode2 className="w-3 h-3 shrink-0 text-blue-400" />,
      q.name,
      "SQL",
      depth + 1,
      `q-${q.id}`,
      () => {
        setActiveQueryId(q.id);
        setActiveNotebook(null);
        navigate("/sql-editor");
      },
      () => {
        setActiveQueryId(q.id);
        setActiveNotebook(null);
        navigate("/sql-editor");
      },
      () => removeQuery(q.id),
    ));
    else if (path === "src/exports") realItems = scopedExports.map(ef => renderLeaf(
      <Download className="w-3 h-3 shrink-0 text-accent-foreground" />,
      ef.name,
      ef.format.toUpperCase(),
      depth + 1,
      `ef-${ef.id}`,
      undefined,
      undefined,
      () => removeExportedFile(ef.id),
    ));
    else if (path === "src/pipelines") realItems = pipelines.map(p => renderLeaf(<GitFork className="w-3 h-3 shrink-0 text-primary" />, p.name, p.status, depth + 1, `pl-${p.id}`));

    const totalCount = (hasChildren ? Object.keys(children!).length : 0) + realItems.length;

    return (
      <div key={path}>
        <div
          className={cn("flex items-center gap-1 pr-1 hover:bg-accent/40 rounded cursor-pointer transition-colors group", itemPy, itemTextSize)}
          style={{ paddingLeft: `${8 + depth * indentPx}px` }}
          onClick={() => toggle(path, setExpanded)}
        >
          {totalCount > 0 ? (isExp ? <ChevronDown className="w-3 h-3 shrink-0 text-muted-foreground" /> : <ChevronRight className="w-3 h-3 shrink-0 text-muted-foreground" />) : <span className="w-3 shrink-0" />}
          {isExp ? <FolderOpen className="w-3.5 h-3.5 text-primary shrink-0" /> : <FolderClosed className="w-3.5 h-3.5 text-primary shrink-0" />}
          <span className="truncate flex-1 ml-0.5 font-medium">{name}</span>
          {isDev && desc && <span className="text-[9px] text-muted-foreground/50 truncate mr-1">{desc}</span>}
          {!isCompact && totalCount > 0 && <span className="text-[9px] text-muted-foreground/50">{totalCount}</span>}
          <div className={cn("items-center gap-0.5 shrink-0", popoverOpen && creatingInFolder === path ? "flex" : "hidden group-hover:flex")}>
            <Popover open={popoverOpen && creatingInFolder === path} onOpenChange={(open) => {
              if (!open) {
                setCreatingInFolder(null);
                setCreatingType(null);
                setPopoverOpen(false);
              } else {
                setPopoverOpen(open);
              }
            }}>
              <PopoverTrigger asChild>
                <button 
                  className="p-0.5 hover:text-primary"
                  onClick={(e) => {
                    e.stopPropagation();
                    startCreating(path);
                  }}
                  title="Créer dossier ou fichier"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </PopoverTrigger>
              {creatingInFolder === path && !creatingType && (
                <PopoverContent className="w-48 p-2" side="bottom" align="end">
                  {renderTypeSelector()}
                </PopoverContent>
              )}
            </Popover>
          </div>
        </div>
        {isExp && (
          <div>
            {creatingInFolder === path && creatingType && renderNameInput(path, creatingType, depth)}
            {hasChildren && Object.entries(children!).map(([childName, childConf]: [string, any]) => {
              if (childConf.type === "folder") return renderProjectFolder(childName, `${path}/${childName}`, depth + 1, childConf.desc, childConf.children);
              const fileClick = childName.match(/\.(csv|xlsx|xls)$/i)
                ? () => openDatasetByFileName(childName)
                : undefined;
              return (
                <div
                  key={`${path}/${childName}`}
                  onClick={fileClick}
                  className={cn(
                    "flex items-center gap-1.5 pr-2 hover:bg-accent/40 rounded cursor-pointer transition-colors",
                    itemPy,
                    itemTextSize,
                    fileClick && "group"
                  )}
                  style={{ paddingLeft: `${8 + (depth + 1) * indentPx}px` }}
                >
                  {fileIcon(childName)}
                  <span className="truncate flex-1">{childName}</span>
                </div>
              );
            })}
            {realItems}
          </div>
        )}
      </div>
    );
  };

  const renderFolder = (f: typeof folders[0], depth = 0): React.ReactNode => {
    const children = childFolders(f.id);
    const items = getFolderItems(f.id);
    const isExp = expanded.has(f.id);
    const count = items.ds.length + items.qs.length + items.nbs.length + items.efs.length + children.length;
    const isProtected = f.id === "default" || f.id === "imports";
    const isSelected = selectedFolder === f.id;
    const isDisabled = f.disabled && !f.parentId; // Only root projects can be disabled

    return (
      <div key={f.id}>
        <div
          className={cn(
            "flex items-center gap-1 pr-1 rounded cursor-pointer transition-colors group",
            isSelected ? "bg-accent text-accent-foreground font-medium" : "hover:bg-accent/40",
            isDisabled && "opacity-50 text-muted-foreground",
            itemPy, itemTextSize
          )}
          style={{ paddingLeft: `${8 + depth * indentPx}px` }}
          onClick={() => {
            if (!isDisabled) {
              onSelectFolder(f.id);
              if (count > 0) toggle(f.id, setExpanded);
            }
          }}
          title={isDisabled ? "Projet désactivé" : ""}
        >
          {count > 0 ? (isExp ? <ChevronDown className="w-3 h-3 shrink-0 text-muted-foreground" /> : <ChevronRight className="w-3 h-3 shrink-0 text-muted-foreground" />) : <span className="w-3 shrink-0" />}
          {isDisabled && <Lock className="w-3.5 h-3.5 text-muted-foreground shrink-0" />}
          {!isDisabled && (isExp ? <FolderOpen className="w-3.5 h-3.5 text-primary shrink-0" /> : <FolderClosed className="w-3.5 h-3.5 text-primary shrink-0" />)}
          {editingId === f.id ? (
            <input
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              onBlur={() => handleRename(f.id)}
              onKeyDown={(e) => e.key === "Enter" && handleRename(f.id)}
              className="flex-1 px-1 py-0 text-sm bg-transparent border-b border-primary focus:outline-none"
              autoFocus
              onClick={(e) => e.stopPropagation()}
            />
          ) : (
            <span className="truncate flex-1 ml-0.5">{f.name}</span>
          )}

          <div className={cn("items-center gap-0.5 shrink-0", popoverOpen && creatingInFolder === f.id ? "flex" : "hidden group-hover:flex")}>
            <Popover open={popoverOpen && creatingInFolder === f.id} onOpenChange={(open) => {
              if (!open) {
                setCreatingInFolder(null);
                setCreatingType(null);
                setPopoverOpen(false);
              } else {
                setPopoverOpen(open);
              }
            }}>
              <PopoverTrigger asChild>
                <button 
                  className="p-0.5 hover:text-primary"
                  onClick={(e) => {
                    e.stopPropagation();
                    startCreating(f.id);
                  }}
                  title="Créer dossier ou fichier"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </PopoverTrigger>
              {creatingInFolder === f.id && !creatingType && (
                <PopoverContent className="w-48 p-2" side="bottom" align="end">
                  {renderTypeSelector()}
                </PopoverContent>
              )}
            </Popover>
            {!isProtected && (
              <>
                {!f.parentId && (
                  <button 
                    className={cn("p-0.5", isDisabled ? "hover:text-green-500" : "hover:text-yellow-500")} 
                    onClick={(e) => { 
                      e.stopPropagation();
                      toggleProjectDisabled(f.id, !isDisabled);
                    }}
                    title={isDisabled ? "Activer le projet" : "Désactiver le projet"}
                  >
                    <Lock className="w-3 h-3" />
                  </button>
                )}
                <button onClick={(e) => { e.stopPropagation(); setEditingId(f.id); setEditName(f.name); }} className="p-0.5 hover:text-primary">
                  <Pencil className="w-3 h-3" />
                </button>
                <button onClick={(e) => { e.stopPropagation(); removeFolder(f.id); }} className="p-0.5 hover:text-destructive">
                  <Trash2 className="w-3 h-3" />
                </button>
              </>
            )}
          </div>
        </div>

        {isExp && !isDisabled && (
          <div>
            {creatingInFolder === f.id && creatingType && renderNameInput(f.id, creatingType, depth)}

            {children.map(c => renderFolder(c, depth + 1))}
            {items.ds.map(ds => renderDataset(ds, depth + 1))}
            {items.nbs.map(nb => renderLeaf(
              <BookOpen className="w-3 h-3 shrink-0 text-primary" />,
              nb.name,
              `${nb.cells.length} cells`,
              depth + 1,
              `nb-${nb.id}`,
              () => {
                setActiveNotebook(nb.id);
                setActiveQueryId(null);
                navigate("/sql-editor");
              },
              () => {
                setActiveNotebook(nb.id);
                setActiveQueryId(null);
                navigate("/sql-editor");
              },
              () => removeNotebook(nb.id),
            ))}
            {items.qs.map(q => renderLeaf(
              <FileCode2 className="w-3 h-3 shrink-0 text-blue-400" />,
              q.name,
              "SQL",
              depth + 1,
              `q-${q.id}`,
              () => {
                if (onOpenDbtFile) {
                  const filePath = q.folderId ? `${getFolderPath(q.folderId)} > ${q.name}` : q.name;
                  onOpenDbtFile({ name: q.name, path: filePath, content: q.sql, type: "model" });
                } else {
                  setActiveQueryId(q.id);
                  setActiveNotebook(null);
                  navigate("/sql-editor");
                }
              },
              () => {
                if (onOpenDbtFile) {
                  const filePath = q.folderId ? `${getFolderPath(q.folderId)} > ${q.name}` : q.name;
                  onOpenDbtFile({ name: q.name, path: filePath, content: q.sql, type: "model" });
                } else {
                  setActiveQueryId(q.id);
                  setActiveNotebook(null);
                  navigate("/sql-editor");
                }
              },
              () => removeQuery(q.id),
            ))}
            {items.efs.map(ef => renderLeaf(
              <Download className="w-3 h-3 shrink-0 text-accent-foreground" />,
              ef.name,
              ef.format.toUpperCase(),
              depth + 1,
              `ef-${ef.id}`,
              undefined,
              undefined,
              () => removeExportedFile(ef.id),
            ))}
          </div>
        )}
      </div>
    );
  };

  const renderDataset = (ds: typeof datasets[0], depth: number) => {
    return renderLeaf(
      <Table2 className="w-3 h-3 shrink-0 text-primary" />,
      formatDatasetLabel(ds.name),
      `${ds.headers.length}c · ${ds.rows.length}l`,
      depth,
      `ds-${ds.id}`,
      () => {
        setActiveDataset(ds.id);
        setActiveQueryId(null);
        setActiveNotebook(null);
        navigate("/catalog");
      },
      () => {
        setActiveDataset(ds.id);
        setActiveQueryId(null);
        setActiveNotebook(null);
        navigate("/catalog");
      },
      () => removeDataset(ds.id),
    );
  };

  const renderLeaf = (
    icon: React.ReactNode,
    label: string,
    meta: string,
    depth: number,
    key: string,
    onClick?: () => void,
    onEdit?: () => void,
    onDelete?: () => void,
  ) => (
    <div
      key={key}
      onClick={onClick}
      className={cn("group flex items-center gap-1.5 pr-2 hover:bg-accent/40 rounded cursor-pointer transition-colors", itemPy, itemTextSize)}
      style={{ paddingLeft: `${8 + depth * indentPx}px` }}
    >
      {icon}
      <span className="truncate flex-1">{label}</span>
      {!isCompact && <span className="text-[10px] opacity-50 shrink-0">{meta}</span>}
      <div className="hidden items-center gap-1 ml-2 group-hover:flex">
        {onEdit && (
          <button
            onClick={(e) => { e.stopPropagation(); onEdit(); }}
            className="p-0.5 rounded hover:bg-accent/50 hover:text-primary"
            title="Ouvrir"
          >
            <Pencil className="w-3 h-3" />
          </button>
        )}
        {onDelete && (
          <button
            onClick={(e) => { e.stopPropagation(); onDelete(); }}
            className="p-0.5 rounded hover:bg-accent/50 hover:text-destructive"
            title="Supprimer"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        )}
      </div>
    </div>
  );

  const modeIcons: Record<ExplorerMode, typeof Eye> = { standard: Eye, compact: Minimize2, developer: Terminal };
  const modeLabels: Record<ExplorerMode, string> = { standard: "Standard", compact: "Compact", developer: "Développeur" };

  const totalItems = scopedDatasets.length + scopedQueries.length + scopedNotebooks.length + scopedExports.length;
  const activeProject = activeProjectId ? folders.find(f => f.id === activeProjectId) : null;

  return (
    <div className="h-full flex flex-col">
      <div className="flex items-center gap-2 px-3 py-2 border-b border-border shrink-0">
        <Database className="w-4 h-4 text-primary" />
        <span className="text-xs font-semibold text-foreground uppercase tracking-wider flex-1">Explorateur</span>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="p-1 rounded hover:bg-accent/60 text-muted-foreground hover:text-foreground transition-colors" title="Mode d'affichage">
              {(() => { const Icon = modeIcons[mode]; return <Icon className="w-3.5 h-3.5" />; })()}
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="right" align="start" className="w-48">
            <div className="px-2 py-1.5 text-[10px] font-semibold text-muted-foreground uppercase">Mode d'affichage</div>
            <DropdownMenuSeparator />
            {(["standard", "compact", "developer"] as ExplorerMode[]).map(m => {
              const Icon = modeIcons[m];
              return (
                <DropdownMenuItem key={m} onClick={() => setMode(m)} className={cn(mode === m && "bg-accent")}>
                  <Icon className="w-3.5 h-3.5 mr-2" />
                  <div className="flex flex-col">
                    <span className="text-xs font-medium">{modeLabels[m]}</span>
                    <span className="text-[10px] text-muted-foreground">
                      {m === "standard" ? "Vue arborescente classique" : m === "compact" ? "Affichage réduit" : "Architecture projet complète"}
                    </span>
                  </div>
                </DropdownMenuItem>
              );
            })}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {activeProject && (
        <div className="px-3 py-1.5 border-b border-border bg-primary/5 text-[10px] font-medium text-primary truncate">
          ◉ Projet actif : {activeProject.name}
        </div>
      )}
      {!activeProject && (
        <div className="px-3 py-1.5 border-b border-border bg-muted/30 text-[10px] font-medium text-muted-foreground truncate">
          Aucun projet actif — vue globale
        </div>
      )}

      <div className="flex-1 flex flex-col overflow-hidden">
        {isDev && !activeProject && (
          <PanelGroup direction="vertical">
            <Panel defaultSize={60} minSize={30}>
              <div className="overflow-y-auto px-1 py-2 h-full">
                <button
                  onClick={() => onSelectFolder(null)}
                  className={cn(
                    "flex items-center gap-2 w-full px-3 py-1.5 rounded text-xs transition-colors mb-1",
                    selectedFolder === null ? "bg-accent text-accent-foreground font-medium" : "text-muted-foreground hover:bg-accent/50"
                  )}
                >
                  <Database className="w-3.5 h-3.5" />
                  <span>{activeProject ? "Tous les éléments du projet" : "Tout afficher"}</span>
                  <span className="ml-auto text-[10px] opacity-60">{totalItems}</span>
                </button>

                <div className="mb-2">
                  <div className="flex items-center gap-1 px-2 mb-1.5 flex-wrap">
                    <Badge variant="outline" className="text-[9px] h-4 px-1.5 gap-0.5"><Table2 className="w-2.5 h-2.5" />{totalDs}</Badge>
                    <Badge variant="outline" className="text-[9px] h-4 px-1.5 gap-0.5"><BookOpen className="w-2.5 h-2.5" />{totalNb}</Badge>
                    <Badge variant="outline" className="text-[9px] h-4 px-1.5 gap-0.5"><FileCode2 className="w-2.5 h-2.5" />{totalQ}</Badge>
                    <Badge variant="outline" className="text-[9px] h-4 px-1.5 gap-0.5"><GitFork className="w-2.5 h-2.5" />{totalPl}</Badge>
                  </div>
                  {Object.entries(PROJECT_STRUCTURE).map(([name, conf]) =>
                    renderProjectFolder(name, name, 0, undefined, conf.children)
                  )}
                  <div className={cn("flex items-center gap-1.5 pr-2 hover:bg-accent/40 rounded cursor-pointer transition-colors", itemPy, itemTextSize)} style={{ paddingLeft: "8px" }}>
                    <Package className="w-3 h-3 shrink-0 text-muted-foreground" />
                    <span className="truncate flex-1">package.json</span>
                  </div>
                  <div className={cn("flex items-center gap-1.5 pr-2 hover:bg-accent/40 rounded cursor-pointer transition-colors", itemPy, itemTextSize)} style={{ paddingLeft: "8px" }}>
                    <Cog className="w-3 h-3 shrink-0 text-muted-foreground" />
                    <span className="truncate flex-1">.env</span>
                  </div>
                </div>
              </div>
            </Panel>
            <PanelResizeHandle className="h-1 bg-border hover:bg-primary/30 transition-colors cursor-row-resize" />
            <Panel defaultSize={40} minSize={20}>
              <div className="overflow-y-auto px-1 py-2 h-full">
                <div className="px-2 mb-1.5">
                  <span className="text-[9px] font-semibold text-muted-foreground uppercase tracking-widest">Dossiers utilisateur</span>
                </div>
                {rootFolders.map(f => renderFolder(f))}
              </div>
            </Panel>
          </PanelGroup>
        )}

        {!isDev && (
          <div className="overflow-y-auto px-1 py-2 h-full">
            <button
              onClick={() => onSelectFolder(null)}
              className={cn(
                "flex items-center gap-2 w-full px-3 py-1.5 rounded text-xs transition-colors mb-1",
                selectedFolder === null ? "bg-accent text-accent-foreground font-medium" : "text-muted-foreground hover:bg-accent/50"
              )}
            >
              <Database className="w-3.5 h-3.5" />
              <span>{activeProject ? "Tous les éléments du projet" : "Tout afficher"}</span>
              <span className="ml-auto text-[10px] opacity-60">{totalItems}</span>
            </button>
            {rootFolders.map(f => renderFolder(f))}
          </div>
        )}

        {isDev && activeProject && (
          <div className="overflow-y-auto px-1 py-2 h-full">
            <button
              onClick={() => onSelectFolder(null)}
              className={cn(
                "flex items-center gap-2 w-full px-3 py-1.5 rounded text-xs transition-colors mb-1",
                selectedFolder === null ? "bg-accent text-accent-foreground font-medium" : "text-muted-foreground hover:bg-accent/50"
              )}
            >
              <Database className="w-3.5 h-3.5" />
              <span>{activeProject ? "Tous les éléments du projet" : "Tout afficher"}</span>
              <span className="ml-auto text-[10px] opacity-60">{totalItems}</span>
            </button>
            {rootFolders.map(f => renderFolder(f))}
          </div>
        )}
      </div>
    </div>
  );
}

function inferType(rows: any[][], colIndex: number): string {
  if (rows.length === 0) return "TEXT";
  const sample = rows.slice(0, 20).map(r => r[colIndex]);
  const nonEmpty = sample.filter(v => v != null && v !== "");
  if (nonEmpty.length === 0) return "NULL";
  if (nonEmpty.every(v => !isNaN(Number(v)))) {
    return nonEmpty.some(v => String(v).includes(".")) ? "FLOAT" : "INT";
  }
  if (nonEmpty.every(v => !isNaN(Date.parse(String(v))))) return "DATE";
  return "VARCHAR";
}
