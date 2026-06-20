import AppLayout from "@/components/AppLayout";
import { useMemo, useState, useEffect } from "react";
import { useApp } from "@/context/AppContext";
import { useAuth } from "@/hooks/useAuth";
import { FileSpreadsheet, Code2, Clock, Activity } from "lucide-react";
import { motion } from "framer-motion";
import { useNavigate } from "react-router-dom";
import pgClient from "@/integrations/postgresql/client";

export default function ActivityPage() {
  const { datasets, queries, exportedFiles, jobs, folders, datasetFolders, remoteAnalyses, remoteSnapshots } = useApp();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [filterType, setFilterType] = useState<string>("all");
  const [queryText, setQueryText] = useState<string>("");
  const [authorsMap, setAuthorsMap] = useState<Record<string, string>>({});

  const items = useMemo(() => {
    type Item = { type: string; id: string; name: string; folderId?: string | null; ts: Date; author?: string | null };
    const list: Item[] = [];
    datasets.forEach((d) => list.push({ type: "dataset", id: d.id, name: d.name, folderId: datasetFolders?.[d.id] ?? null, ts: new Date(d.uploadedAt) }));
    queries.forEach((q) => list.push({ type: "query", id: q.id, name: q.name, folderId: q.folderId ?? null, ts: new Date(q.createdAt) }));
    (exportedFiles || []).forEach((e: any) => list.push({ type: "export", id: e.id, name: e.name, folderId: e.folderId ?? null, ts: new Date(e.createdAt) }));
    (jobs || []).forEach((j: any) => list.push({ type: "job", id: j.id, name: j.name, folderId: null, ts: new Date(j.createdAt) }));

    // remote items if available
    (remoteAnalyses || []).forEach((r: any) => list.push({ type: "analysis", id: r.id, name: r.name, folderId: null, ts: new Date(r.created_at), author: r.created_by ?? r.user_id ?? null }));
    (remoteSnapshots || []).forEach((s: any) => list.push({ type: "snapshot", id: s.id, name: s.label || s.id, folderId: null, ts: new Date(s.created_at), author: s.created_by ?? s.user_id ?? null }));

    list.sort((a, b) => b.ts.getTime() - a.ts.getTime());
    return list;
  }, [datasets, queries, exportedFiles, jobs, datasetFolders, remoteAnalyses, remoteSnapshots]);

  const fmt = (d: Date) => {
    const now = Date.now();
    const diffMin = Math.max(1, Math.round((now - d.getTime()) / 60000));
    if (diffMin < 60) return `Il y a ${diffMin} min`;
    const h = Math.round(diffMin / 60);
    if (h < 24) return `Il y a ${h} h`;
    const days = Math.round(h / 24);
    return `Il y a ${days} j`;
  };

  // Resolve remote author ids to display names
  useEffect(() => {
    const ids = new Set<string>();
    (remoteAnalyses || []).forEach((r: any) => { if (r.created_by) ids.add(String(r.created_by)); });
    (remoteSnapshots || []).forEach((s: any) => { if (s.created_by) ids.add(String(s.created_by)); });
    if (ids.size === 0) return;
    let mounted = true;
    (async () => {
      const map: Record<string, string> = {};
      for (const id of Array.from(ids)) {
        try {
          const res = await pgClient.getProfile(id);
          const profile = res?.rows?.[0];
          if (profile) map[id] = profile.name || profile.email || id;
          else map[id] = id;
        } catch (e) { map[id] = id; }
      }
      if (mounted) setAuthorsMap((prev) => ({ ...prev, ...map }));
    })();
    return () => { mounted = false; };
  }, [remoteAnalyses, remoteSnapshots]);

  const visible = items.filter((item) => {
    if (filterType !== "all" && item.type !== filterType) return false;
    if (queryText && !item.name.toLowerCase().includes(queryText.toLowerCase())) return false;
    return true;
  });

  return (
    <AppLayout title="Activité" subtitle="Historique complet des actions">
      <div className="max-w-4xl">
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="surface-elevated rounded-lg">
          <div className="flex items-center gap-2 px-4 py-3 border-b border-border">
            <Activity className="w-4 h-4 text-muted-foreground" />
            <h2 className="text-sm font-semibold text-foreground">Historique complet</h2>
            <div className="ml-4 flex items-center gap-2">
              <select value={filterType} onChange={(e) => setFilterType(e.target.value)} className="text-xs p-1 rounded border border-border bg-transparent">
                <option value="all">Tous</option>
                <option value="dataset">Import</option>
                <option value="query">Requête</option>
                <option value="export">Export</option>
                <option value="analysis">Analyse</option>
                <option value="snapshot">Snapshot</option>
                <option value="job">Tâche</option>
              </select>
              <input placeholder="Rechercher" value={queryText} onChange={(e) => setQueryText(e.target.value)} className="text-xs p-1 rounded border border-border bg-transparent w-44" />
            </div>
            <div className="ml-auto text-xs text-muted-foreground">{items.length} éléments</div>
          </div>
          <div className="divide-y divide-border">
            {visible.map((item, i) => {
              const folder = folders?.find((f: any) => f.id === item.folderId);
              const projectLabel = folder ? ` · ${folder.name}` : "";
              const authorLabel = item.author ? ` · ${authorsMap[String(item.author)] ?? String(item.author)}` : "";
              const href = item.type === "dataset" ? `/datasets/${item.id}` : item.type === "query" ? `/sql-editor?open=${item.id}` : item.type === "export" ? `/catalog?openExport=${item.id}` : item.type === "analysis" ? `/bi-studio` : `/pipelines`;
              return (
                <div key={i} className="flex items-center gap-3 px-4 py-3">
                  <div className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
                  <div className="flex-1 min-w-0">
                    <a href={href} className="text-sm font-medium text-foreground hover:underline">{item.type === "dataset" ? "Import" : item.type === "query" ? "Requête" : item.type === "export" ? "Export" : item.type === "analysis" ? "Analyse" : "Tâche"}</a>
                    <div className="text-xs text-muted-foreground truncate">{item.name}{projectLabel}{authorLabel}</div>
                  </div>
                  <span className="text-[11px] text-muted-foreground shrink-0">{fmt(item.ts)}</span>
                </div>
              );
            })}
            <div className="p-4">
              <button className="btn" onClick={() => navigate(-1)}>Retour</button>
            </div>
          </div>
        </motion.div>
      </div>
    </AppLayout>
  );
}
