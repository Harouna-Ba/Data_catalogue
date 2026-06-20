import { useMemo } from "react";
import { useApp } from "@/context/AppContext";
import type { SqlSchema } from "@/components/notebook/CodeMirrorEditor";

export interface TableMeta {
  name: string;
  kind: "dataset" | "exported" | "view" | "pipeline";
  columns: string[];
  columnTypes: Record<string, string>;
  rowCount: number;
  source?: string;
}

export interface FkRelation {
  from: string;
  fromCol: string;
  to: string;
  toCol: string;
  confidence: number;
}

export interface SqlIntelligence {
  schema: SqlSchema;                 // CodeMirror sql() schema
  tables: TableMeta[];
  columnTypes: Record<string, string>;
  relations: FkRelation[];
  views: { name: string; sql: string }[];
  snippets: { label: string; insert: string; detail: string; info?: string }[];
}

const NUM_RX = /^-?\d+(\.\d+)?$/;

function inferColType(values: any[]): string {
  const samples = values.filter((v) => v != null && v !== "").slice(0, 50);
  if (samples.length === 0) return "VARCHAR";
  if (samples.every((v) => Number.isInteger(Number(v)) && NUM_RX.test(String(v)))) return "BIGINT";
  if (samples.every((v) => !isNaN(Number(v)) && NUM_RX.test(String(v)))) return "DOUBLE";
  if (samples.every((v) => !isNaN(Date.parse(String(v))))) return "TIMESTAMP";
  if (samples.every((v) => v === true || v === false || v === "true" || v === "false")) return "BOOLEAN";
  return "VARCHAR";
}

function safeName(n: string) {
  const trimmed = String(n).trim();
  const withoutExt = trimmed.replace(/\.(csv|xlsx|xls|json|txt|pdf)$/i, "");
  return withoutExt.replace(/[^a-zA-Z0-9_.]/g, "_");
}

export function useSqlIntelligence(): SqlIntelligence {
  const { datasets, exportedFiles, queries, pipelines, columnTypeOverrides } = useApp();

  return useMemo(() => {
    const tables: TableMeta[] = [];

    // Datasets
    datasets.forEach((ds) => {
      const tname = safeName(ds.name);
      const types: Record<string, string> = {};
      ds.headers.forEach((h, i) => {
        const override = columnTypeOverrides?.[ds.id]?.[h];
        types[h] = override || inferColType(ds.rows.slice(0, 100).map((r) => r[i]));
      });
      tables.push({ name: tname, kind: "dataset", columns: ds.headers, columnTypes: types, rowCount: ds.rows.length, source: ds.name });
    });

    // Exported files
    exportedFiles.forEach((ef) => {
      const tname = safeName(ef.name);
      const types: Record<string, string> = {};
      ef.columns.forEach((c) => {
        types[c] = inferColType(ef.data.slice(0, 50).map((r) => r[c]));
      });
      tables.push({ name: tname, kind: "exported", columns: ef.columns, columnTypes: types, rowCount: ef.data.length, source: ef.name });
    });

    // Pipeline export steps as virtual outputs
    pipelines.forEach((p) => {
      p.steps.forEach((s) => {
        if (s.type === "export" && s.config?.outputName) {
          const tname = safeName(String(s.config.outputName));
          if (!tables.find((t) => t.name === tname)) {
            tables.push({ name: tname, kind: "pipeline", columns: [], columnTypes: {}, rowCount: 0, source: `pipeline:${p.name}` });
          }
        }
      });
    });

    // Saved queries → "views"
    const views = queries.map((q) => ({ name: safeName(q.name), sql: q.sql }));

    // Build CodeMirror schema (table → cols)
    const schema: SqlSchema = {};
    const columnTypes: Record<string, string> = {};
    tables.forEach((t) => {
      schema[t.name] = t.columns;
      Object.entries(t.columnTypes).forEach(([c, ty]) => {
        columnTypes[c] = ty;
      });
    });
    views.forEach((v) => {
      if (!schema[v.name]) schema[v.name] = [];
    });

    // Auto-FK inference: column "x_id" matching another table with column "id"
    const relations: FkRelation[] = [];
    const dsMap = new Map(datasets.map((d) => [safeName(d.name), d]));
    tables.forEach((a) => {
      const dsA = dsMap.get(a.name);
      if (!dsA) return;
      a.columns.forEach((col, i) => {
        const m = col.match(/^(.+?)_?id$/i);
        if (!m || col.toLowerCase() === "id") return;
        const targetHint = m[1].toLowerCase();
        tables.forEach((b) => {
          if (b.name === a.name) return;
          if (b.name.toLowerCase().includes(targetHint) || targetHint.includes(b.name.toLowerCase())) {
            const idCol = b.columns.find((c) => c.toLowerCase() === "id" || c.toLowerCase() === `${targetHint}_id`);
            if (!idCol) return;
            const dsB = dsMap.get(b.name);
            if (!dsB) return;
            const bIdx = b.columns.indexOf(idCol);
            const aVals = new Set(dsA.rows.slice(0, 200).map((r) => String(r[i])));
            const bVals = new Set(dsB.rows.slice(0, 500).map((r) => String(r[bIdx])));
            let inter = 0;
            aVals.forEach((v) => { if (bVals.has(v)) inter++; });
            const conf = aVals.size ? inter / aVals.size : 0;
            if (conf > 0.3) relations.push({ from: a.name, fromCol: col, to: b.name, toCol: idCol, confidence: conf });
          }
        });
      });
    });

    // Smart snippets: KPI / analytical templates
    const snippets: SqlIntelligence["snippets"] = [
      { label: "snippet:select-top", insert: "SELECT *\nFROM [${1:table}]\nLIMIT 100;", detail: "snippet", info: "Top 100 rows" },
      { label: "snippet:count", insert: "SELECT COUNT(*) AS total\nFROM [${1:table}];", detail: "snippet", info: "Row count" },
      { label: "snippet:group-by", insert: "SELECT ${1:dimension}, COUNT(*) AS n, SUM(${2:metric}) AS total\nFROM [${3:table}]\nGROUP BY ${1:dimension}\nORDER BY total DESC\nLIMIT 50;", detail: "KPI", info: "Group by dimension with count and sum" },
      { label: "snippet:moving-avg", insert: "SELECT ${1:date_col},\n       AVG(${2:metric}) OVER (ORDER BY ${1:date_col} ROWS BETWEEN 6 PRECEDING AND CURRENT ROW) AS ma_7\nFROM [${3:table}];", detail: "analytic", info: "7-period moving average" },
      { label: "snippet:rank", insert: "SELECT *, ROW_NUMBER() OVER (PARTITION BY ${1:group} ORDER BY ${2:metric} DESC) AS rn\nFROM [${3:table}];", detail: "analytic", info: "Ranking partition" },
      { label: "snippet:nulls-pct", insert: "SELECT ${1:column}, 100.0 * SUM(CASE WHEN ${1:column} IS NULL THEN 1 ELSE 0 END) / COUNT(*) AS null_pct\nFROM [${2:table}]\nGROUP BY ${1:column};", detail: "quality", info: "% nulls per value" },
      { label: "snippet:distinct-count", insert: "SELECT COUNT(DISTINCT ${1:column}) AS uniques\nFROM [${2:table}];", detail: "quality", info: "Distinct count" },
      { label: "snippet:top-n", insert: "SELECT ${1:dimension}, SUM(${2:metric}) AS total\nFROM [${3:table}]\nGROUP BY ${1:dimension}\nORDER BY total DESC\nLIMIT 10;", detail: "KPI", info: "Top 10 by metric" },
      { label: "snippet:date-trunc-month", insert: "SELECT SUBSTRING(${1:date_col}, 1, 7) AS month, SUM(${2:metric}) AS total\nFROM [${3:table}]\nGROUP BY month\nORDER BY month;", detail: "time", info: "Monthly aggregation" },
    ];

    // Auto join snippets from inferred relations
    relations.forEach((r) => {
      snippets.push({
        label: `join:${r.from}↔${r.to}`,
        insert: `SELECT a.*, b.*\nFROM [${r.from}] a\nJOIN [${r.to}] b ON a.${r.fromCol} = b.${r.toCol};`,
        detail: `auto-join (conf ${(r.confidence * 100).toFixed(0)}%)`,
        info: `Inferred FK ${r.from}.${r.fromCol} → ${r.to}.${r.toCol}`,
      });
    });

    return { schema, tables, columnTypes, relations, views, snippets };
  }, [datasets, exportedFiles, queries, pipelines, columnTypeOverrides]);
}
