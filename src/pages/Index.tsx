import AppLayout from "@/components/AppLayout";
import StatCard from "@/components/StatCard";
import { useMemo, useState } from "react";
import { useApp } from "@/context/AppContext";
import { Button } from "@/components/ui/button";
import { Database, FileSpreadsheet, Code2, GitBranch, Clock, Activity, PieChart, BarChart3 } from "lucide-react";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";

export default function Dashboard() {
  const { datasets, queries, exportedFiles, jobs, folders, datasetFolders } = useApp();
  const navigate = useNavigate();

  // Build recent activity from real objects (datasets, queries, exports, jobs)
  const recentActivity = useMemo(() => {
    type Item = { type: string; id: string; name: string; folderId?: string | null; ts: Date };
    const items: Item[] = [];
    datasets.forEach((d) => items.push({ type: "dataset", id: d.id, name: d.name, folderId: datasetFolders?.[d.id] ?? null, ts: new Date(d.uploadedAt) }));
    queries.forEach((q) => items.push({ type: "query", id: q.id, name: q.name, folderId: q.folderId ?? null, ts: new Date(q.createdAt) }));
    (exportedFiles || []).forEach((e: any) => items.push({ type: "export", id: e.id, name: e.name, folderId: e.folderId ?? null, ts: new Date(e.createdAt) }));
    (jobs || []).forEach((j: any) => items.push({ type: "job", id: j.id, name: j.name, folderId: null, ts: new Date(j.createdAt) }));

    items.sort((a, b) => b.ts.getTime() - a.ts.getTime());
    const now = Date.now();
    const fmt = (d: Date) => {
      const diffMin = Math.max(1, Math.round((now - d.getTime()) / 60000));
      if (diffMin < 60) return `Il y a ${diffMin} min`;
      const h = Math.round(diffMin / 60);
      if (h < 24) return `Il y a ${h} h`;
      const days = Math.round(h / 24);
      return `Il y a ${days} j`;
    };

    return items.map((it) => ({
      action: it.type === "dataset" ? "Import" : it.type === "query" ? "Requête" : it.type === "export" ? "Export" : "Tâche",
      detail: it.name,
      time: fmt(it.ts),
      id: it.id,
      type: it.type,
      folderId: it.folderId,
    } as any));
  }, [datasets, queries, exportedFiles, jobs, datasetFolders]);

  return (
    <AppLayout title="Dashboard" subtitle="Vue d'ensemble de votre plateforme data">
      <div className="max-w-6xl space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard label="Datasets" value={datasets.length} icon={<FileSpreadsheet className="w-4 h-4" />} trend={`${datasets.reduce((a, d) => a + d.rows.length, 0)} lignes total`} />
          <StatCard label="Requêtes" value={queries.length} icon={<Code2 className="w-4 h-4" />} trend="Sauvegardées" />
          <StatCard label="Pipelines" value={0} icon={<GitBranch className="w-4 h-4" />} trend="Gérer" />
          <StatCard label="Catalog" value={datasets.length} icon={<Database className="w-4 h-4" />} trend="Parcourir" />
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Recent Activity */}
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="surface-elevated rounded-lg">
            <div className="flex items-center gap-2 px-4 py-3 border-b border-border">
              <Activity className="w-4 h-4 text-muted-foreground" />
              <h2 className="text-sm font-semibold text-foreground">Activité récente</h2>
            </div>
            <div className="divide-y divide-border">
              {recentActivity.slice(0, 6).map((item, i) => {
                const folder = folders?.find((f: any) => f.id === item.folderId);
                const projectLabel = folder ? ` · ${folder.name}` : "";
                const href = item.type === "dataset" ? `/datasets/${item.id}` : item.type === "query" ? `/sql-editor?open=${item.id}` : item.type === "export" ? `/catalog?openExport=${item.id}` : `/pipelines`;
                return (
                  <div key={i} className="flex items-center gap-3 px-4 py-3">
                    <div className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
                    <div className="flex-1 min-w-0">
                      <a href={href} className="text-xs font-medium text-foreground hover:underline">{item.action}</a>
                      <span className="text-xs text-muted-foreground ml-2 truncate">{item.detail}{projectLabel}</span>
                    </div>
                    <span className="text-[11px] text-muted-foreground shrink-0">{item.time}</span>
                  </div>
                );
              })}
              <div className="px-4 py-3">
                <Button size="sm" variant="ghost" onClick={() => navigate("/activity")}>
                  Voir tout
                </Button>
              </div>
            </div>
          </motion.div>

          {/* BI Studio Card - menu reorganized */}
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }} className="surface-elevated rounded-lg cursor-pointer hover:ring-1 hover:ring-primary/30 transition-all" onClick={() => navigate("/bi-studio")}>
            <div className="flex items-center gap-2 px-4 py-3 border-b border-border">
              <PieChart className="w-4 h-4 text-primary" />
              <h2 className="text-sm font-semibold text-foreground">BI Studio</h2>
              <span className="ml-auto text-[10px] px-1.5 py-0.5 rounded bg-primary/10 text-primary font-medium">Ouvrir</span>
            </div>
            <div className="p-4 space-y-3">
              <p className="text-xs text-muted-foreground">Créez et orchestrez vos dashboards et KPIs.</p>
              <div className="grid grid-cols-2 gap-2">
                {[{ icon: BarChart3, label: "Visualisations" }, { icon: PieChart, label: "Camemberts" }, { icon: Activity, label: "KPIs" }, { icon: FileSpreadsheet, label: "Tables" }].map((w) => (
                  <div key={w.label} className="flex items-center gap-2 p-2 rounded border border-border bg-muted/30 text-xs text-muted-foreground">
                    <w.icon className="w-3.5 h-3.5" />
                    {w.label}
                  </div>
                ))}
              </div>
            </div>
          </motion.div>

          {/* Quick Actions */}
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="surface-elevated rounded-lg">
            <div className="flex items-center gap-2 px-4 py-3 border-b border-border">
              <Clock className="w-4 h-4 text-muted-foreground" />
              <h2 className="text-sm font-semibold text-foreground">Actions rapides</h2>
            </div>
            <div className="p-4 grid grid-cols-2 gap-3">
              {[
                { icon: FileSpreadsheet, label: "Importer des données", href: "/upload" },
                { icon: Code2, label: "Nouvelle requête", href: "/sql-editor" },
                { icon: GitBranch, label: "Créer un pipeline", href: "/pipelines" },
                { icon: Database, label: "Parcourir le catalogue", href: "/catalog" },
              ].map((action) => (
                <a key={action.href} href={action.href} className="flex items-center gap-2.5 p-3 rounded-md border border-border hover:bg-accent hover:border-primary/20 transition-colors group">
                  <action.icon className="w-4 h-4 text-muted-foreground group-hover:text-accent-foreground" />
                  <span className="text-xs font-medium text-foreground">{action.label}</span>
                </a>
              ))}
            </div>
          </motion.div>
        </div>

        {/* Datasets preview */}
        {datasets.length > 0 && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="surface-elevated rounded-lg">
            <div className="px-4 py-3 border-b border-border">
              <h2 className="text-sm font-semibold text-foreground">Datasets récents</h2>
            </div>
            <div className="divide-y divide-border">
              {datasets.slice(-5).map((ds) => (
                <div key={ds.id} className="flex items-center justify-between px-4 py-3">
                  <div className="flex items-center gap-3">
                    <FileSpreadsheet className="w-4 h-4 text-muted-foreground" />
                    <div>
                      <p className="text-sm font-medium text-foreground">{ds.name}</p>
                      <p className="text-xs text-muted-foreground">{ds.headers.length} colonnes · {ds.rows.length} lignes</p>
                    </div>
                  </div>
                  <span className="text-xs text-muted-foreground">{ds.uploadedAt.toLocaleDateString("fr-FR")}</span>
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </div>
    </AppLayout>
  );
}
