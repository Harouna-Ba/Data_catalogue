import { useState, useRef, useCallback, useEffect, useMemo } from "react";
import { type PipelineStep } from "@/context/AppContext";
import { cn } from "@/lib/utils";
import {
  Database,
  Code2,
  Download,
  Filter,
  CheckCircle2,
  Loader2,
  XCircle,
  Clock,
  Trash2,
  GripHorizontal,
  Plus,
  GitBranch,
  X,
  Unlink,
  LayoutGrid,
  FileCode2,
  Zap,
} from "lucide-react";

const NODE_W = 260;
const NODE_H = 120;
const PORT_R = 7;

const stepMeta: Record<
  PipelineStep["type"],
  { icon: typeof Database; accent: string; shape: "rect" | "diamond" | "pill" | "hexagon"; label: string }
> = {
  source: { icon: Database, accent: "var(--info)", shape: "pill", label: "Source" },
  transform: { icon: Filter, accent: "var(--warning)", shape: "diamond", label: "Transform" },
  query: { icon: Code2, accent: "var(--primary)", shape: "rect", label: "SQL Query" },
  export: { icon: Download, accent: "var(--success)", shape: "pill", label: "Export" },
  pipeline: { icon: GitBranch, accent: "var(--info)", shape: "hexagon", label: "Pipeline" },
  python: { icon: FileCode2, accent: "var(--warning)", shape: "rect", label: "Python" },
  spark: { icon: Zap, accent: "var(--primary)", shape: "hexagon", label: "Spark" },
};

function StatusDot({ status }: { status: PipelineStep["status"] }) {
  if (status === "success")
    return (
      <div className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[hsl(var(--success))] flex items-center justify-center shadow-md ring-2 ring-card">
        <CheckCircle2 className="w-3 h-3 text-white" />
      </div>
    );
  if (status === "running")
    return (
      <div className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-[hsl(var(--info))] flex items-center justify-center shadow-md ring-2 ring-card">
        <Loader2 className="w-3 h-3 text-white animate-spin" />
      </div>
    );
  if (status === "failed")
    return (
      <div className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-destructive flex items-center justify-center shadow-md ring-2 ring-card">
        <XCircle className="w-3 h-3 text-white" />
      </div>
    );
  return (
    <div className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-muted border-2 border-border flex items-center justify-center">
      <Clock className="w-2.5 h-2.5 text-muted-foreground" />
    </div>
  );
}

/** Smart bezier: always routes output→input with smooth S-curves */
function getSmartBezier(
  x1: number, y1: number,
  x2: number, y2: number,
): string {
  const dx = x2 - x1;
  const dy = y2 - y1;

  // Forward connection (target is to the right)
  if (dx > 60) {
    const cx = dx * 0.45;
    return `M${x1},${y1} C${x1 + cx},${y1} ${x2 - cx},${y2} ${x2},${y2}`;
  }

  // Backward/tight connection: route around with an S-curve
  const offset = Math.max(80, Math.abs(dy) * 0.5);
  const midY = (y1 + y2) / 2;
  if (dy >= 0) {
    return `M${x1},${y1} C${x1 + offset},${y1} ${x1 + offset},${midY} ${(x1 + x2) / 2},${midY} S${x2 - offset},${y2} ${x2},${y2}`;
  }
  return `M${x1},${y1} C${x1 + offset},${y1} ${x1 + offset},${midY} ${(x1 + x2) / 2},${midY} S${x2 - offset},${y2} ${x2},${y2}`;
}

/** Get midpoint of an SVG path for placing labels/buttons */
function getPathMidpoint(x1: number, y1: number, x2: number, y2: number) {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  return { x: mx, y: my };
}

function getEdgeLabel(from: PipelineStep, to: PipelineStep) {
  if (from.type === "source" && from.config?.tableName) {
    return `Table → ${from.config.tableName}`;
  }
  if (from.type === "query" || from.type === "transform") {
    return "SQL / transformation";
  }
  if (from.type === "python") {
    return "Script Python";
  }
  if (from.type === "spark") {
    return "Spark";
  }
  if (from.type === "pipeline") {
    return "Sous-pipeline";
  }
  return "Flux";
}

function getStepDetails(step: PipelineStep) {
  if (step.type === "source") {
    if (step.config?.datasetName) return step.config.datasetName;
    if (step.config?.sourceName && step.config?.tableName) return `${step.config.sourceName}.${step.config.tableName}`;
    if (step.config?.sourceName) return step.config.sourceName;
    if (step.config?.tableName) return step.config.tableName;
    return step.config?.sourceKind ? `${step.config.sourceKind.toUpperCase()}` : "Source";
  }
  if (step.type === "pipeline") {
    return step.config?.pipelineName || "Pipeline";
  }
  if (step.type === "export") {
    return step.config?.format ? `Export: ${String(step.config.format).toUpperCase()}` : "Export";
  }
  if (step.type === "python") {
    return step.config?.code ? String(step.config.code).split("\n")[0].slice(0, 40) : "Custom script";
  }
  if (step.type === "query" || step.type === "transform" || step.type === "spark") {
    return step.config?.query ? String(step.config.query).slice(0, 40) : step.type === "query" ? "SQL" : "Transformation";
  }
  return "";
}

interface PipelineGraphProps {
  steps: PipelineStep[];
  selectedStepId: string | null;
  onSelectStep: (id: string) => void;
  onRemoveStep: (id: string) => void;
  onUpdatePosition: (id: string, pos: { x: number; y: number }) => void;
  onConnect: (fromId: string, toId: string) => void;
  onDisconnect: (fromId: string, toId: string) => void;
  onAutoLayout?: () => void;
}

export default function PipelineGraph({
  steps,
  selectedStepId,
  onSelectStep,
  onRemoveStep,
  onUpdatePosition,
  onConnect,
  onDisconnect,
  onAutoLayout,
}: PipelineGraphProps) {
  const canvasRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [connecting, setConnecting] = useState<{
    fromId: string;
    fromPort: "output" | "input";
    mousePos: { x: number; y: number };
  } | null>(null);
  const [canvasOffset, setCanvasOffset] = useState({ x: 0, y: 0 });
  const [panning, setPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [hoveredStepId, setHoveredStepId] = useState<string | null>(null);
  const [hoveredEdge, setHoveredEdge] = useState<string | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<string | null>(null);
  const hoverTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleNodeMouseEnter = useCallback((stepId: string) => {
    if (hoverTimeout.current) clearTimeout(hoverTimeout.current);
    hoverTimeout.current = setTimeout(() => setHoveredStepId(stepId), 300);
  }, []);

  const handleNodeMouseLeave = useCallback(() => {
    if (hoverTimeout.current) clearTimeout(hoverTimeout.current);
    hoverTimeout.current = null;
    setHoveredStepId(null);
  }, []);

  const handleNodeMouseDown = useCallback(
    (e: React.MouseEvent, stepId: string) => {
      e.stopPropagation();
      const step = steps.find((s) => s.id === stepId);
      if (!step) return;
      setDragging(stepId);
      setDragOffset({
        x: e.clientX / zoom - step.position.x - canvasOffset.x,
        y: e.clientY / zoom - step.position.y - canvasOffset.y,
      });
    },
    [steps, zoom, canvasOffset]
  );

  // Start connection from a specific port
  const handlePortMouseDown = useCallback(
    (e: React.MouseEvent, nodeId: string, port: "output" | "input") => {
      e.stopPropagation();
      e.preventDefault();
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;
      setConnecting({
        fromId: nodeId,
        fromPort: port,
        mousePos: {
          x: (e.clientX - rect.left) / zoom - canvasOffset.x,
          y: (e.clientY - rect.top) / zoom - canvasOffset.y,
        },
      });
    },
    [zoom, canvasOffset]
  );

  const handleCanvasMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (e.target === canvasRef.current || (e.target as HTMLElement).tagName === "svg") {
        setSelectedEdge(null);
        setPanning(true);
        setPanStart({ x: e.clientX - canvasOffset.x * zoom, y: e.clientY - canvasOffset.y * zoom });
      }
    },
    [canvasOffset, zoom]
  );

  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (dragging) {
        const newX = e.clientX / zoom - dragOffset.x - canvasOffset.x;
        const newY = e.clientY / zoom - dragOffset.y - canvasOffset.y;
        const snappedX = Math.round(newX / 20) * 20;
        const snappedY = Math.round(newY / 20) * 20;
        onUpdatePosition(dragging, { x: snappedX, y: snappedY });
      }

      if (connecting && canvasRef.current) {
        const rect = canvasRef.current.getBoundingClientRect();
        setConnecting((prev) =>
          prev
            ? {
                ...prev,
                mousePos: {
                  x: (e.clientX - rect.left) / zoom - canvasOffset.x,
                  y: (e.clientY - rect.top) / zoom - canvasOffset.y,
                },
              }
            : null
        );
      }

      if (panning) {
        setCanvasOffset({
          x: (e.clientX - panStart.x) / zoom,
          y: (e.clientY - panStart.y) / zoom,
        });
      }
    };

    const handleMouseUp = (e: MouseEvent) => {
      if (connecting && canvasRef.current) {
        const rect = canvasRef.current.getBoundingClientRect();
        const mx = (e.clientX - rect.left) / zoom - canvasOffset.x;
        const my = (e.clientY - rect.top) / zoom - canvasOffset.y;

        for (const step of steps) {
          if (step.id === connecting.fromId) continue;

          // Check input port (left)
          const inPort = { x: step.position.x, y: step.position.y + NODE_H / 2 };
          // Check output port (right)
          const outPort = { x: step.position.x + NODE_W, y: step.position.y + NODE_H / 2 };

          const distIn = Math.sqrt((mx - inPort.x) ** 2 + (my - inPort.y) ** 2);
          const distOut = Math.sqrt((mx - outPort.x) ** 2 + (my - outPort.y) ** 2);

          if (distIn < 30) {
            // Dropped on input port → connect fromId's output to this node's input
            if (connecting.fromPort === "output") {
              onConnect(connecting.fromId, step.id);
            } else {
              // Dragged from input port → this means reverse: connect step → fromId
              onConnect(step.id, connecting.fromId);
            }
            break;
          }
          if (distOut < 30) {
            if (connecting.fromPort === "input") {
              onConnect(step.id, connecting.fromId);
            } else {
              onConnect(connecting.fromId, step.id);
            }
            break;
          }
        }
      }
      setDragging(null);
      setConnecting(null);
      setPanning(false);
    };

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [dragging, dragOffset, connecting, panning, panStart, zoom, canvasOffset, steps, onUpdatePosition, onConnect]);

  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    setZoom((z) => Math.min(2, Math.max(0.3, z - e.deltaY * 0.001)));
  }, []);

  // Keyboard delete for selected edge
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.key === "Delete" || e.key === "Backspace") && selectedEdge) {
        const [fromId, toId] = selectedEdge.split("→");
        if (fromId && toId) {
          onDisconnect(fromId, toId);
          setSelectedEdge(null);
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedEdge, onDisconnect]);

  // Edges
  const edges = useMemo(() => {
    const result: { from: PipelineStep; to: PipelineStep; key: string }[] = [];
    steps.forEach((step) => {
      step.connections.forEach((toId) => {
        const target = steps.find((s) => s.id === toId);
        if (target) result.push({ from: step, to: target, key: `${step.id}→${toId}` });
      });
    });
    return result;
  }, [steps]);

  if (steps.length === 0) return null;

  return (
    <div
      ref={canvasRef}
      className="relative w-full bg-[hsl(var(--surface-sunken))] rounded-xl border border-border overflow-hidden select-none"
      style={{ minHeight: 760, height: 760, cursor: panning ? "grabbing" : dragging ? "move" : "default" }}
      onMouseDown={handleCanvasMouseDown}
      onWheel={handleWheel}
    >
      {/* Grid */}
      <svg className="absolute inset-0 w-full h-full pointer-events-none" style={{ zIndex: 0 }}>
        <defs>
          <pattern id="smallGrid" width={20 * zoom} height={20 * zoom} patternUnits="userSpaceOnUse"
            x={(canvasOffset.x * zoom) % (20 * zoom)} y={(canvasOffset.y * zoom) % (20 * zoom)}>
            <circle cx="1" cy="1" r="0.6" fill="hsl(var(--border) / 0.5)" />
          </pattern>
          <pattern id="largeGrid" width={100 * zoom} height={100 * zoom} patternUnits="userSpaceOnUse"
            x={(canvasOffset.x * zoom) % (100 * zoom)} y={(canvasOffset.y * zoom) % (100 * zoom)}>
            <rect width={100 * zoom} height={100 * zoom} fill="url(#smallGrid)" />
            <line x1="0" y1="0" x2={100 * zoom} y2="0" stroke="hsl(var(--border) / 0.15)" strokeWidth="1" />
            <line x1="0" y1="0" x2="0" y2={100 * zoom} stroke="hsl(var(--border) / 0.15)" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#largeGrid)" />
      </svg>

      {/* Edge SVG layer */}
      <svg className="absolute inset-0 w-full h-full" style={{ zIndex: 1, pointerEvents: "none" }}>
        <defs>
          <marker id="arrow" markerUnits="strokeWidth" markerWidth="10" markerHeight="8" refX="9" refY="4" orient="auto" overflow="visible">
            <path d="M0,1 L8,4 L0,7 Z" fill="hsl(var(--muted-foreground))" />
          </marker>
          <marker id="arrow-hover" markerUnits="strokeWidth" markerWidth="10" markerHeight="8" refX="9" refY="4" orient="auto" overflow="visible">
            <path d="M0,1 L8,4 L0,7 Z" fill="hsl(var(--destructive))" />
          </marker>
          <marker id="arrow-selected" markerUnits="strokeWidth" markerWidth="10" markerHeight="8" refX="9" refY="4" orient="auto" overflow="visible">
            <path d="M0,1 L8,4 L0,7 Z" fill="hsl(var(--primary))" />
          </marker>
          <marker id="arrow-active" markerUnits="strokeWidth" markerWidth="10" markerHeight="8" refX="9" refY="4" orient="auto" overflow="visible">
            <path d="M0,1 L8,4 L0,7 Z" fill="hsl(var(--info))" />
          </marker>
          <marker id="arrow-success" markerUnits="strokeWidth" markerWidth="10" markerHeight="8" refX="9" refY="4" orient="auto" overflow="visible">
            <path d="M0,1 L8,4 L0,7 Z" fill="hsl(var(--success))" />
          </marker>
          {/* Glow filter */}
          <filter id="edgeGlow">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        <g transform={`translate(${canvasOffset.x * zoom}, ${canvasOffset.y * zoom}) scale(${zoom})`}>
          {edges.map(({ from, to, key }) => {
            const outX = from.position.x + NODE_W;
            const outY = from.position.y + NODE_H / 2;
            const inX = to.position.x;
            const inY = to.position.y + NODE_H / 2;
            const path = getSmartBezier(outX, outY, inX, inY);
            const isActive = from.status === "running" || to.status === "running";
            const isSuccess = from.status === "success" && to.status === "success";
            const isHovered = hoveredEdge === key;
            const isSelected = selectedEdge === key;
            const mid = getPathMidpoint(outX, outY, inX, inY);

            let strokeColor = "hsl(var(--muted-foreground))";
            let markerEnd = "url(#arrow)";
            let opacity = 0.4;
            let strokeW = 1.8;

            if (isActive) {
              strokeColor = "hsl(var(--info))";
              markerEnd = "url(#arrow-active)";
              opacity = 1;
              strokeW = 2.5;
            } else if (isSuccess) {
              strokeColor = "hsl(var(--success))";
              markerEnd = "url(#arrow-success)";
              opacity = 0.7;
              strokeW = 2;
            }
            if (isSelected) {
              strokeColor = "hsl(var(--primary))";
              markerEnd = "url(#arrow-selected)";
              opacity = 1;
              strokeW = 2.5;
            }
            if (isHovered && !isSelected) {
              strokeColor = "hsl(var(--destructive))";
              markerEnd = "url(#arrow-hover)";
              opacity = 0.9;
              strokeW = 2.5;
            }

            const edgeLabel = getEdgeLabel(from, to);
            return (
              <g key={key} style={{ pointerEvents: "auto" }}>
                {/* Invisible wider hit area */}
                <path
                  d={path}
                  fill="none"
                  stroke="transparent"
                  strokeWidth="18"
                  className="cursor-pointer"
                  onMouseEnter={() => setHoveredEdge(key)}
                  onMouseLeave={() => setHoveredEdge(null)}
                  onClick={(e) => { e.stopPropagation(); setSelectedEdge(key); }}
                />
                {/* Glow layer for active */}
                {isActive && (
                  <path
                    d={path}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth={5}
                    opacity={0.15}
                    filter="url(#edgeGlow)"
                  />
                )}
                {/* Main edge */}
                <path
                  d={path}
                  fill="none"
                  stroke={strokeColor}
                  strokeWidth={strokeW}
                  strokeDasharray={isActive ? "8 4" : "none"}
                  opacity={opacity}
                  markerEnd={markerEnd}
                  className="transition-all duration-200"
                >
                  {isActive && (
                    <animate attributeName="stroke-dashoffset" values="12;0" dur="0.5s" repeatCount="indefinite" />
                  )}
                </path>

                {/* Delete button on hover/select */}
                {(isHovered || isSelected) && (
                  <g
                    className="cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDisconnect(from.id, to.id);
                      setSelectedEdge(null);
                      setHoveredEdge(null);
                    }}
                  >
                    <circle cx={mid.x} cy={mid.y} r="12" fill="hsl(var(--card))" stroke="hsl(var(--destructive))" strokeWidth="1.5" />
                    <line x1={mid.x - 4} y1={mid.y - 4} x2={mid.x + 4} y2={mid.y + 4} stroke="hsl(var(--destructive))" strokeWidth="2" strokeLinecap="round" />
                    <line x1={mid.x + 4} y1={mid.y - 4} x2={mid.x - 4} y2={mid.y + 4} stroke="hsl(var(--destructive))" strokeWidth="2" strokeLinecap="round" />
                  </g>
                )}
              </g>
            );
          })}

          {/* Connection preview */}
          {connecting && (() => {
            const from = steps.find((s) => s.id === connecting.fromId);
            if (!from) return null;
            const portX = connecting.fromPort === "output"
              ? from.position.x + NODE_W
              : from.position.x;
            const portY = from.position.y + NODE_H / 2;
            const path = getSmartBezier(portX, portY, connecting.mousePos.x, connecting.mousePos.y);
            return (
              <>
                <path d={path} fill="none" stroke="hsl(var(--primary))" strokeWidth="2" strokeDasharray="6 4" opacity="0.6" />
                <circle cx={connecting.mousePos.x} cy={connecting.mousePos.y} r="6" fill="hsl(var(--primary) / 0.2)" stroke="hsl(var(--primary))" strokeWidth="1.5" />
              </>
            );
          })()}
        </g>
      </svg>

      {/* Nodes layer */}
      <div
        className="absolute inset-0"
        style={{
          zIndex: 2,
          transform: `translate(${canvasOffset.x * zoom}px, ${canvasOffset.y * zoom}px) scale(${zoom})`,
          transformOrigin: "0 0",
        }}
      >
        {steps.map((step) => {
          const meta = stepMeta[step.type];
          const Icon = meta.icon;
          const isSelected = selectedStepId === step.id;
          const isDiamond = meta.shape === "diamond";

          // Count connections in/out
          const outCount = step.connections.length;
          const inCount = steps.filter((s) => s.connections.includes(step.id)).length;

          return (
            <div
              key={step.id}
              className="absolute group"
              style={{ left: step.position.x, top: step.position.y, width: NODE_W, height: NODE_H }}
              onMouseEnter={() => handleNodeMouseEnter(step.id)}
              onMouseLeave={handleNodeMouseLeave}
            >
              {/* INPUT Port (left) */}
              <div
                className={cn(
                  "absolute -left-[9px] top-1/2 -translate-y-1/2 z-10 flex items-center justify-center cursor-crosshair transition-all duration-200",
                  "w-[18px] h-[18px] rounded-full border-2",
                  inCount > 0
                    ? "border-[hsl(var(--primary))] bg-[hsl(var(--primary)/0.15)]"
                    : "border-border bg-card hover:border-[hsl(var(--primary))] hover:bg-[hsl(var(--primary)/0.1)] hover:scale-125"
                )}
                title="Port d'entrée — glissez pour connecter"
                onMouseDown={(e) => handlePortMouseDown(e, step.id, "input")}
              >
                <div className={cn(
                  "w-2 h-2 rounded-full transition-colors",
                  inCount > 0 ? "bg-[hsl(var(--primary))]" : "bg-muted-foreground/30 group-hover:bg-[hsl(var(--primary)/0.5)]"
                )} />
              </div>

              {/* OUTPUT Port (right) */}
              <div
                className={cn(
                  "absolute -right-[9px] top-1/2 -translate-y-1/2 z-10 flex items-center justify-center cursor-crosshair transition-all duration-200",
                  "w-[18px] h-[18px] rounded-full border-2",
                  outCount > 0
                    ? "border-[hsl(var(--primary))] bg-[hsl(var(--primary)/0.15)]"
                    : "border-border bg-card hover:border-[hsl(var(--primary))] hover:bg-[hsl(var(--primary)/0.1)] hover:scale-125"
                )}
                title="Port de sortie — glissez pour connecter"
                onMouseDown={(e) => handlePortMouseDown(e, step.id, "output")}
              >
                {outCount > 0 ? (
                  <div className="w-2 h-2 rounded-full bg-[hsl(var(--primary))]" />
                ) : (
                  <Plus className="w-2.5 h-2.5 text-muted-foreground/40 group-hover:text-[hsl(var(--primary))]" />
                )}
              </div>

              {/* Connection count badges */}
              {inCount > 1 && (
                <div className="absolute -left-1 top-0 -translate-y-1/2 w-4 h-4 rounded-full bg-[hsl(var(--primary))] text-[9px] font-bold text-primary-foreground flex items-center justify-center z-20">
                  {inCount}
                </div>
              )}
              {outCount > 1 && (
                <div className="absolute -right-1 top-0 -translate-y-1/2 w-4 h-4 rounded-full bg-[hsl(var(--primary))] text-[9px] font-bold text-primary-foreground flex items-center justify-center z-20">
                  {outCount}
                </div>
              )}

              {/* Node body */}
              <div
                onClick={() => { onSelectStep(step.id); setSelectedEdge(null); }}
                onMouseDown={(e) => handleNodeMouseDown(e, step.id)}
                className={cn(
                  "relative w-full h-full border-2 transition-all duration-200 cursor-move overflow-hidden",
                  meta.shape === "pill" ? "rounded-full" : "rounded-xl",
                  isSelected
                    ? "shadow-lg shadow-[hsl(var(--primary)/0.15)] border-[hsl(var(--ring))] ring-4 ring-[hsl(var(--ring)/0.12)]"
                    : "shadow-sm border-border hover:shadow-md hover:border-[hsl(var(--muted-foreground)/0.3)]",
                  "bg-card"
                )}
                style={
                  isDiamond
                    ? { clipPath: "polygon(15% 0%, 85% 0%, 100% 50%, 85% 100%, 15% 100%, 0% 50%)" }
                    : undefined
                }
              >
                {/* Accent gradient top */}
                <div
                  className="absolute top-0 left-0 right-0 h-1.5"
                  style={{
                    background: `linear-gradient(90deg, hsl(${meta.accent}), hsl(${meta.accent} / 0.4))`,
                  }}
                />

                <div className="flex items-center gap-3 h-full px-5 pt-2">
                  <div
                    className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 shadow-sm"
                    style={{ background: `hsl(${meta.accent} / 0.12)`, border: `1px solid hsl(${meta.accent} / 0.2)` }}
                  >
                    <Icon className="w-4.5 h-4.5" style={{ color: `hsl(${meta.accent})` }} />
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground leading-none">
                      {meta.label}
                    </p>
                    <p className="text-xs font-medium text-foreground mt-0.5 truncate leading-tight">
                      {step.label}
                    </p>
                    {getStepDetails(step) && (
                      <p className="text-[10px] text-muted-foreground mt-0.5 leading-none truncate">
                        {getStepDetails(step)}
                      </p>
                    )}
                    {step.config?.resultCount != null && (
                      <p className="text-[10px] text-[hsl(var(--success))] mt-0.5 leading-none">✓ {step.config.resultCount} rows</p>
                    )}
                    {step.config?.error && (
                      <p className="text-[10px] text-destructive mt-0.5 leading-none truncate">✗ {step.config.error}</p>
                    )}
                  </div>

                  <GripHorizontal className="w-3.5 h-3.5 text-muted-foreground/20 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
                </div>

                <StatusDot status={step.status} />
              </div>

              {/* Delete button */}
              <button
                onClick={(e) => { e.stopPropagation(); onRemoveStep(step.id); }}
                className="absolute -top-2 -left-2 w-5 h-5 rounded-full bg-card border border-border text-muted-foreground hover:text-destructive hover:border-destructive transition-colors opacity-0 group-hover:opacity-100 flex items-center justify-center z-20"
              >
                <Trash2 className="w-2.5 h-2.5" />
              </button>

              {/* Data preview tooltip */}
              {hoveredStepId === step.id && step.status === "success" && step.config?.lastResult && (
                <div
                  className="absolute left-1/2 -translate-x-1/2 bg-card border border-border rounded-lg shadow-xl p-0 z-30 pointer-events-none"
                  style={{ top: NODE_H + 12, minWidth: 280, maxWidth: 420 }}
                >
                  <div className="px-3 py-2 border-b border-border flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-foreground">Aperçu des données</span>
                    <span className="text-[10px] text-muted-foreground">{step.config.resultCount} lignes</span>
                  </div>
                  <div className="overflow-auto max-h-[200px]">
                    <table className="w-full text-[11px]">
                      <thead>
                        <tr>
                          {Object.keys(step.config.lastResult[0] || {}).map((col) => (
                            <th key={col} className="px-2 py-1.5 text-left font-semibold text-muted-foreground uppercase tracking-wider bg-muted/50 border-b border-border whitespace-nowrap">{col}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {step.config.lastResult.slice(0, 5).map((row: Record<string, any>, ri: number) => (
                          <tr key={ri} className="border-b border-border/50 last:border-0">
                            {Object.values(row).map((val, ci) => (
                              <td key={ci} className="px-2 py-1 text-foreground font-mono whitespace-nowrap">
                                {val == null ? <span className="text-muted-foreground italic">null</span> : String(val).slice(0, 30)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Error tooltip */}
              {hoveredStepId === step.id && step.status === "failed" && step.config?.error && (
                <div
                  className="absolute left-1/2 -translate-x-1/2 bg-card border border-destructive/30 rounded-lg shadow-xl p-3 z-30 pointer-events-none"
                  style={{ top: NODE_H + 12, minWidth: 220, maxWidth: 360 }}
                >
                  <p className="text-[11px] font-semibold text-destructive mb-1">Erreur</p>
                  <p className="text-[11px] text-foreground font-mono whitespace-pre-wrap">{step.config.error}</p>
                </div>
              )}

              {/* Source tooltip */}
              {hoveredStepId === step.id && step.status === "success" && step.type === "source" && !step.config?.lastResult && (
                <div
                  className="absolute left-1/2 -translate-x-1/2 bg-card border border-border rounded-lg shadow-xl p-3 z-30 pointer-events-none"
                  style={{ top: NODE_H + 12, minWidth: 200 }}
                >
                  <p className="text-[11px] font-semibold text-foreground mb-1">{step.config?.datasetName || "Source"}</p>
                  <p className="text-[10px] text-muted-foreground">Table: <span className="font-mono">{step.config?.tableName}</span></p>
                  <p className="text-[10px] text-[hsl(var(--success))]">✓ {step.config?.resultCount} lignes</p>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Zoom controls */}
      <div className="absolute bottom-3 right-3 flex items-center gap-1 bg-card/90 backdrop-blur-sm border border-border rounded-lg px-2 py-1 text-[11px] text-muted-foreground z-10">
        {onAutoLayout && (
          <>
            <button
              onClick={onAutoLayout}
              className="hover:text-foreground px-1.5 py-0.5 rounded hover:bg-muted transition-colors flex items-center gap-1"
              title="Auto-layout"
            >
              <LayoutGrid className="w-3 h-3" />
              <span>Auto</span>
            </button>
            <div className="w-px h-4 bg-border mx-1" />
          </>
        )}
        <button onClick={() => setZoom((z) => Math.max(0.3, z - 0.1))} className="hover:text-foreground px-1.5 py-0.5 rounded hover:bg-muted transition-colors">−</button>
        <span className="w-10 text-center font-mono">{Math.round(zoom * 100)}%</span>
        <button onClick={() => setZoom((z) => Math.min(2, z + 0.1))} className="hover:text-foreground px-1.5 py-0.5 rounded hover:bg-muted transition-colors">+</button>
        <div className="w-px h-4 bg-border mx-1" />
        <button onClick={() => { setZoom(1); setCanvasOffset({ x: 0, y: 0 }); }} className="hover:text-foreground px-1.5 py-0.5 rounded hover:bg-muted transition-colors text-[10px]">Reset</button>
      </div>

      {/* Minimap */}
      {steps.length > 0 && (() => {
        const MINIMAP_W = 180;
        const MINIMAP_H = 110;
        const PADDING = 40;
        const canvasW = canvasRef.current?.clientWidth || 800;
        const canvasH = canvasRef.current?.clientHeight || 520;
        const minX = Math.min(...steps.map((s) => s.position.x)) - PADDING;
        const minY = Math.min(...steps.map((s) => s.position.y)) - PADDING;
        const maxX = Math.max(...steps.map((s) => s.position.x + NODE_W)) + PADDING;
        const maxY = Math.max(...steps.map((s) => s.position.y + NODE_H)) + PADDING;
        const worldW = Math.max(maxX - minX, canvasW / zoom);
        const worldH = Math.max(maxY - minY, canvasH / zoom);
        const scale = Math.min(MINIMAP_W / worldW, MINIMAP_H / worldH);
        const vpX = (-canvasOffset.x - minX) * scale;
        const vpY = (-canvasOffset.y - minY) * scale;
        const vpW = (canvasW / zoom) * scale;
        const vpH = (canvasH / zoom) * scale;

        return (
          <div className="absolute bottom-10 left-3 z-10 bg-card/95 backdrop-blur-sm border border-border rounded-lg overflow-hidden shadow-md">
            <div className="px-2 py-1 border-b border-border">
              <span className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">Minimap</span>
            </div>
            <svg
              width={MINIMAP_W}
              height={MINIMAP_H}
              className="cursor-pointer"
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const mx = e.clientX - rect.left;
                const my = e.clientY - rect.top;
                const worldX = mx / scale + minX;
                const worldY = my / scale + minY;
                setCanvasOffset({
                  x: -(worldX - (canvasW / zoom) / 2),
                  y: -(worldY - (canvasH / zoom) / 2),
                });
              }}
            >
              <rect width={MINIMAP_W} height={MINIMAP_H} fill="hsl(var(--surface-sunken))" />
              {edges.map(({ from, to, key }) => (
                <line
                  key={`mm-${key}`}
                  x1={(from.position.x + NODE_W - minX) * scale}
                  y1={(from.position.y + NODE_H / 2 - minY) * scale}
                  x2={(to.position.x - minX) * scale}
                  y2={(to.position.y + NODE_H / 2 - minY) * scale}
                  stroke="hsl(var(--muted-foreground))" strokeWidth="1" opacity="0.3"
                />
              ))}
              {steps.map((step) => {
                const m = stepMeta[step.type];
                return (
                  <rect
                    key={`mm-${step.id}`}
                    x={(step.position.x - minX) * scale}
                    y={(step.position.y - minY) * scale}
                    width={NODE_W * scale}
                    height={NODE_H * scale}
                    rx={m.shape === "pill" ? (NODE_H * scale) / 2 : 2}
                    fill={`hsl(${m.accent} / 0.3)`}
                    stroke={`hsl(${m.accent})`}
                    strokeWidth="1"
                  />
                );
              })}
              <rect
                x={Math.max(0, vpX)} y={Math.max(0, vpY)}
                width={Math.min(vpW, MINIMAP_W)} height={Math.min(vpH, MINIMAP_H)}
                fill="hsl(var(--primary) / 0.08)" stroke="hsl(var(--primary))" strokeWidth="1.5" rx="2"
              />
            </svg>
          </div>
        );
      })()}

      {/* Help */}
      {steps.length > 0 && (
        <div className="absolute bottom-3 left-[200px] text-[10px] text-muted-foreground/60 z-10 bg-card/60 backdrop-blur-sm rounded px-2 py-1">
          Glissez les nœuds · Ports → connecter · Cliquez un lien → sélectionner · ✕ ou Suppr → supprimer · Scroll → zoom
        </div>
      )}
    </div>
  );
}
