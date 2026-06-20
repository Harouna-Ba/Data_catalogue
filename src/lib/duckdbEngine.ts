import * as duckdb from "@duckdb/duckdb-wasm";

let dbPromise: Promise<duckdb.AsyncDuckDB> | null = null;

async function init(): Promise<duckdb.AsyncDuckDB> {
  if (dbPromise) return dbPromise;
  dbPromise = (async () => {
    const bundles = duckdb.getJsDelivrBundles();
    const bundle = await duckdb.selectBundle(bundles);
    const worker_url = URL.createObjectURL(
      new Blob([`importScripts("${bundle.mainWorker!}");`], { type: "text/javascript" })
    );
    const worker = new Worker(worker_url);
    const logger = new duckdb.ConsoleLogger(duckdb.LogLevel.WARNING);
    const db = new duckdb.AsyncDuckDB(logger, worker);
    await db.instantiate(bundle.mainModule, bundle.pthreadWorker);
    URL.revokeObjectURL(worker_url);
    return db;
  })();
  return dbPromise;
}

function safeIdent(name: string): string {
  return name.replace(/[^a-zA-Z0-9_]/g, "_");
}

function quoteIdentifier(name: string): string {
  return `"${String(name).replace(/"/g, '""')}"`;
}

function inferDuckType(rows: any[][], colIndex: number): string {
  const sample = rows.slice(0, 200).map(r => r[colIndex]).filter(v => v != null && v !== "");
  if (sample.length === 0) return "VARCHAR";
  if (sample.every(v => v === true || v === false || v === "true" || v === "false")) return "BOOLEAN";
  if (sample.every(v => v !== "" && !isNaN(Number(v)))) {
    return sample.some(v => String(v).includes(".")) ? "DOUBLE" : "BIGINT";
  }
  if (sample.every(v => !isNaN(Date.parse(String(v))))) return "TIMESTAMP";
  return "VARCHAR";
}

function coerceValue(v: any, type: string): any {
  if (v == null || v === "") return null;
  if (type === "BIGINT") { const n = Number(v); return Number.isFinite(n) ? Math.trunc(n) : null; }
  if (type === "DOUBLE") { const n = Number(v); return Number.isFinite(n) ? n : null; }
  if (type === "BOOLEAN") return v === true || v === "true" || v === 1 || v === "1";
  if (type === "TIMESTAMP") { const d = new Date(v); return isNaN(d.getTime()) ? null : d.toISOString(); }
  return String(v);
}

export interface RegisteredDataset {
  id: string;
  name: string;
  headers: string[];
  rows: any[][];
}

const registered = new Set<string>(); // table names already loaded this session

export async function registerDatasets(datasets: RegisteredDataset[], typeOverrides: Record<string, Record<string, string>> = {}) {
  const db = await init();
  const conn = await db.connect();
  try {
    for (const ds of datasets) {
      const table = ds.name.replace(/\.(csv|xlsx|xls|json|txt|pdf)$/i, "");
      const quotedTable = quoteIdentifier(table);
      // Drop and recreate (cheap for in-memory)
      await conn.query(`DROP TABLE IF EXISTS ${quotedTable}`);
      const types = ds.headers.map((h, i) => typeOverrides[ds.id]?.[h] || inferDuckType(ds.rows, i));
      const cols = ds.headers.map((h, i) => `${quoteIdentifier(safeIdent(h))} ${types[i]}`).join(", ");
      await conn.query(`CREATE TABLE ${quotedTable} (${cols})`);

      // Convert rows to JSON records with coerced types
      const records = ds.rows.map(r => {
        const o: Record<string, any> = {};
        ds.headers.forEach((h, i) => { o[safeIdent(h)] = coerceValue(r[i], types[i]); });
        return o;
      });
      if (records.length > 0) {
        await db.registerFileText(`${table}.json`, JSON.stringify(records));
        await conn.query(`INSERT INTO "${table}" SELECT * FROM read_json_auto('${table}.json')`);
      }
      registered.add(table);
    }
  } finally {
    await conn.close();
  }
}

export async function runDuckSql(sql: string): Promise<{ result: any[]; columns: string[]; error: string | null }> {
  try {
    const db = await init();
    const conn = await db.connect();
    try {
      const normalizedSql = sql.replace(/\[([^\]]+)\]/g, (_, identifier) => `"${identifier.replace(/"/g, '""')}"`);
      const res = await conn.query(normalizedSql);
      const rows = res.toArray().map((r: any) => {
        const o: Record<string, any> = {};
        for (const [k, v] of Object.entries(r.toJSON ? r.toJSON() : r)) {
          o[k] = typeof v === "bigint" ? Number(v) : v;
        }
        return o;
      });
      const columns = res.schema.fields.map((f: any) => f.name);
      return { result: rows, columns, error: null };
    } finally {
      await conn.close();
    }
  } catch (e: any) {
    return { result: [], columns: [], error: e?.message || String(e) };
  }
}

export async function isReady(): Promise<boolean> {
  try { await init(); return true; } catch { return false; }
}
