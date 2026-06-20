import { useCallback } from "react";
import * as XLSX from "xlsx";
import Papa from "papaparse";
import { useLocalStorage } from "./useLocalStorage";
import { extractPdfText } from "@/lib/pdfImport";

export interface DataSet {
  id: string;
  name: string;
  headers: string[];
  rows: any[][];
  types: string[];
  uploadedAt: Date;
  meta?: {
    sourceType?: string;
    origin?: string;
    dbSchema?: string;
    dbTable?: string;
    columns?: Array<{ name: string; type: string; nullable: boolean; primary?: boolean }>;
    foreignKeys?: Array<{ fromColumn: string; toTable: string; toColumn: string; constraint?: string }>;
  };
}

export function useDataStore(storageKey: string) {
  const [datasets, setDatasets] = useLocalStorage<DataSet[]>(`app_datasets_${storageKey}`, []);

  const parseFile = useCallback((file: File): Promise<DataSet> => {
    return new Promise((resolve, reject) => {
      const ext = file.name.split(".").pop()?.toLowerCase();

      if (ext === "csv") {
        Papa.parse(file, {
          complete: (result) => {
            const headers = result.data[0] as string[];
            const rows = result.data.slice(1).filter((r: any) => r.some((c: any) => c !== ""));
            const types = headers.map((_, i) => {
              const sample = rows.find((r: any[]) => r[i] != null && r[i] !== "")?.[i];
              if (sample == null) return "string";
              if (!isNaN(Number(sample))) return "number";
              return "string";
            });
            const normalizedRows = rows.map((row: any[]) =>
              row.map((value, i) => coerceValue(value, types[i]))
            );
            resolve({
              id: crypto.randomUUID(),
              name: file.name,
              headers,
              rows: normalizedRows as any[][],
              types,
              uploadedAt: new Date(),
            });
          },
          error: reject,
        });
      } else if (ext === "xlsx" || ext === "xls") {
        const reader = new FileReader();
        reader.onload = (e) => {
          const data = e.target?.result;
          const workbook = XLSX.read(data, { type: "array" });
          const sheet = workbook.Sheets[workbook.SheetNames[0]];
          const json = XLSX.utils.sheet_to_json(sheet, { header: 1 }) as any[][];
          const headers = json[0].map(String);
          const rows = json.slice(1).filter((r) => r.some((c) => c != null && c !== ""));
          const types = headers.map((_, i) => {
            const sample = rows.find((r) => r[i] != null && r[i] !== "")?.[i];
            if (sample == null) return "string";
            if (typeof sample === "number") return "number";
            return "string";
          });
          const normalizedRows = rows.map((row) =>
            row.map((value, i) => coerceValue(value, types[i]))
          );
          resolve({
            id: crypto.randomUUID(),
            name: file.name,
            headers,
            rows: normalizedRows,
            types,
            uploadedAt: new Date(),
          });
        };
        reader.onerror = reject;
        reader.readAsArrayBuffer(file);
      } else if (ext === "json") {
        const reader = new FileReader();
        reader.onload = (e) => {
          try {
            const parsed = JSON.parse(String(e.target?.result || "[]"));
            const arr: any[] = Array.isArray(parsed) ? parsed : [parsed];
            const headerSet = new Set<string>();
            arr.forEach(o => { if (o && typeof o === "object") Object.keys(o).forEach(k => headerSet.add(k)); });
            const headers: string[] = Array.from(headerSet);
            const rows = arr.map(o => headers.map(h => (o && typeof o === "object" ? (o as any)[h] : null)));
            const types = headers.map((_, i) => {
              const sample = rows.find(r => r[i] != null && r[i] !== "")?.[i];
              return typeof sample === "number" ? "number" : "string";
            });
            const normalizedRows = rows.map((row) =>
              row.map((value, i) => coerceValue(value, types[i]))
            );
            resolve({ id: crypto.randomUUID(), name: file.name, headers, rows: normalizedRows, types, uploadedAt: new Date() });
          } catch (err) { reject(err); }
        };
        reader.onerror = reject;
        reader.readAsText(file);
      } else if (ext === "txt") {
        const reader = new FileReader();
        reader.onload = (e) => {
          const text = String(e.target?.result || "");
          const lines = text.split(/\r?\n/);
          resolve({
            id: crypto.randomUUID(), name: file.name,
            headers: ["line", "text"],
            rows: lines.map((l, i) => [coerceValue(i + 1, "number"), l]),
            types: ["number", "string"],
            uploadedAt: new Date(),
          });
        };
        reader.onerror = reject;
        reader.readAsText(file);
      } else if (ext === "pdf") {
        extractPdfText(file).then(({ headers, rows }) => {
          resolve({
            id: crypto.randomUUID(), name: file.name,
            headers, rows,
            types: ["number", "string"],
            uploadedAt: new Date(),
          });
        }).catch(reject);
      } else {
        reject(new Error("Format non supporté. Utilisez CSV, Excel, JSON, TXT ou PDF."));
      }
    });
  }, []);

  const addDataset = useCallback(async (file: File) => {
    const ds = await parseFile(file);
    setDatasets((prev) => [...prev, ds]);
    return ds;
  }, [parseFile]);

  const removeDataset = useCallback((id: string) => {
    setDatasets((prev) => prev.filter((d) => d.id !== id));
  }, []);

  return { datasets, addDataset, removeDataset, setDatasets };
}

function stripQuotes(value: any) {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  if ((trimmed.startsWith("\"") && trimmed.endsWith("\"")) || (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
    return trimmed.substring(1, trimmed.length - 1);
  }
  return value;
}

function coerceValue(value: any, type: string) {
  if (value === null || value === undefined || value === "" || value === "NULL") {
    return value;
  }

  const normalized = stripQuotes(value);
  switch (type) {
    case "number": {
      const num = Number(normalized);
      return Number.isNaN(num) ? normalized : num;
    }
    case "boolean": {
      if (normalized === true || normalized === false) return normalized;
      const lower = String(normalized).trim().toLowerCase();
      if (lower === "true" || lower === "1") return true;
      if (lower === "false" || lower === "0") return false;
      return normalized;
    }
    default:
      return normalized;
  }
}
