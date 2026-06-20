import { secureFetch } from "@/lib/api";

const API_BASE = '/api';

function parseCsvRow(line: string) {
  const values: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];
    if (inQuotes) {
      if (char === '"') {
        if (line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += char;
      }
    } else if (char === ',') {
      values.push(current);
      current = '';
    } else if (char === '"') {
      inQuotes = true;
    } else {
      current += char;
    }
  }
  values.push(current);
  return values;
}

function parseCsv(text: string) {
  const lines = text.trim().split(/\r?\n/).filter((line) => line.length > 0);
  if (lines.length === 0) {
    return { columns: [], rows: [] };
  }
  const columns = parseCsvRow(lines[0]);
  const rows = lines.slice(1).map((line) => {
    const values = parseCsvRow(line);
    return columns.reduce((acc, key, index) => {
      acc[key] = values[index] ?? '';
      return acc;
    }, {} as Record<string, any>);
  });
  return { columns, rows };
}

async function fetchJsonOrThrow(response: Response) {
  const text = await response.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Invalid JSON response: ${response.status} ${response.statusText} ${text}`);
  }
}

export async function executeNotebookJob(notebook: any, format: 'csv' | 'json' = 'csv') {
  const response = await secureFetch(`${API_BASE}/execute-notebook`, {
    method: 'POST',
    body: JSON.stringify({ notebook, format }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Notebook execution request failed: ${response.status} ${response.statusText} ${body}`);
  }

  const payload = await response.json();
  if (!payload.jobId) {
    throw new Error('Aucun ID de job retourné par l’API d’exécution');
  }
  return payload.jobId;
}

export async function pollNotebookJobStatus(jobId: string, intervalMs = 2000, timeoutMs = 120000) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const response = await secureFetch(`${API_BASE}/execute-notebook/${encodeURIComponent(jobId)}/status`, {
      method: 'GET',
    });
    if (!response.ok) {
      const body = await response.text();
      throw new Error(`Statut du job introuvable: ${response.status} ${response.statusText} ${body}`);
    }
    const status = await response.json();
    if (status.status && status.status !== 'pending' && status.status !== 'running') {
      return status;
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  throw new Error('Timeout lors de l’attente du résultat du job d’exécution');
}

export async function fetchNotebookJobResult(jobId: string) {
  const response = await secureFetch(`${API_BASE}/execute-notebook/${encodeURIComponent(jobId)}/result`, {
    method: 'GET',
  });
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Échec de récupération du résultat: ${response.status} ${response.statusText} ${body}`);
  }

  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const json = await response.json();
    const rows = Array.isArray(json) ? json : [json];
    const columns = rows.length > 0 ? Object.keys(rows[0]) : [];
    return { result: rows, columns, format: 'json' as const };
  }

  const text = await response.text();
  const parsed = parseCsv(text);
  return { result: parsed.rows, columns: parsed.columns, format: 'csv' as const };
}
