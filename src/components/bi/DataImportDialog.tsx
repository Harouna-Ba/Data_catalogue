import { useState, useCallback, useMemo } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Upload, AlertCircle, CheckCircle2, Eye, Trash2, Play, X, Plus, Loader2, FileIcon, Database } from "lucide-react";
import { Card } from "@/components/ui/card";
import { usePreprocessingPipeline, type PreprocessingStep } from "@/hooks/usePreprocessingPipeline";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useApp } from "@/context/AppContext";
import { useDataSources } from "@/hooks/useDataSources";
import { secureFetch } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { DataSource } from "@/components/bi/DataSourceManager";

interface DataImportDialogProps {
  open: boolean;
  onClose: () => void;
  onImport: (data: any, columns: any[], fileName: string) => void;
  dashboardName: string;
}

export default function DataImportDialog({
  open,
  onClose,
  onImport,
  dashboardName,
}: DataImportDialogProps) {
  const { queries, exportedFiles, runSqlAsync, remoteAnalyses, remoteSnapshots } = useApp();
  const { sources, fetchTables } = useDataSources();
  const [step, setStep] = useState<"upload" | "catalog" | "database" | "preview" | "preprocessing" | "confirm">("upload");
  const [file, setFile] = useState<File | null>(null);
  const [rawData, setRawData] = useState<any[]>([]);
  const [columnHeaders, setColumnHeaders] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedStepId, setSelectedStepId] = useState<string | null>(null);
  const [transformConfig, setTransformConfig] = useState<Record<string, any>>({});
  const [selectedCatalogItem, setSelectedCatalogItem] = useState<string | null>(null);
  const [catalogPreviewRows, setCatalogPreviewRows] = useState<any[]>([]);
  const [catalogPreviewColumns, setCatalogPreviewColumns] = useState<string[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(false);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [selectedDbSourceId, setSelectedDbSourceId] = useState<string | null>(null);
  const [dbTables, setDbTables] = useState<string[]>([]);
  const [dbLoadingTables, setDbLoadingTables] = useState(false);
  const [dbTableError, setDbTableError] = useState<string | null>(null);
  const [selectedDbTable, setSelectedDbTable] = useState<string | null>(null);
  const [tablePreviewLoading, setTablePreviewLoading] = useState(false);
  const [tablePreviewError, setTablePreviewError] = useState<string | null>(null);

  const pipeline = usePreprocessingPipeline();

  // Traiter l'upload du fichier
  const handleFileUpload = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const uploadedFile = e.target.files?.[0];
      if (!uploadedFile) return;

      setFile(uploadedFile);
      setLoading(true);

      try {
        const text = await uploadedFile.text();
        const PapaModule = await import("papaparse");
        const Papa = (PapaModule as any).default || PapaModule;
        const parsed = Papa.parse<Record<string, string>>(text, {
          header: true,
          skipEmptyLines: true,
          dynamicTyping: false,
        });

        const headers = parsed.meta.fields || [];
        const rows = (parsed.data || []).map((row) => {
          const normalizedRow: Record<string, string> = {};
          headers.forEach((header) => {
            normalizedRow[header] = String(row[header] ?? "").trim();
          });
          return normalizedRow;
        });

        if (headers.length === 0 || rows.length === 0) {
          throw new Error("Fichier vide ou format invalide");
        }

        setRawData(rows);
        setColumnHeaders(headers);

        // Initialiser le pipeline de preprocessing
        const columns = headers.map((name) => ({
          name,
          type: "string",
          nullable: rows.some((r) => !r[name] || r[name] === "NULL" || r[name] === ""),
          sampleValues: rows.slice(0, 5).map((r) => r[name]).filter((v) => v),
        }));

        pipeline.initialize(rows, headers);
        setStep("preview");
      } catch (error) {
        console.error("Erreur lecture fichier:", error);
        alert("Erreur lors de la lecture du fichier: " + (error instanceof Error ? error.message : "Erreur inconnue"));
      } finally {
        setLoading(false);
      }
    },
    [pipeline]
  );

  // Ajouter une étape de transformation
  const handleAddTransform = useCallback(
    (type: PreprocessingStep["type"]) => {
      let label = "";
      let defaultConfig = {};

      switch (type) {
        case "rename":
          label = "Renommer colonne";
          defaultConfig = { oldName: "", newName: "" };
          break;
        case "fillNull":
          label = "Remplir valeurs nulles";
          defaultConfig = { column: "", value: "" };
          break;
        case "filter":
          label = "Filtrer";
          defaultConfig = { filterColumn: "", operator: "=", filterValue: "" };
          break;
        case "transform":
          label = "Transformer colonne";
          defaultConfig = { transformColumn: "", transformType: "uppercase" };
          break;
        case "aggregate":
          label = "Agréger";
          defaultConfig = { groupBy: "", aggregateColumn: "", aggregationType: "sum" };
          break;
      }

      pipeline.addStep(type, label, defaultConfig);
      setStep("preprocessing");
    },
    [pipeline]
  );

  // Mettre à jour la config d'une étape et réappliquer
  const updateStepConfig = useCallback(
    (stepId: string, newConfig: Record<string, any>) => {
      pipeline.applyStep(stepId, newConfig);
    },
    [pipeline]
  );

  const catalogItems = useMemo(() => {
    return [
      ...queries.map((query) => ({
        type: "query" as const,
        id: query.id,
        name: query.name,
        label: `${query.name} — Requête SQL`,
      })),
      ...exportedFiles.map((exported) => ({
        type: "export" as const,
        id: exported.id,
        name: exported.name,
        label: `${exported.name} — Export ${exported.format.toUpperCase()}`,
      })),
      ...remoteAnalyses.map((analysis) => ({
        type: "analysis" as const,
        id: analysis.id,
        name: analysis.name,
        label: `${analysis.name} — Analyse distante`,
      })),
      ...remoteSnapshots.map((snapshot) => ({
        type: "snapshot" as const,
        id: snapshot.id,
        name: snapshot.label,
        label: `${snapshot.label} — Snapshot distant`,
      })),
    ];
  }, [queries, exportedFiles, remoteAnalyses, remoteSnapshots]);

  const inferColumnType = (values: any[]) => {
    const sample = values.filter((v) => v !== null && v !== undefined && v !== "" && v !== "NULL");
    if (sample.length === 0) return "string";
    if (sample.every((v) => typeof v === "boolean" || ["true", "false", "0", "1"].includes(String(v).toLowerCase()))) return "boolean";
    if (sample.every((v) => !isNaN(Number(v)))) return "number";
    return "string";
  };

  const selectedDbSource = sources.find((source) => source.id === selectedDbSourceId);

  const dbSources = useMemo(() => {
    return sources.filter((source) => source.type === "postgresql" || source.type === "mysql");
  }, [sources]);

  const buildSnapshotRows = (snapshot: { headers: string[]; rows: any[][] }) =>
    snapshot.rows.map((row) => {
      const item: Record<string, any> = {};
      snapshot.headers.forEach((header, idx) => {
        item[header] = row[idx];
      });
      return item;
    });

  const handleClose = () => {
    setStep("upload");
    setFile(null);
    setRawData([]);
    setColumnHeaders([]);
    setSelectedStepId(null);
    setTransformConfig({});
    setSelectedCatalogItem(null);
    setCatalogPreviewRows([]);
    setCatalogPreviewColumns([]);
    setCatalogError(null);
    setSelectedDbSourceId(null);
    setDbTables([]);
    setDbLoadingTables(false);
    setDbTableError(null);
    setSelectedDbTable(null);
    setTablePreviewLoading(false);
    setTablePreviewError(null);
    onClose();
  };

  const handleImport = () => {
    if (pipeline.state.data.length === 0) return;
    const columns = columnHeaders.map((name) => ({
      name,
      type: pipeline.state.columns.find((c) => c.name === name)?.type || "string",
    }));
    const importName = file?.name || (selectedDbSource && selectedDbTable ? `${selectedDbSource.name}.${selectedDbTable}` : `dashboard-data`);
    onImport(pipeline.state.data, columns, importName);
    handleClose();
  };

  const handleSelectCatalogItem = useCallback(
    async (value: string) => {
      setSelectedCatalogItem(value);
      setCatalogLoading(true);
      setCatalogError(null);
      setCatalogPreviewRows([]);
      setCatalogPreviewColumns([]);

      const [type, id] = value.split(":");
      if (type === "query") {
        const query = queries.find((q) => q.id === id);
        if (!query) {
          setCatalogError("Requête introuvable");
          setCatalogLoading(false);
          return;
        }

        try {
          const { result, columns, error } = await runSqlAsync(query.sql);
          if (error) {
            setCatalogError(error);
            return;
          }
          setCatalogPreviewRows(result || []);
          setCatalogPreviewColumns(columns || []);
        } catch (err: any) {
          setCatalogError(err?.message || "Erreur lors de l'exécution de la requête");
        } finally {
          setCatalogLoading(false);
        }
      } else if (type === "analysis") {
        const analysis = remoteAnalyses.find((item) => item.id === id);
        if (!analysis) {
          setCatalogError("Analyse distante introuvable");
          setCatalogLoading(false);
          return;
        }
        if (analysis.kind !== "sql" || !analysis.content) {
          setCatalogError("Analyse distante non prise en charge pour l'import");
          setCatalogLoading(false);
          return;
        }
        try {
          const { result, columns, error } = await runSqlAsync(analysis.content);
          if (error) {
            setCatalogError(error);
            return;
          }
          setCatalogPreviewRows(result || []);
          setCatalogPreviewColumns(columns || []);
        } catch (err: any) {
          setCatalogError(err?.message || "Erreur lors de l'exécution de l'analyse distante");
        } finally {
          setCatalogLoading(false);
        }
      } else if (type === "snapshot") {
        const snapshot = remoteSnapshots.find((item) => item.id === id);
        if (!snapshot) {
          setCatalogError("Snapshot introuvable");
          setCatalogLoading(false);
          return;
        }
        setCatalogPreviewRows(buildSnapshotRows(snapshot));
        setCatalogPreviewColumns(snapshot.headers || []);
        setCatalogLoading(false);
      } else if (type === "export") {
        const exported = exportedFiles.find((item) => item.id === id);
        if (!exported) {
          setCatalogError("Export introuvable");
          setCatalogLoading(false);
          return;
        }
        setCatalogPreviewRows(exported.data || []);
        setCatalogPreviewColumns(exported.columns || []);
        setCatalogLoading(false);
      } else {
        setCatalogError("Type de source inconnu");
        setCatalogLoading(false);
      }
    },
    [queries, exportedFiles, runSqlAsync, remoteAnalyses, remoteSnapshots]
  );

  const handleImportCatalog = () => {
    if (!selectedCatalogItem) return;

    const [type, id] = selectedCatalogItem.split(":");
    if (type === "query") {
      const query = queries.find((q) => q.id === id);
      if (!query || catalogPreviewRows.length === 0 || catalogPreviewColumns.length === 0) return;
      const columns = catalogPreviewColumns.map((name) => {
        const values = catalogPreviewRows.map((row) => row[name]);
        return { name, type: inferColumnType(values) };
      });
      onImport(catalogPreviewRows, columns, query.name);
      handleClose();
      return;
    }

    if (type === "analysis") {
      const analysis = remoteAnalyses.find((item) => item.id === id);
      if (!analysis || catalogPreviewRows.length === 0 || catalogPreviewColumns.length === 0) return;
      const columns = catalogPreviewColumns.map((name) => {
        const values = catalogPreviewRows.map((row) => row[name]);
        return { name, type: inferColumnType(values) };
      });
      onImport(catalogPreviewRows, columns, analysis.name);
      handleClose();
      return;
    }

    if (type === "snapshot") {
      const snapshot = remoteSnapshots.find((item) => item.id === id);
      if (!snapshot || catalogPreviewRows.length === 0 || catalogPreviewColumns.length === 0) return;
      const columns = catalogPreviewColumns.map((name) => {
        const values = catalogPreviewRows.map((row) => row[name]);
        return { name, type: inferColumnType(values) };
      });
      onImport(catalogPreviewRows, columns, snapshot.label);
      handleClose();
      return;
    }

    if (type === "export") {
      const exported = exportedFiles.find((item) => item.id === id);
      if (!exported || catalogPreviewRows.length === 0 || catalogPreviewColumns.length === 0) return;
      const columns = exported.columns.map((name) => {
        const values = exported.data.map((row) => row[name]);
        return { name, type: inferColumnType(values) };
      });
      onImport(exported.data, columns, exported.name);
      handleClose();
      return;
    }
  };



  const handleLoadDbTables = useCallback(async () => {
    if (!selectedDbSource) return;
    setDbLoadingTables(true);
    setDbTableError(null);
    try {
      const tables = await fetchTables(selectedDbSource);
      setDbTables(tables);
      setSelectedDbTable(null);
    } catch (error: any) {
      setDbTableError(error?.message || "Impossible de charger les tables");
    } finally {
      setDbLoadingTables(false);
    }
  }, [selectedDbSource, fetchTables]);

  const handleSelectDbTable = useCallback(async (table: string) => {
    if (!selectedDbSource) return;
    setSelectedDbTable(table);
    setTablePreviewLoading(true);
    setTablePreviewError(null);

    try {
      const response = await secureFetch("/api/datasource/table", {
        method: "POST",
        body: JSON.stringify({
          sourceType: selectedDbSource.type,
          config: selectedDbSource.config,
          table,
          limit: 100,
        }),
      });
      const data = await response.json();
      if (!response.ok || data.error) {
        throw new Error(data.error || "Impossible de prévisualiser la table");
      }
      const rows = data.data?.rows || [];
      const headers = rows.length > 0 ? Object.keys(rows[0]) : [];
      setRawData(rows);
      setColumnHeaders(headers);
      pipeline.initialize(rows, headers);
      setStep("preview");
    } catch (error: any) {
      setTablePreviewError(error?.message || "Impossible de charger la prévisualisation");
    } finally {
      setTablePreviewLoading(false);
    }
  }, [selectedDbSource, pipeline]);

  return (
    <Dialog open={open} onOpenChange={(isOpen) => { if (!isOpen) handleClose(); }}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Importer des données pour "{dashboardName}"</DialogTitle>
          <DialogDescription>
            Importez et préparez vos données avec un preprocessing avancé
          </DialogDescription>
        </DialogHeader>

        <Tabs value={step} onValueChange={(value) => setStep(value as typeof step)} className="w-full">
          <TabsList className="grid w-full grid-cols-6">
            <TabsTrigger value="upload">1. Upload</TabsTrigger>
            <TabsTrigger value="catalog" disabled={catalogItems.length === 0}>
              2. Catalogue
            </TabsTrigger>
            <TabsTrigger value="database" disabled={dbSources.length === 0}>
              3. Base de données
            </TabsTrigger>
            <TabsTrigger value="preview" disabled={rawData.length === 0}>
              4. Aperçu
            </TabsTrigger>
            <TabsTrigger value="preprocessing" disabled={rawData.length === 0}>
              5. Preprocessing
            </TabsTrigger>
            <TabsTrigger value="confirm" disabled={rawData.length === 0}>
              6. Confirmation
            </TabsTrigger>
          </TabsList>

          {/* Upload Step */}
          <TabsContent value="upload" className="space-y-4 py-6">
            <div className="border-2 border-dashed rounded-lg p-12 text-center hover:border-primary/50 transition-colors">
              <Upload className="w-12 h-12 mx-auto mb-3 text-muted-foreground" />
              <p className="text-sm font-semibold mb-2">Sélectionnez un fichier CSV</p>
              <p className="text-xs text-muted-foreground mb-4">
                Format accepté: CSV avec entêtes (séparateur: virgule)
              </p>
              <input
                type="file"
                accept=".csv"
                onChange={handleFileUpload}
                className="hidden"
                id="file-input"
                disabled={loading}
              />
              <Button asChild variant="outline" size="sm" disabled={loading}>
                <label htmlFor="file-input" className="cursor-pointer">
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Chargement...
                    </>
                  ) : (
                    "Parcourir"
                  )}
                </label>
              </Button>
              {file && (
                <div className="mt-6 p-3 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded">
                  <CheckCircle2 className="w-4 h-4 inline mr-2 text-green-600" />
                  <span className="text-sm font-medium text-green-700 dark:text-green-400">
                    {file.name}
                  </span>
                  <span className="text-xs text-muted-foreground ml-2">
                    ({(file.size / 1024).toFixed(2)} KB)
                  </span>
                </div>
              )}
            </div>
          </TabsContent>

          {/* Catalog Import Step */}
          <TabsContent value="catalog" className="space-y-4 py-6">
            <Card className="p-4">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="font-semibold flex items-center gap-2">
                    <FileIcon className="w-4 h-4" />
                    Importer depuis le catalogue
                  </h3>
                  <p className="text-xs text-muted-foreground mt-1">
                    Sélectionnez une requête ou un export déjà créé dans le catalogue pour réutiliser ces données dans votre dashboard.
                  </p>
                </div>
                <Badge variant="outline">{catalogItems.length} sources</Badge>
              </div>
              {catalogItems.length === 0 ? (
                <div className="rounded-lg border border-dashed border-muted p-8 text-center text-sm text-muted-foreground">
                  Aucune source trouvée dans les dossiers "queries" ou "exports". Créez une requête ou exportez des données dans le catalogue.
                </div>
              ) : (
                <div className="space-y-4">
                  <Select value={selectedCatalogItem ?? ""} onValueChange={(value) => handleSelectCatalogItem(value)}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Sélectionner une source catalogue" />
                    </SelectTrigger>
                    <SelectContent>
                      {catalogItems.map((item) => (
                        <SelectItem key={`${item.type}:${item.id}`} value={`${item.type}:${item.id}`}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  {catalogLoading && (
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Loader2 className="w-4 h-4 animate-spin" /> Chargement du résultat
                    </div>
                  )}

                  {catalogError && (
                    <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                      Erreur lors du chargement de la source : {catalogError}
                    </div>
                  )}

                  {catalogPreviewRows.length > 0 && (
                    <Card className="p-4">
                      <div className="flex items-center justify-between mb-4">
                        <h4 className="font-semibold text-sm">Aperçu du résultat</h4>
                        <Badge variant="outline">
                          {catalogPreviewRows.length} lignes • {catalogPreviewColumns.length} colonnes
                        </Badge>
                      </div>
                      <div className="overflow-x-auto border rounded-lg">
                        <Table>
                          <TableHeader>
                            <TableRow className="bg-muted">
                              {catalogPreviewColumns.map((col) => (
                                <TableHead key={col} className="text-xs font-semibold">
                                  {col}
                                </TableHead>
                              ))}
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {catalogPreviewRows.slice(0, 10).map((row, idx) => (
                              <TableRow key={idx} className="text-xs">
                                {catalogPreviewColumns.map((col) => (
                                  <TableCell key={`${idx}-${col}`} className="py-2">
                                    {String(row[col] ?? "") || (
                                      <span className="text-muted-foreground italic">-</span>
                                    )}
                                  </TableCell>
                                ))}
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </Card>
                  )}

                  <Button
                    onClick={handleImportCatalog}
                    disabled={!selectedCatalogItem || catalogPreviewRows.length === 0}
                  >
                    Importer la source catalogue
                  </Button>
                </div>
              )}
            </Card>
          </TabsContent>

          {/* Database Import Step */}
          <TabsContent value="database" className="space-y-4 py-6">
            <Card className="p-4">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="font-semibold flex items-center gap-2">
                    <Database className="w-4 h-4" />
                    Importer depuis une base de données
                  </h3>
                  <p className="text-xs text-muted-foreground mt-1">
                    Sélectionnez une source MySQL ou PostgreSQL déjà configurée, puis choisissez une table à importer dans ce dashboard.
                  </p>
                </div>
                <Badge variant="outline">{dbSources.length} sources</Badge>
              </div>

              {dbSources.length === 0 ? (
                <div className="rounded-lg border border-dashed border-muted p-8 text-center text-sm text-muted-foreground">
                  Aucune source de base de données configurée. Allez dans l'onglet Sources de données pour en ajouter.
                </div>
              ) : (
                <div className="space-y-4">
                  <Select value={selectedDbSourceId || ""} onValueChange={(value) => {
                    setSelectedDbSourceId(value || null);
                    setDbTables([]);
                    setSelectedDbTable(null);
                    setRawData([]);
                    setColumnHeaders([]);
                    setTablePreviewError(null);
                  }}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Sélectionner une source de données" />
                    </SelectTrigger>
                    <SelectContent>
                      {dbSources.map((source) => (
                        <SelectItem key={source.id} value={source.id}>
                          {source.name} — {source.type.toUpperCase()}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  {selectedDbSource ? (
                    <div className="space-y-4">
                      <div className="flex items-center gap-3">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={handleLoadDbTables}
                          disabled={dbLoadingTables}
                        >
                          {dbLoadingTables ? <Loader2 className="w-4 h-4 animate-spin" /> : "Charger les tables"}
                        </Button>
                        {selectedDbSource.status !== "valid" && (
                          <span className="text-[11px] text-destructive">Cette source n'a pas été testée ou n'est pas validée.</span>
                        )}
                      </div>

                      {dbTableError && (
                        <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
                          {dbTableError}
                        </div>
                      )}

                      {dbTables.length > 0 && (
                        <div className="grid gap-2">
                          {dbTables.map((table) => (
                            <button
                              key={table}
                              onClick={() => handleSelectDbTable(table)}
                              className={cn(
                                "w-full rounded-md border px-3 py-2 text-left text-sm transition-colors",
                                selectedDbTable === table
                                  ? "border-primary bg-[hsl(var(--primary)/0.08)] text-foreground"
                                  : "border-border bg-card text-muted-foreground hover:border-primary hover:bg-[hsl(var(--primary)/0.03)]"
                              )}
                            >
                              {table}
                            </button>
                          ))}
                        </div>
                      )}

                      {tablePreviewError && (
                        <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
                          {tablePreviewError}
                        </div>
                      )}

                      {tablePreviewLoading && (
                        <div className="flex items-center gap-2 text-sm text-muted-foreground">
                          <Loader2 className="w-4 h-4 animate-spin" /> Chargement de l'aperçu...
                        </div>
                      )}

                      {rawData.length > 0 && columnHeaders.length > 0 && (
                        <Card className="p-4">
                          <div className="flex items-center justify-between mb-4">
                            <h4 className="font-semibold text-sm">Aperçu de la table {selectedDbTable}</h4>
                            <Badge variant="outline">
                              {rawData.length} lignes • {columnHeaders.length} colonnes
                            </Badge>
                          </div>
                          <div className="overflow-x-auto border rounded-lg">
                            <Table>
                              <TableHeader>
                                <TableRow className="bg-muted">
                                  {columnHeaders.map((col) => (
                                    <TableHead key={col} className="text-xs font-semibold">
                                      {col}
                                    </TableHead>
                                  ))}
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {rawData.slice(0, 10).map((row, idx) => (
                                  <TableRow key={idx} className="text-xs">
                                    {columnHeaders.map((col) => (
                                      <TableCell key={`${idx}-${col}`} className="py-2">
                                        {String(row[col] ?? "") || (
                                          <span className="text-muted-foreground italic">-</span>
                                        )}
                                      </TableCell>
                                    ))}
                                  </TableRow>
                                ))}
                              </TableBody>
                            </Table>
                          </div>
                        </Card>
                      )}
                    </div>
                  ) : null}
                </div>
              )}
            </Card>
          </TabsContent>

          {/* Preview Step */}
          <TabsContent value="preview" className="space-y-4 py-6">
            <Card className="p-4">
              <div className="flex items-center justify-between mb-4">
                <h3 className="font-semibold flex items-center gap-2">
                  <Eye className="w-4 h-4" />
                  Aperçu des données brutes
                </h3>
                <Badge variant="outline">
                  {rawData.length} lignes • {columnHeaders.length} colonnes
                </Badge>
              </div>
              <div className="overflow-x-auto border rounded-lg">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted">
                      {columnHeaders.map((col) => (
                        <TableHead key={col} className="text-xs font-semibold">
                          {col}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rawData.slice(0, 10).map((row, idx) => (
                      <TableRow key={idx} className="text-xs">
                        {columnHeaders.map((col) => (
                          <TableCell key={`${idx}-${col}`} className="py-2">
                            {row[col] || (
                              <span className="text-muted-foreground italic">-</span>
                            )}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              {rawData.length > 10 && (
                <p className="text-xs text-muted-foreground mt-2">
                  ... et {rawData.length - 10} lignes supplémentaires
                </p>
              )}
            </Card>
          </TabsContent>

          {/* Preprocessing Step */}
          <TabsContent value="preprocessing" className="space-y-4 py-6">
            <div className="grid grid-cols-3 gap-4">
              {/* Steps Panel */}
              <div className="col-span-2 space-y-3">
                <Card className="p-4">
                  <h3 className="font-semibold text-sm mb-3">Étapes de nettoyage appliquées</h3>
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {pipeline.state.steps.map((step) => (
                      <Card
                        key={step.id}
                        className={`p-3 cursor-pointer border transition-colors ${
                          selectedStepId === step.id ? "border-primary bg-primary/5" : "hover:border-primary/50"
                        }`}
                        onClick={() => setSelectedStepId(step.id)}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={step.enabled}
                              onChange={() => pipeline.disableStep(step.id)}
                              onClick={(e) => e.stopPropagation()}
                              className="w-4 h-4"
                            />
                            <div className="flex-1">
                              <p className="text-sm font-medium">{step.label}</p>
                              <p className="text-xs text-muted-foreground">{step.type}</p>
                            </div>
                          </div>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={(e) => {
                              e.stopPropagation();
                              pipeline.removeStep(step.id);
                              setSelectedStepId(null);
                            }}
                          >
                            <X className="w-4 h-4" />
                          </Button>
                        </div>
                      </Card>
                    ))}
                  </div>
                </Card>

                {/* Add Transform Buttons */}
                <Card className="p-4">
                  <h3 className="font-semibold text-sm mb-3">Ajouter une transformation</h3>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleAddTransform("rename")}
                      className="text-xs"
                    >
                      <Plus className="w-3 h-3 mr-1" />
                      Renommer
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleAddTransform("fillNull")}
                      className="text-xs"
                    >
                      <Plus className="w-3 h-3 mr-1" />
                      Remplir nulles
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleAddTransform("filter")}
                      className="text-xs"
                    >
                      <Plus className="w-3 h-3 mr-1" />
                      Filtrer
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleAddTransform("transform")}
                      className="text-xs"
                    >
                      <Plus className="w-3 h-3 mr-1" />
                      Transformer
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleAddTransform("aggregate")}
                      className="text-xs col-span-2"
                    >
                      <Plus className="w-3 h-3 mr-1" />
                      Agréger
                    </Button>
                  </div>
                </Card>
              </div>

              {/* Config Panel */}
              <div className="space-y-3">
                <Card className="p-4">
                  <h3 className="font-semibold text-sm mb-3">Configuration du type</h3>
                  <div className="space-y-2 max-h-64 overflow-y-auto">
                    {pipeline.state.columns.map((col) => (
                      <div key={col.name} className="text-xs">
                        <div className="font-medium truncate">{col.name}</div>
                        <Badge variant="secondary" className="text-xs">
                          {col.type}
                        </Badge>
                        {col.nullable && (
                          <p className="text-muted-foreground text-xs mt-1">Contient nulles</p>
                        )}
                      </div>
                    ))}
                  </div>
                </Card>
              </div>
            </div>
          </TabsContent>

          {/* Confirmation Step */}
          <TabsContent value="confirm" className="space-y-4 py-6">
            <Card className="p-4">
              <h3 className="font-semibold text-sm mb-3 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-green-600" />
                Aperçu final des données
              </h3>
              <div className="overflow-x-auto border rounded-lg max-h-80">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-muted">
                      {columnHeaders.map((col) => (
                        <TableHead key={col} className="text-xs font-semibold">
                          {col}
                        </TableHead>
                      ))}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pipeline.state.data.slice(0, 10).map((row, idx) => (
                      <TableRow key={idx} className="text-xs">
                        {columnHeaders.map((col) => (
                          <TableCell key={`${idx}-${col}`} className="py-2">
                            {row[col] || (
                              <span className="text-muted-foreground italic">-</span>
                            )}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </Card>

            <Card className="p-4 bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-blue-600 mt-0.5 flex-shrink-0" />
                <div className="text-sm">
                  <p className="font-semibold text-blue-900 dark:text-blue-200">
                    {pipeline.state.data.length} lignes seront importées
                  </p>
                  <p className="text-blue-800 dark:text-blue-300 text-xs mt-1">
                    avec {columnHeaders.length} colonnes détectées et typées automatiquement
                  </p>
                </div>
              </div>
            </Card>

            <Card className="p-4 bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-amber-600 mt-0.5 flex-shrink-0" />
                <div className="text-sm">
                  <p className="font-semibold text-amber-900 dark:text-amber-200">
                    Données isolées par dashboard
                  </p>
                  <p className="text-amber-800 dark:text-amber-300 text-xs mt-1">
                    Ces données seront exclusivement liées à ce dashboard et n'apparaîtront pas dans les autres projets
                  </p>
                </div>
              </div>
            </Card>
          </TabsContent>
        </Tabs>

        <DialogFooter className="flex justify-between">
          <Button variant="outline" onClick={handleClose}>
            Annuler
          </Button>
          <div className="flex gap-2">
            {step === "upload" && (
              <Button onClick={() => setStep("preview")} disabled={!file}>
                Suivant
              </Button>
            )}
            {step === "catalog" && (
              <Button
                data-testid="import-catalog-query"
                onClick={handleImportCatalog}
                disabled={!selectedCatalogItem || catalogPreviewRows.length === 0}
              >
                <FileIcon className="w-4 h-4 mr-2" />
                Importer la source catalogue
              </Button>
            )}
            {step === "database" && (
              <Button onClick={() => setStep("preview")} disabled={pipeline.state.data.length === 0}>
                Suivant
              </Button>
            )}
            {step === "preview" && (
              <Button onClick={() => setStep("preprocessing")}>
                Suivant
              </Button>
            )}
            {step === "preprocessing" && (
              <Button onClick={() => setStep("confirm")}>
                Suivant
              </Button>
            )}
            {step === "confirm" && (
              <Button data-testid="import-final" onClick={handleImport} disabled={pipeline.state.data.length === 0}>
                <FileIcon className="w-4 h-4 mr-2" />
                Importer
              </Button>
            )}
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
