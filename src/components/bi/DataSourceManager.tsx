import { useState, useCallback, useMemo } from "react";
import { Button } from "@/components/ui/button";
import {
  Plus, Trash2, TestTube, Eye, EyeOff, Save, X, Check,
  Database, AlertCircle, Loader2,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";

export type DataSourceType = "postgresql" | "mysql" | "powerbi" | "csv";

export interface DataSource {
  id: string;
  name: string;
  type: DataSourceType;
  config: Record<string, any>;
  createdAt: Date;
  lastTested?: Date;
  status?: "valid" | "invalid" | "testing";
}

interface DataSourceManagerProps {
  sources: DataSource[];
  onAdd: (source: DataSource) => void;
  onDelete: (id: string) => void;
  onUpdate: (id: string, config: Partial<DataSource>) => void;
  onTest: (source: DataSource) => Promise<boolean>;
  onFetchTables?: (source: DataSource) => Promise<string[]>;
  onImportTable?: (source: DataSource, table: string) => Promise<void>;
}

const sourceConfigs: Record<DataSourceType, { label: string; fields: any[] }> = {
  postgresql: {
    label: "PostgreSQL",
    fields: [
      { key: "host", label: "Host", type: "text", required: true, placeholder: "localhost" },
      { key: "port", label: "Port", type: "number", required: true, placeholder: "5432" },
      { key: "database", label: "Database", type: "text", required: true },
      { key: "user", label: "Utilisateur", type: "text", required: true },
      { key: "password", label: "Mot de passe", type: "password", required: true },
      { key: "ssl", label: "SSL", type: "checkbox", required: false },
    ],
  },
  mysql: {
    label: "MySQL",
    fields: [
      { key: "host", label: "Host", type: "text", required: true, placeholder: "localhost" },
      { key: "port", label: "Port", type: "number", required: true, placeholder: "3306" },
      { key: "database", label: "Database", type: "text", required: true },
      { key: "user", label: "Utilisateur", type: "text", required: true },
      { key: "password", label: "Mot de passe", type: "password", required: true },
    ],
  },
  powerbi: {
    label: "Power BI",
    fields: [
      { key: "tenantId", label: "Tenant ID", type: "text", required: true },
      { key: "clientId", label: "Client ID", type: "text", required: true },
      { key: "clientSecret", label: "Client Secret", type: "password", required: true },
      { key: "workspaceId", label: "Workspace ID", type: "text", required: true },
    ],
  },
  csv: {
    label: "CSV/Excel",
    fields: [
      { key: "url", label: "URL ou Chemin", type: "text", required: true, placeholder: "https://..." },
      { key: "format", label: "Format", type: "select", required: true, options: ["csv", "json", "xlsx"] },
    ],
  },
};

export default function DataSourceManager({
  sources,
  onAdd,
  onDelete,
  onUpdate,
  onTest,
  onFetchTables,
  onImportTable,
}: DataSourceManagerProps) {
  const { toast } = useToast();
  const [showAdd, setShowAdd] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedType, setSelectedType] = useState<DataSourceType>("postgresql");
  const [formData, setFormData] = useState<Record<string, any>>({});
  const [showPasswords, setShowPasswords] = useState<Record<string, boolean>>({});
  const [testing, setTesting] = useState<string | null>(null);
  const [expandedSourceId, setExpandedSourceId] = useState<string | null>(null);
  const [tableList, setTableList] = useState<Record<string, string[]>>({});
  const [tableLoading, setTableLoading] = useState<Record<string, boolean>>({});
  const [tableError, setTableError] = useState<Record<string, string | null>>({});

  const config = sourceConfigs[selectedType];

  const handleAddNew = useCallback(() => {
    setSelectedType("postgresql");
    setFormData({});
    setEditingId(null);
    setShowAdd(true);
  }, []);

  const handleEditSource = useCallback((source: DataSource) => {
    setSelectedType(source.type);
    setFormData(source.config);
    setEditingId(source.id);
    setShowAdd(true);
  }, []);

  const handleSave = useCallback(async () => {
    const required = config.fields.filter(f => f.required);
    const missing = required.filter(f => !formData[f.key]);

    if (missing.length > 0) {
      toast({
        title: "Champs manquants",
        description: `Complétez : ${missing.map(f => f.label).join(", ")}`,
        variant: "destructive",
      });
      return;
    }

    const source: DataSource = {
      id: editingId || crypto.randomUUID(),
      name: formData.name || `${config.label} - ${new Date().toLocaleDateString()}`,
      type: selectedType,
      config: formData,
      createdAt: new Date(),
    };

    if (editingId) {
      onUpdate(editingId, { config: formData });
    } else {
      onAdd(source);
    }

    setShowAdd(false);
    setFormData({});
    toast({
      title: "Source sauvegardée",
      description: editingId ? "Mise à jour réussie" : "Nouvelle source ajoutée",
    });
  }, [config, formData, editingId, onAdd, onUpdate, toast]);

  const handleTestConnection = useCallback(async (source: DataSource) => {
    setTesting(source.id);
    try {
      const success = await onTest(source);
      if (success) {
        onUpdate(source.id, {
          status: "valid",
          lastTested: new Date(),
        });
        toast({
          title: "Connexion réussie",
          description: "La source de données est valide",
        });
      }
    } catch (error: any) {
      onUpdate(source.id, { status: "invalid" });
      toast({
        title: "Connexion échouée",
        description: error?.message || "Vérifiez les paramètres de connexion",
        variant: "destructive",
      });
    } finally {
      setTesting(null);
    }
  }, [onTest, onUpdate, toast]);

  const fetchTables = useCallback(async (source: DataSource) => {
    if (!onFetchTables) return;
    setTableLoading((prev) => ({ ...prev, [source.id]: true }));
    setTableError((prev) => ({ ...prev, [source.id]: null }));

    try {
      const tables = await onFetchTables(source);
      setTableList((prev) => ({ ...prev, [source.id]: tables }));
      setExpandedSourceId(source.id);
    } catch (error: any) {
      setTableError((prev) => ({
        ...prev,
        [source.id]: error?.message || "Impossible de charger les tables",
      }));
    } finally {
      setTableLoading((prev) => ({ ...prev, [source.id]: false }));
    }
  }, [onFetchTables]);

  const importTable = useCallback(async (source: DataSource, table: string) => {
    if (!onImportTable) return;
    try {
      await onImportTable(source, table);
      toast({
        title: "Table importée",
        description: `${table} a été ajoutée aux sources de données`,
      });
    } catch (error: any) {
      toast({
        title: "Erreur d'import",
        description: error?.message || "Impossible d'importer la table",
        variant: "destructive",
      });
    }
  }, [onImportTable, toast]);

  const typeOptions: DataSourceType[] = ["postgresql", "mysql", "powerbi", "csv"];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">Sources de Données</h3>
        <Button size="sm" onClick={handleAddNew} className="gap-1.5">
          <Plus className="w-3.5 h-3.5" />
          Ajouter
        </Button>
      </div>

      {/* Sources List */}
      <div className="space-y-2">
        {sources.map((source) => (
          <div
            key={source.id}
            className="p-3.5 rounded-lg border border-border/50 bg-card/50 hover:bg-card transition-colors overflow-hidden"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <Database className="w-4 h-4 text-muted-foreground shrink-0" />
                  <h4 className="font-medium text-sm truncate">{source.name}</h4>
                  <span className="text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground shrink-0">
                    {sourceConfigs[source.type].label}
                  </span>
                  {source.status && (
                    <div className="flex items-center gap-1">
                      {source.status === "valid" && (
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                      )}
                      {source.status === "invalid" && (
                        <AlertCircle className="w-3.5 h-3.5 text-destructive" />
                      )}
                    </div>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  Créée {new Date(source.createdAt).toLocaleDateString()}
                  {source.lastTested && (
                    <>
                      {" "}· Testée {new Date(source.lastTested).toLocaleDateString()}
                    </>
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1 shrink-0">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => handleTestConnection(source)}
                  disabled={testing === source.id}
                  className="h-7 px-2 gap-1"
                >
                  {testing === source.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <TestTube className="w-3.5 h-3.5" />
                  )}
                  Tester
                </Button>
                {onFetchTables && onImportTable && (source.type === 'postgresql' || source.type === 'mysql') && source.status === 'valid' && (
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => fetchTables(source)}
                    className="h-7 px-2 gap-1"
                  >
                    <Database className="w-3.5 h-3.5" />
                    Tables
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => handleEditSource(source)}
                  className="h-7 px-2"
                >
                  <Eye className="w-3.5 h-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    onDelete(source.id);
                    toast({
                      title: "Source supprimée",
                    });
                  }}
                  className="h-7 px-2 text-destructive hover:text-destructive"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
            {expandedSourceId === source.id && (
              <div className="mt-3 space-y-2 border-t border-border/50 pt-3 text-sm text-muted-foreground">
                {tableLoading[source.id] ? (
                  <div className="flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" /> Chargement des tables...
                  </div>
                ) : tableError[source.id] ? (
                  <div className="text-destructive">{tableError[source.id]}</div>
                ) : tableList[source.id] && tableList[source.id].length > 0 ? (
                  <div className="space-y-2">
                    {tableList[source.id].map((tableName) => (
                      <div key={tableName} className="flex items-center justify-between gap-2 p-2 rounded border border-border/50 bg-background">
                        <span className="text-xs break-all">{tableName}</span>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => importTable(source, tableName)}
                          className="h-7 px-2 text-xs"
                        >
                          Importer
                        </Button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div>Aucune table trouvée pour cette source</div>
                )}
              </div>
            )}
          </div>
        ))}
        {sources.length === 0 && !showAdd && (
          <p className="text-xs text-muted-foreground text-center py-4">
            Aucune source de données. Cliquez sur "Ajouter" pour en créer une.
          </p>
        )}
      </div>

      {/* Add/Edit Form */}
      <AnimatePresence>
        {showAdd && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="p-4 rounded-lg border border-border/50 bg-muted/20 space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-sm">
                  {editingId ? "Modifier" : "Nouvelle"} Source
                </h4>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setShowAdd(false);
                    setFormData({});
                    setEditingId(null);
                  }}
                  className="h-6 w-6 p-0"
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>

              {/* Type Selector */}
              <div>
                <label className="block text-xs font-medium mb-2">Type de Source</label>
                <div className="grid grid-cols-2 gap-2">
                  {typeOptions.map((type) => (
                    <button
                      key={type}
                      onClick={() => {
                        setSelectedType(type);
                        setFormData({});
                      }}
                      className={cn(
                        "px-3 py-2 rounded-md border text-xs font-medium transition-all",
                        selectedType === type
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border hover:border-border/80"
                      )}
                    >
                      {sourceConfigs[type].label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Name Field */}
              <div>
                <label className="block text-xs font-medium mb-1.5">Nom</label>
                <input
                  type="text"
                  value={formData.name || ""}
                  onChange={(e) =>
                    setFormData((p) => ({ ...p, name: e.target.value }))
                  }
                  placeholder="Ex: Production DB"
                  className="w-full px-3 py-2 rounded-md border border-border bg-background text-sm focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>

              {/* Config Fields */}
              <div className="space-y-3">
                {config.fields.map((field) => (
                  <div key={field.key}>
                    <label className="block text-xs font-medium mb-1.5">
                      {field.label}
                      {field.required && <span className="text-destructive ml-1">*</span>}
                    </label>
                    {field.type === "checkbox" ? (
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={formData[field.key] || false}
                          onChange={(e) =>
                            setFormData((p) => ({
                              ...p,
                              [field.key]: e.target.checked,
                            }))
                          }
                          className="w-4 h-4 rounded border-border"
                        />
                        <span className="text-xs text-muted-foreground">
                          Activer SSL
                        </span>
                      </label>
                    ) : field.type === "select" ? (
                      <select
                        value={formData[field.key] || ""}
                        onChange={(e) =>
                          setFormData((p) => ({
                            ...p,
                            [field.key]: e.target.value,
                          }))
                        }
                        className="w-full px-3 py-2 rounded-md border border-border bg-background text-sm focus:outline-none focus:ring-1 focus:ring-ring"
                      >
                        <option value="">Sélectionner...</option>
                        {field.options?.map((opt: string) => (
                          <option key={opt} value={opt}>
                            {opt.toUpperCase()}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <div className="relative">
                        <input
                          type={
                            field.type === "password" &&
                            !showPasswords[field.key]
                              ? "password"
                              : "text"
                          }
                          value={formData[field.key] || ""}
                          onChange={(e) =>
                            setFormData((p) => ({
                              ...p,
                              [field.key]: e.target.value,
                            }))
                          }
                          placeholder={field.placeholder}
                          className="w-full px-3 py-2 rounded-md border border-border bg-background text-sm focus:outline-none focus:ring-1 focus:ring-ring"
                        />
                        {field.type === "password" && (
                          <button
                            type="button"
                            onClick={() =>
                              setShowPasswords((p) => ({
                                ...p,
                                [field.key]: !p[field.key],
                              }))
                            }
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded hover:bg-muted"
                          >
                            {showPasswords[field.key] ? (
                              <EyeOff className="w-3.5 h-3.5 text-muted-foreground" />
                            ) : (
                              <Eye className="w-3.5 h-3.5 text-muted-foreground" />
                            )}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2 pt-2">
                <Button
                  size="sm"
                  onClick={handleSave}
                  className="gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  Sauvegarder
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setShowAdd(false);
                    setFormData({});
                    setEditingId(null);
                  }}
                >
                  Annuler
                </Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
