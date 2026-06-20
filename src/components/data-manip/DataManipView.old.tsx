import { useEffect, useMemo, useState, useRef, useCallback } from "react";
import AppLayout from "@/components/AppLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { Pagination } from "@/components/ui/pagination";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { X, Plus, ChevronLeft, ChevronRight, Download, Upload, BarChart3, Filter, GitBranch, TrendingUp, Zap } from "lucide-react";

type Row = Record<string, any>;

function inferColumnTypes(rows: Row[], headers: string[]) {
  return headers.map((h) => {
    const sample = rows.find((r) => r[h] != null && r[h] !== "");
    if (!sample) return "string";
    const v = sample[h];
    if (typeof v === "number") return "number";
    if (!isNaN(Number(v))) return "number";
    if (v === "true" || v === "false") return "boolean";
    return "string";
  });
}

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

const stringOps = [
  { value: 'contains', label: 'contient' },
  { value: 'equals', label: 'est égal à' },
  { value: 'starts', label: 'commence par' },
  { value: 'ends', label: 'se termine par' },
];

const numericOps = [
  { value: 'equals', label: 'est égal à' },
  { value: 'gt', label: '>' },
  { value: 'lt', label: '<' },
];

function getOperatorsForType(type: string) {
  return type === 'number' ? numericOps : stringOps;
}

function formatLabel(name: string) {
  const label = String(name).replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
  return label
    .split(' ')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export default function DataManipView() {
  const [rawRows, setRawRows] = useState<Row[]>([]);
  const [headers, setHeaders] = useState<string[]>([]);
  const [types, setTypes] = useState<string[]>([]);
  const [sourceName, setSourceName] = useState<string>('');
  const [filterQuery, setFilterQuery] = useState<string>("");
  const [filterConditions, setFilterConditions] = useState<Array<{ id: string; column: string; op: string; value: string }>>([]);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [preprocTrim, setPreprocTrim] = useState(true);
  const [insightColumn, setInsightColumn] = useState<string | null>(null);
  const [editingMode, setEditingMode] = useState(false);
  const [editedRows, setEditedRows] = useState<Row[]>([]);
  const undoStack = useRef<Row[][]>([]);
  const redoStack = useRef<Row[][]>([]);

  useEffect(() => {
    if (rawRows.length && headers.length) {
      setTypes(inferColumnTypes(rawRows, headers));
    }
  }, [rawRows, headers]);

  const filtered = useMemo(() => {
    // start from editedRows if editing mode or edits exist
    const source = editedRows.length ? editedRows : rawRows;
    let rows = source;

    // quick text filter
    if (filterQuery) {
      const q = filterQuery.toLowerCase();
      rows = rows.filter((r) => headers.some((h) => String(r[h] ?? "").toLowerCase().includes(q)));
    }

    // advanced filter builder (AND semantics)
    if (filterConditions.length > 0) {
      rows = rows.filter((r) => {
        return filterConditions.every((c) => {
          const val = r[c.column];
          const cmp = String(val ?? "").toLowerCase();
          const v = String(c.value ?? "").toLowerCase();
          switch (c.op) {
            case 'contains': return cmp.includes(v);
            case 'equals': return cmp === v;
            case 'gt': return Number(val) > Number(c.value);
            case 'lt': return Number(val) < Number(c.value);
            case 'starts': return cmp.startsWith(v);
            case 'ends': return cmp.endsWith(v);
            default: return true;
          }
        });
      });
    }

    return rows;
  }, [rawRows, editedRows, filterQuery, filterConditions, headers]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const pageRows = filtered.slice((page - 1) * pageSize, page * pageSize);

  const stats = useMemo(() => computeStats(filtered, headers), [filtered, headers]);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Worker-driven stats (debounced)
  const workerRef = useRef<Worker | null>(null);
  const statsIdRef = useRef(0);
  const [workerStats, setWorkerStats] = useState<any>(null);

  useEffect(() => {
    // create worker
    try {
      workerRef.current = new Worker(new URL('./stats.worker.ts', import.meta.url), { type: 'module' });
      workerRef.current.onmessage = (ev: MessageEvent) => {
        const { id, stats, histogram, error } = ev.data || {};
        if (error) return;
        setWorkerStats({ stats, histogram });
      };
    } catch (e) {
      workerRef.current = null;
    }
    return () => {
      if (workerRef.current) workerRef.current.terminate();
    };
  }, []);

  // debounce send
  useEffect(() => {
    const id = ++statsIdRef.current;
    const t = setTimeout(() => {
      if (!workerRef.current) return;
      workerRef.current.postMessage({ id, rows: filtered.slice(0, 20000), headers, insightColumn });
    }, 200);
    return () => clearTimeout(t);
  }, [filtered, headers, insightColumn]);

  // GroupBy (pivot)
  const joinTypes = [
    { value: 'inner', label: 'Inner' },
    { value: 'left', label: 'Left' },
    { value: 'right', label: 'Right' },
    { value: 'outer', label: 'Outer' },
  ];

  const availableAggs = ['count', 'sum', 'avg', 'min', 'max'] as const;

  const generateId = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

  const [groupByCols, setGroupByCols] = useState<string[]>([]);
  const [groupBySelectCol, setGroupBySelectCol] = useState<string>('');
  const [aggregateRows, setAggregateRows] = useState<Array<{ id: string; column: string; func: 'count' | 'sum' | 'avg' | 'min' | 'max' }>>([
    { id: generateId(), column: headers[0] || '', func: 'sum' },
  ]);
  const [showAggList, setShowAggList] = useState(false);
  const [groupByResult, setGroupByResult] = useState<any[] | null>(null);
  const [joinMainTable, setJoinMainTable] = useState<string>('');
  const [joinKeyColumn, setJoinKeyColumn] = useState<string>('');
  const [joinType, setJoinType] = useState('inner');
  const [selectedField, setSelectedField] = useState<string>('');
  const [activeOperation, setActiveOperation] = useState<'filter' | 'groupby' | 'rolling' | 'formula'>('filter');

  const [rollingCol, setRollingCol] = useState<string>(headers[0] || '');
  const [rollingWindow, setRollingWindow] = useState<number>(3);
  const [resultColumn, setResultColumn] = useState<string>('');
  const [formulaLogic, setFormulaLogic] = useState<string>('');

  useEffect(() => {
    if (headers.length && !aggregateRows.length) {
      setAggregateRows([{ id: generateId(), column: headers[0], func: 'sum' }]);
    }
  }, [headers, aggregateRows.length]);

  const addAggregateRow = () => {
    setAggregateRows((prev) => [...prev, { id: generateId(), column: headers[0] || '', func: 'sum' }]);
  };

  const updateAggregateRow = (id: string, changes: Partial<{ column: string; func: 'count' | 'sum' | 'avg' | 'min' | 'max' }>) => {
    setAggregateRows((prev) => prev.map((row) => (row.id === id ? { ...row, ...changes } : row)));
  };

  const removeAggregateRow = (id: string) => {
    setAggregateRows((prev) => prev.filter((row) => row.id !== id));
  };

  const runGroupBy = () => {
    if (!workerRef.current) return;
    const id = ++statsIdRef.current;
    const agg = aggregateRows[0] || { column: headers[0] || '', func: 'count' };
    workerRef.current.postMessage({ id, action: 'groupby', params: { groupBy: groupByCols, aggCol: agg.column, agg: agg.func }, rows: editedRows.length ? editedRows : rawRows, headers });
    const handle = (ev: MessageEvent) => {
      const { id: rid, groupby } = ev.data || {};
      if (rid === id && groupby) {
        setGroupByResult(groupby);
      }
    };
    workerRef.current.onmessage = handle;
  };

  const runRolling = () => {
    if (!workerRef.current) return;
    const id = ++statsIdRef.current;
    workerRef.current.postMessage({ id, action: 'rolling', params: { col: rollingCol, window: rollingWindow }, rows: editedRows.length ? editedRows : rawRows, headers });
    const handle = (ev: MessageEvent) => {
      const { id: rid, rolling } = ev.data || {};
      if (rid === id && rolling) {
        const name = `rolling_${rollingCol}_${rollingWindow}`;
        const base = editedRows.length ? editedRows : rawRows;
        const next = base.map((r, i) => ({ ...r, [name]: rolling[i] }));
        setEditedRows(next);
      }
    };
    workerRef.current.onmessage = handle;
  };

  const runFormulas = async () => {
    if (!workerRef.current) return;
    const base = editedRows.length ? editedRows : rawRows;
    const formulas: any[] = [];
    if (formulaLogic && resultColumn) {
      base.forEach((r, i) => {
        formulas.push({ rowIndex: i, col: resultColumn, expr: formulaLogic });
      });
    } else {
      base.forEach((r, i) => {
        Object.keys(r).forEach((c) => {
          const v = r[c];
          if (typeof v === 'string' && v.startsWith('=')) {
            formulas.push({ rowIndex: i, col: c, expr: v.substring(1) });
          }
        });
      });
    }
    if (formulas.length === 0) return;
    const id = ++statsIdRef.current;
    workerRef.current.postMessage({ id, action: 'formulas', params: { formulas }, rows: base, headers });
    const handle = (ev: MessageEvent) => {
      const { id: rid, formulas: results } = ev.data || {};
      if (rid === id && results) {
        const next = base.map((r) => ({ ...r }));
        results.forEach((res: any) => {
          next[res.rowIndex][res.col] = res.value;
        });
        setEditedRows(next);
      }
    };
    workerRef.current.onmessage = handle;
  };

  const filterLabelMap: Record<string, string> = {
    contains: 'CONTIENT',
    equals: 'EGALE À',
    starts: 'COMMENCE PAR',
    ends: 'SE TERMINE PAR',
    gt: '>',
    lt: '<',
  };

  const filterBadge = (condition: { column: string; op: string; value: string }) =>
    `Condition: ${formatLabel(condition.column)} ${filterLabelMap[condition.op] || condition.op} ${condition.value}`;

  const handleFile = async (file: File | null) => {
    if (!file) return;
    setSourceName(file.name);
    const name = file.name.toLowerCase();
    if (name.endsWith('.csv')) {
      const papaparse = await import('papaparse');
      const text = await file.text();
      const res = papaparse.parse(text, { header: true, dynamicTyping: false, skipEmptyLines: true });
      const rows = res.data as Row[];
      const processed = rows.map((r) => {
        const out: Row = {};
        Object.keys(r).forEach((k) => {
          const v = r[k];
          out[k.trim()] = preprocTrim && typeof v === 'string' ? v.trim() : v;
        });
        return out;
      });
      setRawRows(processed);
      setHeaders(Object.keys(processed[0] || {}));
      setPage(1);
      setFilterQuery('');
      setFilterConditions([]);
      setEditedRows([]);
      setGroupByCols([]);
      setGroupByResult(null);
    } else if (name.endsWith('.xlsx') || name.endsWith('.xls')) {
      const XLSX = await import('xlsx');
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(new Uint8Array(buf), { type: 'array' });
      const sheet = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(sheet, { defval: null }) as Row[];
      setRawRows(rows);
      setEditedRows([]);
      undoStack.current = [];
      redoStack.current = [];
      setHeaders(Object.keys(rows[0] || {}));
      setPage(1);
      setFilterQuery('');
      setFilterConditions([]);
      setGroupByCols([]);
      setGroupByResult(null);
    } else {
      // unsupported
      alert('Format non supporté. Utilisez CSV ou Excel.');
    }
  };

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

  const pushUndo = (nextRows: Row[]) => {
    undoStack.current.push(nextRows.map(r => ({ ...r }))); // snapshot
    if (undoStack.current.length > 50) undoStack.current.shift();
    redoStack.current = [];
  };

  const handleEditCell = (rowIndex: number, col: string, value: any) => {
    const base = editedRows.length ? editedRows : rawRows;
    const next = base.map((r) => ({ ...r }));
    pushUndo(base);
    next[rowIndex] = { ...next[rowIndex], [col]: value };
    setEditedRows(next);
  };

  const undo = () => {
    const last = undoStack.current.pop();
    if (!last) return;
    redoStack.current.push(editedRows.length ? editedRows.map(r => ({...r})) : rawRows.map(r=>({...r})));
    setEditedRows(last.map(r=>({...r})));
  };

  const redo = () => {
    const last = redoStack.current.pop();
    if (!last) return;
    undoStack.current.push(editedRows.map(r=>({...r})));
    setEditedRows(last.map(r=>({...r})));
  };

  const addCondition = () => {
    setFilterConditions((prev) => [...prev, { id: generateId(), column: headers[0] || '', op: 'contains', value: '' }]);
  };

  const updateCondition = (id: string, changes: Partial<{ column: string; op: string; value: string }>) => {
    setFilterConditions((prev) => prev.map((c) => (c.id === id ? { ...c, ...changes } : c)));
  };

  const removeCondition = (id: string) => setFilterConditions((prev) => prev.filter((c) => c.id !== id));
  const addGroupByColumn = () => {
    if (groupBySelectCol && !groupByCols.includes(groupBySelectCol)) {
      setGroupByCols((prev) => [...prev, groupBySelectCol]);
    }
  };
  const removeGroupByColumn = (col: string) => {
    setGroupByCols((prev) => prev.filter((item) => item !== col));
  };

  const selectColumnForFilter = (col: string) => {
    setSelectedField(col);
    setFilterConditions((prev) => [...prev, { id: generateId(), column: col, op: 'contains', value: '' }]);
  };

  const selectColumnForFormula = (col: string) => {
    setSelectedField(col);
    setResultColumn(col);
  };

  const selectColumnForInsight = (col: string) => {
    setSelectedField(col);
    setInsightColumn(col);
  };

  return (
    <div className="space-y-6 bg-gradient-to-b from-slate-50 to-white min-h-screen p-6">
      {/* Top Header Section */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Data Manip</h1>
          <p className="text-sm text-slate-500 mt-1">Manipulation avancée des CSV / Excel</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm font-medium text-slate-600">{sourceName || 'Aucun fichier'}</span>
        </div>
      </div>

      {/* File Upload Section */}
      <Card className="border border-slate-200 bg-white p-6 shadow-sm">
        <div className="grid gap-4 lg:grid-cols-[1fr_auto_auto_auto]">
          <div className="flex items-center gap-3">
            <Upload className="w-5 h-5 text-slate-400" />
            <div>
              <div className="text-sm font-medium text-slate-700">Choisir un fichier</div>
              <div className="text-xs text-slate-500">{sourceName || 'Aucun fichier chargé'}</div>
            </div>
          </div>
          <label className="inline-flex items-center justify-center rounded-lg bg-blue-50 px-4 py-2 text-sm font-medium text-blue-700 hover:bg-blue-100 cursor-pointer ring-1 ring-blue-200 transition">
            Importer
            <input
              ref={(ref) => { fileInputRef.current = ref; }}
              type="file"
              className="hidden"
              accept=".csv,.xlsx,.xls"
              onChange={(e) => handleFile(e.target.files ? e.target.files[0] : null)}
            />
          </label>
          <label className="inline-flex items-center gap-2 rounded-lg bg-slate-50 px-4 py-2 text-sm text-slate-700 ring-1 ring-slate-200 hover:bg-slate-100 cursor-pointer transition">
            <input id="trim-checkbox" type="checkbox" checked={preprocTrim} onChange={(e) => setPreprocTrim(e.target.checked)} className="h-4 w-4 accent-blue-500" />
            <span>Trim whitespace</span>
          </label>
          <Button variant="outline" className="h-10" onClick={() => { setPage(1); setFilterQuery(''); setFilterConditions([]); setEditedRows([]); setGroupByCols([]); setGroupByResult(null); }}>Rafraîchir</Button>
        </div>
      </Card>

      {/* Operations Section */}
      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-slate-900">Opérations</h2>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          {/* Filter Card */}
          <Card className="border border-slate-200 bg-white p-5 hover:shadow-md transition hover:border-slate-300 cursor-pointer"
            onClick={() => setActiveOperation('filter')}>
            <div className="flex items-start justify-between mb-3">
              <div className="p-2 bg-blue-50 rounded-lg">
                <Filter className="w-5 h-5 text-blue-600" />
              </div>
              <span className="text-xs font-semibold text-blue-600 bg-blue-50 px-2 py-1 rounded-full">{filterConditions.length}</span>
            </div>
            <h3 className="font-semibold text-slate-900">Filtrage</h3>
            <p className="text-xs text-slate-500 mt-1">Construire des conditions</p>
          </Card>

          {/* GroupBy Card */}
          <Card className="border border-slate-200 bg-white p-5 hover:shadow-md transition hover:border-slate-300 cursor-pointer"
            onClick={() => setActiveOperation('groupby')}>
            <div className="flex items-start justify-between mb-3">
              <div className="p-2 bg-amber-50 rounded-lg">
                <GitBranch className="w-5 h-5 text-amber-600" />
              </div>
              <span className="text-xs font-semibold text-amber-600 bg-amber-50 px-2 py-1 rounded-full">{groupByCols.length}</span>
            </div>
            <h3 className="font-semibold text-slate-900">Pivot / GroupBy</h3>
            <p className="text-xs text-slate-500 mt-1">Regrouper et agréger</p>
          </Card>

          {/* Rolling Card */}
          <Card className="border border-slate-200 bg-white p-5 hover:shadow-md transition hover:border-slate-300 cursor-pointer"
            onClick={() => setActiveOperation('rolling')}>
            <div className="flex items-start justify-between mb-3">
              <div className="p-2 bg-green-50 rounded-lg">
                <TrendingUp className="w-5 h-5 text-green-600" />
              </div>
              <span className="text-xs font-semibold text-green-600 bg-green-50 px-2 py-1 rounded-full">{rollingCol ? '✓' : '○'}</span>
            </div>
            <h3 className="font-semibold text-slate-900">Rolling</h3>
            <p className="text-xs text-slate-500 mt-1">Fenêtre glissante</p>
          </Card>

          {/* Formulas Card */}
          <Card className="border border-slate-200 bg-white p-5 hover:shadow-md transition hover:border-slate-300 cursor-pointer"
            onClick={() => setActiveOperation('formula')}>
            <div className="flex items-start justify-between mb-3">
              <div className="p-2 bg-purple-50 rounded-lg">
                <Zap className="w-5 h-5 text-purple-600" />
              </div>
              <span className="text-xs font-semibold text-purple-600 bg-purple-50 px-2 py-1 rounded-full">{resultColumn ? '✓' : '○'}</span>
            </div>
            <h3 className="font-semibold text-slate-900">Formules</h3>
            <p className="text-xs text-slate-500 mt-1">Créer une colonne</p>
          </Card>
        </div>
      </div>
        <Card className="p-4">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold">Champs</div>
              <div className="text-xs text-slate-500">Sélectionnez une colonne pour piloter le filtre, le groupage ou la formule.</div>
            </div>
            <span className="inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-xs text-slate-700">
              {headers.length} champs
            </span>
          </div>
          <div className="space-y-2 overflow-y-auto max-h-[520px]">
            {headers.length ? (
              headers.map((h) => (
                <button
                  key={h}
                  type="button"
                  className={`w-full rounded-3xl border px-4 py-3 text-left text-sm ${selectedField === h ? 'border-sky-500 bg-sky-50' : 'border-slate-200 bg-white hover:border-slate-300'} `}
                  onClick={() => selectColumnForInsight(h)}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span>{formatLabel(h)}</span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">{types[headers.indexOf(h)] || 'texte'}</span>
                  </div>
                  <div className="mt-2 flex items-center gap-3 text-[11px] text-slate-500">
                    <span>{stats[h]?.count ?? 0} lignes</span>
                    <span>{stats[h]?.missing ?? 0} manquantes</span>
                  </div>
                </button>
              ))
            ) : (
              <div className="rounded-3xl bg-slate-50 p-4 text-sm text-slate-500">Chargez un fichier pour afficher les colonnes et démarrer votre flux.</div>
            )}
          </div>
        </Card>

        <Card className="p-4">
          <div className="mb-4">
            <div className="text-sm font-semibold">Opérations</div>
            <div className="text-xs text-slate-500">Choisissez une étape, puis configurez-la à droite.</div>
          </div>
          <div className="space-y-3">
            {[
              { key: 'filter', title: 'Filtrage', desc: 'Construire des conditions', badge: `${filterConditions.length} condition${filterConditions.length > 1 ? 's' : ''}` },
              { key: 'groupby', title: 'Join / GroupBy', desc: 'Regrouper et agréger', badge: `${groupByCols.length} colonnes` },
              { key: 'rolling', title: 'Rolling', desc: 'Fenêtre glissante', badge: `${rollingCol ? formatLabel(rollingCol) : 'Aucun'}` },
              { key: 'formula', title: 'Formules', desc: 'Créer une nouvelle colonne', badge: `${resultColumn ? formatLabel(resultColumn) : 'Aucun'}` },
            ].map((op) => (
              <button
                key={op.key}
                type="button"
                className={`w-full rounded-3xl border px-4 py-4 text-left transition ${activeOperation === op.key ? 'border-sky-500 bg-sky-50 shadow-sm' : 'border-slate-200 bg-white hover:border-slate-300'}`}
                onClick={() => setActiveOperation(op.key as any)}
              >
                <div className="flex items-center justify-between gap-3 text-sm font-semibold text-slate-900">
                  <span>{op.title}</span>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-500">{op.badge}</span>
                </div>
                <div className="mt-2 text-xs text-slate-500">{op.desc}</div>
              </button>
            ))}
          </div>
        </Card>

        <Card className="p-4">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold">Détail de l'opération</div>
              <div className="text-xs text-slate-500">Seul le paramètre actif s'affiche ici.</div>
            </div>
            <span className="text-xs text-slate-500">Champ sélectionné: {selectedField ? formatLabel(selectedField) : 'Aucun'}</span>
          </div>

          {activeOperation === 'filter' && (
            <div className="space-y-4">
              <div className="rounded-3xl border border-slate-200 bg-slate-50 p-4">
                <div className="text-sm font-semibold text-slate-900">Filtrage</div>
                <div className="text-xs text-slate-500">Choisissez une colonne et ajoutez une condition.</div>
              </div>
              <Button size="sm" className="w-full justify-center" onClick={addCondition}><Plus className="w-4 h-4 mr-2" />Ajouter une condition</Button>
              {filterConditions.length === 0 ? (
                <div className="rounded-3xl bg-white p-4 text-sm text-slate-500">Aucune condition définie. Sélectionnez un champ à gauche pour démarrer.</div>
              ) : (
                <div className="space-y-3">
                  {filterConditions.map((c) => (
                    <div key={c.id} className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
                      <div className="mb-3 flex items-center justify-between gap-3 text-sm font-semibold text-slate-800">
                        <span>{formatLabel(c.column)}</span>
                        <Button size="icon" variant="ghost" onClick={() => removeCondition(c.id)}><X className="w-4 h-4" /></Button>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-[1.1fr_1fr_1.4fr]">
                        <Select value={c.column} onValueChange={(v) => updateCondition(c.id, { column: v })}>
                          {headers.map((h) => <option key={h} value={h}>{formatLabel(h)}</option>)}
                        </Select>
                        <Select value={c.op} onValueChange={(v) => updateCondition(c.id, { op: v })}>
                          {getOperatorsForType(types[headers.indexOf(c.column)] || 'string').map((op) => (
                            <option key={op.value} value={op.value}>{op.label}</option>
                          ))}
                        </Select>
                        <Input value={c.value} onChange={(e: any) => updateCondition(c.id, { value: e.target.value })} placeholder="Valeur" />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeOperation === 'groupby' && (
            <div className="space-y-4">
              <div className="rounded-3xl border border-slate-200 bg-slate-50 p-4">
                <div className="text-sm font-semibold text-slate-900">Join / GroupBy</div>
                <div className="text-xs text-slate-500">Sélectionnez les clés et ajoutez l'agrégat souhaité.</div>
              </div>
              <div className="grid gap-3">
                <Select value={joinMainTable} onValueChange={(v) => setJoinMainTable(v)}>
                  <option value="">Table source</option>
                  {headers.map((h) => <option key={h} value={h}>{formatLabel(h)}</option>)}
                </Select>
                <Select value={joinKeyColumn} onValueChange={(v) => setJoinKeyColumn(v)}>
                  <option value="">Clé de jointure</option>
                  {headers.map((h) => <option key={h} value={h}>{formatLabel(h)}</option>)}
                </Select>
                <Select value={joinType} onValueChange={(v) => setJoinType(v)}>
                  {joinTypes.map((type) => <option key={type.value} value={type.value}>{type.label}</option>)}
                </Select>
                <div className="rounded-3xl border border-slate-200 bg-white p-4">
                  <div className="text-xs uppercase tracking-[0.2em] text-slate-500">GroupBy</div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {groupByCols.map((col) => (
                      <span key={col} className="inline-flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-sm text-slate-700">
                        {formatLabel(col)}
                        <button type="button" className="rounded-full p-1 hover:bg-slate-200" onClick={() => removeGroupByColumn(col)}>
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="mt-3 grid gap-2 sm:grid-cols-[1.2fr_auto]">
                    <Select value={groupBySelectCol} onValueChange={(v) => setGroupBySelectCol(v)}>
                      <option value="">Ajouter colonne</option>
                      {headers.filter((h) => !groupByCols.includes(h)).map((h) => <option key={h} value={h}>{formatLabel(h)}</option>)}
                    </Select>
                    <Button size="sm" onClick={addGroupByColumn} disabled={!groupBySelectCol}>Ajouter</Button>
                  </div>
                </div>
                <div className="rounded-3xl border border-slate-200 bg-white p-4">
                  <div className="text-xs uppercase tracking-[0.2em] text-slate-500">Agrégats</div>
                  <div className="space-y-2 mt-3">
                    {aggregateRows.map((row) => (
                      <div key={row.id} className="grid gap-2 sm:grid-cols-[1fr_0.9fr_auto] items-center">
                        <Select value={row.column} onValueChange={(v) => updateAggregateRow(row.id, { column: v })}>
                          {headers.map((h) => <option key={h} value={h}>{formatLabel(h)}</option>)}
                        </Select>
                        <Select value={row.func} onValueChange={(v) => updateAggregateRow(row.id, { func: v as any })}>
                          {availableAggs.map((func) => <option key={func} value={func}>{func}</option>)}
                        </Select>
                        <Button size="icon" variant="ghost" onClick={() => removeAggregateRow(row.id)}><X className="w-4 h-4" /></Button>
                      </div>
                    ))}
                  </div>
                  <Button size="sm" className="w-full mt-2" onClick={addAggregateRow}>Ajouter fonction</Button>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <Button className="w-full" onClick={runGroupBy}>Calculer</Button>
                  <Button variant="secondary" className="w-full" onClick={() => setGroupByResult(null)}>Réinitialiser</Button>
                </div>
              </div>
              {groupByResult && (
                <div className="mt-4 overflow-auto rounded-3xl border border-slate-200 bg-white p-3 shadow-sm">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        {Object.keys(groupByResult[0] || {}).map((k) => <TableHead key={k}>{formatLabel(k)}</TableHead>)}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {groupByResult.map((r:any, i:number) => (
                        <TableRow key={i}>{Object.keys(r).map((k) => <TableCell key={k}>{String(r[k])}</TableCell>)}</TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>
          )}

          {activeOperation === 'rolling' && (
            <div className="space-y-4">
              <div className="rounded-3xl border border-slate-200 bg-slate-50 p-4">
                <div className="text-sm font-semibold text-slate-900">Rolling</div>
                <div className="text-xs text-slate-500">Appliquez une fenêtre glissante sur une colonne.</div>
              </div>
              <Select value={rollingCol} onValueChange={(v) => setRollingCol(v)}>
                <option value="">Colonne</option>
                {headers.map((h) => <option key={h} value={h}>{formatLabel(h)}</option>)}
              </Select>
              <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                <Input type="number" value={rollingWindow} onChange={(e:any) => setRollingWindow(Number(e.target.value))} placeholder="Taille de la fenêtre" />
                <Button className="w-full" onClick={runRolling}>Appliquer</Button>
              </div>
              <div className="rounded-3xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
                Résultat: une colonne calculée `rolling_{rollingCol}_{rollingWindow}` est ajoutée au dataset.
              </div>
            </div>
          )}

          {activeOperation === 'formula' && (
            <div className="space-y-4">
              <div className="rounded-3xl border border-slate-200 bg-slate-50 p-4">
                <div className="text-sm font-semibold text-slate-900">Formules</div>
                <div className="text-xs text-slate-500">Choisissez le champ de sortie et rédigez une formule simple.</div>
              </div>
              <Select value={resultColumn} onValueChange={(v) => setResultColumn(String(v))}>
                <option value="">Colonne résultat</option>
                {headers.map((h) => <option key={h} value={h}>{formatLabel(h)}</option>)}
              </Select>
              <textarea
                className="min-h-[150px] w-full rounded-3xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-700 outline-none focus:border-sky-500"
                value={formulaLogic}
                onChange={(e) => setFormulaLogic(e.target.value)}
                placeholder="Ex: SUM('montant') / COUNT('id')"
              />
              <div className="grid gap-2 sm:grid-cols-2">
                <Button className="w-full" onClick={runFormulas}>Calculer</Button>
                <Button variant="secondary" className="w-full" onClick={() => { setFormulaLogic(''); setResultColumn(''); }}>Réinitialiser</Button>
              </div>
              <div className="rounded-3xl border border-slate-200 bg-white p-4 text-sm text-slate-600">
                Exemple: `IF('statut' = 'A', 'Actif', 'Inactif')` ou `SUM('montant')`.
              </div>
            </div>
          )}
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
        <Card className="p-4">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="text-sm font-semibold">Data Preview</div>
              <div className="text-xs text-slate-500">Aperçu du dataset filtré</div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => exportCSV(filtered)}>Exporter CSV</Button>
              <Button size="sm" variant="secondary" onClick={() => exportXLSX(filtered)}>Exporter XLSX</Button>
            </div>
          </div>
          <div className="mb-4 grid gap-3 sm:grid-cols-3">
            <div className="rounded-3xl bg-slate-50 p-4 text-sm text-slate-700 shadow-sm ring-1 ring-slate-200">
              <div className="text-slate-500">Count</div>
              <div className="mt-2 text-xl font-semibold">{filtered.length}</div>
            </div>
            <div className="rounded-3xl bg-slate-50 p-4 text-sm text-slate-700 shadow-sm ring-1 ring-slate-200">
              <div className="text-slate-500">Unique total</div>
              <div className="mt-2 text-xl font-semibold">{Object.values(stats).reduce((acc, cur) => acc + (cur?.unique || 0), 0)}</div>
            </div>
            <div className="rounded-3xl bg-slate-50 p-4 text-sm text-slate-700 shadow-sm ring-1 ring-slate-200">
              <div className="text-slate-500">Missing</div>
              <div className="mt-2 text-xl font-semibold">{Object.values(stats).reduce((acc, cur) => acc + (cur?.missing || 0), 0)}</div>
            </div>
          </div>
          <div className="overflow-x-auto rounded-[32px] border border-slate-200 bg-white shadow-sm" style={{ maxHeight: 520 }}>
            <Table className="min-w-full">
              <TableHeader className="sticky top-0 bg-white">
                <TableRow>
                  {headers.map((h) => <TableHead key={h}>{formatLabel(h)}</TableHead>)}
                </TableRow>
              </TableHeader>
              <TableBody>
                {pageRows.map((r, rowIndex) => (
                  <TableRow key={rowIndex}>
                    {headers.map((h) => (
                      <TableCell key={h} className="min-w-[140px] px-3 py-2 align-top">
                        {editingMode ? (
                          <input
                            className="w-full bg-transparent text-sm text-slate-900 outline-none"
                            defaultValue={r[h] ?? ''}
                            onBlur={(e) => handleEditCell((page - 1) * pageSize + rowIndex, h, e.target.value)}
                          />
                        ) : (
                          <span className="text-sm text-slate-800">{String(r[h] ?? '')}</span>
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <div className="mt-4 flex items-center justify-between text-sm text-slate-600">
            <div>{filtered.length} lignes — page {page}/{pageCount}</div>
            <Pagination current={page} total={pageCount} onChange={(p) => setPage(p)} />
          </div>
        </Card>

        <Card className="p-4">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <div className="text-sm font-semibold">Data Profile</div>
              <div className="text-xs text-slate-500">Résumé des colonnes</div>
            </div>
          </div>
          <div className="space-y-4">
            {headers.slice(0, 6).map((h) => (
              <div key={h} className="rounded-3xl bg-slate-50 p-4 text-sm text-slate-700 shadow-sm ring-1 ring-slate-200">
                <div className="flex items-center justify-between gap-3 font-medium text-slate-800">
                  <span>{formatLabel(h)}</span>
                  <span className="text-xs text-slate-500">{types[headers.indexOf(h)]}</span>
                </div>
                <div className="mt-3 grid gap-2 text-sm text-slate-600">
                  <div>Count: {stats[h]?.count ?? 0}</div>
                  <div>Unique: {stats[h]?.unique ?? 0}</div>
                  <div>Missing: {stats[h]?.missing ?? 0}</div>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
