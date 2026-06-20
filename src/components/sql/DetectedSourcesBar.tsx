import { useMemo, useEffect, useState } from "react";
import { useApp } from "@/context/AppContext";
import { FileSpreadsheet, FolderOpen, RefreshCw, CheckCircle2 } from "lucide-react";

/**
 * SQL Editor — Detected Sources Bar
 * Auto-detects all datasets in the active project (or all datasets if none active),
 * shows their folder location, and refreshes when files change.
 */
export default function DetectedSourcesBar() {
  const { datasets, folders, datasetFolders, projectFolderIds, activeProjectId } = useApp();
  const [pulse, setPulse] = useState(false);

  const items = useMemo(() => {
    const list = datasets
      .filter((d) => {
        if (!activeProjectId) return true;
        const fid = datasetFolders[d.id];
        return fid && projectFolderIds.has(fid);
      })
      .map((d) => {
        const fid = datasetFolders[d.id];
        const folder = folders.find((f) => f.id === fid);
        const tableName = d.name.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_]/g, "_");
        return { id: d.id, name: d.name, table: tableName, folder: folder?.name || "—", rows: d.rows.length, cols: d.headers.length };
      });
    return list;
  }, [datasets, datasetFolders, folders, projectFolderIds, activeProjectId]);

  // Pulse on change (file added/updated)
  useEffect(() => {
    setPulse(true);
    const t = setTimeout(() => setPulse(false), 1200);
    return () => clearTimeout(t);
  }, [items.length, items.map((i) => `${i.id}:${i.rows}`).join("|")]);

  if (items.length === 0) {
    return (
      <div className="px-3 py-2 rounded-md border border-dashed border-border bg-muted/20 text-xs text-muted-foreground">
        Aucune source détectée — importez un fichier depuis le Catalogue pour voir les tables apparaître ici automatiquement.
      </div>
    );
  }

  return (
    <div className="px-3 py-2 rounded-md border border-border bg-card/50 space-y-1.5">
      <div className="flex items-center gap-2 text-[11px]">
        {pulse ? <RefreshCw className="w-3 h-3 text-primary animate-spin" /> : <CheckCircle2 className="w-3 h-3 text-emerald-500" />}
        <span className="font-semibold text-foreground">Sources détectées</span>
        <span className="text-muted-foreground">· auto-refresh actif · {items.length} table{items.length > 1 ? "s" : ""}</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {items.map((it) => (
          <div key={it.id} className="group flex items-center gap-1.5 px-2 py-1 rounded border border-border bg-background text-[11px]">
            <FileSpreadsheet className="w-3 h-3 text-primary" />
            <code className="font-mono text-foreground">{it.table}</code>
            <span className="text-muted-foreground flex items-center gap-0.5">
              <FolderOpen className="w-2.5 h-2.5" /> {it.folder}
            </span>
            <span className="text-muted-foreground/70">· {it.rows} l × {it.cols} c</span>
          </div>
        ))}
      </div>
    </div>
  );
}
