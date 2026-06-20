import { useState, useCallback, useMemo, useRef, useEffect } from "react";
import { secureFetch } from "@/lib/api";
import AppLayout from "@/components/AppLayout";
import { useApp } from "@/context/AppContext";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useDataSources } from "@/hooks/useDataSources";
import { Button } from "@/components/ui/button";
import {
  Plus, Save, Trash2, Settings2, BarChart3, PieChart, LineChart,
  AreaChart, ScatterChart, Table2, Hash, X, Maximize2,
  Minimize2, LayoutGrid, CheckCircle2, GripVertical, Map as MapIcon, Upload,
  Database, Settings, Boxes, Download, Eye, EyeOff, Pin, Gauge, Radar,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import BiWidget from "@/components/bi/BiWidget";
import WidgetConfigurator from "@/components/bi/WidgetConfigurator";
import GlobalFilterBar, { type GlobalFilter } from "@/components/bi/GlobalFilterBar";
import BiStudioWelcome from "@/components/bi/BiStudioWelcome";
import DataSourceManager, { type DataSource } from "@/components/bi/DataSourceManager";
import PowerBIIntegration from "@/components/bi/PowerBIIntegration";
import DashboardShare from "@/components/bi/DashboardShare";
import DashboardAlerts, { type MetricAlert } from "@/components/bi/DashboardAlerts";
import DashboardRefresh from "@/components/bi/DashboardRefresh";
import DataImportDialog from "@/components/bi/DataImportDialog";
import DashboardBackups from "@/components/bi/DashboardBackups";
import { exportElementAsPng } from "@/lib/exportDashboard";
import { useToast } from "@/hooks/use-toast";

export type ChartType = "bar" | "line" | "area" | "pie" | "donut" | "radar" | "scatter" | "table" | "kpi" | "geo" | "treemap" | "funnel" | "heatmap";

export interface WidgetStyle {
  backgroundColor: string;
  borderRadius: number;
  opacity: number;
  borderColor: string;
  borderWidth: number;
  borderStyle: "solid" | "dashed" | "dotted" | "double";
  shadow: "none" | "sm" | "md" | "lg";
  titleColor?: string;
  titleAlign?: "left" | "center" | "right";
}

export interface WidgetConfig {
  id: string;
  title: string;
  chartType: ChartType;
  datasetId: string;
  xColumn: string;
  yColumns: string[];
  aggregation: "none" | "sum" | "avg" | "count" | "min" | "max";
  colorScheme: string;
  width: number;
  height: number;
  filters: { column: string; operator: string; value: string }[];
  // Position for drag
  x: number;
  y: number;
  style?: WidgetStyle;
  // New data/visual options
  showLegend?: boolean;
  stack?: boolean;
  valueFormat?: { decimals: number; prefix: string; suffix: string };
  sortBy?: "none" | "x" | "y";
  series?: Record<string, { color?: string; visible?: boolean }>;
}

export interface DashboardDataSource {
  id: string;
  fileName: string;
  data: any[];
  columns: Array<{ name: string; type: string }>;
  rowCount: number;
  headers?: string[];
  rows?: any[][];
  types?: string[];
}

export interface Dashboard {
  id: string;
  name: string;
  widgets: WidgetConfig[];
  globalFilters: GlobalFilter[];
  dataSources: DashboardDataSource[];
  createdAt: Date;
  pinned?: boolean;
  lastOpenedAt?: number;
}

const defaultWidgetStyle: WidgetStyle = {
  backgroundColor: "",
  borderRadius: 12,
  opacity: 100,
  borderColor: "",
  borderWidth: 1,
  borderStyle: "solid",
  shadow: "sm",
  titleColor: "",
  titleAlign: "left",
};

const defaultWidget: Omit<WidgetConfig, "id"> = {
  title: "Nouveau widget",
  chartType: "bar",
  datasetId: "",
  xColumn: "",
  yColumns: [],
  aggregation: "none",
  colorScheme: "default",
  width: 2,
  height: 1,
  filters: [],
  x: 0,
  y: 0,
  style: { ...defaultWidgetStyle },
  showLegend: true,
  stack: false,
  valueFormat: { decimals: 0, prefix: "", suffix: "" },
  sortBy: "none",
  series: {},
};

const chartIcons: Record<ChartType, any> = {
  bar: BarChart3,
  line: LineChart,
  area: AreaChart,
  pie: PieChart,
  donut: Gauge,
  radar: Radar,
  scatter: ScatterChart,
  table: Table2,
  kpi: Hash,
  geo: MapIcon,
  treemap: Boxes,
  funnel: Gauge,
  heatmap: Boxes,
};

const chartLabels: Record<ChartType, string> = {
  bar: "Barres",
  line: "Lignes",
  area: "Aires",
  pie: "Camembert",
  donut: "Donut",
  radar: "Radar",
  scatter: "Nuage",
  table: "Tableau",
  kpi: "KPI",
  geo: "Geo Map",
  treemap: "Treemap",
  funnel: "Funnel",
  heatmap: "Heatmap",
};

const chartGroups: { title: string; types: ChartType[] }[] = [
  { title: "Graphiques", types: ["bar", "line", "area", "pie", "donut", "radar", "scatter", "treemap", "funnel"] },
  { title: "Données", types: ["table", "kpi", "geo", "heatmap"] },
];

const shadowClasses: Record<string, string> = {
  none: "",
  sm: "shadow-sm",
  md: "shadow-md",
  lg: "shadow-lg",
};

const CELL_W = 280;
const CELL_H = 280;
const GAP = 16;

export default function BiStudio() {
  const { datasets } = useApp();
  const { toast } = useToast();
  const [dashboards, setDashboards] = useLocalStorage<Dashboard[]>("app_dashboards", []);
  const [activeDashboard, setActiveDashboard] = useState<Dashboard | null>(null);
  const [widgets, setWidgets] = useState<WidgetConfig[]>([]);
  const [editingWidget, setEditingWidget] = useState<WidgetConfig | null>(null);
  const [showConfigurator, setShowConfigurator] = useState(false);
  const [dashName, setDashName] = useState("");
  const [showNewDash, setShowNewDash] = useState(false);
  const [globalFilters, setGlobalFilters] = useState<GlobalFilter[]>([]);
  const [saved, setSaved] = useState(false);
  const [showSidebar, setShowSidebar] = useState(true);
  const [dashboardQuery, setDashboardQuery] = useState("");
  const [dashboardSort, setDashboardSort] = useState<"pinned" | "recent" | "name">("pinned");
  const [showAllDashboards, setShowAllDashboards] = useState(false);
  const [widgetQuery, setWidgetQuery] = useState("");

  const handleExportDashboardPng = async () => {
    if (!activeDashboard) return;
    if (!canvasRef.current) {
      toast({
        title: "Erreur d'export",
        description: "Dashboard introuvable pour l'export PNG.",
        variant: "destructive",
      });
      return;
    }

    const safeName = activeDashboard.name.replace(/[^a-zA-Z0-9_-]+/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "") || "dashboard";
    try {
      await exportElementAsPng(canvasRef.current, `${safeName}-${Date.now()}.png`);
      toast({
        title: "Export PNG réussi",
        description: `${activeDashboard.name} a été exporté en PNG`,
      });
    } catch (error) {
      toast({
        title: "Erreur d'export",
        description: error instanceof Error ? error.message : "Impossible d'exporter le dashboard.",
        variant: "destructive",
      });
    }
  };

  // Initialise un dashboard d'exemple si aucun n'existe (aide au debug visuel)
  useEffect(() => {
    if (dashboards.length === 0) {
      const sampleData = [
        { Airline: "Air India", Price: 120 },
        { Airline: "Jet Airways", Price: 95 },
        { Airline: "IndiGo", Price: 110 },
      ];
      const sampleColumns = [
        { name: "Airline", type: "string" },
        { name: "Price", type: "number" },
      ];
      const dsId = crypto.randomUUID();
      const sampleDataSource = {
        id: dsId,
        fileName: "sample-airlines.csv",
        data: sampleData,
        columns: sampleColumns,
        rowCount: sampleData.length,
      };

      const sampleWidget = {
        ...defaultWidget,
        id: crypto.randomUUID(),
        title: "Prix par compagnie",
        chartType: "bar",
        datasetId: dsId,
        xColumn: "Airline",
        yColumns: ["Price"],
        width: 2,
        height: 1,
      };

      const d = {
        id: crypto.randomUUID(),
        name: "Exemple",
        widgets: [sampleWidget],
        globalFilters: [],
        dataSources: [sampleDataSource],
        createdAt: new Date(),
      } as any;

      setDashboards([d]);
      setActiveDashboard(d);
      setWidgets([sampleWidget]);
      setView("dashboard");
    }
  }, []);

  const { sources, addSource, updateSource, deleteSource, testSource } = useDataSources();

  // New states for extended features
  const [view, setView] = useState<"welcome" | "dashboard" | "templates" | "datasources">(
    dashboards.length > 0 ? "dashboard" : sources.length > 0 ? "datasources" : "welcome"
  );

  // Auto-load first dashboard if none selected
  useEffect(() => {
    if (!activeDashboard && dashboards.length > 0) {
      const sorted = [...dashboards].sort((a, b) => {
        if ((a.pinned ? 1 : 0) !== (b.pinned ? 1 : 0)) return (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
        if ((a.lastOpenedAt || 0) !== (b.lastOpenedAt || 0)) return (b.lastOpenedAt || 0) - (a.lastOpenedAt || 0);
        return a.name.localeCompare(b.name);
      });
      const d = sorted[0];
      setActiveDashboard(d);
      setWidgets(d.widgets || []);
      setGlobalFilters(d.globalFilters || []);
    }
  }, [dashboards, activeDashboard]);
  const [alerts, setAlerts] = useState<MetricAlert[]>([]);
  const [refreshConfig, setRefreshConfig] = useState({
    enabled: false,
    interval: 0,
    lastRefresh: undefined,
  });

  // Drag state
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const dragStartRef = useRef<{ mouseX: number; mouseY: number; origX: number; origY: number } | null>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  // Import state
  const [showImportDialog, setShowImportDialog] = useState(false);
  const [importingDashboardId, setImportingDashboardId] = useState<string | null>(null);

  const usedDatasetIds = useMemo(
    () => [...new Set(widgets.map((w) => w.datasetId).filter(Boolean))],
    [widgets]
  );

  const displayedDashboards = useMemo(() => {
    const q = dashboardQuery.trim().toLowerCase();
    let list = dashboards.filter((d) => (q ? d.name.toLowerCase().includes(q) : true));

    if (dashboardSort === "pinned") {
      list = list.sort((a, b) => {
        if ((a.pinned ? 1 : 0) !== (b.pinned ? 1 : 0)) return (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
        if ((a.lastOpenedAt || 0) !== (b.lastOpenedAt || 0)) return (b.lastOpenedAt || 0) - (a.lastOpenedAt || 0);
        return a.name.localeCompare(b.name);
      });
    } else if (dashboardSort === "recent") {
      list = list.sort((a, b) => (b.lastOpenedAt || 0) - (a.lastOpenedAt || 0));
    } else if (dashboardSort === "name") {
      list = list.sort((a, b) => a.name.localeCompare(b.name));
    }
    return list;
  }, [dashboards, dashboardQuery, dashboardSort]);

  const visibleDashboards = useMemo(() => {
    if (dashboardQuery.trim().length > 0 || showAllDashboards) {
      return displayedDashboards;
    }
    return displayedDashboards.length > 3 ? displayedDashboards.slice(0, 3) : displayedDashboards;
  }, [displayedDashboards, dashboardQuery, showAllDashboards]);

  const hiddenDashboardCount = Math.max(0, displayedDashboards.length - visibleDashboards.length);

  const filteredWidgetGroups = useMemo(() => {
    const q = widgetQuery.trim().toLowerCase();
    return chartGroups
      .map((group) => ({
        ...group,
        types: group.types.filter((type) => chartLabels[type].toLowerCase().includes(q)),
      }))
      .filter((group) => group.types.length > 0);
  }, [widgetQuery]);

  const addWidget = useCallback((chartType: ChartType) => {
    if (!activeDashboard) return;
    
    // Vérifier que le dashboard a des sources importées
    if (activeDashboard.dataSources.length === 0) {
      toast({
        title: "Aucune donnée importée",
        description: "Veuillez importer des données avant d'ajouter un widget",
        variant: "destructive"
      });
      setImportingDashboardId(activeDashboard.id);
      setShowImportDialog(true);
      return;
    }

    // Place new widget at next available position
    const maxY = widgets.length > 0 ? Math.max(...widgets.map(w => w.y + w.height)) : 0;
    const w: WidgetConfig = {
      ...defaultWidget,
      id: crypto.randomUUID(),
      chartType,
      datasetId: activeDashboard.dataSources.length > 0 ? activeDashboard.dataSources[0].id : "",
      x: 0,
      y: maxY,
      style: { ...defaultWidgetStyle },
    };
    setWidgets((prev) => [...prev, w]);
    setEditingWidget(w);
    setShowConfigurator(true);
  }, [activeDashboard, widgets, toast]);

  const updateWidget = useCallback((id: string, updates: Partial<WidgetConfig>) => {
    setWidgets((prev) => prev.map((w) => (w.id === id ? { ...w, ...updates } : w)));
    if (editingWidget?.id === id) {
      setEditingWidget((prev) => prev ? { ...prev, ...updates } : prev);
    }
  }, [editingWidget]);

  const removeWidget = useCallback((id: string) => {
    setWidgets((prev) => prev.filter((w) => w.id !== id));
    if (editingWidget?.id === id) {
      setEditingWidget(null);
      setShowConfigurator(false);
    }
  }, [editingWidget]);

  const saveDashboard = useCallback(() => {
    if (activeDashboard) {
      // Backup previous dashboard state for safe rollback (keep last 10)
      try {
        const raw = localStorage.getItem("dashboard_backups") || "[]";
        const backups = JSON.parse(raw);
        const prev = dashboards.find((d) => d.id === activeDashboard.id) || activeDashboard;
        backups.push({ id: crypto.randomUUID(), dashboardId: activeDashboard.id, ts: new Date().toISOString(), dashboard: prev });
        // keep last 10 backups
        const sliced = backups.slice(-10);
        localStorage.setItem("dashboard_backups", JSON.stringify(sliced));
      } catch (e) {
        // ignore backup errors
      }

      // Try also to persist backup to server (non-blocking)
      (async () => {
        try {
          await secureFetch('/api/dashboard/backups', {
            method: 'POST',
            body: JSON.stringify({ dashboardId: activeDashboard.id, dashboard: { ...activeDashboard, widgets, globalFilters, dataSources: activeDashboard.dataSources } }),
          });
        } catch (err) {
          // server backup failed — ignore, local backup remains
          console.debug('Server backup failed', err);
        }
      })();

      // Increment dashboard version for migration tracking
      const nextVersion = ((activeDashboard as any).version || 0) + 1;

      setDashboards((prev) =>
        prev.map((d) =>
          d.id === activeDashboard.id
            ? { ...d, widgets, globalFilters, dataSources: activeDashboard.dataSources, version: nextVersion }
            : d
        )
      );
      setSaved(true);
      toast({ title: "Dashboard sauvegardé", description: `"${activeDashboard.name}" mis à jour avec succès` });
      setTimeout(() => setSaved(false), 2000);
    }
  }, [activeDashboard, widgets, globalFilters, toast]);

  const deleteDashboard = useCallback((id: string) => {
    setDashboards(prev => prev.filter(d => d.id !== id));
    if (activeDashboard?.id === id) {
      setActiveDashboard(null);
      setWidgets([]);
    }
    toast({ title: "Dashboard supprimé" });
  }, [activeDashboard, toast]);

  const createDashboard = useCallback(() => {
    if (!dashName.trim()) return;
    const d: Dashboard = {
      id: crypto.randomUUID(),
      name: dashName.trim(),
      widgets: [],
      globalFilters: [],
      dataSources: [],
      createdAt: new Date(),
    };
    setDashboards((prev) => [...prev, d]);
    setActiveDashboard(d);
    setWidgets([]);
    setDashName("");
    setShowNewDash(false);
    setView("dashboard");
    setImportingDashboardId(d.id);
    setShowImportDialog(true);
  }, [dashName]);

  const createDashboardFromTemplate = useCallback((template: DashboardTemplate) => {
    const d: Dashboard = {
      id: crypto.randomUUID(),
      name: template.name,
      widgets: template.dashboard.widgets,
      globalFilters: template.dashboard.globalFilters,
      createdAt: new Date(),
    };
    setDashboards((prev) => [...prev, d]);
    setActiveDashboard(d);
    setWidgets([...template.dashboard.widgets]);
    setGlobalFilters([...template.dashboard.globalFilters]);
    setView("dashboard");
    toast({
      title: "Dashboard créé",
      description: `"${template.name}" a été créé avec succès`,
    });
  }, [setDashboards, toast]);

  const loadDashboard = useCallback((d: Dashboard) => {
    const now = Date.now();
    setActiveDashboard({ ...d, lastOpenedAt: now });
    setWidgets([...d.widgets]);
    setGlobalFilters([...(d.globalFilters || [])]);
    // persist lastOpenedAt
    setDashboards((prev) => prev.map((dd) => (dd.id === d.id ? { ...dd, lastOpenedAt: now } : dd)));
    setEditingWidget(null);
    setShowConfigurator(false);
    setView("dashboard");
  }, []);

  const handleDataImport = useCallback((data: any[], columns: any[], fileName: string) => {
    if (!activeDashboard && !importingDashboardId) return;

    const targetDashboardId = importingDashboardId || activeDashboard?.id;
    if (!targetDashboardId) return;

    const headers = columns.map((c: any) => c.name);
    const types = columns.map((c: any) => c.type || "string");

    const coerceValue = (value: any, type: string) => {
      if (value === null || value === undefined || value === "" || value === "NULL") {
        return value;
      }
      if (type === "number") {
        const num = Number(value);
        return Number.isNaN(num) ? value : num;
      }
      if (type === "boolean") {
        const normalized = String(value).trim().toLowerCase();
        if (normalized === "true" || normalized === "1") return true;
        if (normalized === "false" || normalized === "0") return false;
      }
      return value;
    };

    const rows = data.map((row: any) =>
      headers.map((h: string, i: number) => coerceValue(row[h], types[i] || "string"))
    );

    const dataSource: DashboardDataSource = {
      id: crypto.randomUUID(),
      fileName,
      data,
      columns,
      rowCount: data.length,
      headers,
      rows,
      types,
    };

    setDashboards((prev) =>
      prev.map((d) =>
        d.id === targetDashboardId
          ? { ...d, dataSources: [...d.dataSources, dataSource] }
          : d
      )
    );

    if (activeDashboard?.id === targetDashboardId) {
      setActiveDashboard({
        ...activeDashboard,
        dataSources: [...activeDashboard.dataSources, dataSource],
      });
    }

    setImportingDashboardId(null);
    setShowImportDialog(false);
    toast({
      title: "Données importées",
      description: `${data.length} lignes importées de ${fileName}`,
    });
  }, [activeDashboard, importingDashboardId, toast]);

  const fetchSourceTables = useCallback(async (source: DataSource) => {
    const response = await secureFetch("/api/datasource/tables", {
      method: "POST",
      body: JSON.stringify({ sourceType: source.type, config: source.config }),
    });

    const json = await response.json();
    if (!response.ok || json.error) {
      throw new Error(json.error || "Impossible de lister les tables");
    }
    return json.tables || [];
  }, []);

  const importTableFromSource = useCallback(async (source: DataSource, tableName: string) => {
    if (!activeDashboard) {
      toast({
        title: "Aucun dashboard actif",
        description: "Sélectionnez ou créez d'abord un dashboard pour importer une table.",
        variant: "destructive",
      });
      return;
    }

    const response = await secureFetch("/api/datasource/table", {
      method: "POST",
      body: JSON.stringify({ sourceType: source.type, config: source.config, table: tableName, limit: 200 }),
    });

    const json = await response.json();
    if (!response.ok || json.error) {
      throw new Error(json.error || "Impossible de charger la table");
    }

    const rows: any[] = json.data?.rows || [];
    const headers = rows.length > 0 ? Object.keys(rows[0]) : [];
    const types = headers.map((header) => {
      const sample = rows.find((row) => row[header] != null)?.[header];
      if (sample == null) return "string";
      if (typeof sample === "number" || !isNaN(Number(sample))) return "number";
      return "string";
    });
    const coercedRows = rows.map((row) => headers.map((header) => row[header] ?? null));
    const columns = headers.map((name, index) => ({ name, type: types[index] }));

    const dataSource: DashboardDataSource = {
      id: crypto.randomUUID(),
      fileName: `${source.name} - ${tableName}`,
      data: rows,
      columns,
      rowCount: rows.length,
      headers,
      rows: coercedRows,
      types,
    };

    setDashboards((prev) =>
      prev.map((d) =>
        d.id === activeDashboard.id
          ? { ...d, dataSources: [...d.dataSources, dataSource] }
          : d
      )
    );

    setActiveDashboard({
      ...activeDashboard,
      dataSources: [...activeDashboard.dataSources, dataSource],
    });

    toast({
      title: "Table importée",
      description: `${tableName} a été ajoutée au dashboard`,
    });
  }, [activeDashboard, toast, setActiveDashboard]);

  // Drag handlers
  const handleMouseDown = useCallback((e: React.MouseEvent, wId: string) => {
    e.preventDefault();
    const w = widgets.find(w => w.id === wId);
    if (!w) return;
    setDraggingId(wId);
    dragStartRef.current = {
      mouseX: e.clientX,
      mouseY: e.clientY,
      origX: w.x,
      origY: w.y,
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (!dragStartRef.current || !canvasRef.current) return;
      const dx = e.clientX - dragStartRef.current.mouseX;
      const dy = e.clientY - dragStartRef.current.mouseY;
      const newX = Math.max(0, Math.round((dragStartRef.current.origX * (CELL_W + GAP) + dx) / (CELL_W + GAP)));
      const newY = Math.max(0, Math.round((dragStartRef.current.origY * (CELL_H + GAP) + dy) / (CELL_H + GAP)));
      setWidgets(prev => prev.map(w => w.id === wId ? { ...w, x: Math.min(newX, 4 - w.width), y: newY } : w));
    };

    const handleMouseUp = () => {
      setDraggingId(null);
      dragStartRef.current = null;
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
  }, [widgets]);

  const getWidgetStyle = (w: WidgetConfig): React.CSSProperties => {
    const s = w.style || defaultWidgetStyle;
    return {
      gridColumn: `span ${w.width}`,
      gridRow: `span ${w.height}`,
      borderRadius: `${s.borderRadius}px`,
      opacity: s.opacity / 100,
      ...(s.backgroundColor ? { backgroundColor: s.backgroundColor } : {}),
      ...(s.borderColor ? { borderColor: s.borderColor, borderWidth: `${s.borderWidth}px`, borderStyle: s.borderStyle } : {}),
    };
  };

  return (
    <AppLayout
      title="BI Studio"
      subtitle="Tableaux de bord interactifs & visualisations"
      actions={
        view === "welcome" ? (
          <Button size="sm" onClick={() => setView("datasources")} className="gap-1.5">
            <Settings className="w-3.5 h-3.5" />
            Paramètres
          </Button>
        ) : (
          <div className="flex items-center gap-2">
            {activeDashboard && view === "dashboard" && (
              <>
                <DashboardRefresh
                  config={refreshConfig}
                  onConfigChange={setRefreshConfig}
                  onRefresh={async () => {
                    // Trigger data refresh
                    setWidgets([...widgets]);
                  }}
                />
                <DashboardShare dashboard={activeDashboard} />
                <Button variant="outline" size="sm" onClick={() => setShowSidebar((value) => !value)} className="gap-1.5">
                  {showSidebar ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  {showSidebar ? "Masquer panneau" : "Afficher panneau"}
                </Button>
                <Button variant="outline" size="sm" onClick={handleExportDashboardPng} className="gap-1.5">
                  <Download className="w-3.5 h-3.5" />
                  Exporter PNG
                </Button>
              </>
            )}
            {activeDashboard && view === "dashboard" && (
              <Button variant="outline" size="sm" onClick={saveDashboard} className="gap-1.5">
                {saved ? <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" /> : <Save className="w-3.5 h-3.5" />}
                {saved ? "Sauvegardé ✓" : "Sauvegarder"}
              </Button>
            )}
            <Button size="sm" onClick={() => setView("welcome")} variant="outline" className="gap-1.5">
              <BarChart3 className="w-3.5 h-3.5" />
              Accueil
            </Button>
            {view !== "datasources" && (
              <Button size="sm" onClick={() => setView("datasources")} variant="outline" className="gap-1.5">
                <Database className="w-3.5 h-3.5" />
                Sources
              </Button>
            )}
            {view !== "dashboard" && (
              <Button size="sm" onClick={() => setView("dashboard")} variant="outline" className="gap-1.5">
                <LayoutGrid className="w-3.5 h-3.5" />
                Dashboards
              </Button>
            )}
            {view !== "templates" && (
              <Button size="sm" onClick={() => setView("templates")} className="gap-1.5">
                <Plus className="w-3.5 h-3.5 mr-1.5" />
                Modèles
              </Button>
            )}
          </div>
        )
      }
    >
      <AnimatePresence mode="wait">
        {/* Welcome View */}
        {view === "welcome" && (
          <motion.div
            key="welcome"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
          >
            <BiStudioWelcome
              onCreateDashboard={() => {
                setShowNewDash(true);
                setView("dashboard");
              }}
              onConnectDataSource={() => setView("datasources")}
              onBrowseTemplates={() => setView("templates")}
            />
          </motion.div>
        )}

        {/* Templates View */}
        {view === "templates" && (
          <motion.div
            key="templates"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
          >
            <div className="p-6 max-w-4xl">
              <div className="surface-elevated rounded-lg border border-border p-6">
                <h2 className="text-2xl font-bold mb-3">Modèles</h2>
                <p className="text-sm text-muted-foreground">
                  La galerie de modèles n’est pas disponible actuellement.
                  Vous pouvez créer un tableau de bord vide et le configurer manuellement.
                </p>
              </div>
            </div>
          </motion.div>
        )}

        {/* Data Sources View */}
        {view === "datasources" && (
          <motion.div
            key="datasources"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="p-6"
          >
            <div className="max-w-4xl space-y-8">
              <div>
                <h2 className="text-2xl font-bold mb-6">Gestion des Sources de Données</h2>
                
                {/* Power BI Section */}
                <div className="mb-8">
                  <h3 className="text-lg font-semibold mb-4">Power BI</h3>
                  <PowerBIIntegration />
                </div>

                {/* Other Data Sources */}
                <h3 className="text-lg font-semibold mb-4">Bases de Données</h3>
                <DataSourceManager
                  sources={sources}
                  onAdd={addSource}
                  onDelete={deleteSource}
                  onUpdate={updateSource}
                  onTest={testSource}
                  onFetchTables={fetchSourceTables}
                  onImportTable={importTableFromSource}
                />
              </div>
              
              {/* Help Section */}
              <div className="p-4 rounded-lg border border-border/50 bg-muted/30">
                <h3 className="font-semibold text-sm mb-2">Comment ça marche ?</h3>
                <ul className="text-xs text-muted-foreground space-y-2">
                  <li>✓ <strong>Power BI :</strong> Cliquez sur "Connecter" pour vous authentifier et accéder à vos datasets et rapports</li>
                  <li>✓ <strong>Bases de Données :</strong> Cliquez sur "Ajouter" pour créer une nouvelle connexion</li>
                  <li>✓ Remplissez les paramètres de connexion selon le type de source</li>
                  <li>✓ Cliquez sur "Tester" pour vérifier la connexion</li>
                  <li>✓ Une fois validée, utilisez cette source dans vos dashboards</li>
                </ul>
              </div>
            </div>
          </motion.div>
        )}

        {/* Dashboard View */}
        {view === "dashboard" && (
          <motion.div
            key="dashboard"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="flex gap-4 h-[calc(100vh-8rem)]"
          >
            {/* Left Sidebar */}
            {showSidebar && (
              <div className="w-56 shrink-0 flex flex-col gap-3 overflow-y-auto">
              <div className="surface-elevated rounded-lg p-3">
                <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                  Dashboards
                </h3>
                <div className="flex gap-2 mb-2">
                  <input
                    value={dashboardQuery}
                    onChange={(e) => setDashboardQuery(e.target.value)}
                    placeholder="Rechercher..."
                    className="flex-1 px-2 py-1 rounded border border-border bg-card text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                  />
                  <select
                    value={dashboardSort}
                    onChange={(e) => setDashboardSort(e.target.value as any)}
                    className="px-2 py-1 rounded border border-border bg-card text-xs text-foreground"
                  >
                    <option value="pinned">Pinnés</option>
                    <option value="recent">Récents</option>
                    <option value="name">Nom</option>
                  </select>
                </div>
                {showNewDash && (
                  <div className="flex gap-1 mb-2">
                    <input
                      value={dashName}
                      onChange={(e) => setDashName(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && createDashboard()}
                      placeholder="Nom..."
                      className="flex-1 px-2 py-1 rounded border border-border bg-card text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                      autoFocus
                    />
                    <Button size="sm" variant="ghost" className="h-7 px-2" onClick={createDashboard}>
                      OK
                    </Button>
                  </div>
                )}
                <div className="space-y-1">
                  {visibleDashboards.map((d) => (
                    <div key={d.id} className="flex items-center group">
                      <button
                        onClick={() => loadDashboard(d)}
                        className={cn(
                          "flex-1 text-left px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors",
                          activeDashboard?.id === d.id
                            ? "bg-accent text-accent-foreground"
                            : "text-muted-foreground hover:bg-muted hover:text-foreground"
                        )}
                      >
                        <LayoutGrid className="w-3 h-3 inline mr-1.5" />
                        {d.name}
                      </button>
                      <button
                        onClick={() => {
                          setDashboards(prev => prev.map(dd => dd.id === d.id ? { ...dd, pinned: !dd.pinned } : dd));
                        }}
                        className="p-1 rounded opacity-0 group-hover:opacity-100 hover:bg-muted transition-all"
                        title={d.pinned ? 'Détacher' : 'Épingler'}
                      >
                        <Pin className={cn("w-3 h-3", d.pinned ? "text-primary" : "text-muted-foreground")} />
                      </button>
                      <button
                        onClick={() => deleteDashboard(d.id)}
                        className="p-1 rounded opacity-0 group-hover:opacity-100 hover:bg-destructive/10 transition-all"
                      >
                        <Trash2 className="w-3 h-3 text-muted-foreground hover:text-destructive" />
                      </button>
                    </div>
                  ))}
                  {hiddenDashboardCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowAllDashboards((prev) => !prev)}
                      className="w-full text-left px-2.5 py-2 rounded-md border border-border bg-card text-[11px] font-medium text-muted-foreground hover:bg-muted transition-colors"
                    >
                      {showAllDashboards ? "Afficher moins" : `Voir ${hiddenDashboardCount} dashboards supplémentaires`}
                    </button>
                  )}
                  {dashboards.length === 0 && !showNewDash && (
                    <p className="text-[11px] text-muted-foreground/60 py-1">Aucun dashboard</p>
                  )}
                </div>
              </div>

              {/* Widget palette */}
              {activeDashboard && (
                <div className="surface-elevated rounded-lg p-3 space-y-3">
                  {activeDashboard.dataSources.length === 0 ? (
                    <div className="text-center py-4">
                      <Database className="w-6 h-6 mx-auto mb-2 text-muted-foreground" />
                      <h3 className="text-xs font-semibold text-foreground mb-1">
                        Aucune donnée importée
                      </h3>
                      <p className="text-[10px] text-muted-foreground mb-3">
                        Importez un fichier CSV pour commencer
                      </p>
                      <Button
                        size="sm"
                        variant="outline"
                        className="w-full text-xs"
                        onClick={() => {
                          setImportingDashboardId(activeDashboard.id);
                          setShowImportDialog(true);
                        }}
                      >
                        <Upload className="w-3 h-3 mr-1" />
                        Importer des données
                      </Button>
                    </div>
                  ) : (
                    <>
                      <div>
                        <div className="flex items-center justify-between mb-2 gap-2">
                          <h3 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                            Ajouter un widget
                          </h3>
                          <span className="text-[10px] text-muted-foreground">{filteredWidgetGroups.reduce((sum, group) => sum + group.types.length, 0)} trouvés</span>
                        </div>
                        <input
                          value={widgetQuery}
                          onChange={(e) => setWidgetQuery(e.target.value)}
                          placeholder="Rechercher un widget..."
                          className="w-full px-2 py-1 mb-3 rounded border border-border bg-card text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                        />
                        {filteredWidgetGroups.map((group) => (
                          <div key={group.title} className="mb-3">
                            <div className="text-[10px] uppercase tracking-[0.16em] text-muted-foreground mb-1">
                              {group.title}
                            </div>
                            <div className="grid grid-cols-2 gap-1.5">
                              {group.types.map((type) => {
                                const Icon = chartIcons[type];
                                return (
                                  <button
                                    key={type}
                                    onClick={() => addWidget(type)}
                                    className="flex flex-col items-center gap-1 p-2.5 rounded-md border border-border hover:bg-accent hover:border-primary/20 transition-colors group"
                                  >
                                    <Icon className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
                                    <span className="text-[10px] font-medium text-muted-foreground group-hover:text-foreground text-center">
                                      {chartLabels[type]}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        ))}
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        className="w-full text-xs"
                        onClick={() => {
                          setImportingDashboardId(activeDashboard.id);
                          setShowImportDialog(true);
                        }}
                      >
                        <Plus className="w-3 h-3 mr-1" />
                        Ajouter plus de données
                      </Button>
                    </>
                  )}
                </div>
              )}
            </div>
            )}

            {/* Main Canvas */}
            <div className="flex-1 overflow-auto dashboard-content" ref={canvasRef}>
              {activeDashboard ? (
                <>
                  <div className="mb-4">
                    <div className="flex items-center gap-2 justify-between">
                      <GlobalFilterBar
                      filters={globalFilters}
                      onChange={setGlobalFilters}
                      datasetIds={usedDatasetIds}
                      dashboardDataSources={activeDashboard?.dataSources}
                      />
                      {activeDashboard && (
                        <div className="ml-2">
                          <DashboardBackups dashboardId={activeDashboard.id} onRestore={(d) => {
                            // restore dashboard state safely
                            setActiveDashboard(d);
                            setWidgets(d.widgets || []);
                            setGlobalFilters(d.globalFilters || []);
                            // ensure UI updates
                            toast({ title: "Dashboard restauré", description: `"${d.name}" restauré à partir du backup` });
                          }} />
                        </div>
                      )}
                    </div>
                  </div>
                  {widgets.length > 0 ? (
                    <div className="grid grid-cols-4 gap-4 auto-rows-[280px]">
                      <AnimatePresence mode="popLayout">
                        {widgets.map((w) => {
                          const wStyle = getWidgetStyle(w);
                          const s = w.style || defaultWidgetStyle;
                          return (
                            <motion.div
                              key={w.id}
                              layout
                              initial={{ opacity: 0, scale: 0.9 }}
                              animate={{ opacity: 1, scale: 1 }}
                              exit={{ opacity: 0, scale: 0.9 }}
                              transition={{ duration: 0.2 }}
                              className={cn(
                                  "surface-elevated overflow-hidden group relative h-full",
                                  shadowClasses[s.shadow],
                                  draggingId === w.id && "ring-2 ring-primary z-50",
                                    "surface-elevated overflow-hidden group relative h-full flex flex-col",
                                  shadowClasses[s.shadow],
                                  draggingId === w.id && "ring-2 ring-primary z-50",
                                )}
                              style={wStyle}
                            >
                              {/* Widget header */}
                              <div className="flex items-center justify-between px-4 py-2.5 border-b border-border/50">
                                <div className="flex items-center gap-2 min-w-0">
                                  {/* Drag handle */}
                                  <button
                                    onMouseDown={(e) => handleMouseDown(e, w.id)}
                                    className="cursor-grab active:cursor-grabbing p-0.5 rounded hover:bg-muted transition-colors"
                                    title="Glisser pour déplacer"
                                  >
                                    <GripVertical className="w-3.5 h-3.5 text-muted-foreground" />
                                  </button>
                                  {(() => {
                                    const Icon = chartIcons[w.chartType];
                                    return <Icon className="w-3.5 h-3.5 text-muted-foreground shrink-0" />;
                                  })()}
                                </div>
                                <div className="flex-1 px-2 min-w-0">
                                  <div
                                    className={cn(
                                      "text-xs font-semibold truncate",
                                      w.style?.titleAlign === "center" && "text-center",
                                      w.style?.titleAlign === "right" && "text-right"
                                    )}
                                    style={{ color: w.style?.titleColor || undefined }}
                                  >
                                    {w.title}
                                  </div>
                                </div>
                                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                                  <button
                                    onClick={() => {
                                      setEditingWidget(w);
                                      setShowConfigurator(true);
                                    }}
                                    className="p-1 rounded hover:bg-muted transition-colors"
                                  >
                                    <Settings2 className="w-3 h-3 text-muted-foreground" />
                                  </button>
                                  <button
                                    onClick={() => updateWidget(w.id, { width: w.width === 4 ? 2 : 4, height: w.height === 2 ? 1 : 2 })}
                                    className="p-1 rounded hover:bg-muted transition-colors"
                                  >
                                    {w.width === 4 ? (
                                      <Minimize2 className="w-3 h-3 text-muted-foreground" />
                                    ) : (
                                      <Maximize2 className="w-3 h-3 text-muted-foreground" />
                                    )}
                                  </button>
                                  <button
                                    onClick={() => removeWidget(w.id)}
                                    className="p-1 rounded hover:bg-destructive/10 transition-colors"
                                  >
                                    <X className="w-3 h-3 text-muted-foreground hover:text-destructive" />
                                  </button>
                                </div>
                              </div>
                              {/* Widget body */}
                              <div className="p-3 flex-1 min-h-0">
                                <BiWidget
                                  config={w}
                                  globalFilters={globalFilters}
                                  dashboardDataSources={activeDashboard?.dataSources}
                                  onUpdate={(updates) => updateWidget(w.id, updates)}
                                  onApplyGlobalFilter={(filter) => {
                                    setGlobalFilters((prev) => {
                                      const exists = prev.find((f) => f.column === filter.column && f.value === filter.value && f.enabled);
                                      if (exists) return prev.filter((f) => !(f.column === filter.column && f.value === filter.value));
                                      // replace any filter on same column
                                      return [...prev.filter((f) => f.column !== filter.column), filter];
                                    });
                                  }}
                                />
                              </div>
                            </motion.div>
                          );
                        })}
                      </AnimatePresence>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
                      <LayoutGrid className="w-12 h-12 mb-4 opacity-20" />
                      <p className="text-sm font-medium">Dashboard vide</p>
                      <p className="text-xs mt-1 mb-4">Ajoutez des widgets depuis la palette à gauche</p>
                    </div>
                  )}
                </>
              ) : (
                <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
                  <BarChart3 className="w-16 h-16 mb-4 opacity-10" />
                  <p className="text-sm font-medium">BI Studio</p>
                  <p className="text-xs mt-1 mb-4 max-w-md text-center">
                    Créez des tableaux de bord interactifs avec des graphiques, tableaux et indicateurs KPI.
                    Connectez vos datasets et glissez des widgets pour composer vos analyses.
                  </p>
                  <Button size="sm" onClick={() => setShowNewDash(true)}>
                    <Plus className="w-3.5 h-3.5 mr-1.5" />
                    Créer un dashboard
                  </Button>
                </div>
              )}
            </div>

            {/* Right Config Panel */}
            <AnimatePresence>
              {showConfigurator && editingWidget && (
                <motion.div
                  initial={{ width: 0, opacity: 0 }}
                  animate={{ width: 300, opacity: 1 }}
                  exit={{ width: 0, opacity: 0 }}
                  transition={{ duration: 0.2 }}
                  className="shrink-0 overflow-hidden"
                >
                  <WidgetConfigurator
                    widget={editingWidget}
                    onUpdate={(updates) => updateWidget(editingWidget.id, updates)}
                    onClose={() => {
                      setShowConfigurator(false);
                      setEditingWidget(null);
                    }}
                    dashboardDataSources={activeDashboard?.dataSources}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </AnimatePresence>
      <DataImportDialog
        open={showImportDialog}
        dashboardName={activeDashboard?.name || "Dashboard"}
        onClose={() => {
          setShowImportDialog(false);
          setImportingDashboardId(null);
        }}
        onImport={handleDataImport}
      />
    </AppLayout>
  );
}
