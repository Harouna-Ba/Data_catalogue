// Multi-parent merge helpers for Python / Spark steps.
// Given an ordered list of parent rowsets, produce a single merged dataset
// according to the configured `mergeMode`.

export type MergeMode = "concat" | "union" | "intersect" | "joinByKey";

export interface MergeConfig {
  mergeMode?: MergeMode;
  /** ordered parent step ids (priority order). First = highest priority. */
  parentOrder?: string[];
  /** key column for joinByKey */
  joinKey?: string;
}

export interface ParentInput {
  stepId: string;
  label: string;
  rows: any[];
  columns: string[];
}

function rowKey(r: any): string {
  return JSON.stringify(r);
}

export function mergeParents(parents: ParentInput[], cfg: MergeConfig): { rows: any[]; columns: string[]; mode: MergeMode } {
  const mode = cfg.mergeMode || "concat";
  if (parents.length === 0) return { rows: [], columns: [], mode };

  // Apply explicit order if provided
  if (cfg.parentOrder?.length) {
    const idx = (id: string) => {
      const i = cfg.parentOrder!.indexOf(id);
      return i === -1 ? Number.MAX_SAFE_INTEGER : i;
    };
    parents = [...parents].sort((a, b) => idx(a.stepId) - idx(b.stepId));
  }

  // Union of column names across all parents (priority preserved)
  const seen = new Set<string>();
  const columns: string[] = [];
  parents.forEach(p => p.columns.forEach(c => { if (!seen.has(c)) { seen.add(c); columns.push(c); } }));

  if (mode === "concat") {
    const rows = parents.flatMap(p => p.rows);
    return { rows, columns, mode };
  }
  if (mode === "union") {
    const seenRows = new Set<string>();
    const out: any[] = [];
    parents.forEach(p => p.rows.forEach(r => {
      const k = rowKey(r);
      if (!seenRows.has(k)) { seenRows.add(k); out.push(r); }
    }));
    return { rows: out, columns, mode };
  }
  if (mode === "intersect") {
    if (parents.length === 0) return { rows: [], columns, mode };
    const sets = parents.map(p => new Set(p.rows.map(rowKey)));
    const base = parents[0].rows;
    const rows = base.filter(r => {
      const k = rowKey(r);
      return sets.every(s => s.has(k));
    });
    return { rows, columns, mode };
  }
  if (mode === "joinByKey") {
    const key = cfg.joinKey;
    if (!key) return { rows: [], columns, mode };
    // Left-priority join: start from first parent, attach matching cols from others
    const base = parents[0];
    const others = parents.slice(1);
    const indexes = others.map(p => {
      const m = new Map<any, any>();
      p.rows.forEach(r => m.set(r[key], r));
      return m;
    });
    const rows = base.rows.map(r => {
      const merged: Record<string, any> = { ...r };
      others.forEach((p, i) => {
        const match = indexes[i].get(r[key]);
        if (match) {
          for (const c of p.columns) {
            if (!(c in merged)) merged[c] = match[c];
          }
        }
      });
      return merged;
    });
    return { rows, columns, mode };
  }
  return { rows: [], columns: [], mode };
}
