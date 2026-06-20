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
import { Download, ChevronDown, Database } from "lucide-react";

type Row = Record<string, any>;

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

  const workerRef = useRef<Worker | null>(null);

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
      if ((e.target as HTMLElement).closest('[data-filter-menu]') === null) {
        setOpenFilterCol(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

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

    return rows;
  }, [rawRows, editedRows, filterQuery, headers, columnFilters, columnStats]);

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
    <div className="space-y-6 bg-[hsl(var(--background))] min-h-screen p-6">
      {/* Header */}
      <div className="space-y-2">
        {/*<h1 className="text-3xl font-bold text-foreground">Data Manip</h1>*/}
        <p className="text-sm text-muted-foreground">Manipulation avancée des CSV / Excel / Catalogue</p>
      </div>

      {/* Source Selector Section */}
      <Card className="border border-border bg-gradient-to-r from-[hsl(var(--surface-sunken))] to-[hsl(var(--card))] p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-blue-100 rounded-lg">
              <Database className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <div className="font-medium text-foreground">Sources de données</div>
              <div className="text-sm text-muted-foreground">
                {sourceName || 'Choisissez une source : base de données, fichier local ou catalogue'}
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant={sourceKind === 'database' ? 'default' : 'outline'}
              onClick={() => setSourceKind('database')}
            >
              Base de données
            </Button>
            <Button
              variant={sourceKind === 'local' ? 'default' : 'outline'}
              onClick={() => setSourceKind('local')}
            >
              Fichier local
            </Button>
            <Button
              variant={sourceKind === 'catalog' ? 'default' : 'outline'}
              onClick={() => setSourceKind('catalog')}
            >
              Catalogue
            </Button>
          </div>
        </div>

        <div className="mt-6">
          {sourceKind === 'database' && (
            <div className="grid gap-4 xl:grid-cols-[1fr_auto]">
              <div className="space-y-4">
                <div className="space-y-1">
                  <div className="text-sm font-medium text-foreground">Connexion</div>
                  {sources.length ? (
                    <select
                      className="w-full rounded-md border border-border bg-[hsl(var(--card))] px-3 py-2 text-sm text-foreground shadow-sm focus:border-border focus:outline-none"
                      value={selectedSourceId}
                      onChange={(e) => setSelectedSourceId(e.target.value)}
                    >
                      {sources.map((source) => (
                        <option key={source.id} value={source.id}>{source.name}</option>
                      ))}
                    </select>
                  ) : (
                    <div className="rounded-lg border border-dashed border-border bg-[hsl(var(--surface-sunken))] px-3 py-3 text-sm text-muted-foreground">
                      Aucune source connectée. Connectez une base de données dans Bi Studio ou Pipelines.
                    </div>
                  )}
                </div>

                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-sm font-medium text-foreground">Table</div>
                    {tablesLoading && <span className="text-xs text-muted-foreground">Chargement des tables…</span>}
                  </div>
                  <select
                    className="w-full rounded-md border border-border bg-[hsl(var(--card))] px-3 py-2 text-sm text-foreground shadow-sm focus:border-border focus:outline-none"
                    value={selectedTable}
                    onChange={(e) => setSelectedTable(e.target.value)}
                    disabled={!dbTables.length || tablesLoading}
                  >
                    <option value="">Sélectionnez une table</option>
                    {dbTables.map((table) => (
                      <option key={table} value={table}>{table}</option>
                    ))}
                  </select>
                  {tableError && <p className="text-xs text-red-600">{tableError}</p>}
                </div>
              </div>

              <div className="space-y-4">
                <div className="flex flex-wrap gap-3">
                  <Button variant="outline" onClick={() => { if (selectedSourceId) setSelectedSourceId(selectedSourceId); }} disabled={!selectedSourceId || tablesLoading}>
                    Actualiser les tables
                  </Button>
                  <Button disabled={!selectedSourceId || !selectedTable || tableLoading} onClick={() => {
                    const source = sources.find((s) => s.id === selectedSourceId);
                    if (source && selectedTable) loadDbTable(source, selectedTable);
                  }}>
                    {tableLoading ? 'Chargement...' : 'Charger la table'}
                  </Button>
                </div>
                <div className="space-y-2">
                  <div className="text-sm font-medium text-foreground">Aperçu</div>
                  <div className="rounded-lg border border-border bg-[hsl(var(--surface-sunken))] p-4 text-sm text-muted-foreground">
                    {selectedTable ? `Chargé depuis ${selectedTable}` : 'Sélectionnez une table pour prévisualiser les données ici.'}
                  </div>
                </div>
              </div>
            </div>
          )}

          {sourceKind === 'local' && (
            <div className="grid gap-4 xl:grid-cols-[1fr_auto]">
              <div className="rounded-lg border border-border bg-[hsl(var(--surface-sunken))] p-4">
                <div className="text-sm font-medium text-foreground">Importer un fichier local</div>
                <div className="text-sm text-muted-foreground">CSV, Excel, JSON ou TXT</div>
                <label className="inline-flex items-center justify-center rounded-lg bg-blue-600 px-4 py-2 mt-4 text-sm font-medium text-white hover:bg-blue-700 cursor-pointer">
                  Choisir un fichier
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
                {fileError && <p className="text-xs text-red-600 mt-2">{fileError}</p>}
              </div>
              <div className="rounded-lg border border-border bg-[hsl(var(--surface-sunken))] p-4">
                <div className="text-sm font-medium text-foreground">Aperçu</div>
                <div className="mt-2 text-sm text-muted-foreground">
                  {sourceName ? `Chargé depuis ${sourceName}` : 'Importez un fichier pour prévisualiser les données ici.'}
                </div>
              </div>
            </div>
          )}

          {sourceKind === 'catalog' && (
            <div className="grid gap-4 xl:grid-cols-[1fr_auto]">
              <div className="space-y-4">
                <div className="space-y-1">
                  <div className="text-sm font-medium text-foreground">Dataset du catalogue</div>
                  {datasets.length ? (
                    <select
                      className="w-full rounded-md border border-border bg-[hsl(var(--card))] px-3 py-2 text-sm text-foreground shadow-sm focus:border-border focus:outline-none"
                      value={selectedCatalogId}
                      onChange={(e) => setSelectedCatalogId(e.target.value)}
                    >
                      <option value="">Sélectionnez un dataset</option>
                      {datasets.map((dataset) => (
                        <option key={dataset.id} value={dataset.id}>{dataset.name}</option>
                      ))}
                    </select>
                  ) : (
                    <div className="rounded-lg border border-dashed border-border bg-[hsl(var(--surface-sunken))] px-3 py-3 text-sm text-muted-foreground">
                      Aucun dataset dans le catalogue. Importez un fichier dans Catalogue pour en ajouter.
                    </div>
                  )}
                </div>
              </div>
              <div className="rounded-lg border border-border bg-[hsl(var(--surface-sunken))] p-4">
                <div className="text-sm font-medium text-foreground">Aperçu</div>
                <div className="mt-2 text-sm text-muted-foreground">
                  {sourceName ? `Chargé depuis ${sourceName}` : 'Sélectionnez un dataset du catalogue pour prévisualiser les données ici.'}
                </div>
              </div>
            </div>
          )}
        </div>
      </Card>

      {/* Data Section */}
      <div className="space-y-4">
        {/* Main Table */}
        <Card className="border border-border p-4 flex flex-col">
          <div className="flex items-center justify-between mb-3 flex-shrink-0">
            <h3 className="text-sm font-semibold text-foreground">Source Data</h3>
            <div className="flex gap-1">
              <Button size="sm" onClick={() => exportCSV(filtered)} className="text-xs h-8"><Download className="w-3 h-3 mr-1" />CSV</Button>
              <Button size="sm" onClick={() => exportXLSX(filtered)} className="text-xs h-8"><Download className="w-3 h-3 mr-1" />XLSX</Button>
            </div>
          </div>

          {/* Stats Cards - Compact */}
          <div className="grid gap-2 sm:grid-cols-3 mb-3 flex-shrink-0">
            <div className="bg-[hsl(var(--surface-sunken))] p-2 rounded-lg text-xs">
              <div className="text-muted-foreground">Count</div>
              <div className="text-lg font-bold text-foreground">{filtered.length}</div>
            </div>
            <div className="bg-[hsl(var(--surface-sunken))] p-2 rounded-lg text-xs">
              <div className="text-muted-foreground">Unique</div>
              <div className="text-lg font-bold text-foreground">{Object.values(stats).reduce((a, c) => a + (c?.unique || 0), 0)}</div>
            </div>
            <div className="bg-[hsl(var(--surface-sunken))] p-2 rounded-lg text-xs">
              <div className="text-muted-foreground">Missing</div>
              <div className="text-lg font-bold text-foreground">{Object.values(stats).reduce((a, c) => a + (c?.missing || 0), 0)}</div>
            </div>
          </div>

          {/* Quick Stats */}
          <div className="mb-3">
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-xs font-semibold text-foreground uppercase tracking-[0.12em]">Stats rapides</h4>
            </div>
            <div className="overflow-x-auto">
              <div className="flex gap-2 min-w-max">
                {headers.slice(0, 8).map((h) => (
                  <div key={h} className="min-w-[170px] bg-[hsl(var(--surface-sunken))] p-3 rounded-lg text-xs">
                    <div className="font-semibold text-foreground truncate">{formatLabel(h).substring(0, 20)}</div>
                    <div className="text-muted-foreground mt-1 text-xs space-y-0.5">
                      <div>U: {stats[h]?.unique ?? 0}</div>
                      <div>M: {stats[h]?.missing ?? 0}</div>
                      {stats[h]?.mean !== null && <div>Avg: {stats[h]?.mean?.toFixed(1)}</div>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Search */}
          <div className="mb-3 flex-shrink-0">
            <Input
              placeholder="Recherche..."
              value={filterQuery}
              onChange={(e) => { setFilterQuery(e.target.value); setPage(1); }}
              className="text-xs h-8"
            />
          </div>

          {/* Table - Flex Grow */}
          <div className="border border-border rounded-lg overflow-hidden flex-1 flex flex-col">
            <div className="overflow-auto flex-1">
              <Table className="min-w-full text-xs">
                <TableHeader className="sticky top-0 bg-[hsl(var(--surface-sunken))]">
                  <TableRow>
                    {headers.map((h) => (
                      <TableHead key={h} className="font-semibold text-foreground text-[11px] px-2 py-1 relative group">
                        <div className="flex items-center justify-between gap-1">
                          <span>{formatLabel(h).substring(0, 20)}</span>
                          <div className="relative" data-filter-menu>
                            <button
                              className={`p-0.5 rounded hover:bg-[hsl(var(--surface-sunken))] transition ${columnFilters[h]?.length > 0 ? 'bg-blue-200 text-blue-700' : ''}`}
                              onClick={() => setOpenFilterCol(openFilterCol === h ? null : h)}
                            >
                              <ChevronDown className="w-3 h-3" />
                            </button>
                            
                            {/* Filter Dropdown Menu */}
                            {openFilterCol === h && (
                              <div className="absolute top-full right-0 mt-1 bg-[hsl(var(--card))] border border-border rounded-lg shadow-lg z-50 w-48 max-h-64 overflow-y-auto" data-filter-menu>
                                <div className="p-2 border-b border-border sticky top-0 bg-[hsl(var(--card))]">
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="w-full text-xs h-7 justify-start"
                                    onClick={() => clearColumnFilter(h)}
                                  >
                                    Tout afficher
                                  </Button>
                                </div>
                                <div className="p-2 space-y-1 max-h-48 overflow-y-auto">
                                  {(columnStats[h] || []).slice(0, 50).map((val) => (
                                    <label key={val} className="flex items-center gap-2 p-1 hover:bg-[hsl(var(--surface-sunken))] rounded cursor-pointer text-xs">
                                      <input
                                        type="checkbox"
                                        checked={(columnFilters[h] || []).includes(val)}
                                        onChange={() => toggleColumnFilter(h, val)}
                                        className="w-3 h-3"
                                      />
                                      <span className="truncate">{val.substring(0, 20)}</span>
                                    </label>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        </div>
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pageRows.map((r, i) => (
                    <TableRow key={i} className="hover:bg-[hsl(var(--surface-sunken))]">
                      {headers.map((h) => (
                        <TableCell key={h} className="text-[11px] text-foreground p-1.5 border-b border-border">{String(r[h] ?? '').substring(0, 30)}</TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>

          {/* Pagination */}
          <div className="flex items-center justify-between text-xs text-muted-foreground mt-3 flex-shrink-0">
            <span>{filtered.length} lignes {Object.keys(columnFilters).length > 0 && `• ${Object.keys(columnFilters).length} colonne(s) filtrée(s)`} • Page {page}/{pageCount}</span>
            <div className="flex items-center gap-2">
              {Object.keys(columnFilters).length > 0 && (
                <Button size="sm" variant="outline" className="text-xs h-7 px-2" onClick={clearAllFilters}>Effacer filtres</Button>
              )}
              <Pagination current={page} total={pageCount} onChange={(p) => setPage(p)} />
            </div>
          </div>
        </Card>

        {/* Right Sidebar: Stats */}
        {/* <Card className="border border-slate-200 p-4 h-fit lg:h-[600px] lg:overflow-y-auto">
          <h3 className="text-sm font-semibold text-slate-900 mb-3">Stats rapides</h3>
          <div className="space-y-2">
            {headers.slice(0, 8).map((h) => (
              <div key={h} className="bg-slate-50 p-2 rounded-lg text-xs">
                <div className="font-semibold text-slate-900 truncate">{formatLabel(h).substring(0, 20)}</div>
                <div className="text-slate-600 mt-1 text-xs space-y-0.5">
                  <div>U: {stats[h]?.unique ?? 0}</div>
                  <div>M: {stats[h]?.missing ?? 0}</div>
                  {stats[h]?.mean !== null && <div>Avg: {stats[h]?.mean?.toFixed(1)}</div>}
                </div>
              </div>
            ))}
          </div>
        </Card> */}
      </div>
    </div>
  );
}
