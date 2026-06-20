import { useState, useRef, useEffect, useMemo } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import {
  Bot, User, Send, Sparkles, Loader2, TrendingUp, BarChart3, PieChart as PieIcon,
  Activity, Zap, ThumbsUp, ThumbsDown, FileDown, Filter, X,
} from "lucide-react";
import { useApp } from "@/context/AppContext";
import type { DataSet } from "@/hooks/useDataStore";
import { secureFetch } from "@/lib/api";
import { toast } from "sonner";
import ReactMarkdown from "react-markdown";
import {
  LineChart, Line, BarChart, Bar, PieChart, Pie, Cell, ScatterChart, Scatter,
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend,
} from "recharts";
import jsPDF from "jspdf";

type Feedback = "up" | "down" | null;
type Msg = { role: "user" | "assistant"; content: string; feedback?: Feedback };

// ─── Rich dataset profiling sent to the LLM ────────────────────────────────
function buildDatasetContext(ds: DataSet | null): string {
  if (!ds) return "";
  const sample = ds.rows.slice(0, 8);
  const cols = ds.headers.map((h, i) => {
    const raw = ds.rows.slice(0, 1000).map(r => r[i]).filter(v => v != null && v !== "");
    const nums = raw.map(Number).filter(n => !isNaN(n));
    const isNumeric = nums.length > raw.length * 0.7 && raw.length > 0;
    const distinct = new Set(raw.map(String)).size;
    const nullPct = ((1 - raw.length / Math.max(1, ds.rows.slice(0, 1000).length)) * 100).toFixed(1);
    if (isNumeric && nums.length) {
      const min = Math.min(...nums), max = Math.max(...nums);
      const avg = nums.reduce((s, n) => s + n, 0) / nums.length;
      return `- **${h}** : numérique · min=${min} · max=${max} · moyenne=${avg.toFixed(2)} · ${distinct} valeurs distinctes · ${nullPct}% vides`;
    }
    const top = [...raw.reduce((m: Map<string, number>, v) => m.set(String(v), (m.get(String(v)) ?? 0) + 1), new Map())]
      .sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, c]) => `${k}(${c})`).join(", ");
    return `- **${h}** : catégoriel · ${distinct} valeurs distinctes · ${nullPct}% vides · top: ${top}`;
  }).join("\n");
  return `Dataset : **${ds.name}**
Lignes : ${ds.rows.length} · Colonnes : ${ds.headers.length}

### Profil des colonnes
${cols}

### Échantillon (8 premières lignes, format tabulaire)
En-têtes : ${ds.headers.join(" | ")}
${sample.map(r => r.map(v => v ?? "").join(" | ")).join("\n")}`;
}

function stripCodeBlocks(content: string): string {
  return content.replace(/```[\s\S]*?```/g, "").replace(/\n{3,}/g, "\n\n").trim();
}

type VizSpec = {
  type: "bar" | "line" | "area" | "pie" | "donut" | "scatter" | "kpi" | "heatmap";
  x?: string; y?: string; z?: string; title?: string; agg?: "sum" | "avg" | "count" | "min" | "max";
};
function extractVizSpecs(content: string): VizSpec[] {
  const out: VizSpec[] = [];
  const rx = /```viz\s*([\s\S]*?)```/g;
  let m;
  while ((m = rx.exec(content)) !== null) {
    try { out.push(JSON.parse(m[1])); } catch { /* ignore */ }
  }
  return out;
}

function aggregate(ds: DataSet, x: string, y: string | undefined, agg: VizSpec["agg"] = "sum") {
  const xi = ds.headers.indexOf(x);
  const yi = y ? ds.headers.indexOf(y) : -1;
  if (xi < 0) return [];
  const map = new Map<string, { count: number; sum: number; min: number; max: number; vals: number[] }>();
  for (const r of ds.rows.slice(0, 8000)) {
    const k = String(r[xi] ?? "—");
    const rawValue = yi >= 0 ? String(r[yi] ?? "").trim().replace(/\s+/g, "").replace(",", ".") : "1";
    const v = yi >= 0 ? Number(rawValue) : 1;
    const cur = map.get(k) ?? { count: 0, sum: 0, min: Infinity, max: -Infinity, vals: [] };
    cur.count++;
    if (!isNaN(v)) {
      cur.sum += v;
      cur.min = Math.min(cur.min, v);
      cur.max = Math.max(cur.max, v);
      cur.vals.push(v);
    }
    map.set(k, cur);
  }
  return [...map.entries()].slice(0, 40).map(([k, v]) => {
    let val: number;
    switch (agg) {
      case "avg":
        val = v.vals.length ? v.sum / v.vals.length : 0;
        break;
      case "count":
        val = v.count;
        break;
      case "min":
        val = v.min === Infinity ? 0 : v.min;
        break;
      case "max":
        val = v.max === -Infinity ? 0 : v.max;
        break;
      case "sum":
      default:
        val = v.sum;
        break;
    }
    return { [x]: k, [y || "valeur"]: Number(val.toFixed(2)) };
  });
}

const palette = [
  "hsl(217 91% 60%)",
  "hsl(142 71% 45%)",
  "hsl(38 92% 50%)",
  "hsl(280 65% 60%)",
  "hsl(0 84% 60%)",
  "hsl(199 89% 48%)",
];

// ─── Interactive chart renderer ───────────────────────────────────────────
function VizRenderer({
  spec, dataset, index, onFilter,
}: {
  spec: VizSpec; dataset: DataSet | null; index: number;
  onFilter?: (column: string, value: string) => void;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  const data = useMemo(() => {
    if (!dataset || !spec.x) return [];
    return aggregate(dataset, spec.x, spec.y, spec.agg ?? "sum");
  }, [spec, dataset]);

  const handleClick = (entry: any) => {
    if (!spec.x) return;
    const val = String(entry?.[spec.x] ?? entry?.activeLabel ?? "");
    if (!val) return;
    setSelected(prev => (prev === val ? null : val));
    onFilter?.(spec.x, val);
  };

  if (spec.type === "kpi") {
    const total = data.reduce((s, d) => s + Number(d[spec.y || "valeur"] ?? 0), 0);
    const display = Math.abs(total) >= 1000
      ? total.toLocaleString("fr-FR", { maximumFractionDigits: 0 })
      : total.toFixed(2);
    return (
      <Card
        className="p-4 my-2 bg-gradient-to-br from-primary/5 to-transparent border-primary/20 animate-in fade-in slide-in-from-bottom-2 hover:border-primary/40 transition-all"
        style={{ animationDelay: `${index * 80}ms`, animationDuration: "500ms" }}
      >
        <div className="flex items-center gap-2 mb-1 text-xs text-muted-foreground">
          <Zap className="w-3.5 h-3.5 text-primary" />{spec.title || "Indicateur"}
        </div>
        <div className="text-3xl font-bold tracking-tight tabular-nums">{display}</div>
        {spec.y && <div className="text-[11px] text-muted-foreground mt-1">{spec.agg ?? "somme"} de {spec.y}</div>}
      </Card>
    );
  }

  if (!data.length) return null;
  const yKey = spec.y || "valeur";

  const colorFor = (key: string, i: number) => {
    if (selected && selected !== key) return "hsl(var(--muted-foreground) / 0.25)";
    if (hovered && hovered === key) return palette[i % palette.length];
    return palette[i % palette.length];
  };

  const wrap = (children: React.ReactNode) => (
    <Card
      className="p-3 my-2 animate-in fade-in slide-in-from-bottom-2 group"
      style={{ animationDelay: `${index * 80}ms`, animationDuration: "500ms" }}
    >
      <div className="flex items-center justify-between mb-2">
        {spec.title && (
          <div className="text-xs font-medium flex items-center gap-1.5">
            <BarChart3 className="w-3.5 h-3.5 text-primary" />{spec.title}
          </div>
        )}
        {selected && (
          <Button
            variant="ghost" size="sm"
            className="h-6 text-[10px] gap-1"
            onClick={() => { setSelected(null); onFilter?.(spec.x!, ""); }}
          >
            <X className="w-3 h-3" />
            {selected}
          </Button>
        )}
      </div>
      <ResponsiveContainer width="100%" height={240}>{children as any}</ResponsiveContainer>
      <div className="text-[10px] text-muted-foreground mt-1 opacity-0 group-hover:opacity-100 transition-opacity">
        Cliquez sur un élément pour filtrer
      </div>
    </Card>
  );

  const tooltipStyle = {
    background: "hsl(var(--card))",
    border: "1px solid hsl(var(--border))",
    borderRadius: 8,
    fontSize: 12,
  };

  switch (spec.type) {
    case "line":
      return wrap(
        <LineChart data={data} onClick={handleClick}>
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
          <XAxis dataKey={spec.x} fontSize={10} stroke="hsl(var(--muted-foreground))" />
          <YAxis fontSize={10} stroke="hsl(var(--muted-foreground))" />
          <Tooltip contentStyle={tooltipStyle} />
          <Line type="monotone" dataKey={yKey} stroke={palette[0]} strokeWidth={2}
            dot={{ r: 3, cursor: "pointer" }} activeDot={{ r: 6 }} animationDuration={800} />
        </LineChart>
      );
    case "area":
      return wrap(
        <AreaChart data={data} onClick={handleClick}>
          <defs>
            <linearGradient id={`grad-${index}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={palette[0]} stopOpacity={0.4} />
              <stop offset="100%" stopColor={palette[0]} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
          <XAxis dataKey={spec.x} fontSize={10} stroke="hsl(var(--muted-foreground))" />
          <YAxis fontSize={10} stroke="hsl(var(--muted-foreground))" />
          <Tooltip contentStyle={tooltipStyle} />
          <Area type="monotone" dataKey={yKey} stroke={palette[0]} fill={`url(#grad-${index})`}
            strokeWidth={2} animationDuration={800} />
        </AreaChart>
      );
    case "pie":
    case "donut":
      return wrap(
        <PieChart>
          <Pie
            data={data} dataKey={yKey} nameKey={spec.x}
            outerRadius={90} innerRadius={spec.type === "donut" ? 50 : 0}
            paddingAngle={2} animationDuration={800}
            onClick={(_, i) => handleClick(data[i])}
            onMouseEnter={(_, i) => setHovered(String(data[i][spec.x!]))}
            onMouseLeave={() => setHovered(null)}
            cursor="pointer"
          >
            {data.map((d, i) => (
              <Cell
                key={i}
                fill={colorFor(String(d[spec.x!]), i)}
                stroke={selected === String(d[spec.x!]) ? "hsl(var(--foreground))" : undefined}
                strokeWidth={selected === String(d[spec.x!]) ? 2 : 0}
              />
            ))}
          </Pie>
          <Tooltip contentStyle={tooltipStyle} />
          <Legend wrapperStyle={{ fontSize: 11 }} />
        </PieChart>
      );
    case "scatter":
      return wrap(
        <ScatterChart onClick={handleClick}>
          <CartesianGrid stroke="hsl(var(--border))" />
          <XAxis dataKey={spec.x} fontSize={10} stroke="hsl(var(--muted-foreground))" />
          <YAxis dataKey={yKey} fontSize={10} stroke="hsl(var(--muted-foreground))" />
          <Tooltip contentStyle={tooltipStyle} />
          <Scatter data={data} fill={palette[0]} animationDuration={800} cursor="pointer" />
        </ScatterChart>
      );
    case "heatmap": {
      const max = Math.max(...data.map(d => Number(d[yKey])));
      return (
        <Card className="p-3 my-2 animate-in fade-in slide-in-from-bottom-2"
          style={{ animationDelay: `${index * 80}ms`, animationDuration: "500ms" }}>
          {spec.title && (
            <div className="text-xs font-medium mb-2 flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-primary" />{spec.title}
            </div>
          )}
          <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${Math.min(data.length, 12)}, minmax(0,1fr))` }}>
            {data.slice(0, 36).map((d, i) => {
              const ratio = max ? Number(d[yKey]) / max : 0;
              const key = String(d[spec.x!]);
              const isSel = selected === key;
              return (
                <button
                  key={i}
                  onClick={() => handleClick(d)}
                  onMouseEnter={() => setHovered(key)}
                  onMouseLeave={() => setHovered(null)}
                  className={`aspect-square rounded text-[9px] flex items-end justify-center text-foreground/80 p-1 transition-all hover:scale-110 hover:z-10 cursor-pointer ${isSel ? "ring-2 ring-primary" : ""}`}
                  style={{ background: `hsl(var(--primary) / ${0.1 + ratio * 0.8})` }}
                  title={`${key}: ${d[yKey]}`}
                >
                  {key.slice(0, 4)}
                </button>
              );
            })}
          </div>
        </Card>
      );
    }
    default:
      return wrap(
        <BarChart data={data} onClick={handleClick}>
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
          <XAxis dataKey={spec.x} fontSize={10} stroke="hsl(var(--muted-foreground))" />
          <YAxis fontSize={10} stroke="hsl(var(--muted-foreground))" />
          <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "hsl(var(--accent) / 0.3)" }} />
          <Bar
            dataKey={yKey} radius={[4, 4, 0, 0]} animationDuration={800} cursor="pointer"
            onMouseEnter={(d: any) => setHovered(String(d?.[spec.x!]))}
            onMouseLeave={() => setHovered(null)}
          >
            {data.map((d, i) => (
              <Cell key={i} fill={colorFor(String(d[spec.x!]), 0)} />
            ))}
          </Bar>
        </BarChart>
      );
  }
}

// ─── PDF report generation ────────────────────────────────────────────────
function generatePdfReport(messages: Msg[], dataset: DataSet | null) {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 48;
  let y = margin;

  const addPageIfNeeded = (h: number) => {
    if (y + h > pageH - margin) { doc.addPage(); y = margin; }
  };

  // Header
  doc.setFillColor(37, 99, 235);
  doc.rect(0, 0, pageW, 80, "F");
  doc.setTextColor(255);
  doc.setFontSize(22); doc.setFont("helvetica", "bold");
  doc.text("Rapport Atlas", margin, 42);
  doc.setFontSize(10); doc.setFont("helvetica", "normal");
  doc.text(`Généré le ${new Date().toLocaleString("fr-FR")}`, margin, 62);
  y = 110;

  doc.setTextColor(20);
  if (dataset) {
    doc.setFontSize(11); doc.setFont("helvetica", "bold");
    doc.text(`Dataset : ${dataset.name}`, margin, y); y += 16;
    doc.setFont("helvetica", "normal"); doc.setFontSize(9); doc.setTextColor(80);
    doc.text(`${dataset.rows.length.toLocaleString("fr-FR")} lignes · ${dataset.headers.length} colonnes`, margin, y);
    y += 22; doc.setTextColor(20);
  }

  // Conversation
  let qIdx = 0;
  for (let i = 0; i < messages.length; i++) {
    const m = messages[i];
    if (m.role === "user") {
      qIdx++;
      addPageIfNeeded(60);
      doc.setFillColor(243, 244, 246);
      const lines = doc.splitTextToSize(m.content, pageW - margin * 2 - 16);
      const h = lines.length * 12 + 24;
      doc.roundedRect(margin, y, pageW - margin * 2, h, 6, 6, "F");
      doc.setFont("helvetica", "bold"); doc.setFontSize(10); doc.setTextColor(37, 99, 235);
      doc.text(`Question ${qIdx}`, margin + 12, y + 16);
      doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(20);
      doc.text(lines, margin + 12, y + 32);
      y += h + 10;
    } else {
      const text = stripCodeBlocks(m.content)
        .replace(/^#+\s*/gm, "")
        .replace(/\*\*(.*?)\*\*/g, "$1")
        .replace(/[*_`]/g, "");
      const vizs = extractVizSpecs(m.content);

      doc.setFont("helvetica", "bold"); doc.setFontSize(11); doc.setTextColor(20);
      addPageIfNeeded(20);
      doc.text("Analyse Atlas", margin, y); y += 14;
      doc.setFont("helvetica", "normal"); doc.setFontSize(10); doc.setTextColor(40);

      const lines = doc.splitTextToSize(text, pageW - margin * 2);
      for (const ln of lines) {
        addPageIfNeeded(14);
        doc.text(ln, margin, y); y += 12;
      }
      y += 6;

      if (vizs.length) {
        addPageIfNeeded(20);
        doc.setFont("helvetica", "bold"); doc.setFontSize(9); doc.setTextColor(80);
        doc.text(`Visualisations recommandées (${vizs.length})`, margin, y); y += 14;
        doc.setFont("helvetica", "normal"); doc.setTextColor(40);
        for (const v of vizs) {
          addPageIfNeeded(16);
          const label = `• ${v.title || v.type} — ${v.type}${v.x ? ` sur ${v.x}` : ""}${v.y ? ` × ${v.y}` : ""}${v.agg ? ` (${v.agg})` : ""}`;
          const wrapped = doc.splitTextToSize(label, pageW - margin * 2 - 12);
          doc.text(wrapped, margin + 6, y);
          y += wrapped.length * 12;
        }
        y += 6;
      }

      if (m.feedback) {
        doc.setFontSize(8); doc.setTextColor(120);
        doc.text(`Feedback utilisateur : ${m.feedback === "up" ? "👍 utile" : "👎 à améliorer"}`, margin, y);
        y += 14; doc.setTextColor(40);
      }
      y += 8;
    }
  }

  // Footer on every page
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setFontSize(8); doc.setTextColor(150);
    doc.text(`Atlas Analytics · Page ${p}/${pageCount}`, pageW / 2, pageH - 20, { align: "center" });
  }

  doc.save(`rapport-atlas-${Date.now()}.pdf`);
}

// ─── Main component ───────────────────────────────────────────────────────
export default function AnalyticsChatbot() {
  const { datasets, activeDatasetId, setActiveDataset, activeProjectId, projects, projectFolderIds, datasetFolders } = useApp();
  const [datasetId, setDatasetId] = useState<string>("");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [streamingText, setStreamingText] = useState("");
  const [activeFilter, setActiveFilter] = useState<{ column: string; value: string } | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const dataset = datasets.find(d => d.id === datasetId) ?? null;

  // Filtered dataset (for cross-filtering from charts)
  const effectiveDataset = useMemo<DataSet | null>(() => {
    if (!dataset || !activeFilter || !activeFilter.value) return dataset;
    const ci = dataset.headers.indexOf(activeFilter.column);
    if (ci < 0) return dataset;
    return {
      ...dataset,
      rows: dataset.rows.filter(r => String(r[ci] ?? "") === activeFilter.value),
    };
  }, [dataset, activeFilter]);

  // Auto-bind to the active dataset (set in Catalog on click). Fallback to first dataset.
  useEffect(() => {
    if (activeDatasetId && activeDatasetId !== datasetId) { setDatasetId(activeDatasetId); return; }
    if (!datasetId && datasets.length) setDatasetId(datasets[0].id);
  }, [activeDatasetId, datasets, datasetId]);

  // Sibling datasets in the active project (for cross-table context)
  const projectDatasets = useMemo(() => {
    if (!activeProjectId) return [];
    return datasets.filter(d => {
      const fid = datasetFolders[d.id];
      return fid && projectFolderIds.has(fid);
    });
  }, [datasets, datasetFolders, activeProjectId, projectFolderIds]);

  const activeProjectName = useMemo(
    () => projects.find(p => p.id === activeProjectId)?.name || null,
    [projects, activeProjectId]
  );

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, loading, streamingText]);

  const suggestions = useMemo(() => {
    if (!dataset) return [];
    const cols = dataset.headers;
    const numericCols = cols.filter((_, i) => {
      const sample = dataset.rows.slice(0, 100).map(r => r[i]).filter(v => v != null && v !== "");
      return sample.length > 0 && sample.every(v => !isNaN(Number(v)));
    });
    const catCols = cols.filter(c => !numericCols.includes(c));
    const out: string[] = [];
    out.push(`Synthèse exécutive : tendances, points forts et risques majeurs`);
    if (numericCols[0]) out.push(`Analyse approfondie de ${numericCols[0]} avec détection d'anomalies`);
    if (catCols[0] && numericCols[0]) out.push(`Top performeurs sur ${numericCols[0]} par ${catCols[0]}`);
    out.push(`Propose 5 KPI métiers stratégiques à suivre`);
    if (catCols[0] && catCols[1]) out.push(`Croisement ${catCols[0]} × ${catCols[1]} : segments à fort potentiel`);
    return out.slice(0, 5);
  }, [dataset]);

  const send = async (text?: string) => {
    const content = (text ?? input).trim();
    if (!content || loading) return;
    if (!effectiveDataset) {
      toast.error("Sélectionnez d'abord un dataset");
      return;
    }
    const next = [...messages, { role: "user" as const, content }];
    setMessages(next);
    setInput("");
    setLoading(true);
    setStreamingText("");

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const ctxBase = buildDatasetContext(effectiveDataset);
      const ctx = activeFilter?.value
        ? `${ctxBase}\n\n### Filtre actif (cross-filtering depuis un graphique)\n${activeFilter.column} = "${activeFilter.value}" (${effectiveDataset.rows.length} lignes restantes)`
        : ctxBase;

      // Build project context: active project + sibling datasets summary
      const projectCtx = (() => {
        if (!activeProjectName) return "";
        const siblings = projectDatasets
          .filter(d => d.id !== effectiveDataset.id)
          .slice(0, 10)
          .map(d => `- **${d.name}** (${d.rows.length} lignes, colonnes: ${d.headers.slice(0, 8).join(", ")}${d.headers.length > 8 ? "…" : ""})`)
          .join("\n");
        return `Projet actif : **${activeProjectName}**\n${siblings ? `\n### Autres datasets disponibles dans ce projet\n${siblings}` : ""}`;
      })();

      const devModeHeader = localStorage.getItem('app_developer_mode') === 'true' ? { 'x-dev-mode': '1' } : {};
      const resp = await secureFetch('/api/analytics-chat', {
        method: 'POST',
        headers: {
          ...devModeHeader,
        },
        body: JSON.stringify({ messages: next, datasetContext: ctx, projectContext: projectCtx }),
        signal: controller.signal,
      });

      if (!resp.ok) {
        const errText = await resp.text();
        let msg = errText;
        try { msg = JSON.parse(errText).error ?? errText; } catch { /* */ }
        throw new Error(msg || `Erreur ${resp.status}`);
      }

      const reader = resp.body?.getReader();
      const decoder = new TextDecoder();
      let assistantText = "";
      let buffer = "";

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const raw of lines) {
            const line = raw.trim();
            if (!line.startsWith("data:")) continue;
            const payload = line.slice(5).trim();
            if (payload === "[DONE]") continue;
            try {
              const j = JSON.parse(payload);
              const delta = j.choices?.[0]?.delta?.content;
              if (delta) {
                assistantText += delta;
                setStreamingText(assistantText);
              }
            } catch { /* ignore */ }
          }
        }
      }

      if (!assistantText) assistantText = "_(Réponse vide — réessayez avec une question plus précise.)_";
      setMessages(prev => [...prev, { role: "assistant", content: assistantText, feedback: null }]);
      setStreamingText("");
    } catch (e: any) {
      if (e?.name === "AbortError") {
        if (streamingText) {
          setMessages(prev => [...prev, { role: "assistant", content: streamingText + "\n\n_(Génération interrompue.)_", feedback: null }]);
        }
      } else {
        const msg = e?.message ?? "Erreur de l'assistant";
        toast.error(msg);
        setMessages(prev => [...prev, { role: "assistant", content: `⚠️ ${msg}`, feedback: null }]);
      }
      setStreamingText("");
    } finally {
      setLoading(false);
      abortRef.current = null;
    }
  };

  const stop = () => abortRef.current?.abort();

  const setFeedback = (idx: number, fb: Feedback) => {
    setMessages(prev => prev.map((m, i) => (i === idx ? { ...m, feedback: m.feedback === fb ? null : fb } : m)));
    if (fb === "up") toast.success("Merci ! Ce retour aide Atlas à s'améliorer.");
    else if (fb === "down") toast("Merci pour le retour. Précisez ce qui manquait pour améliorer.");
  };

  const hasInsights = messages.some(m => m.role === "assistant");

  return (
    <div className="grid grid-cols-12 gap-3 h-[calc(100vh-260px)]">
      {/* Left: dataset + suggestions */}
      <Card className="col-span-12 md:col-span-3 p-3 space-y-4 overflow-y-auto">
        <div>
          <div className="text-[11px] uppercase tracking-wide text-muted-foreground mb-1.5">Dataset analysé</div>
          <Select value={datasetId} onValueChange={(v) => { setDatasetId(v); setActiveDataset(v); setActiveFilter(null); }}>
            <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Sélectionner..." /></SelectTrigger>
            <SelectContent>
              {datasets.map(d => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}
            </SelectContent>
          </Select>
          {dataset && (
            <div className="mt-2 text-[11px] text-muted-foreground space-y-0.5">
              <div>{dataset.rows.length.toLocaleString("fr-FR")} lignes · {dataset.headers.length} colonnes</div>
              {activeFilter?.value && (
                <div className="flex items-center gap-1 text-primary mt-1.5 p-1.5 bg-primary/5 rounded border border-primary/20">
                  <Filter className="w-3 h-3" />
                  <span className="truncate flex-1">{activeFilter.column} = {activeFilter.value}</span>
                  <button onClick={() => setActiveFilter(null)} className="hover:text-foreground">
                    <X className="w-3 h-3" />
                  </button>
                </div>
              )}
              {activeFilter?.value && (
                <div className="text-[10px] text-muted-foreground">
                  → {effectiveDataset?.rows.length.toLocaleString("fr-FR")} lignes filtrées
                </div>
              )}
            </div>
          )}
        </div>

        {dataset && (
          <div>
            <div className="text-[11px] uppercase tracking-wide text-muted-foreground mb-1.5 flex items-center gap-1">
              <Sparkles className="w-3 h-3" /> Pistes d'analyse
            </div>
            <div className="space-y-1">
              {suggestions.map((s, i) => (
                <button
                  key={i}
                  onClick={() => send(s)}
                  disabled={loading}
                  className="w-full text-left text-[11px] px-2 py-2 rounded border border-border hover:bg-accent/50 hover:border-primary/40 transition-colors disabled:opacity-50"
                >{s}</button>
              ))}
            </div>
          </div>
        )}

        {hasInsights && (
          <Button
            onClick={() => generatePdfReport(messages, dataset)}
            variant="outline"
            size="sm"
            className="w-full gap-1.5 text-xs"
          >
            <FileDown className="w-3.5 h-3.5" />
            Exporter le rapport PDF
          </Button>
        )}

        <div className="text-[10px] text-muted-foreground border-t pt-2">
          Atlas combine plusieurs stratégies de raisonnement pour produire des analyses fiables et actionnables.
        </div>
      </Card>

      {/* Right: chat */}
      <Card className="col-span-12 md:col-span-9 flex flex-col overflow-hidden">
        <div className="px-3 py-2 border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-full bg-gradient-to-br from-primary to-primary/60 flex items-center justify-center">
              <Bot className="w-4 h-4 text-primary-foreground" />
            </div>
            <div>
              <div className="text-sm font-medium leading-tight">Atlas</div>
              <div className="text-[10px] text-muted-foreground">Analyste de données IA</div>
            </div>
          </div>
          <div className="flex items-center gap-1">
            {hasInsights && (
              <Button size="sm" variant="ghost" className="h-7 text-xs gap-1"
                onClick={() => generatePdfReport(messages, dataset)}>
                <FileDown className="w-3.5 h-3.5" /> PDF
              </Button>
            )}
            {messages.length > 0 && (
              <Button size="sm" variant="ghost" className="h-7 text-xs"
                onClick={() => { setMessages([]); setActiveFilter(null); }}>
                Nouvelle conversation
              </Button>
            )}
          </div>
        </div>

        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-4">
          {messages.length === 0 && !streamingText && (
            <div className="text-center text-sm text-muted-foreground py-12">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-primary/20 to-primary/5 mx-auto mb-3 flex items-center justify-center">
                <Sparkles className="w-7 h-7 text-primary" />
              </div>
              <p className="font-medium text-foreground">Bonjour, je suis Atlas</p>
              <p className="text-xs mt-1">Posez-moi une question sur <span className="font-medium text-foreground">{dataset?.name ?? "votre dataset"}</span></p>
              <div className="flex flex-wrap justify-center gap-1.5 mt-4 max-w-md mx-auto">
                <Badge variant="outline" className="text-[10px] gap-1"><TrendingUp className="w-2.5 h-2.5" />Tendances</Badge>
                <Badge variant="outline" className="text-[10px] gap-1"><PieIcon className="w-2.5 h-2.5" />Segmentation</Badge>
                <Badge variant="outline" className="text-[10px] gap-1"><Activity className="w-2.5 h-2.5" />Anomalies</Badge>
                <Badge variant="outline" className="text-[10px] gap-1"><Zap className="w-2.5 h-2.5" />KPI</Badge>
              </div>
            </div>
          )}

          {messages.map((m, i) => {
            const visibleText = m.role === "assistant" ? stripCodeBlocks(m.content) : m.content;
            const vizs = m.role === "assistant" ? extractVizSpecs(m.content) : [];
            return (
              <div key={i} className={`flex gap-3 animate-in fade-in slide-in-from-bottom-1 duration-300 ${m.role === "user" ? "justify-end" : ""}`}>
                {m.role === "assistant" && (
                  <div className="w-7 h-7 rounded-full bg-gradient-to-br from-primary to-primary/60 flex items-center justify-center shrink-0">
                    <Bot className="w-4 h-4 text-primary-foreground" />
                  </div>
                )}
                <div className={`max-w-[85%] ${m.role === "user" ? "bg-primary text-primary-foreground rounded-2xl rounded-tr-sm px-3.5 py-2" : "w-full"}`}>
                  {m.role === "assistant" ? (
                    <>
                      <div className="prose prose-sm dark:prose-invert max-w-none text-sm prose-headings:mt-3 prose-headings:mb-1.5 prose-p:my-1.5 prose-ul:my-1.5">
                        <ReactMarkdown>{visibleText}</ReactMarkdown>
                        {vizs.map((spec, j) => (
                          <VizRenderer
                            key={j} spec={spec} dataset={effectiveDataset} index={j}
                            onFilter={(column, value) =>
                              setActiveFilter(value ? { column, value } : null)
                            }
                          />
                        ))}
                      </div>
                      <div className="flex items-center gap-1 mt-2 opacity-60 hover:opacity-100 transition-opacity">
                        <button
                          onClick={() => setFeedback(i, "up")}
                          className={`p-1.5 rounded-md hover:bg-accent transition-colors ${m.feedback === "up" ? "text-green-600 bg-green-500/10" : "text-muted-foreground"}`}
                          title="Réponse utile"
                        >
                          <ThumbsUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => setFeedback(i, "down")}
                          className={`p-1.5 rounded-md hover:bg-accent transition-colors ${m.feedback === "down" ? "text-red-600 bg-red-500/10" : "text-muted-foreground"}`}
                          title="À améliorer"
                        >
                          <ThumbsDown className="w-3.5 h-3.5" />
                        </button>
                        {m.feedback && (
                          <span className="text-[10px] text-muted-foreground ml-1">
                            {m.feedback === "up" ? "Merci pour ce retour" : "Retour enregistré"}
                          </span>
                        )}
                      </div>
                    </>
                  ) : (
                    <div className="text-sm whitespace-pre-wrap">{m.content}</div>
                  )}
                </div>
                {m.role === "user" && (
                  <div className="w-7 h-7 rounded-full bg-muted flex items-center justify-center shrink-0">
                    <User className="w-4 h-4" />
                  </div>
                )}
              </div>
            );
          })}

          {/* Live streaming bubble */}
          {streamingText && (
            <div className="flex gap-3 animate-in fade-in">
              <div className="w-7 h-7 rounded-full bg-gradient-to-br from-primary to-primary/60 flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4 text-primary-foreground" />
              </div>
              <div className="max-w-[85%] w-full">
                <div className="prose prose-sm dark:prose-invert max-w-none text-sm prose-headings:mt-3 prose-headings:mb-1.5 prose-p:my-1.5 prose-ul:my-1.5">
                  <ReactMarkdown>{stripCodeBlocks(streamingText)}</ReactMarkdown>
                </div>
                <span className="inline-block w-1.5 h-4 bg-primary/70 animate-pulse rounded-sm ml-0.5" />
              </div>
            </div>
          )}

          {loading && !streamingText && (
            <div className="flex gap-3 animate-in fade-in">
              <div className="w-7 h-7 rounded-full bg-gradient-to-br from-primary to-primary/60 flex items-center justify-center">
                <Bot className="w-4 h-4 text-primary-foreground" />
              </div>
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="w-4 h-4 animate-spin" />
                Atlas analyse vos données...
              </div>
            </div>
          )}
        </div>

        <div className="border-t border-border p-2 flex gap-2">
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
            placeholder={dataset ? `Posez une question à Atlas sur ${dataset.name}...` : "Sélectionnez un dataset pour commencer..."}
            className="min-h-[44px] max-h-32 text-sm resize-none"
            disabled={loading || !dataset}
            autoFocus
          />
          {loading ? (
            <Button onClick={stop} size="icon" variant="destructive" className="h-11 w-11 shrink-0" title="Arrêter">
              <X className="w-4 h-4" />
            </Button>
          ) : (
            <Button onClick={() => send()} disabled={!input.trim() || !dataset} size="icon" className="h-11 w-11 shrink-0">
              <Send className="w-4 h-4" />
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}
