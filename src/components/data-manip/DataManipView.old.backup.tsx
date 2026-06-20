import { useEffect, useMemo, useState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { Pagination } from "@/components/ui/pagination";
import { Card } from "@/components/ui/card";
import { useDataSources } from "@/hooks/useDataSources";
import { useApp } from "@/context/AppContext";
import { secureFetch } from "@/lib/api";
import Papa from "papaparse";
import type { DataSource } from "@/components/bi/DataSourceManager";
import { Download, ChevronDown, Database, Copy, Scissors, Clipboard, Bold, Italic, Underline, AlignLeft, AlignCenter, AlignRight, X, Undo2, Redo2 } from "lucide-react";

type Row = Record<string, any>;
type CellSelection = { rowIdx: number; colIdx: number };
type CellFormat = {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  textColor?: string;
  backgroundColor?: string;
  align?: 'left' | 'center' | 'right';
  numberFormat?: 'general' | 'number' | 'percent' | 'currency';
};
type CellFormats = Record<string, CellFormat>;

function computeStats(rows: Row[], headers: string[]) {
  const stats: Record<string, any> = {};
  headers.forEach((h) => {
    const vals = rows.map((r) => r[h]).filter((v) => v !== null && v !== undefined && v !== "");
    const numeric = vals.map((v) => Number(v)).filter((n) => !isNaN(n));
    stats[h] = {
      count: vals.length,
      unique: new Set(vals.map((v) => String(v))).size,
      missing: rows.length - vals.length,
      mean: numeric.length ? numeric.reduce((a, b) => a + b, 0) / numeric.length : null,
      min: numeric.length ? Math.min(...numeric) : null,
      max: numeric.length ? Math.max(...numeric) : null,
    };
  });
  return stats;
}

function formatLabel(name: string) {
  const label = String(name).replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  return label
    .split(' ')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export default function DataManipView() {
  const { sources, fetchTables } = useDataSources();
  const { datasets } = useApp();
  const [rawRows, setRawRows] = useState<Row[]>([]);
  const [headers, setHeaders] = useState<string[]>([]);
  const [sourceName, setSourceName] = useState<string>('');
  const [sourceKind, setSourceKind] = useState<"database" | "local" | "catalog">("database");
  const [selectedSourceId, setSelectedSourceId] = useState<string>("");
  const [selectedCatalogId, setSelectedCatalogId] = useState<string>("");
  const [dbTables, setDbTables] = useState<string[]>([]);
  const [selectedTable, setSelectedTable] = useState<string>("");
  const [tablesLoading, setTablesLoading] = useState(false);
  const [tableLoading, setTableLoading] = useState(false);
  const [tableError, setTableError] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [filterQuery, setFilterQuery] = useState<string>("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [preprocTrim, setPreprocTrim] = useState(true);
  const [editedRows, setEditedRows] = useState<Row[]>([]);
  const [columnFilters, setColumnFilters] = useState<Record<string, Array<string>>>({});
  const [openFilterCol, setOpenFilterCol] = useState<string | null>(null);
  const [columnStats, setColumnStats] = useState<Record<string, string[]>>({});

  // Cell Selection and Editing
  const [selectedCells, setSelectedCells] = useState<Set<string>>(new Set());
  const [selectionStart, setSelectionStart] = useState<CellSelection | null>(null);
  const [editingCell, setEditingCell] = useState<string | null>(null);
  const [editValue, setEditValue] = useState<string>("");
  const [clipboard, setClipboard] = useState<{ data: string; mode: 'copy' | 'cut' } | null>(null);
  const [copySuccess, setCopySuccess] = useState(false);
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' } | null>(null);
  
  // Cell formatting and history
  const [cellFormats, setCellFormats] = useState<CellFormats>({});
  const [history, setHistory] = useState<Array<{ rows: Row[]; formats: CellFormats }>>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  
  // Current formatting toolbar state
  const [currentFormat, setCurrentFormat] = useState<CellFormat>({});

  const workerRef = useRef<Worker | null>(null);

  // Helper functions for selection
  const getCellKey = (rowIdx: number, colIdx: number) => `${rowIdx},${colIdx}`;
  const parseCellKey = (key: string) => {
    const [r, c] = key.split(',').map(Number);
    return { rowIdx: r, colIdx: c };
  };

  // Convert row/col to Excel reference (A1, B2, etc)
  const getExcelRef = (rowIdx: number, colIdx: number) => {
    let col = '';
    let n = colIdx + 1;
    while (n > 0) {
      const mod = (n - 1) % 26;
      col = String.fromCharCode(65 + mod) + col;
      n = Math.floor((n - 1) / 26);
    }
    return col + (rowIdx + 1);
  };

  // Save state to history for undo/redo
  const saveToHistory = (rows: Row[], formats: CellFormats) => {
    const newHistory = history.slice(0, historyIndex + 1);
    newHistory.push({ rows: rows.map(r => ({ ...r })), formats: { ...formats } });
    setHistory(newHistory);
    setHistoryIndex(newHistory.length - 1);
  };

  // Undo
  const handleUndo = () => {
    if (historyIndex > 0) {
      const previousState = history[historyIndex - 1];
      setEditedRows(previousState.rows);
      setCellFormats(previousState.formats);
      setHistoryIndex(historyIndex - 1);
    }
  };

  // Redo
  const handleRedo = () => {
    if (historyIndex < history.length - 1) {
      const nextState = history[historyIndex + 1];
      setEditedRows(nextState.rows);
      setCellFormats(nextState.formats);
      setHistoryIndex(historyIndex + 1);
    }
  };

  // Apply format to selected cells
  const applyFormatToSelected = (format: Partial<CellFormat>) => {
    if (selectedCells.size === 0) return;
    const newFormats = { ...cellFormats };
    Array.from(selectedCells).forEach((cellKey) => {
      newFormats[cellKey] = { ...newFormats[cellKey], ...format };
    });
    setCellFormats(newFormats);
    setCurrentFormat({ ...currentFormat, ...format });
  };

  // Toggle bold
  const toggleBold = () => {
    const newBold = !currentFormat.bold;
    applyFormatToSelected({ bold: newBold });
  };

  // Toggle italic
  const toggleItalic = () => {
    const newItalic = !currentFormat.italic;
    applyFormatToSelected({ italic: newItalic });
  };

  // Toggle underline
  const toggleUnderline = () => {
    const newUnderline = !currentFormat.underline;
    applyFormatToSelected({ underline: newUnderline });
  };

  // Set text color
  const setTextColor = (color: string) => {
    applyFormatToSelected({ textColor: color });
  };

  // Set background color
  const setBackgroundColor = (color: string) => {
    applyFormatToSelected({ backgroundColor: color });
  };

  // Set alignment
  const setAlignment = (align: 'left' | 'center' | 'right') => {
    applyFormatToSelected({ align });
  };

  // Set number format
  const setNumberFormat = (format: 'general' | 'number' | 'percent' | 'currency') => {
    applyFormatToSelected({ numberFormat: format });
  };

  // Format cell value based on format
  const formatCellValue = (value: any, format?: CellFormat): string => {
    if (value === null || value === undefined || value === '') return '';
    const num = Number(value);
    if (!format?.numberFormat || isNaN(num)) return String(value);
    
    switch (format.numberFormat) {
      case 'number':
        return num.toFixed(2);
      case 'percent':
        return (num * 100).toFixed(2) + '%';
      case 'currency':
        return num.toLocaleString('fr-FR', { style: 'currency', currency: 'XOF' });
      default:
        return String(value);
    }
  };

  // Select range of cells
  const selectRange = (start: CellSelection, end: CellSelection) => {
    const newSelected = new Set<string>();
    const minRow = Math.min(start.rowIdx, end.rowIdx);
    const maxRow = Math.max(start.rowIdx, end.rowIdx);
    const minCol = Math.min(start.colIdx, end.colIdx);
    const maxCol = Math.max(start.colIdx, end.colIdx);
    
    for (let r = minRow; r <= maxRow; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        newSelected.add(getCellKey(r, c));
      }
    }
    setSelectedCells(newSelected);
  };

  // Handle cell click
  const handleCellClick = (rowIdx: number, colIdx: number, e: React.MouseEvent) => {
    e.stopPropagation();
    const cellKey = getCellKey(rowIdx, colIdx);
    
    if (e.shiftKey && selectionStart) {
      selectRange(selectionStart, { rowIdx, colIdx });
    } else if (e.ctrlKey || e.metaKey) {
      const newSelected = new Set(selectedCells);
      if (newSelected.has(cellKey)) {
        newSelected.delete(cellKey);
      } else {
        newSelected.add(cellKey);
      }
      setSelectedCells(newSelected);
    } else {
      setSelectedCells(new Set([cellKey]));
    }
    
    setSelectionStart({ rowIdx, colIdx });
    setEditingCell(null);
  };

  // Handle double click to edit
  const handleCellDoubleClick = (rowIdx: number, colIdx: number, row: Row) => {
    const cellKey = getCellKey(rowIdx, colIdx);
    const header = headers[colIdx];
    setEditingCell(cellKey);
    setEditValue(String(row[header] ?? ''));
  };

  // Save edited cell
  const saveCellEdit = (rowIdx: number, colIdx: number) => {
    const header = headers[colIdx];
    const source = editedRows.length ? editedRows : rawRows;
    const newRows = [...source];
    if (newRows[rowIdx]) {
      newRows[rowIdx] = { ...newRows[rowIdx], [header]: editValue };
      setEditedRows(newRows);
      saveToHistory(newRows, cellFormats);
    }
    setEditingCell(null);
  };

  // Copy selected cells
  const handleCopy = () => {
    if (selectedCells.size === 0) return;
    
    const source = editedRows.length ? editedRows : rawRows;
    const filteredRows = filtered;
    const copied: string[] = [];
    
    Array.from(selectedCells).forEach(cellKey => {
      const { rowIdx } = parseCellKey(cellKey);
      if (filteredRows[rowIdx]) {
        const rowData = headers.map(h => filteredRows[rowIdx][h] ?? '').join('\t');
        copied.push(rowData);
      }
    });
    
    const clipboardText = copied.join('\n');
    setClipboard({ data: clipboardText, mode: 'copy' });
    navigator.clipboard.writeText(clipboardText).catch(() => {});
    
    // Show success feedback
    setCopySuccess(true);
    setTimeout(() => setCopySuccess(false), 1500);
  };

  // Cut selected cells
  const handleCut = () => {
    if (selectedCells.size === 0) return;
    handleCopy();
    if (clipboard) {
      setClipboard({ ...clipboard, mode: 'cut' });
    }
  };

  // Paste cells
  const handlePaste = () => {
    if (!clipboard || selectedCells.size === 0) return;
    
    const source = editedRows.length ? editedRows : rawRows;
    const newRows = source.map(r => ({ ...r }));
    const startCell = parseCellKey(Array.from(selectedCells)[0]);
    const lines = clipboard.data.split('\n');
    
    lines.forEach((line, i) => {
      const values = line.split('\t');
      const targetRowIdx = startCell.rowIdx + i;
      if (targetRowIdx < newRows.length) {
        values.forEach((val, colIdx) => {
          if (startCell.colIdx + colIdx < headers.length) {
            newRows[targetRowIdx][headers[startCell.colIdx + colIdx]] = val;
          }
        });
      }
    });
    
    setEditedRows(newRows);
  };

  // Clear selected cells
  const handleClear = () => {
    if (selectedCells.size === 0) return;
    
    const source = editedRows.length ? editedRows : rawRows;
    const newRows = source.map(r => ({ ...r }));
    
    Array.from(selectedCells).forEach(cellKey => {
      const { rowIdx, colIdx } = parseCellKey(cellKey);
      if (newRows[rowIdx] && colIdx < headers.length) {
        newRows[rowIdx][headers[colIdx]] = '';
      }
    });
    
    setEditedRows(newRows);
  };

  const loadDbTable = async (source: DataSource, tableName: string) => {
    setTableError(null);
    setTableLoading(true);
    try {
      const response = await secureFetch("/api/datasource/table", {
        method: "POST",
        body: JSON.stringify({
          sourceType: source.type,
          config: source.config,
          table: tableName,
          limit: 200,
        }),
      });
      const data = await response.json();
      if (!response.ok || data.error) {
        throw new Error(data.error || "Impossible de charger la table");
      }
      const rows = data.data?.rows || [];
      setRawRows(rows.map((row: any) => ({ ...row })));
      setHeaders(rows.length > 0 ? Object.keys(rows[0]) : []);
      setEditedRows([]);
      setPage(1);
      setFilterQuery("");
      setSourceName(`${source.name} / ${tableName}`);
    } catch (error: any) {
      setTableError(error?.message || "Impossible de charger la table");
    } finally {
      setTableLoading(false);
    }
  };

  const parseLocalFile = async (file: File) => {
    setFileError(null);
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    try {
      if (ext === 'csv') {
        const parsed = await new Promise<any>((resolve, reject) => {
          Papa.parse(file, {
            header: true,
            skipEmptyLines: true,
            complete: resolve,
            error: reject,
          });
        });
        const rows = parsed.data || [];
        setRawRows(rows.map((row: any) => ({ ...row })));
        setHeaders(rows.length ? Object.keys(rows[0]) : []);
        setSourceName(file.name);
      } else if (ext === 'xlsx' || ext === 'xls') {
        const data = await file.arrayBuffer();
        const XLSX = await import('xlsx');
        const workbook = XLSX.read(data, { type: 'array' });
        const sheet = workbook.Sheets[workbook.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json<Record<string, any>>(sheet, { defval: null });
        setRawRows(rows.map((row) => ({ ...row })));
        setHeaders(rows.length ? Object.keys(rows[0]) : []);
        setSourceName(file.name);
      } else if (ext === 'json') {
        const text = await file.text();
        const json = JSON.parse(text);
        const arr = Array.isArray(json) ? json : [json];
        const headers = Array.from(new Set(arr.flatMap((item: any) => (item && typeof item === 'object' ? Object.keys(item) : []))));
        const rows = arr.map((item: any) => {
          const record: Record<string, any> = {};
          headers.forEach((header) => {
            record[header] = item?.[header] ?? null;
          });
          return record;
        });
        setRawRows(rows);
        setHeaders(headers);
        setSourceName(file.name);
      } else if (ext === 'txt') {
        const text = await file.text();
        const lines = text.split(/\r?\n/).filter((line) => line !== '');
        const rows = lines.map((line, index) => ({ line, index: index + 1 }));
        setRawRows(rows);
        setHeaders(['index', 'line']);
        setSourceName(file.name);
      } else {
        throw new Error('Format non supporté. Utilisez CSV, Excel, JSON ou TXT.');
      }
      setEditedRows([]);
      setPage(1);
      setFilterQuery("");
      setColumnFilters({});
      setSelectedTable("");
      setSelectedCatalogId("");
    } catch (error: any) {
      setFileError(error?.message || 'Impossible de charger le fichier');
    }
  };

  useEffect(() => {
    if (sourceKind !== "database") return;
    if (!sources.length) return;
    if (!selectedSourceId) {
      setSelectedSourceId(sources[0].id);
      return;
    }
    const source = sources.find((s) => s.id === selectedSourceId);
    if (!source) return;
    setTablesLoading(true);
    setDbTables([]);
    setSelectedTable("");
    fetchTables(source)
      .then((tables) => setDbTables(tables || []))
      .catch((error) => setTableError(error?.message || "Impossible de charger les tables"))
      .finally(() => setTablesLoading(false));
  }, [selectedSourceId, sources, fetchTables, sourceKind]);

  useEffect(() => {
    if (sourceKind !== "database") return;
    if (!selectedSourceId || !selectedTable) return;
    const source = sources.find((s) => s.id === selectedSourceId);
    if (!source) return;
    loadDbTable(source, selectedTable);
  }, [selectedSourceId, selectedTable, sources, sourceKind]);

  useEffect(() => {
    if (sourceKind === "catalog") {
      if (!selectedCatalogId && datasets.length) {
        setSelectedCatalogId(datasets[0].id);
      }
      return;
    }

    if (sourceKind === "local") {
      setFileError(null);
      return;
    }
  }, [sourceKind, datasets, selectedCatalogId]);

  useEffect(() => {
    if (sourceKind !== "catalog") return;
    const dataset = datasets.find((ds) => ds.id === selectedCatalogId);
    if (!dataset) return;
    const rows = dataset.rows.map((row) => {
      const record: Record<string, any> = {};
      dataset.headers.forEach((header, index) => {
        record[header] = row[index];
      });
      return record;
    });
    setRawRows(rows);
    setHeaders(dataset.headers);
    setEditedRows([]);
    setPage(1);
    setFilterQuery("");
    setColumnFilters({});
    setSourceName(`Catalogue: ${dataset.name}`);
  }, [selectedCatalogId, datasets, sourceKind]);

  useEffect(() => {
    setTableError(null);
    setFileError(null);
    if (sourceKind !== "database") {
      setDbTables([]);
      setSelectedTable("");
    }
    if (sourceKind !== "catalog") {
      setSelectedCatalogId("");
    }
    if (sourceKind !== "local") {
      // noop
    }
    setRawRows([]);
    setHeaders([]);
    setEditedRows([]);
    setSourceName("");
    setFilterQuery("");
    setColumnFilters({});
    setPage(1);
  }, [sourceKind]);

  useEffect(() => {
    if (rawRows.length && headers.length) {
      // Build unique values for each column
      const stats: Record<string, string[]> = {};
      headers.forEach((h) => {
        const unique = Array.from(new Set(rawRows.map((r) => String(r[h] ?? '')))).sort();
        stats[h] = unique;
      });
      setColumnStats(stats);
    }
  }, [rawRows, headers]);

  // Close filter dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('[data-filter-menu]')) {
        setOpenFilterCol(null);
      }
    };
    
    if (openFilterCol) {
      document.addEventListener('click', handleClickOutside);
      return () => document.removeEventListener('click', handleClickOutside);
    }
  }, [openFilterCol]);

  // Keyboard shortcuts for cell operations
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!editingCell && (e.ctrlKey || e.metaKey)) {
        if (e.key === 'c' || e.key === 'C') {
          e.preventDefault();
          handleCopy();
        } else if (e.key === 'x' || e.key === 'X') {
          e.preventDefault();
          handleCut();
        } else if (e.key === 'v' || e.key === 'V') {
          e.preventDefault();
          handlePaste();
        } else if (e.key === 'z' || e.key === 'Z') {
          e.preventDefault();
          handleUndo();
        } else if ((e.key === 'y' || e.key === 'Y') || (e.shiftKey && (e.key === 'z' || e.key === 'Z'))) {
          e.preventDefault();
          handleRedo();
        }
      } else if (!editingCell && e.key === 'Delete') {
        e.preventDefault();
        handleClear();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedCells, clipboard, editingCell, historyIndex, history]);

  // Reset to page 1 when filters change
  useEffect(() => {
    setPage(1);
  }, [columnFilters]);

  const filtered = useMemo(() => {
    const source = editedRows.length ? editedRows : rawRows;
    let rows = source;

    if (filterQuery) {
      const q = filterQuery.toLowerCase();
      rows = rows.filter((r) => headers.some((h) => String(r[h] ?? "").toLowerCase().includes(q)));
    }

    // Column-based Excel-style filters
    Object.entries(columnFilters).forEach(([col, values]) => {
      if (values.length > 0 && values.length < (columnStats[col]?.length || 1)) {
        rows = rows.filter((r) => values.includes(String(r[col] ?? '')));
      }
    });

    // Sorting
    if (sortConfig) {
      rows = [...rows].sort((a, b) => {
        const aVal = a[sortConfig.key] ?? '';
        const bVal = b[sortConfig.key] ?? '';
        
        const aNum = Number(aVal);
        const bNum = Number(bVal);
        
        let comparison = 0;
        if (!isNaN(aNum) && !isNaN(bNum)) {
          comparison = aNum - bNum;
        } else {
          comparison = String(aVal).localeCompare(String(bVal), 'fr');
        }
        
        return sortConfig.direction === 'asc' ? comparison : -comparison;
      });
    }

    return rows;
  }, [rawRows, editedRows, filterQuery, headers, columnFilters, columnStats, sortConfig]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pageRows = filtered.slice((page - 1) * pageSize, page * pageSize);
  const stats = useMemo(() => computeStats(filtered, headers), [filtered, headers]);

  const exportCSV = (rowsToExport: Row[]) => {
    const csvRows = [headers.join(','), ...rowsToExport.map((r) => headers.map((h) => JSON.stringify(r[h] ?? '')).join(','))];
    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'export.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportXLSX = async (rowsToExport: Row[]) => {
    try {
      const XLSX = await import('xlsx');
      const ws = XLSX.utils.json_to_sheet(rowsToExport);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Sheet1');
      XLSX.writeFile(wb, 'export.xlsx');
    } catch (e) {
      alert('Erreur lors de l\'export XLSX');
    }
  };


  const toggleColumnFilter = (col: string, value: string) => {
    setColumnFilters((prev) => {
      const current = prev[col] || [];
      const updated = current.includes(value)
        ? current.filter((v) => v !== value)
        : [...current, value];
      return { ...prev, [col]: updated };
    });
  };

  const clearColumnFilter = (col: string) => {
    setColumnFilters((prev) => {
      const next = { ...prev };
      delete next[col];
      return next;
    });
  };

  const clearAllFilters = () => {
    setColumnFilters({});
  };

  return (
    <div className="flex flex-col bg-[hsl(var(--background))] min-h-screen relative">
      {/* Copy Success Notification */}
      {copySuccess && (
        <div className="fixed top-4 right-4 bg-green-500 text-white px-4 py-2 rounded-lg shadow-lg flex items-center gap-2 text-sm z-[10000] animate-pulse">
          <span>✓ Copié!</span>
        </div>
      )}
      
      {/* MENU BAR - Excel Style */}
      <div className="bg-[hsl(var(--card))] border-b border-border px-6 py-3 flex items-center gap-6 text-sm font-medium text-foreground">
        <span className="text-blue-600 font-bold">📊 Sync Data Catalog</span>
        <div className="flex gap-6 text-xs">
          <button className="hover:text-blue-600 transition">Fichier</button>
          <button className="text-blue-600">Acceuil</button>
          <button className="hover:text-blue-600 transition">Insertion</button>
          <button className="hover:text-blue-600 transition">Données</button>
          <button className="hover:text-blue-600 transition">Affichage</button>
          <button className="hover:text-blue-600 transition">Formules</button>
          <button className="hover:text-blue-600 transition">Automatisation</button>
          <button className="hover:text-blue-600 transition">Aide</button>
        </div>
        <div className="ml-auto flex items-center gap-2 text-xs">
          <Button size="sm" variant="outline" className="h-7 px-3">Enregistrer la vue</Button>
          <Button size="sm" variant="outline" className="h-7 px-3">Vues enregistrées</Button>
        </div>
      </div>

      {/* FORMATTING TOOLBAR */}
      <div className="bg-[hsl(var(--surface-sunken))] border-b border-border px-4 py-3 space-y-2">
        {/* Row 1 */}
        <div className="flex items-center gap-3 text-xs">
          {/* Undo/Redo */}
          <div className="flex items-center gap-1 border-r border-border pr-3">
            <Button size="sm" variant="ghost" className="h-6 px-1.5 hover:bg-blue-100" onClick={handleUndo} disabled={historyIndex <= 0} title="Annuler"><Undo2 className="w-3 h-3" /></Button>
            <Button size="sm" variant="ghost" className="h-6 px-1.5 hover:bg-blue-100" onClick={handleRedo} disabled={historyIndex >= history.length - 1} title="Refaire"><Redo2 className="w-3 h-3" /></Button>
          </div>
          
          {/* Font Operations */}
          <div className="flex items-center gap-1 border-r border-border pr-3">
            <Button size="sm" variant="ghost" className="h-6 px-1.5 hover:bg-blue-100" onClick={handleCut} title="Couper"><Scissors className="w-3 h-3" /></Button>
            <Button size="sm" variant="ghost" className="h-6 px-1.5 hover:bg-green-100" onClick={handleCopy} title="Copier"><Copy className="w-3 h-3" /></Button>
            <Button size="sm" variant="ghost" className="h-6 px-1.5 hover:bg-blue-100" onClick={handlePaste} title="Coller"><Clipboard className="w-3 h-3" /></Button>
          </div>
          
          {/* Styles */}
          <Button size="sm" variant="ghost" className="h-6 px-2 hover:bg-blue-100 text-xs">📋 Coller</Button>
          
          <div className="border-r border-border h-5"></div>
          
          {/* Font */}
          <select className="bg-[hsl(var(--card))] border border-border rounded px-2 py-1 text-xs h-6">
            <option>Calibri</option>
            <option>Arial</option>
            <option>Times</option>
          </select>
          
          <select className="bg-[hsl(var(--card))] border border-border rounded px-1 py-1 text-xs h-6 w-10">
            <option>11</option>
            <option>10</option>
            <option>12</option>
          </select>
          
          <div className="border-r border-border h-5"></div>
          
          {/* Text Formatting */}
          <Button size="sm" variant="ghost" className={`h-6 px-1.5 ${currentFormat.bold ? 'bg-blue-200 text-blue-700' : 'hover:bg-blue-100'}`} onClick={toggleBold} title="Gras"><Bold className="w-3 h-3 font-bold" /></Button>
          <Button size="sm" variant="ghost" className={`h-6 px-1.5 ${currentFormat.italic ? 'bg-blue-200 text-blue-700' : 'hover:bg-blue-100'}`} onClick={toggleItalic} title="Italique"><Italic className="w-3 h-3 italic" /></Button>
          <Button size="sm" variant="ghost" className={`h-6 px-1.5 ${currentFormat.underline ? 'bg-blue-200 text-blue-700' : 'hover:bg-blue-100'}`} onClick={toggleUnderline} title="Souligné"><Underline className="w-3 h-3" /></Button>
          
          <div className="border-r border-border h-5"></div>
          
          {/* Alignment */}
          <Button size="sm" variant="ghost" className={`h-6 px-1.5 ${currentFormat.align === 'left' ? 'bg-blue-200 text-blue-700' : 'hover:bg-blue-100'}`} onClick={() => setAlignment('left')} title="Aligner à gauche"><AlignLeft className="w-3 h-3" /></Button>
          <Button size="sm" variant="ghost" className={`h-6 px-1.5 ${currentFormat.align === 'center' ? 'bg-blue-200 text-blue-700' : 'hover:bg-blue-100'}`} onClick={() => setAlignment('center')} title="Centrer"><AlignCenter className="w-3 h-3" /></Button>
          <Button size="sm" variant="ghost" className={`h-6 px-1.5 ${currentFormat.align === 'right' ? 'bg-blue-200 text-blue-700' : 'hover:bg-blue-100'}`} onClick={() => setAlignment('right')} title="Aligner à droite"><AlignRight className="w-3 h-3" /></Button>
          
          <div className="border-r border-border h-5"></div>
          
          {/* Colors & Fill */}
          <div className="flex items-center gap-1">
            <button className="w-6 h-6 bg-yellow-300 rounded border border-border hover:border-yellow-500" onClick={() => setBackgroundColor('rgb(253 224 71)')} title="Jaune"></button>
            <button className="w-6 h-6 bg-red-300 rounded border border-border hover:border-red-500" onClick={() => setBackgroundColor('rgb(252 165 165)')} title="Rouge"></button>
            <button className="w-6 h-6 bg-green-300 rounded border border-border hover:border-green-500" onClick={() => setBackgroundColor('rgb(134 239 172)')} title="Vert"></button>
            <button className="w-6 h-6 bg-blue-300 rounded border border-border hover:border-blue-500" onClick={() => setBackgroundColor('rgb(147 197 253)')} title="Bleu"></button>
          </div>
          
          <div className="border-r border-border h-5"></div>
          
          {/* Number Format */}
          <select className="bg-[hsl(var(--card))] border border-border rounded px-2 py-1 text-xs h-6" onChange={(e) => setNumberFormat(e.target.value as any)} value={currentFormat.numberFormat || 'general'}>
            <option value="general">Général</option>
            <option value="number">Nombre</option>
            <option value="percent">Pourcentage</option>
            <option value="currency">Devise</option>
          </select>
        </div>
        
        {/* Row 2 - Cell Reference and View */}
        <div className="flex items-center gap-3 text-xs">
          <input 
            type="text" 
            className="bg-[hsl(var(--card))] border border-border rounded px-2 py-1 h-6 w-16 text-xs font-semibold text-blue-600" 
            placeholder="A1"
            value={selectedCells.size === 1 ? getExcelRef(...Object.values(parseCellKey(Array.from(selectedCells)[0]))) : (selectedCells.size > 1 ? `${selectedCells.size} cellules` : '')}
            readOnly
          />
          <input 
            type="text" 
            className="bg-[hsl(var(--card))] border border-border rounded px-2 py-1 h-6 flex-1 text-xs" 
            placeholder="fx Recherche dans les données..."
          />
          <select className="bg-[hsl(var(--card))] border border-border rounded px-2 py-1 text-xs h-6">
            <option>Vue : Excel</option>
            <option>Vue : Grille</option>
          </select>
          <input 
            type="text" 
            placeholder="🔍 Rechercher dans les données..." 
            className="bg-[hsl(var(--card))] border border-border rounded px-2 py-1 h-6 w-48 text-xs"
            value={filterQuery}
            onChange={(e) => { setFilterQuery(e.target.value); setPage(1); }}
          />
        </div>
      </div>

      {/* MAIN CONTENT - Scrollable */}
      <div className="flex-1 overflow-hidden flex flex-col p-6">
      {/* Header */}
      <div className="space-y-2 mb-4">
        {/*<h1 className="text-3xl font-bold text-foreground">Data Manip</h1>*/}
        <p className="text-sm text-muted-foreground">Manipulation avancée des CSV / Excel / Catalogue</p>
      </div>

      {/* Source Selector Section - Compact */}
      <div className="mb-4">
        <details className="group">
          <summary className="cursor-pointer flex items-center gap-2 text-sm font-medium text-foreground hover:text-blue-600 transition">
            <span>📁 Sources de données</span>
            <span className="text-xs text-muted-foreground">({sourceName || 'Aucune'})</span>
          </summary>
          <Card className="border border-border bg-[hsl(var(--surface-sunken))] p-4 mt-2">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant={sourceKind === 'database' ? 'default' : 'outline'}
                  onClick={() => setSourceKind('database')}
                  className="text-xs"
                >
                  Base de données
                </Button>
                <Button
                  size="sm"
                  variant={sourceKind === 'local' ? 'default' : 'outline'}
                  onClick={() => setSourceKind('local')}
                  className="text-xs"
                >
                  Fichier local
                </Button>
                <Button
                  size="sm"
                  variant={sourceKind === 'catalog' ? 'default' : 'outline'}
                  onClick={() => setSourceKind('catalog')}
                  className="text-xs"
                >
                  Catalogue
                </Button>
              </div>
            </div>

            <div className="mt-4">
              {sourceKind === 'database' && (
                <div className="grid gap-2 lg:grid-cols-2">
                  <div>
                    <div className="text-xs font-medium mb-1">Connexion</div>
                    {sources.length ? (
                      <select
                        className="w-full rounded-md border border-border bg-[hsl(var(--card))] px-2 py-1.5 text-xs text-foreground"
                        value={selectedSourceId}
                        onChange={(e) => setSelectedSourceId(e.target.value)}
                      >
                        {sources.map((source) => (
                          <option key={source.id} value={source.id}>{source.name}</option>
                        ))}
                      </select>
                    ) : (
                      <div className="text-xs text-muted-foreground">Aucune source disponible</div>
                    )}
                  </div>
                  <div>
                    <div className="text-xs font-medium mb-1">Table</div>
                    <select
                      className="w-full rounded-md border border-border bg-[hsl(var(--card))] px-2 py-1.5 text-xs text-foreground"
                      value={selectedTable}
                      onChange={(e) => setSelectedTable(e.target.value)}
                      disabled={!dbTables.length || tablesLoading}
                    >
                      <option value="">Sélectionner...</option>
                      {dbTables.map((table) => (
                        <option key={table} value={table}>{table}</option>
                      ))}
                    </select>
                  </div>
                </div>
              )}

              {sourceKind === 'local' && (
                <div>
                  <label className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-700 cursor-pointer transition">
                    📂 Choisir fichier
                    <input
                      type="file"
                      className="hidden"
                      accept=".csv,.xlsx,.xls,.json,.txt"
                      onChange={(e) => {
                        const file = e.target.files?.[0] ?? null;
                        if (file) parseLocalFile(file);
                      }}
                    />
                  </label>
                </div>
              )}

              {sourceKind === 'catalog' && (
                <div>
                  <div className="text-xs font-medium mb-1">Dataset</div>
                  {datasets.length ? (
                    <select
                      className="w-full rounded-md border border-border bg-[hsl(var(--card))] px-2 py-1.5 text-xs text-foreground"
                      value={selectedCatalogId}
                      onChange={(e) => setSelectedCatalogId(e.target.value)}
                    >
                      <option value="">Sélectionner...</option>
                      {datasets.map((dataset) => (
                        <option key={dataset.id} value={dataset.id}>{dataset.name}</option>
                      ))}
                    </select>
                  ) : (
                    <div className="text-xs text-muted-foreground">Aucun dataset disponible</div>
                  )}
                </div>
              )}
            </div>
          </Card>
        </details>
      </div>

      {/* TABLE SECTION - Excel Style */}
      <div className="flex-1 overflow-hidden flex flex-col bg-[hsl(var(--card))] rounded-lg border border-border">
        {/* Tabs */}
        <div className="flex items-center gap-1 border-b border-border px-4 py-2 bg-[hsl(var(--surface-sunken))] text-xs">
          <button className="px-3 py-1.5 bg-white text-foreground rounded-t border-b-2 border-white font-medium">📊 Données</button>
          <button className="px-3 py-1.5 text-muted-foreground hover:bg-[hsl(var(--card))] rounded">👁️ Aperçu</button>
        </div>

        {/* Export & Actions Bar */}
        <div className="flex items-center justify-between p-3 border-b border-border bg-[hsl(var(--surface-sunken))] flex-shrink-0">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-medium">{filtered.length} lignes</span>
            <span className="text-muted-foreground">•</span>
            <span className="text-muted-foreground">{headers.length} colonnes</span>
            {Object.keys(columnFilters).length > 0 && (
              <>
                <span className="text-muted-foreground">•</span>
                <span className="text-blue-600 font-medium">{Object.keys(columnFilters).length} filtres actifs</span>
              </>
            )}
          </div>
          <div className="flex gap-1">
            <Button size="sm" onClick={() => exportCSV(filtered)} className="text-xs h-7 px-2" title="Exporter en CSV"><Download className="w-3 h-3" /></Button>
            <Button size="sm" onClick={() => exportXLSX(filtered)} className="text-xs h-7 px-2" title="Exporter en Excel"><Download className="w-3 h-3" /></Button>
            {Object.keys(columnFilters).length > 0 && (
              <Button size="sm" variant="outline" className="text-xs h-7 px-2" onClick={clearAllFilters}>Effacer filtres</Button>
            )}
          </div>
        </div>

        {/* Table Area - Scrollable */}
        <div className="flex-1 relative" style={{ overflow: 'visible' }}>
          <div className="absolute inset-0 overflow-auto">
            <table className="w-full text-xs border-collapse">
              <thead className="sticky top-0 bg-[hsl(var(--surface-sunken))] border-b border-border z-20">
              <tr>
                {/* Row Numbers Column */}
                <th className="w-12 text-center px-2 py-2 border-r border-border bg-[hsl(var(--surface-sunken))] font-semibold text-muted-foreground text-[10px]">#</th>
                
                {headers.map((h) => (
                  <th 
                    key={h} 
                    className="px-3 py-2 border-r border-border text-left font-semibold text-foreground whitespace-nowrap group cursor-pointer hover:bg-blue-50 transition min-w-[100px]"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <div className="flex items-center gap-1 flex-1 min-w-0">
                        <span 
                          onClick={() => {
                            if (sortConfig?.key === h) {
                              setSortConfig({
                                key: h,
                                direction: sortConfig.direction === 'asc' ? 'desc' : 'asc'
                              });
                            } else {
                              setSortConfig({ key: h, direction: 'asc' });
                            }
                          }}
                          className="hover:font-bold transition truncate"
                          title={`Cliquer pour trier par ${h}`}
                        >
                          {formatLabel(h)}
                        </span>
                        {sortConfig?.key === h && (
                          <span className="text-blue-600 font-bold text-xs flex-shrink-0">
                            {sortConfig.direction === 'asc' ? '↑' : '↓'}
                          </span>
                        )}
                      </div>
                      <button
                        className={`p-0.5 rounded hover:bg-[hsl(var(--card))] transition flex-shrink-0 ${columnFilters[h]?.length > 0 ? 'bg-blue-200 text-blue-700' : ''}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenFilterCol(openFilterCol === h ? null : h);
                        }}
                        title="Filtrer cette colonne"
                      >
                        <ChevronDown className="w-3 h-3" />
                      </button>
                      
                      {/* Filter Dropdown Menu */}
                      {openFilterCol === h && (
                        <div 
                          className="absolute top-full right-0 mt-0 bg-[hsl(var(--card))] border border-border rounded-lg shadow-2xl z-[9999] w-56 max-h-80 overflow-hidden flex flex-col" 
                          data-filter-menu
                          onClick={(e) => e.stopPropagation()}
                          style={{top: '100%', right: 0}}
                        >
                          <div className="p-2 border-b border-border bg-[hsl(var(--card))] flex-shrink-0">
                            <Button
                              size="sm"
                              variant="ghost"
                              className="w-full text-xs h-7 justify-start"
                              onClick={() => {
                                clearColumnFilter(h);
                                setOpenFilterCol(null);
                              }}
                            >
                              Tout afficher
                            </Button>
                          </div>
                          <div className="p-2 space-y-1 overflow-y-auto flex-1">
                            {(columnStats[h] || []).slice(0, 100).map((val) => (
                              <label key={val} className="flex items-center gap-2 p-1 hover:bg-[hsl(var(--surface-sunken))] rounded cursor-pointer text-xs select-none">
                                <input
                                  type="checkbox"
                                  checked={(columnFilters[h] || []).includes(val)}
                                  onChange={() => toggleColumnFilter(h, val)}
                                  className="w-3 h-3 cursor-pointer"
                                />
                                <span className="truncate text-foreground">{val.substring(0, 30)}</span>
                              </label>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pageRows.length === 0 ? (
                <tr>
                  <td colSpan={headers.length + 1} className="text-center py-8 text-muted-foreground text-xs">
                    Aucune donnée à afficher
                  </td>
                </tr>
              ) : (
                pageRows.map((r, pageRowIdx) => {
                  const actualRowIdx = (page - 1) * pageSize + pageRowIdx;
                  return (
                    <tr key={actualRowIdx} className="border-b border-border hover:bg-blue-50 transition group">
                      {/* Row Number */}
                      <td className="w-12 text-center px-2 py-1.5 border-r border-border bg-[hsl(var(--surface-sunken))] text-muted-foreground font-medium text-[10px] select-none sticky left-0 z-10">
                        {actualRowIdx + 1}
                      </td>
                      
                      {headers.map((h, colIdx) => {
                        const cellKey = getCellKey(actualRowIdx, colIdx);
                        const isSelected = selectedCells.has(cellKey);
                        const isEditing = editingCell === cellKey;
                        const fmt = cellFormats[cellKey] || {};
                        const displayValue = formatCellValue(r[h], fmt);
                        
                        return (
                          <td
                            key={cellKey}
                            className={`px-3 py-1.5 border-r border-border cursor-cell relative transition whitespace-nowrap ${
                              isSelected ? 'border-2 border-blue-500 ring-1 ring-blue-400' : 'bg-white hover:bg-blue-50'
                            }`}
                            style={{
                              backgroundColor: isSelected ? 'rgb(219 234 254)' : fmt.backgroundColor || 'white',
                              textAlign: fmt.align || 'left',
                            }}
                            onClick={(e) => handleCellClick(actualRowIdx, colIdx, e)}
                            onDoubleClick={() => handleCellDoubleClick(actualRowIdx, colIdx, r)}
                          >
                            {isEditing ? (
                              <input
                                autoFocus
                                type="text"
                                value={editValue}
                                onChange={(e) => setEditValue(e.target.value)}
                                onBlur={() => saveCellEdit(actualRowIdx, colIdx)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    saveCellEdit(actualRowIdx, colIdx);
                                  } else if (e.key === 'Escape') {
                                    setEditingCell(null);
                                  }
                                }}
                                className="w-full px-1 py-0.5 border border-blue-400 outline-none bg-white text-foreground text-xs rounded"
                                onClick={(e) => e.stopPropagation()}
                              />
                            ) : (
                              <div
                                className={`overflow-hidden text-ellipsis text-foreground truncate text-xs leading-relaxed ${
                                  fmt.bold ? 'font-bold' : ''
                                } ${
                                  fmt.italic ? 'italic' : ''
                                } ${
                                  fmt.underline ? 'underline' : ''
                                }`}
                                style={{
                                  color: fmt.textColor || 'inherit',
                                  textAlign: fmt.align || 'left',
                                }}
                                title={String(r[h] ?? '')}
                              >
                                {displayValue || String(r[h] ?? '').substring(0, 100)}
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
          </div>
        </div>

        {/* Status Bar - Bottom */}
        <div className="flex items-center justify-between px-4 py-2 border-t border-border bg-[hsl(var(--surface-sunken))] text-xs text-muted-foreground flex-shrink-0">
          <div className="flex items-center gap-2">
            <span>{filtered.length} lignes chargées</span>
            {filtered.length < rawRows.length && <span>• {rawRows.length - filtered.length} filtrées</span>}
            <span>•</span>
            <span>Page {page}/{pageCount}</span>
          </div>
          <div className="flex items-center gap-2">
            <Pagination current={page} total={pageCount} onChange={(p) => setPage(p)} />
          </div>
        </div>
      </div>

      </div>
    </div>
  );
}
