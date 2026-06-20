import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import AppLayout from "@/components/AppLayout";
import { useApp, type SavedNotebook } from "@/context/AppContext";
import { Button } from "@/components/ui/button";
import {
  Plus, PlayCircle, FolderOpen, FileCode2, Pencil, Code2, Type,
  Eraser, FastForward, ChevronsDown,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import NotebookCellComponent, {
  type NotebookCell,
  type CellLanguage,
} from "@/components/notebook/NotebookCellComponent";
import { usePyodide } from "@/hooks/usePyodide";
import { useSqlIntelligence } from "@/hooks/useSqlIntelligence";
import { cn } from "@/lib/utils";

function createCell(language: CellLanguage = "sql", code = ""): NotebookCell {
  return {
    id: crypto.randomUUID(),
    language,
    code,
    result: null,
    columns: [],
    stdout: null,
    error: null,
    executionTime: null,
    isRunning: false,
    executionCount: null,
    installingPackage: null,
    installLogs: [],
  };
}

export default function SqlEditor() {
  const { datasets, addQuery, runSql, runSqlAsync, sqlEngine, setSqlEngine, notebooks, addNotebook, updateNotebook, queries, updateQuery, folders, activeNotebookId, setActiveNotebook, activeQueryId, setActiveQueryId, addExportedFile, activeProjectId } = useApp();
  const { runPython, installedPackages } = usePyodide();
  const intel = useSqlIntelligence();

  const [cells, setCells] = useState<NotebookCell[]>([
    createCell("sql", "-- Écrivez votre requête SQL ici\n-- Exemple: SELECT * FROM [nom_du_dataset] LIMIT 10"),
  ]);
  const [activeCell, setActiveCell] = useState(cells[0].id);
  const [saveName, setSaveName] = useState("");
  const [currentNotebookId, setCurrentNotebookId] = useState<string | null>(null);
  const [showNotebookList, setShowNotebookList] = useState(false);
  const [saveFolderId, setSaveFolderId] = useState<string | undefined>(undefined);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved">("idle");
  const execCounterRef = useRef(0);
  const saveTimeoutRef = useRef<NodeJS.Timeout>();
  const lastSavedCellsRef = useRef<string>(JSON.stringify(cells));

  const [currentQueryId, setCurrentQueryId] = useState<string | null>(null);
  const [currentItemType, setCurrentItemType] = useState<"notebook" | "query" | null>(null);

  const loadNotebook = useCallback((nb: SavedNotebook) => {
    const loadedCells = nb.cells.map((c) => createCell(c.language, c.code));
    if (loadedCells.length === 0) loadedCells.push(createCell());
    setCells(loadedCells);
    setActiveCell(loadedCells[0].id);
    setCurrentNotebookId(nb.id);
    setCurrentQueryId(null);
    setCurrentItemType("notebook");
    setSaveName(nb.name);
    setSaveFolderId(nb.folderId);
    setShowNotebookList(false);
    execCounterRef.current = 0;
    lastSavedCellsRef.current = JSON.stringify(loadedCells.map((c) => ({ id: c.id, language: c.language, code: c.code })));
  }, []);

  const loadQuery = useCallback((queryId: string) => {
    const query = queries.find((q) => q.id === queryId);
    if (!query) return;
    const loadedCell = createCell("sql", query.sql);
    setCells([loadedCell]);
    setActiveCell(loadedCell.id);
    setCurrentNotebookId(null);
    setCurrentQueryId(query.id);
    setCurrentItemType("query");
    setSaveName(query.name);
    setSaveFolderId(query.folderId);
    setShowNotebookList(false);
    setActiveNotebook(null);
    execCounterRef.current = 0;
    lastSavedCellsRef.current = JSON.stringify([{ id: loadedCell.id, language: "sql", code: query.sql }]);
  }, [queries]);

  // Load active notebook only when the selected notebook changes.
  useEffect(() => {
    if (!activeNotebookId || notebooks.length === 0) return;
    if (activeNotebookId === currentNotebookId) return;

    const activeNotebook = notebooks.find((nb) => nb.id === activeNotebookId);
    if (activeNotebook) {
      loadNotebook(activeNotebook);
    }
  }, [activeNotebookId, notebooks, loadNotebook, currentNotebookId]);

  useEffect(() => {
    if (!activeQueryId || queries.length === 0) return;
    if (activeQueryId === currentQueryId) return;
    loadQuery(activeQueryId);
  }, [activeQueryId, queries, loadQuery, currentQueryId]);

  useEffect(() => {
    if (!currentQueryId || queries.length === 0) return;
    const activeQuery = queries.find((q) => q.id === currentQueryId);
    if (!activeQuery) {
      const c = createCell("sql", "");
      setCells([c]);
      setActiveCell(c.id);
      setCurrentQueryId(null);
      setSaveName("");
      setSaveFolderId(undefined);
      setShowNotebookList(false);
      setActiveQueryId(null);
      execCounterRef.current = 0;
      return;
    }
    if (activeQuery.name !== saveName) {
      setSaveName(activeQuery.name);
    }
    if (activeQuery.folderId !== saveFolderId) {
      setSaveFolderId(activeQuery.folderId);
    }
  }, [queries, currentQueryId, saveName, saveFolderId, setActiveQueryId]);

  // Sync with external changes to the currently active notebook
  useEffect(() => {
    if (!currentNotebookId || notebooks.length === 0) return;
    const activeNotebook = notebooks.find((nb) => nb.id === currentNotebookId);
    if (!activeNotebook) {
      // Notebook was deleted externally - reset to blank
      const c = createCell("sql", "");
      setCells([c]);
      setActiveCell(c.id);
      setCurrentNotebookId(null);
      setSaveName("");
      setSaveFolderId(undefined);
      setShowNotebookList(false);
      setActiveNotebook(null);
      execCounterRef.current = 0;
      return;
    }
    // Update name and folder if changed externally (but keep cells from editor to avoid losing changes)
    if (activeNotebook.name !== saveName) {
      setSaveName(activeNotebook.name);
    }
    if (activeNotebook.folderId !== saveFolderId) {
      setSaveFolderId(activeNotebook.folderId);
    }
  }, [notebooks, currentNotebookId, saveName, saveFolderId]);

  const runCellById = useCallback(
    async (cellId: string) => {
      // capture current cell snapshot
      let cell: NotebookCell | undefined;
      setCells((prev) => {
        cell = prev.find((c) => c.id === cellId);
        return prev;
      });
      if (!cell) return;
      if (cell.language === "markdown") return;

      setCells((prev) => prev.map((c) => (c.id === cellId ? { ...c, isRunning: true, installLogs: [], installingPackage: null, stdout: null, error: null } : c)));

      if (cell.language === "sql") {
        const start = performance.now();
        const { result, columns, error } = await runSqlAsync(cell.code);
        const elapsed = performance.now() - start;
        execCounterRef.current += 1;
        const count = execCounterRef.current;
        setCells((prev) =>
          prev.map((c) =>
            c.id === cellId
              ? { ...c, result: error ? null : result, columns: error ? [] : columns, error, stdout: null, executionTime: elapsed, isRunning: false, executionCount: count }
              : c
          )
        );
      } else {
        const start = performance.now();
        const updateInstallState = (status: string | null, lines: string[]) => {
          setCells((prev) =>
            prev.map((c) =>
              c.id === cellId
                ? {
                    ...c,
                    installingPackage: status,
                    installLogs: [...(c.installLogs || []), ...lines].slice(-50),
                  }
                : c
            )
          );
        };

        try {
          const dsInfo = datasets.map((ds) => ({ name: ds.name, headers: ds.headers, rows: ds.rows }));
          const { stdout, result, columns } = await runPython(cell.code, dsInfo, updateInstallState);
          const elapsed = performance.now() - start;
          execCounterRef.current += 1;
          const count = execCounterRef.current;
          setCells((prev) =>
            prev.map((c) =>
              c.id === cellId
                ? {
                    ...c,
                    result: result.length > 0 ? result : null,
                    columns,
                    stdout: stdout || null,
                    error: null,
                    executionTime: elapsed,
                    isRunning: false,
                    executionCount: count,
                    installingPackage: null,
                  }
                : c
            )
          );
        } catch (e: any) {
          const elapsed = performance.now() - start;
          execCounterRef.current += 1;
          const count = execCounterRef.current;
          setCells((prev) =>
            prev.map((c) =>
              c.id === cellId
                ? { ...c, result: null, columns: [], stdout: null, error: e.message || String(e), executionTime: elapsed, isRunning: false, executionCount: count }
                : c
            )
          );
        }
      }
    },
    [runSqlAsync, runPython, datasets]
  );

  const runAllCells = useCallback(async () => {
    for (const cell of cells) await runCellById(cell.id);
  }, [cells, runCellById]);

  const runAbove = useCallback(async (id: string) => {
    const idx = cells.findIndex((c) => c.id === id);
    for (let i = 0; i < idx; i++) await runCellById(cells[i].id);
  }, [cells, runCellById]);

  const runBelow = useCallback(async (id: string) => {
    const idx = cells.findIndex((c) => c.id === id);
    for (let i = idx; i < cells.length; i++) await runCellById(cells[i].id);
  }, [cells, runCellById]);

  const insertCell = useCallback((index: number, language: CellLanguage = "sql") => {
    const c = createCell(language, "");
    setCells((prev) => {
      const next = [...prev];
      next.splice(index, 0, c);
      return next;
    });
    setActiveCell(c.id);
  }, []);

  const insertAfter = useCallback((id: string, language: CellLanguage = "sql") => {
    const idx = cells.findIndex((c) => c.id === id);
    insertCell(idx + 1, language);
  }, [cells, insertCell]);

  const removeCell = (id: string) => {
    if (cells.length <= 1) return;
    setCells((prev) => prev.filter((c) => c.id !== id));
  };

  const updateCellCode = (id: string, code: string) => {
    setCells((prev) => prev.map((c) => (c.id === id ? { ...c, code } : c)));
  };

  const toggleLanguage = (id: string) => {
    setCells((prev) =>
      prev.map((c) => {
        if (c.id !== id) return c;
        const next: CellLanguage = c.language === "sql" ? "python" : c.language === "python" ? "markdown" : "sql";
        return { ...c, language: next };
      })
    );
  };

  const moveCell = (id: string, dir: -1 | 1) => {
    setCells((prev) => {
      const idx = prev.findIndex((c) => c.id === id);
      const j = idx + dir;
      if (idx < 0 || j < 0 || j >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[j]] = [next[j], next[idx]];
      return next;
    });
  };

  const duplicateCell = (id: string) => {
    setCells((prev) => {
      const idx = prev.findIndex((c) => c.id === id);
      if (idx < 0) return prev;
      const orig = prev[idx];
      const copy = createCell(orig.language, orig.code);
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      return next;
    });
  };

  const clearOutput = (id: string) => {
    setCells((prev) => prev.map((c) =>
      c.id === id ? { ...c, result: null, columns: [], stdout: null, error: null, executionTime: null, executionCount: null } : c
    ));
  };

  const clearAllOutputs = () => {
    setCells((prev) => prev.map((c) => ({ ...c, result: null, columns: [], stdout: null, error: null, executionTime: null, executionCount: null })));
    execCounterRef.current = 0;
  };

  const activeCellData = useMemo(() => cells.find((c) => c.id === activeCell), [cells, activeCell]);

  const insertSnippetInActiveCell = useCallback((snippet: string) => {
    if (!activeCellData) return;
    updateCellCode(
      activeCellData.id,
      `${activeCellData.code?.trim() ? `${activeCellData.code.trim()}\n\n` : ""}${snippet}`
    );
    setActiveCell(activeCellData.id);
  }, [activeCellData, updateCellCode]);

  const runAndAdvance = useCallback(async (id: string) => {
    await runCellById(id);
    setCells((prev) => {
      const idx = prev.findIndex((c) => c.id === id);
      if (idx < 0) return prev;
      if (idx === prev.length - 1) {
        const c = createCell(prev[idx].language, "");
        setActiveCell(c.id);
        return [...prev, c];
      }
      setActiveCell(prev[idx + 1].id);
      return prev;
    });
  }, [runCellById]);

  const runAndInsertBelow = useCallback(async (id: string) => {
    await runCellById(id);
    setCells((prev) => {
      const idx = prev.findIndex((c) => c.id === id);
      if (idx < 0) return prev;
      const c = createCell(prev[idx].language, "");
      const next = [...prev];
      next.splice(idx + 1, 0, c);
      setActiveCell(c.id);
      return next;
    });
  }, [runCellById]);

  const exportCellResult = useCallback((cellId: string) => {
    const cell = cells.find((c) => c.id === cellId);
    if (!cell || !cell.result || cell.columns.length === 0) return;
    const stamp = new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-");
    const safeName = saveName.trim() || "notebook";
    const baseName = safeName.replace(/\.[^.]+$/, "").replace(/\s+/g, "_");
    const index = cells.findIndex((c) => c.id === cellId) + 1;
    const exportName = `${baseName}_cell${index}_${stamp}.csv`;
    addExportedFile(exportName, activeProjectId || "default", "csv", cell.result, cell.columns);
  }, [cells, addExportedFile, activeProjectId, saveName]);

  // Global keyboard shortcuts (Colab-like)
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const inEditor = target.closest(".cm-editor") || target.tagName === "TEXTAREA" || target.tagName === "INPUT";
      if (inEditor) return;
      if (e.key === "a" && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        const idx = cells.findIndex((c) => c.id === activeCell);
        insertCell(Math.max(0, idx), "sql");
      } else if (e.key === "b" && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        const idx = cells.findIndex((c) => c.id === activeCell);
        insertCell(idx + 1, "sql");
      } else if (e.key === "m") {
        const idx = cells.findIndex((c) => c.id === activeCell);
        if (idx >= 0 && cells[idx].language !== "markdown") {
          setCells((prev) => prev.map((c) => c.id === activeCell ? { ...c, language: "markdown" } : c));
        }
      } else if (e.key === "y") {
        const idx = cells.findIndex((c) => c.id === activeCell);
        if (idx >= 0 && cells[idx].language === "markdown") {
          setCells((prev) => prev.map((c) => c.id === activeCell ? { ...c, language: "sql" } : c));
        }
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [cells, activeCell, insertCell]);

  // Auto-save with debounce
  useEffect(() => {
    const cellsJson = JSON.stringify(cells.map((c) => ({ id: c.id, language: c.language, code: c.code })));
    if (cellsJson === lastSavedCellsRef.current) return;

    // Clear existing timeout
    if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);

    // Set saving state
    setSaveStatus("saving");

    // Debounce: save after 1.5 seconds of inactivity
    saveTimeoutRef.current = setTimeout(() => {
      const cellsData = cells.map((c) => ({ id: c.id, language: c.language, code: c.code }));
      
      // Generate notebook/query name if not already named
      const itemName = saveName.trim() || `Sans titre - ${new Date().toLocaleDateString("fr-FR")}`;
      setSaveName(itemName);

      if (currentQueryId) {
        updateQuery(currentQueryId, { name: itemName, sql: cellsData[0]?.code || "", folderId: saveFolderId });
        if (activeQueryId !== currentQueryId) {
          setActiveQueryId(currentQueryId);
        }
      } else if (currentNotebookId) {
        // Update existing notebook
        updateNotebook(currentNotebookId, { name: itemName, cells: cellsData, folderId: saveFolderId });
        // Keep activeNotebookId in sync
        if (activeNotebookId !== currentNotebookId) {
          setActiveNotebook(currentNotebookId);
        }
      } else {
        // Create new notebook
        const nb = addNotebook({ name: itemName, cells: cellsData, folderId: saveFolderId });
        setCurrentNotebookId(nb.id);
        setCurrentItemType("notebook");
        // Set as active notebook to maintain consistency
        setActiveNotebook(nb.id);
      }

      lastSavedCellsRef.current = cellsJson;
      setSaveStatus("saved");

      // Reset to idle after 2 seconds
      setTimeout(() => setSaveStatus("idle"), 2000);
    }, 1500);

    return () => {
      if (saveTimeoutRef.current) clearTimeout(saveTimeoutRef.current);
    };
  }, [cells, saveName, saveFolderId, currentNotebookId, currentQueryId, activeNotebookId, activeQueryId, addNotebook, updateNotebook, updateQuery, setActiveNotebook, setActiveQueryId]);

  const newNotebook = () => {
    const c = createCell("sql", "");
    setCells([c]);
    setActiveCell(c.id);
    setCurrentNotebookId(null);
    setCurrentQueryId(null);
    setCurrentItemType(null);
    setSaveName("");
    setSaveFolderId(undefined);
    setShowNotebookList(false);
    setActiveNotebook(null); // Clear active notebook to start fresh
    setActiveQueryId(null);
    execCounterRef.current = 0;
    lastSavedCellsRef.current = JSON.stringify([{ id: c.id, language: "sql", code: "" }]);
  };

  // Insertion strip rendered between cells
  const InsertStrip = ({ index }: { index: number }) => (
    <div className="relative h-4 group/strip">
      <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 flex items-center justify-center gap-1 opacity-0 group-hover/strip:opacity-100 transition-opacity">
        <div className="flex-1 h-px bg-border" />
        <button
          onClick={() => insertCell(index, "sql")}
          className="flex items-center gap-1 px-2 py-1 rounded-full text-[11px] bg-card border border-border shadow-sm hover:border-primary hover:text-primary transition-colors"
          title="Insérer une cellule de code"
        >
          <Code2 className="w-3 h-3" /> + Code
        </button>
        <button
          onClick={() => insertCell(index, "markdown")}
          className="flex items-center gap-1 px-2 py-1 rounded-full text-[11px] bg-card border border-border shadow-sm hover:border-primary hover:text-primary transition-colors"
          title="Insérer une cellule de texte"
        >
          <Type className="w-3 h-3" /> + Texte
        </button>
        <div className="flex-1 h-px bg-border" />
      </div>
    </div>
  );

  return (
    <AppLayout
      title="Code Editor"
      subtitle={currentNotebookId ? `📓 ${saveName}` : "Notebook interactif — SQL, Python, Markdown — Ctrl/Shift/Alt+Entrée"}
      actions={
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setShowNotebookList(!showNotebookList)}>
            <FolderOpen className="w-3.5 h-3.5 mr-1.5" />
            Notebooks
            {notebooks.length > 0 && (
              <span className="ml-1.5 px-1.5 py-0.5 text-[10px] bg-primary/10 text-primary rounded-full">
                {notebooks.length}
              </span>
            )}
          </Button>
          <Button variant="outline" size="sm" onClick={runAllCells} title="Tout exécuter">
            <PlayCircle className="w-3.5 h-3.5 mr-1.5" />
            Run All
          </Button>
          <Button variant="outline" size="sm" onClick={clearAllOutputs} title="Effacer toutes les sorties">
            <Eraser className="w-3.5 h-3.5 mr-1.5" />
            Clear
          </Button>
          <div className="flex items-center gap-2 px-2.5 py-1.5 text-[12px] rounded-md">
            {saveStatus === "saving" && (
              <div className="flex items-center gap-1.5 text-amber-600 dark:text-amber-500">
                <div className="w-2 h-2 rounded-full bg-amber-600 dark:bg-amber-500 animate-pulse" />
                Enregistrement...
              </div>
            )}
            {saveStatus === "saved" && (
              <div className="flex items-center gap-1.5 text-green-600 dark:text-green-500">
                <div className="w-2 h-2 rounded-full bg-green-600 dark:bg-green-500" />
                Enregistré
              </div>
            )}
            {saveStatus === "idle" && currentNotebookId && (
              <div className="text-muted-foreground text-[11px]">
                Modifications enregistrées
              </div>
            )}
          </div>
          <Button variant="default" size="sm" onClick={() => insertCell(cells.length, "sql")}> 
            <Plus className="w-3.5 h-3.5 mr-1.5" />
            Cellule
          </Button>
        </div>
      }
    >
      <div className="max-w-5xl space-y-1">
        {/* Notebook list panel */}
        <AnimatePresence>
          {showNotebookList && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden mb-4"
            >
              <div className="surface-elevated rounded-lg border border-border">
                <div className="flex items-center justify-between px-4 py-2.5 border-b border-border">
                  <h3 className="text-sm font-semibold text-foreground">Notebooks sauvegardés</h3>
                  <Button variant="outline" size="sm" onClick={newNotebook}>
                    <Plus className="w-3.5 h-3.5 mr-1.5" /> Nouveau
                  </Button>
                </div>
                {notebooks.length === 0 ? (
                  <p className="px-4 py-6 text-sm text-muted-foreground text-center">Aucun notebook sauvegardé</p>
                ) : (
                  <div className="divide-y divide-border max-h-[200px] overflow-y-auto">
                    {notebooks.map((nb) => (
                      <button
                        key={nb.id}
                        onClick={() => loadNotebook(nb)}
                        className={cn(
                          "flex items-center gap-3 px-4 py-2.5 hover:bg-accent/30 transition-colors w-full text-left",
                          currentNotebookId === nb.id && "bg-accent/50"
                        )}
                      >
                        <FileCode2 className="w-4 h-4 text-primary shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-foreground truncate">{nb.name}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {nb.cells.length} cellules · modifié {nb.updatedAt.toLocaleDateString("fr-FR")}
                          </p>
                        </div>
                        <Pencil className="w-3.5 h-3.5 text-muted-foreground" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

          {/* Join helper panel temporarily removed for syntax debug */}

        {/* Cells with insertion strips */}
        <div>
          <InsertStrip index={0} />
          {cells.map((cell, index) => (
            <div key={cell.id}>
              <div className="flex items-start gap-1">
                <div className="flex-1 min-w-0">
                  <NotebookCellComponent
                    cell={cell}
                    index={index}
                    isActive={activeCell === cell.id}
                    canDelete={cells.length > 1}
                    onRun={runCellById}
                    onRemove={removeCell}
                    onUpdateCode={updateCellCode}
                    onSetActive={setActiveCell}
                    onToggleLanguage={toggleLanguage}
                    onMoveUp={(id) => moveCell(id, -1)}
                    onMoveDown={(id) => moveCell(id, 1)}
                    onDuplicate={duplicateCell}
                    onClearOutput={clearOutput}
                    onRunAndAdvance={runAndAdvance}
                    onRunAndInsertBelow={runAndInsertBelow}
                    sqlSchema={intel.schema}
                    sqlColumnTypes={intel.columnTypes}
                    sqlSnippets={intel.snippets}
                    sqlRelations={intel.relations}
                    sqlViews={intel.views.map((v) => v.name)}
                  />
                </div>
                {/* Per-cell quick run-above/run-below */}
                {activeCell === cell.id && cell.language !== "markdown" && (
                  <div className="flex flex-col gap-1 mt-1">
                    <Button variant="ghost" size="sm" className="h-7 w-7 p-0" title="Exécuter cette cellule et au-dessus"
                      onClick={() => runAbove(cell.id).then(() => runCellById(cell.id))}>
                      <FastForward className="w-3 h-3 -rotate-90" />
                    </Button>
                    <Button variant="ghost" size="sm" className="h-7 w-7 p-0" title="Exécuter cette cellule et en dessous"
                      onClick={() => runBelow(cell.id)}>
                      <ChevronsDown className="w-3 h-3" />
                    </Button>
                  </div>
                )}
              </div>
              <InsertStrip index={index + 1} />
            </div>
          ))}
        </div>

        {/* Footer hint */}
        <div className="mt-4 px-3 py-2 rounded-md bg-muted/30 border border-border text-[11px] text-muted-foreground">
          <strong className="text-foreground">Raccourcis :</strong> Ctrl+Entrée (exécuter) · Shift+Entrée (exécuter & suivante) · Alt+Entrée (exécuter & insérer) ·
          <span className="ml-1"><kbd className="px-1 bg-card border border-border rounded">A</kbd> insérer au-dessus ·
          <kbd className="px-1 bg-card border border-border rounded ml-1">B</kbd> en-dessous ·
          <kbd className="px-1 bg-card border border-border rounded ml-1">M</kbd> markdown ·
          <kbd className="px-1 bg-card border border-border rounded ml-1">Y</kbd> code</span>
        </div>
      </div>
    </AppLayout>
  );
}
