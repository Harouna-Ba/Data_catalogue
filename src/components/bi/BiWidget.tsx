import { useMemo, useEffect } from "react";
import { useApp } from "@/context/AppContext";
import type { WidgetConfig } from "@/pages/BiStudio";
import { colorSchemes } from "@/components/bi/WidgetConfigurator";
import { type GlobalFilter, applyGlobalFilters } from "@/components/bi/GlobalFilterBar";
import GeoMapWidget from "@/components/bi/GeoMapWidget";
import {
  BarChart, Bar, LineChart, Line, AreaChart, Area, PieChart, Pie, Cell,
  ScatterChart, Scatter, RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis,
  Treemap, FunnelChart, Funnel, LabelList,
  XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, Legend,
} from "recharts";
import { TrendingUp, TrendingDown, Minus } from "lucide-react";

interface Props {
  config: WidgetConfig;
  globalFilters?: GlobalFilter[];
  dashboardDataSources?: any[];
  onUpdate?: (updates: Partial<WidgetConfig>) => void;
  onApplyGlobalFilter?: (filter: GlobalFilter) => void;
}

export default function BiWidget({ config, globalFilters = [], dashboardDataSources = [], onUpdate, onApplyGlobalFilter }: Props) {
  const { datasets } = useApp();
  
  // Utiliser les sources du dashboard si disponibles, sinon les datasets globaux
  const dataSources = dashboardDataSources && dashboardDataSources.length > 0 ? dashboardDataSources : datasets;
  const ds = dataSources.find((d) => d.id === config.datasetId);

  const colors = useMemo(() => {
    const scheme = colorSchemes.find((s) => s.id === config.colorScheme) || colorSchemes[0];
    return scheme.colors;
  }, [config.colorScheme]);

  // Adapter les sources du dashboard au format des datasets
  const adaptedDs = useMemo(() => {
    if (!ds) return null;

    const stripQuotes = (value: any) => {
      if (typeof value !== "string") return value;
      const trimmed = value.trim();
      if ((trimmed.startsWith("\"") && trimmed.endsWith("\"")) || (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
        return trimmed.slice(1, -1).trim();
      }
      return trimmed;
    };

    const inferTypeFromValue = (value: any) => {
      const cleaned = stripQuotes(value);
      if (cleaned === null || cleaned === undefined || cleaned === "" || cleaned === "NULL") return "string";
      const lower = String(cleaned).toLowerCase();
      if (lower === "true" || lower === "false" || lower === "0" || lower === "1") return "boolean";
      if (!Number.isNaN(Number(cleaned))) return "number";
      return "string";
    };

    const coerceValue = (value: any, type: string) => {
      const cleaned = stripQuotes(value);
      if (cleaned === null || cleaned === undefined || cleaned === "" || cleaned === "NULL") {
        return cleaned;
      }
      if (type === "number") {
        const num = Number(cleaned);
        return Number.isNaN(num) ? cleaned : num;
      }
      if (type === "boolean") {
        const lower = String(cleaned).trim().toLowerCase();
        if (lower === "true" || lower === "1") return true;
        if (lower === "false" || lower === "0") return false;
      }
      return cleaned;
    };

    const normalizeDashboardSource = (source: any) => {
      if (!source) return null;
      const headers = source.headers || (source.columns ? source.columns.map((c: any) => c.name) : []);
      const types = source.types || (source.columns ? source.columns.map((c: any) => c.type || "string") : []);

      const hasComputedTypes = types.length > 0;
      const normalizedRows = source.rows
        ? source.rows.map((row: any[]) =>
            row.map((value: any, i: number) =>
              coerceValue(value, hasComputedTypes ? types[i] || inferTypeFromValue(value) : inferTypeFromValue(value))
            )
          )
        : source.data && source.columns
        ? source.data.map((row: any) =>
            headers.map((h: string, i: number) =>
              coerceValue(row[h], hasComputedTypes ? types[i] || inferTypeFromValue(row[h]) : inferTypeFromValue(row[h]))
            )
          )
        : [];

      const finalTypes = hasComputedTypes
        ? types
        : headers.map((_, i) => inferTypeFromValue(normalizedRows[0]?.[i]));

      return { ...source, headers, rows: normalizedRows, types: finalTypes };
    };

    return normalizeDashboardSource(ds);
  }, [ds]);

  const data = useMemo(() => {
    if (!adaptedDs || !config.xColumn) return [];

    const xIdx = adaptedDs.headers.indexOf(config.xColumn);
    const yIdxs = config.yColumns.map((c) => adaptedDs.headers.indexOf(c)).filter((i) => i >= 0);

    if (xIdx < 0 || yIdxs.length === 0) return [];

    // Apply global filters first
    let rows: any[][] = applyGlobalFilters(adaptedDs.rows, adaptedDs.headers, globalFilters);

    // Apply widget-level filters
    config.filters.forEach((f) => {
      const fIdx = adaptedDs.headers.indexOf(f.column);
      if (fIdx < 0) return;
      rows = rows.filter((r) => {
        const v = String(r[fIdx]);
        const fv = f.value;
        switch (f.operator) {
          case "=": return v === fv;
          case "!=": return v !== fv;
          case ">": return Number(v) > Number(fv);
          case "<": return Number(v) < Number(fv);
          default: return true;
        }
      });
    });

    if (config.aggregation !== "none") {
      // Group by xColumn and aggregate
      const groups = new Map<string, number[][]>();
      rows.forEach((r) => {
        const key = String(r[xIdx]);
        if (!groups.has(key)) groups.set(key, yIdxs.map(() => []));
        const arr = groups.get(key)!;
        yIdxs.forEach((yi, i) => {
          const v = Number(r[yi]);
          if (!isNaN(v)) arr[i].push(v);
        });
      });

      const aggRows = Array.from(groups.entries()).map(([key, vals]) => {
        const row: any = { [config.xColumn]: key };
        config.yColumns.forEach((col, i) => {
          const arr = vals[i];
          if (!arr.length) { row[col] = 0; return; }
          switch (config.aggregation) {
            case "sum": row[col] = arr.reduce((a, b) => a + b, 0); break;
            case "avg": row[col] = arr.reduce((a, b) => a + b, 0) / arr.length; break;
            case "count": row[col] = arr.length; break;
            case "min": row[col] = Math.min(...arr); break;
            case "max": row[col] = Math.max(...arr); break;
          }
        });
        return row;
      });

      if (config.sortBy === "x") {
        return aggRows.sort((a, b) => String(a[config.xColumn]).localeCompare(String(b[config.xColumn])));
      }
      if (config.sortBy === "y") {
        const ky = config.yColumns[0];
        return aggRows.sort((a, b) => (b[ky] || 0) - (a[ky] || 0));
      }
      return aggRows;
    }

    // Non-aggregated rows
    const baseRows = rows.map((r) => {
      const row: any = { [config.xColumn]: r[xIdx] };
      config.yColumns.forEach((col) => {
        const idx = adaptedDs.headers.indexOf(col);
        row[col] = idx >= 0 ? (isNaN(Number(r[idx])) ? r[idx] : Number(r[idx])) : 0;
      });
      return row;
    });

    if (config.sortBy === "x") {
      return baseRows.sort((a, b) => String(a[config.xColumn]).localeCompare(String(b[config.xColumn])));
    }
    if (config.sortBy === "y") {
      const ky = config.yColumns[0];
      return baseRows.sort((a, b) => (b[ky] || 0) - (a[ky] || 0));
    }

    return baseRows;
  }, [adaptedDs, config, globalFilters]);

  // Geo map
  if (config.chartType === "geo") {
    return <GeoMapWidget config={config} globalFilters={globalFilters} dashboardDataSources={dashboardDataSources} />;
  }

  // KPI card
  if (config.chartType === "kpi") {
    return <KpiCard config={config} ds={adaptedDs} colors={colors} globalFilters={globalFilters} dashboardDataSources={dashboardDataSources} />;
  }

  // Table
  if (config.chartType === "table") {
    return <TableView data={data} config={config} />;
  }

  if (!data.length) {
    return (
      <div className="h-full relative flex items-center justify-center text-xs text-muted-foreground">
        <div className="max-w-md p-3 text-center">
          <div className="mb-2">{!config.datasetId ? "Sélectionnez un dataset" : "Configurez les axes"}</div>
          {adaptedDs && (
            <div className="text-[11px] text-muted-foreground/80 text-left bg-card p-2 rounded">
              <div><strong>Colonnes:</strong> {adaptedDs.headers ? adaptedDs.headers.join(", ") : "-"}</div>
              <div><strong>Lignes:</strong> {adaptedDs.rows ? adaptedDs.rows.length : 0}</div>
              <pre className="mt-2 text-[10px] max-h-28 overflow-auto p-1 bg-[hsl(var(--card))/0.85] rounded">{JSON.stringify(adaptedDs.rows?.slice(0,5) || [], null, 2)}</pre>
            </div>
          )}
        </div>
      </div>
    );
  }

  const commonAxisProps = {
    tick: { fontSize: 10, fill: "hsl(220,10%,46%)" },
    axisLine: { stroke: "hsl(220,14%,89%)" },
    tickLine: false,
  };

  const tooltipStyle = {
    contentStyle: {
      background: "hsl(0,0%,100%)",
      border: "1px solid hsl(220,14%,89%)",
      borderRadius: "8px",
      fontSize: "11px",
      boxShadow: "0 4px 20px rgba(0,0,0,0.08)",
    },
  };

  const tooltipFormatter = (value: any) => {
    if (typeof value === 'number') {
      const fmt = config.valueFormat || { decimals: 0, prefix: '', suffix: '' };
      return `${fmt.prefix || ''}${Number(value).toFixed(fmt.decimals)}${fmt.suffix || ''}`;
    }
    return value;
  };

  const handleElementClick = (payload: any) => {
    if (!payload || !config.xColumn) return;
    const val = payload[config.xColumn] ?? payload.name ?? payload[config.yColumns?.[0]];
    if (val === undefined || val === null) return;
    const filter: GlobalFilter = {
      id: crypto.randomUUID(),
      column: config.xColumn,
      operator: "=",
      value: String(val),
      enabled: true,
    };
    onApplyGlobalFilter?.(filter);
  };

  function CustomLegend({ payload = [], config, colors, onToggle }: any) {
    if (!payload || !payload.length) return null;
    return (
      <div style={{ fontSize: 10 }}>
        <div className="flex gap-2 items-center">
          {payload.map((p: any, idx: number) => {
            const key = p.dataKey || p.value;
            const visible = config.series?.[key]?.visible ?? true;
            const colColor = config.series?.[key]?.color || colors[idx % colors.length];
            return (
              <div
                key={key}
                onClick={() => {
                  if (!onToggle) return;
                  const existing = config.series || {};
                  const prev = existing[key] || {};
                  onToggle({ series: { ...existing, [key]: { ...prev, visible: !(prev.visible ?? true) } } });
                }}
                className="flex items-center gap-2 cursor-pointer select-none"
                title={String(key)}
              >
                <div style={{ width: 12, height: 12, background: colColor, borderRadius: 3, opacity: visible ? 1 : 0.25 }} />
                <div style={{ opacity: visible ? 1 : 0.5 }}>{p.value ?? key}</div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  switch (config.chartType) { // chart type switch
    case "bar":
      return (
        <div className="h-full relative">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(220,14%,92%)" />
              <XAxis dataKey={config.xColumn} {...commonAxisProps} />
              <YAxis {...commonAxisProps} />
              <Tooltip {...tooltipStyle} formatter={tooltipFormatter} />
              {config.showLegend !== false && config.yColumns.length > 1 && (
                <Legend wrapperStyle={{ fontSize: 10 }} content={(props) => <CustomLegend {...props} config={config} colors={colors} onToggle={onUpdate} />} />
              )}
              {config.yColumns.map((col, i) => {
                const visible = config.series?.[col]?.visible ?? true;
                if (!visible) return null;
                const colColor = config.series?.[col]?.color || colors[i % colors.length];
                return (
                  <Bar
                    key={col}
                    dataKey={col}
                    fill={colColor}
                    radius={[4, 4, 0, 0]}
                    stackId={config.stack ? "stack" : undefined}
                    onClick={(d: any, idx: number) => handleElementClick(d && d.payload ? d.payload : d)}
                  />
                );
              })}
            </BarChart>
          </ResponsiveContainer>
        </div>
      );

    case "line":
      return (
        <div className="h-full relative">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(220,14%,92%)" />
              <XAxis dataKey={config.xColumn} {...commonAxisProps} />
              <YAxis {...commonAxisProps} />
              <Tooltip {...tooltipStyle} />
              <Tooltip {...tooltipStyle} formatter={tooltipFormatter} />
              {config.showLegend !== false && config.yColumns.length > 1 && (
                <Legend wrapperStyle={{ fontSize: 10 }} content={(props) => <CustomLegend {...props} config={config} colors={colors} onToggle={onUpdate} />} />
              )}
              {config.yColumns.map((col, i) => {
                const visible = config.series?.[col]?.visible ?? true;
                if (!visible) return null;
                const colColor = config.series?.[col]?.color || colors[i % colors.length];
                return (
                  <Line
                    key={col}
                    type="monotone"
                    dataKey={col}
                    stroke={colColor}
                    strokeWidth={2}
                    dot={{ r: 3, fill: colColor }}
                    activeDot={{ r: 5 }}
                  />
                );
              })}
            </LineChart>
          </ResponsiveContainer>
        </div>
      );

    case "area":
      return (
        <div className="h-full relative">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
              <defs>
                {config.yColumns.map((col, i) => (
                  <linearGradient key={col} id={`grad-${config.id}-${i}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={colors[i % colors.length]} stopOpacity={0.3} />
                    <stop offset="95%" stopColor={colors[i % colors.length]} stopOpacity={0} />
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(220,14%,92%)" />
              <XAxis dataKey={config.xColumn} {...commonAxisProps} />
              <YAxis {...commonAxisProps} />
              <Tooltip {...tooltipStyle} />
              <Tooltip {...tooltipStyle} formatter={tooltipFormatter} />
              {config.showLegend !== false && config.yColumns.length > 1 && (
                <Legend wrapperStyle={{ fontSize: 10 }} content={(props) => <CustomLegend {...props} config={config} colors={colors} onToggle={onUpdate} />} />
              )}
              {config.yColumns.map((col, i) => {
                const visible = config.series?.[col]?.visible ?? true;
                if (!visible) return null;
                const colColor = config.series?.[col]?.color || colors[i % colors.length];
                return (
                  <Area
                    key={col}
                    type="monotone"
                    dataKey={col}
                    stroke={colColor}
                    strokeWidth={2}
                    fill={`url(#grad-${config.id}-${i})`}
                    stackId={config.stack ? 'stack' : undefined}
                  />
                );
              })}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      );

      case "treemap":
        {
          const tmData = data.map((d: any) => ({ name: d[config.xColumn], value: Number(d[config.yColumns[0]]) || 0 }));
          return (
            <div className="h-full relative">
              <ResponsiveContainer width="100%" height="100%">
                <Treemap data={tmData} dataKey="value" nameKey="name" stroke="#fff" fill={colors[0]} ratio={4/3} />
              </ResponsiveContainer>
            </div>
          );
        }

    case "pie":
      return (
        <div className="h-full relative">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                dataKey={config.yColumns[0] || "value"}
                nameKey={config.xColumn}
                cx="50%"
                cy="50%"
                outerRadius="75%"
                paddingAngle={2}
                strokeWidth={0}
                label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                labelLine={{ stroke: "hsl(220,10%,70%)", strokeWidth: 1 }}
              >
                  {data.map((entry, i) => (
                    <Cell key={i} fill={colors[i % colors.length]} onClick={() => handleElementClick(entry)} />
                  ))}
              </Pie>
              <Tooltip {...tooltipStyle} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      );

    case "donut":
      return (
        <div className="h-full relative">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={data}
                dataKey={config.yColumns[0] || "value"}
                nameKey={config.xColumn}
                cx="50%"
                cy="50%"
                outerRadius="70%"
                innerRadius="40%"
                paddingAngle={3}
                strokeWidth={0}
                label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                labelLine={{ stroke: "hsl(220,10%,70%)", strokeWidth: 1 }}
              >
                {data.map((entry, i) => (
                  <Cell key={i} fill={colors[i % colors.length]} onClick={() => handleElementClick(entry)} />
                ))}
              </Pie>
              <Tooltip {...tooltipStyle} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      );

      case "funnel":
        {
          const funnelData = data.map((d: any) => ({ name: d[config.xColumn], value: Number(d[config.yColumns[0]]) || 0 }));
          return (
            <div className="h-full relative">
              <ResponsiveContainer width="100%" height="100%">
                <FunnelChart>
                  <Tooltip {...tooltipStyle} />
                  <Funnel dataKey="value" data={funnelData} isAnimationActive>
                    <LabelList dataKey="value" position="right" />
                  </Funnel>
                </FunnelChart>
              </ResponsiveContainer>
            </div>
          );
        }

      case "heatmap":
        {
          // Simple heatmap: requires at least one y column (value). Optional second y column treated as row category.
          const valKey = config.yColumns[0];
          const rowKey = config.yColumns[1] || "__row";
          const xKey = config.xColumn;
          const xCats = Array.from(new Set(data.map((d: any) => String(d[xKey] ?? ""))));
          const yCats = rowKey === "__row" ? [""] : Array.from(new Set(data.map((d: any) => String(d[rowKey] ?? ""))));
          const cells: { x: string; y: string; v: number }[] = [];
          data.forEach((d: any) => {
            const x = String(d[xKey] ?? "");
            const y = rowKey === "__row" ? "" : String(d[rowKey] ?? "");
            const v = Number(d[valKey]) || 0;
            cells.push({ x, y, v });
          });
          const vals = cells.map((c) => c.v);
          const min = Math.min(...vals, 0);
          const max = Math.max(...vals, 1);
          const colorFor = (v: number) => {
            const t = (v - min) / (max - min || 1);
            const c1 = [255, 255, 255];
            const c2 = hexToRgb(colors[0] || "#2b6cb0");
            const mix = c1.map((ch, i) => Math.round(ch + (c2[i] - ch) * t));
            return `rgb(${mix[0]}, ${mix[1]}, ${mix[2]})`;
          };
          function hexToRgb(hex: string) {
            const h = hex.replace('#', '');
            const bigint = parseInt(h.length === 3 ? h.split('').map((c)=>c+c).join('') : h, 16);
            return [(bigint >> 16) & 255, (bigint >> 8) & 255, bigint & 255];
          }
          return (
            <div className="h-full overflow-auto p-2">
              <div style={{ display: 'grid', gridTemplateColumns: `120px repeat(${xCats.length}, 1fr)`, gap: 6 }}>
                <div />
                {xCats.map((x) => (
                  <div key={x} className="text-xs text-center text-muted-foreground">{x}</div>
                ))}
                {yCats.map((y) => (
                  <>
                    <div key={`row-${y}`} className="text-xs font-semibold">{y}</div>
                    {xCats.map((x) => {
                      const cell = cells.find((c) => c.x === x && c.y === y);
                      const v = cell ? cell.v : 0;
                      return (
                        <div key={`${x}-${y}`} className="text-xs p-2 rounded border" style={{ background: colorFor(v), textAlign: 'center' }}>{v}</div>
                      );
                    })}
                  </>
                ))}
              </div>
            </div>
          );
        }

    case "radar":
      return (
        <div className="h-full relative">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={data} margin={{ top: 10, right: 10, left: 10, bottom: 10 }}>
              <PolarGrid />
              <PolarAngleAxis dataKey={config.xColumn} tick={{ fontSize: 10, fill: "hsl(220,10%,46%)" }} />
              <PolarRadiusAxis angle={30} tick={{ fontSize: 10, fill: "hsl(220,10%,46%)" }} />
              {config.yColumns.map((col, i) => {
                const visible = config.series?.[col]?.visible ?? true;
                if (!visible) return null;
                const colColor = config.series?.[col]?.color || colors[i % colors.length];
                return (
                  <Radar
                    key={col}
                    name={col}
                    dataKey={col}
                    stroke={colColor}
                    fill={colColor}
                    fillOpacity={0.4}
                  />
                );
              })}
              <Tooltip {...tooltipStyle} formatter={tooltipFormatter} />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      );

    case "scatter":
      return (
        <div className="h-full relative">
          <ResponsiveContainer width="100%" height="100%">
            <ScatterChart margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(220,14%,92%)" />
              <XAxis dataKey={config.xColumn} {...commonAxisProps} name={config.xColumn} />
              <YAxis dataKey={config.yColumns[0]} {...commonAxisProps} name={config.yColumns[0]} />
              <Tooltip {...tooltipStyle} />
              <Scatter data={data} fill={colors[0]}>
                {data.map((entry, i) => (
                  <Cell key={i} fill={colors[i % colors.length]} onClick={() => handleElementClick(entry)} />
                ))}
              </Scatter>
            </ScatterChart>
          </ResponsiveContainer>
        </div>
      );

    default:
      return null;
  }
}

function KpiCard({ config, ds, colors, globalFilters = [] }: { config: WidgetConfig; ds: any; colors: string[]; globalFilters?: GlobalFilter[] }) {
  if (!ds || !config.yColumns[0]) {
    return (
      <div className="flex items-center justify-center h-full text-muted-foreground text-xs">
        Configurez la mesure
      </div>
    );
  }

  const colIdx = ds.headers.indexOf(config.yColumns[0]);
  if (colIdx < 0) return null;

  const filteredRows = applyGlobalFilters(ds.rows, ds.headers, globalFilters);
  const values = filteredRows.map((r: any[]) => Number(r[colIdx])).filter((v: number) => !isNaN(v));
  let value = 0;
  switch (config.aggregation) {
    case "sum": value = values.reduce((a: number, b: number) => a + b, 0); break;
    case "avg": value = values.reduce((a: number, b: number) => a + b, 0) / values.length; break;
    case "count": value = values.length; break;
    case "min": value = Math.min(...values); break;
    case "max": value = Math.max(...values); break;
    default: value = values.reduce((a: number, b: number) => a + b, 0); break;
  }

  const formatted = config.aggregation === "avg"
    ? value.toFixed(2)
    : (() => {
      const fmt = config.valueFormat || { decimals: 0, prefix: '', suffix: '' };
      if (typeof value === 'number') return `${fmt.prefix || ''}${Number(value).toFixed(fmt.decimals)}${fmt.suffix || ''}`;
      return String(value);
    })();

  return (
    <div className="flex flex-col items-center justify-center h-full gap-2">
      <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider">
        {config.yColumns[0]}
      </span>
      <span className="text-3xl font-bold text-foreground" style={{ color: colors[0] }}>
        {formatted}
      </span>
      <span className="text-[10px] text-muted-foreground">
        {config.aggregation === "none" ? "Total" : config.aggregation.toUpperCase()}
      </span>
    </div>
  );
}

function TableView({ data, config }: { data: any[]; config: WidgetConfig }) {
  if (!data.length) {
    return (
      <div className="flex items-center justify-center h-full text-muted-foreground text-xs">
        Configurez les colonnes
      </div>
    );
  }

  const cols = [config.xColumn, ...config.yColumns];

  return (
    <div className="h-full overflow-auto">
      <table className="data-grid w-full">
        <thead>
          <tr>
            {cols.map((c) => (
              <th key={c}>{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.slice(0, 100).map((row, i) => (
            <tr key={i}>
              {cols.map((c) => (
                <td key={c}>{
                  row[c] != null ? (
                    typeof row[c] === 'number' ? (
                      (() => {
                        const fmt = config.valueFormat || { decimals: 0, prefix: '', suffix: '' };
                        return `${fmt.prefix || ''}${Number(row[c]).toFixed(fmt.decimals)}${fmt.suffix || ''}`;
                      })()
                    ) : String(row[c])
                  ) : ""
                }</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
