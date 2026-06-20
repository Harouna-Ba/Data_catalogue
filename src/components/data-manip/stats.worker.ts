import { Parser } from 'expr-eval';

// Web Worker for computing stats and histograms
self.addEventListener('message', (ev: MessageEvent) => {
  const { id, rows, headers, insightColumn, action, params } = ev.data || {};
  try {
    // Basic stats
    const stats: Record<string, any> = {};
    headers.forEach((h: string) => {
      const vals = rows.map((r: any) => r[h]).filter((v: any) => v !== null && v !== undefined && v !== '');
      const numeric = vals.map((v: any) => Number(v)).filter((n: any) => !isNaN(n));
      stats[h] = {
        count: vals.length,
        unique: Array.from(new Set(vals.map((v: any) => String(v)))).length,
        missing: rows.length - vals.length,
        mean: numeric.length ? numeric.reduce((a: number, b: number) => a + b, 0) / numeric.length : null,
        min: numeric.length ? Math.min(...numeric) : null,
        max: numeric.length ? Math.max(...numeric) : null,
      };
    });

    // Histogram for insight column
    let histogram = null;
    if (insightColumn) {
      const vals = rows.map((r: any) => r[insightColumn]).filter((v: any) => v !== null && v !== undefined && v !== '');
      const numeric = vals.map((v: any) => Number(v)).filter((n: any) => !isNaN(n));
      if (numeric.length) {
        const min = Math.min(...numeric);
        const max = Math.max(...numeric);
        const buckets = 8;
        const step = (max - min) / buckets || 1;
        const counts = new Array(buckets).fill(0);
        numeric.forEach((v: number) => {
          let idx = Math.floor((v - min) / step);
          if (idx < 0) idx = 0;
          if (idx >= buckets) idx = buckets - 1;
          counts[idx]++;
        });
        histogram = { counts, min, max };
      } else {
        const counts = vals.reduce((acc: Record<string, number>, v: any) => { acc[String(v)] = (acc[String(v)] || 0) + 1; return acc; }, {});
        histogram = { counts };
      }
    }

    // Handle actions: groupby, rolling, formulas
    if (action === 'groupby') {
      const { groupBy = [], aggCol, agg = 'count' } = params || {};
      const map = new Map();
      rows.forEach((r: any) => {
        const key = groupBy.map((g: string) => String(r[g] ?? '')).join('||');
        if (!map.has(key)) map.set(key, []);
        map.get(key).push(r);
      });
      const out: any[] = [];
      for (const [k, arr] of map.entries()) {
        const group: any = {};
        const parts = k.split('||');
        groupBy.forEach((g: string, i: number) => { group[g] = parts[i]; });
        if (agg === 'count') group['count'] = arr.length;
        else if (agg === 'sum') group[`sum_${aggCol}`] = arr.reduce((s: number, r: any) => s + (Number(r[aggCol]) || 0), 0);
        else if (agg === 'avg') group[`avg_${aggCol}`] = arr.reduce((s: number, r: any) => s + (Number(r[aggCol]) || 0), 0) / arr.length;
        out.push(group);
      }
      (self as any).postMessage({ id, groupby: out });
      return;
    }

    if (action === 'rolling') {
      const { col, window = 3 } = params || {};
      const vals = rows.map((r: any) => Number(r[col]) || null);
      const out = [];
      for (let i = 0; i < vals.length; i++) {
        const slice = vals.slice(Math.max(0, i - window + 1), i + 1).filter((v: any) => v != null);
        const avg = slice.length ? slice.reduce((a: number, b: number) => a + b, 0) / slice.length : null;
        out.push(avg);
      }
      (self as any).postMessage({ id, rolling: out });
      return;
    }

    if (action === 'formulas') {
      const { formulas } = params || {};
      // formulas: array of { rowIndex, col, expr }
      const parser = new Parser();
      const evalResults: any[] = [];
      for (const f of formulas || []) {
        const ctx = rows[f.rowIndex] || {};
        let expr = String(f.expr || '');
        // normalize SUM(col) and AVG(col) to use string literal argument SUM('col') for the parser
        expr = expr.replace(/SUM\(([^)]+)\)/gi, (_m: string, col: string) => `SUM('${col.trim()}')`);
        expr = expr.replace(/AVG\(([^)]+)\)/gi, (_m: string, col: string) => `AVG('${col.trim()}')`);

        const functions: Record<string, Function> = {
          SUM: (colName: string) => {
            const c = String(colName);
            const vals = rows.map((r: any) => Number(r[c])).filter((n: number) => !isNaN(n));
            return vals.reduce((a: number, b: number) => a + b, 0);
          },
          AVG: (colName: string) => {
            const c = String(colName);
            const vals = rows.map((r: any) => Number(r[c])).filter((n: number) => !isNaN(n));
            return vals.length ? vals.reduce((a: number, b: number) => a + b, 0) / vals.length : 0;
          }
        };

        const variables: Record<string, any> = {};
        Object.keys(ctx).forEach((k) => { variables[k] = ctx[k]; });

        let value = null;
        try {
          const parsed = parser.parse(expr);
          value = parsed.evaluate({ ...functions, ...variables });
        } catch (e) {
          value = null;
        }
        evalResults.push({ rowIndex: f.rowIndex, col: f.col, value });
      }
      (self as any).postMessage({ id, formulas: evalResults });
      return;
    }

    // default: post stats/histogram
    (self as any).postMessage({ id, stats, histogram });
  } catch (err) {
    (self as any).postMessage({ id, error: String(err) });
  }
});

export {};
