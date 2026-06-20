import { useEffect, useRef, useState, useMemo } from "react";
import { ZoomIn, ZoomOut, RotateCcw, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";

const NODE_STYLES: Record<string, { fill: string; stroke: string; text: string }> = {
  source: { fill: "#ecfdf5", stroke: "#34d399", text: "#065f46" },
  current: { fill: "#eff6ff", stroke: "#3b82f6", text: "#1e3a8a" },
  notebook: { fill: "#fef3c7", stroke: "#f59e0b", text: "#78350f" },
  output: { fill: "#fee2e2", stroke: "#ef4444", text: "#7f1d1d" },
  default: { fill: "#ffffff", stroke: "#cbd5e1", text: "#0f172a" },
};

function splitLabel(label: string) {
  const max = 18;
  if (label.length <= max) return [label];
  const parts: string[] = [];
  let current = "";
  label.split(" ").forEach((word) => {
    if ((current + " " + word).trim().length <= max) {
      current = (current + " " + word).trim();
    } else {
      if (current) parts.push(current);
      current = word;
    }
  });
  if (current) parts.push(current);
  return parts.slice(0, 3);
}

const NODE_WIDTH = 180;
const NODE_HEIGHT = 64;
const NODE_MARGIN = 100;
const VERTICAL_GAP = 80;

// Smooth curved arrow with proper direction indicators
function generateArrowPath(x1: number, y1: number, x2: number, y2: number): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const distance = Math.sqrt(dx * dx + dy * dy);
  
  // Offset from node edges
  const offsetStart = NODE_WIDTH / 2;
  const offsetEnd = NODE_WIDTH / 2;
  
  // Calculate control points for smooth curves
  const controlDist = Math.max(120, distance * 0.4);
  const angle = Math.atan2(dy, dx);
  
  return `M ${x1 + offsetStart} ${y1} 
          C ${x1 + offsetStart + controlDist} ${y1 + dy * 0.3}, 
            ${x2 - offsetEnd - controlDist} ${y2 - dy * 0.3}, 
            ${x2 - offsetEnd} ${y2}`;
}

export default function LineageGraph({ nodes, edges, highlighted }: { nodes: any[]; edges: { from: string; to: string }[]; highlighted?: string[] }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  
  // Calculate adaptive dimensions based on node count
  const calculateDimensions = useMemo(() => {
    const sources = nodes.filter((n) => n.type === "source");
    const outputs = nodes.filter((n) => n.type === "output" || n.type === "notebook");
    const maxSideCount = Math.max(sources.length, outputs.length);
    
    const width = 1000;
    const minHeight = 400;
    const heightPerNode = NODE_HEIGHT + VERTICAL_GAP;
    const height = Math.max(minHeight, maxSideCount * heightPerNode + 100);
    
    return { width, height };
  }, [nodes]);
  
  const computePositions = (items: any[]) => {
    const out: any = {};
    const { width, height } = calculateDimensions;
    const centerX = width / 2;
    const centerY = height / 2;
    const sources = items.filter((n) => n.type === "source");
    const outputs = items.filter((n) => n.type === "output" || n.type === "notebook");
    const current = items.filter((n) => n.type === "current");
    const intermediates = items.filter((n) => n.type === "default");

    const sourceStartY = centerY - (sources.length - 1) * (NODE_HEIGHT + VERTICAL_GAP) / 2;
    sources.forEach((n: any, i: number) => {
      out[n.id] = { x: 150, y: sourceStartY + i * (NODE_HEIGHT + VERTICAL_GAP) };
    });

    const middleItems = [...current, ...intermediates];
    const middleStartY = centerY - (middleItems.length - 1) * (NODE_HEIGHT + VERTICAL_GAP) / 2;
    middleItems.forEach((n: any, i: number) => {
      out[n.id] = { x: centerX, y: middleStartY + i * (NODE_HEIGHT + VERTICAL_GAP) };
    });

    const outputStartY = centerY - (outputs.length - 1) * (NODE_HEIGHT + VERTICAL_GAP) / 2;
    outputs.forEach((n: any, i: number) => {
      out[n.id] = { x: width - 150, y: outputStartY + i * (NODE_HEIGHT + VERTICAL_GAP) };
    });
    return out;
  };

  const [pos, setPos] = useState<Record<string, { x: number; y: number }>>(() => computePositions(nodes));
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragging = useRef<{ id: string | null; offsetX: number; offsetY: number }>({ id: null, offsetX: 0, offsetY: 0 });
  const panning = useRef<{ active: boolean; startX: number; startY: number }>({ active: false, startX: 0, startY: 0 });

  useEffect(() => {
    setPos(computePositions(nodes));
  }, [nodes, calculateDimensions]);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (dragging.current.id) {
        const id = dragging.current.id;
        setPos((p) => ({ ...p, [id]: { x: e.clientX - dragging.current.offsetX, y: e.clientY - dragging.current.offsetY } }));
      } else if (panning.current.active) {
        setPan({
          x: pan.x + (e.clientX - panning.current.startX),
          y: pan.y + (e.clientY - panning.current.startY),
        });
        panning.current.startX = e.clientX;
        panning.current.startY = e.clientY;
      }
    };
    const onUp = () => { 
      dragging.current.id = null;
      panning.current.active = false;
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => { 
      window.removeEventListener("pointermove", onMove); 
      window.removeEventListener("pointerup", onUp); 
    };
  }, [pan]);

  const handleWheel = (e: WheelEvent) => {
    e.preventDefault();
    const container = containerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const pointerX = e.clientX - rect.left;
    const pointerY = e.clientY - rect.top;
    const delta = e.deltaY > 0 ? 0.9 : 1.1;

    setZoom((z) => {
      const nextZoom = Math.max(0.5, Math.min(3, z * delta));
      const scale = nextZoom / z;
      setPan((currentPan) => ({
        x: pointerX - scale * (pointerX - currentPan.x),
        y: pointerY - scale * (pointerY - currentPan.y),
      }));
      return nextZoom;
    });
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    container.addEventListener("wheel", handleWheel, { passive: false });
    return () => container.removeEventListener("wheel", handleWheel);
  }, []);

  const handleZoom = (factor: number) => {
    setZoom((z) => Math.max(0.5, Math.min(3, z * factor)));
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center gap-1.5">
        <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => handleZoom(1.2)} title="Zoom avant">
          <ZoomIn className="w-4 h-4" />
        </Button>
        <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => handleZoom(0.8)} title="Zoom arrière">
          <ZoomOut className="w-4 h-4" />
        </Button>
        <Button variant="ghost" size="sm" className="h-7 px-2 text-[11px]" onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }} title="Réinitialiser">
          <RotateCcw className="w-3.5 h-3.5 mr-1" />
          Réinitialiser
        </Button>
        <div className="text-[11px] text-muted-foreground ml-auto">{(zoom * 100).toFixed(0)}%</div>
      </div>
      <div
        ref={containerRef}
        className="overflow-auto rounded-lg border border-border bg-card"
        style={{ height: "480px", cursor: panning.current.active ? "grabbing" : "grab" }}
        onPointerDown={(e) => {
          if (e.button === 1 || (e.button === 0 && e.ctrlKey)) {
            panning.current.active = true;
            panning.current.startX = e.clientX;
            panning.current.startY = e.clientY;
          }
        }}
      >
        <svg
          ref={svgRef}
          width={calculateDimensions.width}
          height={calculateDimensions.height}
          viewBox={`0 0 ${calculateDimensions.width} ${calculateDimensions.height}`}
          className="w-full h-full"
          style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`, transformOrigin: "0 0" }}
          preserveAspectRatio="xMidYMid meet"
        >
          <defs>
            <marker id="arrowhead-primary" markerWidth="10" markerHeight="10" refX="9" refY="3" orient="auto">
              <path d="M0 0 L10 3 L0 6 Z" fill="#3b82f6" />
            </marker>
            <marker id="arrowhead-warning" markerWidth="10" markerHeight="10" refX="9" refY="3" orient="auto">
              <path d="M0 0 L10 3 L0 6 Z" fill="#f59e0b" />
            </marker>
            <linearGradient id="lineGrad" x1="0" x2="1">
              <stop offset="0%" stopColor="#60a5fa" />
              <stop offset="100%" stopColor="#3b82f6" />
            </linearGradient>
            <linearGradient id="lineGrad-warn" x1="0" x2="1">
              <stop offset="0%" stopColor="#fbbf24" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
          </defs>

          {/* Draw edges with smooth arrows */}
          {edges.map((e, i) => {
            const a = pos[e.from];
            const b = pos[e.to];
            if (!a || !b) return null;
            const isWarning = highlighted && highlighted.includes(e.from);
            return (
              <g key={`edge-${i}`} opacity="0.85">
                <path
                  d={generateArrowPath(a.x, a.y, b.x, b.y)}
                  stroke={isWarning ? "url(#lineGrad-warn)" : "url(#lineGrad)"}
                  strokeWidth="2.5"
                  fill="none"
                  markerEnd={isWarning ? "url(#arrowhead-warning)" : "url(#arrowhead-primary)"}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </g>
            );
          })}

          {/* Draw nodes */}
          {nodes.map((n) => {
            const p = pos[n.id] || { x: 100, y: 100 };
            const style = NODE_STYLES[n.type] ?? NODE_STYLES.default;
            const isHighlighted = highlighted && highlighted.includes(n.label);
            const labelLines = splitLabel(n.label);
            return (
              <g key={n.id} transform={`translate(${p.x},${p.y})`} style={{ cursor: "grab" }}>
                <rect
                  x={-90}
                  y={-32}
                  width={180}
                  height={64}
                  rx={16}
                  fill={style.fill}
                  stroke={isHighlighted ? "#2563eb" : style.stroke}
                  strokeWidth={isHighlighted ? 3 : 2.5}
                  style={{ filter: "drop-shadow(0 4px 12px rgba(15, 23, 42, 0.12))" }}
                  className="transition-all"
                />
                {labelLines.map((line, li) => (
                  <text
                    key={li}
                    x={0}
                    y={-6 + li * 16}
                    textAnchor="middle"
                    fontSize={12}
                    fontWeight={li === 0 ? 700 : 500}
                    fill={style.text}
                    pointerEvents="none"
                  >
                    {line}
                  </text>
                ))}
                <rect
                  x={-90}
                  y={-32}
                  width={180}
                  height={64}
                  rx={12}
                  fill="transparent"
                  onPointerDown={(ev: any) => {
                    ev.currentTarget.setPointerCapture(ev.pointerId);
                    dragging.current.id = n.id;
                    dragging.current.offsetX = ev.clientX - (pos[n.id]?.x || 0);
                    dragging.current.offsetY = ev.clientY - (pos[n.id]?.y || 0);
                  }}
                />
              </g>
            );
          })}
        </svg>
      </div>
      <div className="text-[10px] text-muted-foreground">Roulette pour zoomer · Clic milieu ou Ctrl+Clic pour déplacer · Glissez nœuds pour réorganiser</div>
    </div>
  );
}
