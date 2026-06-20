// Persistance PostgreSQL pour analyses, snapshots, overrides de colonnes, projets et datasets.
import { useCallback, useEffect, useState } from "react";
import pgClient from "@/integrations/postgresql/client";
import { useAuth } from "@/hooks/useAuth";

export interface RemoteAnalysis {
  id: string; name: string; dataset_id: string | null; kind: string;
  content: string; summary: string | null; created_at: string; updated_at: string;
}
export interface RemoteSnapshot {
  id: string; dataset_id: string; label: string; headers: string[];
  rows: any[][]; row_count: number; created_at: string;
}
export interface RemoteOverride {
  id: string; dataset_id: string; column_name: string; override_type: string;
}
export interface RemoteProject { id: string; name: string; created_at: string; }
export interface RemoteProjectDataset {
  id: string; project_id: string | null; folder_id: string | null; name: string;
  headers: string[]; rows: any[][]; types: string[]; row_count: number; created_at: string;
}

export function useRemoteAnalyses() {
  const { user } = useAuth();
  const [analyses, setAnalyses] = useState<RemoteAnalysis[]>([]);
  const [snapshots, setSnapshots] = useState<RemoteSnapshot[]>([]);
  const [overrides, setOverrides] = useState<RemoteOverride[]>([]);
  const [remoteProjects, setRemoteProjects] = useState<RemoteProject[]>([]);
  const [remoteDatasets, setRemoteDatasets] = useState<RemoteProjectDataset[]>([]);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!user) {
      setAnalyses([]); setSnapshots([]); setOverrides([]);
      setRemoteProjects([]); setRemoteDatasets([]);
      return;
    }
    setLoading(true);
    try {
      const [a, s, o, p, pd] = await Promise.all([
        pgClient.getAnalyses(user.id),
        pgClient.getSnapshots(user.id),
        pgClient.getColumnOverrides(user.id, ""), // will filter later
        pgClient.getProjects(user.id),
        pgClient.getProjectDatasets(user.id),
      ]);
      if (a?.rows) setAnalyses(a.rows as any);
      if (s?.rows) setSnapshots(s.rows as any);
      if (o?.rows) setOverrides(o.rows as any);
      if (p?.rows) setRemoteProjects(p.rows as any);
      if (pd?.rows) setRemoteDatasets(pd.rows as any);
    } finally { setLoading(false); }
  }, [user]);

  useEffect(() => { refresh(); }, [refresh]);

  const saveAnalysis = useCallback(async (payload: { name: string; dataset_id?: string | null; kind?: string; content: string; summary?: string | null; project_id?: string | null }) => {
    if (!user) return null;
    const res = await pgClient.createAnalysis(user.id, {
      name: payload.name,
      dataset_id: payload.dataset_id ?? null,
      project_id: payload.project_id ?? null,
      kind: payload.kind ?? "sql",
      content: payload.content,
      summary: payload.summary ?? null,
    });
    const data = res?.rows?.[0];
    if (data) { setAnalyses(prev => [data as any, ...prev]); return data; }
    return null;
  }, [user]);

  const saveSnapshot = useCallback(async (payload: { dataset_id: string; label: string; headers: string[]; rows: any[][]; project_id?: string | null }) => {
    if (!user) return null;
    const trimmed = payload.rows.slice(0, 5000);
    const res = await pgClient.createSnapshot(user.id, {
      project_id: payload.project_id ?? null,
      dataset_id: payload.dataset_id,
      label: payload.label,
      headers: payload.headers,
      rows: trimmed,
      row_count: payload.rows.length,
    });
    const data = res?.rows?.[0];
    if (data) { setSnapshots(prev => [data as any, ...prev]); return data; }
    return null;
  }, [user]);

  const upsertOverride = useCallback(async (datasetId: string, column: string, type: string | null) => {
    if (!user) return;
    if (type == null) {
      await pgClient.deleteColumnOverride(user.id, datasetId, column);
      setOverrides(prev => prev.filter(o => !(o.dataset_id === datasetId && o.column_name === column)));
      return;
    }
    const res = await pgClient.createColumnOverride(user.id, { dataset_id: datasetId, column_name: column, override_type: type });
    const data = res?.rows?.[0];
    if (data) {
      setOverrides(prev => {
        const others = prev.filter(o => !(o.dataset_id === datasetId && o.column_name === column));
        return [...others, data as any];
      });
    }
  }, [user]);

  // ===== Projects =====
  const upsertProject = useCallback(async (project: { id: string; name: string; disabled?: boolean }) => {
    if (!user) return;
    const res = await pgClient.createProject(user.id, project.id, project.name, project.disabled ?? false);
    const data = res?.rows?.[0];
    if (data) {
      setRemoteProjects(prev => {
        const others = prev.filter(p => p.id !== project.id);
        return [...others, data as any];
      });
    }
  }, [user]);

  const deleteProject = useCallback(async (id: string) => {
    if (!user) return;
    await pgClient.deleteProject(user.id, id);
    // delete related datasets
    const pd = await pgClient.getProjectDatasets(user.id, id);
    const datasets = pd?.rows || [];
    for (const d of datasets) {
      await pgClient.deleteProjectDataset(user.id, d.id);
    }
    setRemoteProjects(prev => prev.filter(p => p.id !== id));
    setRemoteDatasets(prev => prev.filter(d => d.project_id !== id));
  }, [user]);

  // ===== Project datasets =====
  const upsertProjectDataset = useCallback(async (ds: {
    id: string; project_id: string | null; folder_id: string | null; name: string;
    headers: string[]; rows: any[][]; types: string[];
  }) => {
    if (!user) return;
    const trimmedRows = ds.rows.slice(0, 10000);
    const res = await pgClient.createProjectDataset(user.id, {
      id: ds.id,
      project_id: ds.project_id,
      folder_id: ds.folder_id,
      name: ds.name,
      headers: ds.headers,
      rows: trimmedRows,
      types: ds.types,
      row_count: ds.rows.length,
    });
    const data = res?.rows?.[0];
    if (data) {
      setRemoteDatasets(prev => {
        const others = prev.filter(d => d.id !== ds.id);
        return [...others, data as any];
      });
    }
  }, [user]);

  const deleteProjectDataset = useCallback(async (id: string) => {
    if (!user) return;
    await pgClient.deleteProjectDataset(user.id, id);
    setRemoteDatasets(prev => prev.filter(d => d.id !== id));
  }, [user]);

  return {
    user, loading,
    analyses, snapshots, overrides, remoteProjects, remoteDatasets,
    refresh, saveAnalysis, saveSnapshot, upsertOverride,
    upsertProject, deleteProject, upsertProjectDataset, deleteProjectDataset,
  };
}
