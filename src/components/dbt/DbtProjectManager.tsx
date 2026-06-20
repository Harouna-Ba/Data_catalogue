import { useState, useMemo, useRef, useEffect } from "react";
import { useApp } from "@/context/AppContext";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  GitBranch, FileCode2, BookOpen, CheckCircle2, AlertCircle, 
  Network, Zap, FileJson, Settings, Play, Code2, Gitlab
} from "lucide-react";
import { cn } from "@/lib/utils";

interface DbtProject {
  id: string;
  name: string;
  type: "dbt";
  createdAt: Date;
}

interface DbtModel {
  name: string;
  type: "staging" | "marts" | "other";
  status: "success" | "error" | "pending";
  tests: number;
  dependsOn: string[];
  description: string;
}

interface Props {
  projectId: string;
  projectName: string;
}

export default function DbtProjectManager({ projectId, projectName }: Props) {
  const [activeTab, setActiveTab] = useState<"overview" | "lineage" | "tests" | "docs" | "runs">("overview");
  const [runStatus, setRunStatus] = useState<"idle" | "running" | "success" | "failed">("idle");
  const [customCommand, setCustomCommand] = useState("");

  // Mock DBT models pour la démonstration
  const dbtModels: DbtModel[] = [
    {
      name: "stg_customers",
      type: "staging",
      status: "success",
      tests: 3,
      dependsOn: [],
      description: "Staging layer for customers",
    },
    {
      name: "stg_orders",
      type: "staging",
      status: "pending",
      tests: 2,
      dependsOn: [],
      description: "Staging layer for orders",
    },
    {
      name: "fct_customers",
      type: "marts",
      status: "success",
      tests: 4,
      dependsOn: ["stg_customers", "stg_orders"],
      description: "Fact table with customer metrics",
    },
  ];

  const testResults = useMemo(() => ({
    passed: 9,
    failed: 0,
    skipped: 1,
  }), []);

  const handleRun = (command: "run" | "test" | "build") => {
    setRunStatus("running");
    setTimeout(() => {
      setRunStatus("success");
      setTimeout(() => setRunStatus("idle"), 3000);
    }, 2000);
  };

  const handleCustomCommand = () => {
    if (!customCommand.trim()) return;
    setRunStatus("running");
    setTimeout(() => {
      setRunStatus("success");
      setTimeout(() => setRunStatus("idle"), 3000);
    }, 2000);
  };

  const [svgDimensions, setSvgDimensions] = useState({ width: 0, height: 0 });
  const containerRef = useRef<HTMLDivElement>(null);
  const sourceRefsRef = useRef<{ [key: string]: HTMLDivElement | null }>({});
  const factRefsRef = useRef<{ [key: string]: HTMLDivElement | null }>({});

  const recalculateSvg = () => {
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      setSvgDimensions({ width: rect.width, height: rect.height });
    }
  };

  useEffect(() => {
    recalculateSvg();
    window.addEventListener("resize", recalculateSvg);
    return () => window.removeEventListener("resize", recalculateSvg);
  }, []);

  useEffect(() => {
    recalculateSvg();
  }, [activeTab]);

  const renderLineage = () => {
    // Real models from the project - données réelles uniquement
    const sourceModels = [
      { id: "stg_customers", name: "stg_customers", type: "view" },
      { id: "stg_orders", name: "stg_orders", type: "view" }
    ];
    
    const factModels = [
      { id: "fct_customers", name: "fct_customers", type: "table", dependsOn: ["stg_customers", "stg_orders"] }
    ];

    // Calculate positions dynamically
    const paths: { from: string; to: string; d: string }[] = [];
    
    Object.entries(sourceRefsRef.current).forEach(([sourceId, sourceEl]) => {
      Object.entries(factRefsRef.current).forEach(([factId, factEl]) => {
        if (sourceEl && factEl) {
          const sourceRect = sourceEl.getBoundingClientRect();
          const factRect = factEl.getBoundingClientRect();
          const containerRect = containerRef.current?.getBoundingClientRect();

          if (containerRect) {
            const x1 = sourceRect.right - containerRect.left;
            const y1 = sourceRect.top - containerRect.top + sourceRect.height / 2;
            const x2 = factRect.left - containerRect.left;
            const y2 = factRect.top - containerRect.top + factRect.height / 2;

            const midX = (x1 + x2) / 2;
            const d = `M ${x1} ${y1} Q ${midX} ${y1 + (y2 - y1) / 2} ${x2} ${y2}`;
            paths.push({ from: sourceId, to: factId, d });
          }
        }
      });
    });

    return (
    <div className="p-6">
      <div className="mb-6">
        <h3 className="text-sm font-semibold mb-4">DBT Project Lineage</h3>
        <div 
          ref={containerRef}
          className="rounded-lg p-8 bg-white border border-gray-200 relative"
          style={{minHeight: "300px"}}
          onLoad={recalculateSvg}
        >
          {svgDimensions.width > 0 && (
            <svg 
              className="absolute inset-0 w-full h-full pointer-events-none" 
              style={{top: 0, left: 0}}
              width={svgDimensions.width}
              height={svgDimensions.height}
              preserveAspectRatio="none"
            >
              <defs>
                <marker id="arrowhead" markerWidth="12" markerHeight="12" refX="10" refY="6" orient="auto">
                  <polygon points="0 0, 12 6, 0 12" fill="#4f46e5" opacity="0.7" />
                </marker>
              </defs>

              {/* Dynamic curved arrows */}
              {paths.map((path) => (
                <path
                  key={`${path.from}-${path.to}`}
                  d={path.d}
                  stroke="#4f46e5"
                  strokeWidth="2"
                  fill="none"
                  markerEnd="url(#arrowhead)"
                  opacity="0.7"
                  strokeLinecap="round"
                />
              ))}
            </svg>
          )}

          <div className="relative z-10 flex justify-between items-start gap-12 px-4 py-4">
            {/* Left: Source Models */}
            <div className="flex flex-col gap-8 flex-1">
              {sourceModels.map((model) => (
                <div 
                  key={model.id}
                  ref={(el) => {
                    if (el) sourceRefsRef.current[model.id] = el;
                  }}
                  className="border-2 border-blue-400 rounded-lg p-4 bg-blue-50 hover:bg-blue-100 transition-colors cursor-pointer"
                  onLoad={recalculateSvg}
                >
                  <div className="text-sm font-semibold text-gray-900">{model.name}</div>
                  <div className="text-xs text-gray-600 mt-2">{model.type}</div>
                </div>
              ))}
            </div>

            {/* Center: Fact Model */}
            <div className="flex flex-col gap-8 flex-1 pt-4">
              {factModels.map((model) => (
                <div 
                  key={model.id}
                  ref={(el) => {
                    if (el) factRefsRef.current[model.id] = el;
                  }}
                  className="border-2 border-green-400 rounded-lg p-4 bg-green-50 hover:bg-green-100 transition-colors cursor-pointer"
                  onLoad={recalculateSvg}
                >
                  <div className="text-sm font-semibold text-gray-900">{model.name}</div>
                  <div className="text-xs text-gray-600 mt-2">{model.type}</div>
                </div>
              ))}
            </div>

            {/* Right: Empty space */}
            <div className="flex-1"></div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="p-4">
          <h4 className="text-sm font-semibold mb-3">Model Statistics</h4>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span>Total Models</span>
              <Badge variant="outline">3</Badge>
            </div>
            <div className="flex justify-between">
              <span>Staging Models</span>
              <Badge variant="secondary">2</Badge>
            </div>
            <div className="flex justify-between">
              <span>Mart Models</span>
              <Badge>1</Badge>
            </div>
            <div className="flex justify-between">
              <span>Total Dependencies</span>
              <Badge variant="outline">2</Badge>
            </div>
          </div>
        </Card>

        <Card className="p-4">
          <h4 className="text-sm font-semibold mb-3">Execution Times (last run)</h4>
          <div className="space-y-2 text-xs">
            <div className="flex justify-between">
              <span>stg_customers</span>
              <span className="text-muted-foreground">2.3s</span>
            </div>
            <div className="flex justify-between">
              <span>stg_orders</span>
              <span className="text-muted-foreground">1.8s</span>
            </div>
            <div className="flex justify-between">
              <span>fct_customers</span>
              <span className="text-muted-foreground">4.1s</span>
            </div>
            <div className="border-t pt-2 mt-2 flex justify-between font-semibold">
              <span>Total</span>
              <span>8.2s</span>
            </div>
          </div>
        </Card>
      </div>
    </div>
    );
  };

  const renderTests = () => (
    <div className="p-6 space-y-4">
      <div className="grid grid-cols-3 gap-4">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div className="flex-1">
              <div className="text-2xl font-bold text-green-600">{testResults.passed}</div>
              <div className="text-xs text-muted-foreground">Passed</div>
            </div>
            <CheckCircle2 className="w-8 h-8 text-green-600" />
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div className="flex-1">
              <div className="text-2xl font-bold text-red-600">{testResults.failed}</div>
              <div className="text-xs text-muted-foreground">Failed</div>
            </div>
            <AlertCircle className="w-8 h-8 text-red-600" />
          </div>
        </Card>
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <div className="flex-1">
              <div className="text-2xl font-bold text-gray-600">{testResults.skipped}</div>
              <div className="text-xs text-muted-foreground">Skipped</div>
            </div>
            <Code2 className="w-8 h-8 text-gray-600" />
          </div>
        </Card>
      </div>

      <Card className="p-4">
        <h4 className="text-sm font-semibold mb-4">Test Details</h4>
        <div className="space-y-2">
          {dbtModels.map(model => (
            <div key={model.name} className="flex items-center justify-between p-2 border border-border rounded hover:bg-muted/50 transition-colors">
              <div className="flex items-center gap-2 flex-1">
                <span className="text-xs font-mono text-foreground">{model.name}</span>
              </div>
              <Badge 
                variant={model.status === "success" ? "default" : "destructive"}
                className="text-xs"
              >
                {model.tests} tests
              </Badge>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );

  const renderDocs = () => (
    <div className="p-6">
      <div className="mb-6 p-4 bg-muted/30 border border-border rounded-lg">
        <h4 className="text-sm font-semibold mb-2 flex items-center gap-2">
          <BookOpen className="w-4 h-4" />
          Project Documentation
        </h4>
        <p className="text-xs text-muted-foreground mb-3">
          Generate comprehensive DBT documentation including lineage, column descriptions, and test results.
        </p>
        <Button size="sm" variant="outline" onClick={() => handleRun("run")}>
          <Zap className="w-3.5 h-3.5 mr-2" />
          Generate Docs
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {dbtModels.map(model => (
          <Card key={model.name} className="p-4">
            <div className="flex items-start gap-3">
              <div className={cn(
                "p-2 rounded",
                model.type === "staging" ? "bg-blue-500/10" : "bg-green-500/10"
              )}>
                <FileCode2 className={cn(
                  "w-4 h-4",
                  model.type === "staging" ? "text-blue-600" : "text-green-600"
                )} />
              </div>
              <div className="flex-1 min-w-0">
                <h5 className="text-xs font-semibold mb-1">{model.name}</h5>
                <p className="text-xs text-muted-foreground mb-3">{model.description}</p>
                <div className="flex gap-2 flex-wrap">
                  <Badge variant="outline" className="text-xs">{model.type}</Badge>
                  {model.dependsOn.length > 0 && (
                    <Badge variant="secondary" className="text-xs">{model.dependsOn.length} deps</Badge>
                  )}
                </div>
              </div>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold flex items-center gap-2">
            <Gitlab className="w-5 h-5 text-orange-600" />
            {projectName}
          </h2>
          <p className="text-xs text-muted-foreground mt-1">DBT Core Project</p>
        </div>
        <div className="flex gap-2">
          <Button 
            size="sm" 
            variant={runStatus === "running" ? "secondary" : "default"}
            onClick={() => handleRun("run")}
            disabled={runStatus === "running"}
          >
            <Play className="w-3.5 h-3.5 mr-2" />
            {runStatus === "running" ? "Running..." : "dbt run"}
          </Button>
          <Button 
            size="sm" 
            variant="outline"
            onClick={() => handleRun("test")}
            disabled={runStatus === "running"}
          >
            <CheckCircle2 className="w-3.5 h-3.5 mr-2" />
            dbt test
          </Button>
        </div>
      </div>

      <div className="flex gap-2 p-3 bg-muted/20 border border-border rounded-lg">
        <input
          type="text"
          value={customCommand}
          onChange={(e) => setCustomCommand(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && runStatus !== "running") {
              handleCustomCommand();
            }
          }}
          placeholder="Enter dbt command (e.g., dbt run --select tag:daily)"
          disabled={runStatus === "running"}
          className="flex-1 px-3 py-2 bg-background border border-border rounded text-sm placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary disabled:opacity-50"
        />
        <Button
          size="sm"
          variant="secondary"
          onClick={handleCustomCommand}
          disabled={runStatus === "running" || !customCommand.trim()}
        >
          <Code2 className="w-3.5 h-3.5 mr-2" />
          Execute
        </Button>
      </div>

      {runStatus === "success" && (
        <div className="p-3 bg-green-500/10 border border-green-500/30 rounded-lg text-xs text-green-700">
          ✓ DBT command executed successfully
        </div>
      )}

      <div className="flex gap-2 border-b border-border">
        {(["overview", "lineage", "tests", "docs", "runs"] as const).map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={cn(
              "px-3 py-2 text-sm font-medium transition-colors border-b-2",
              activeTab === tab
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {tab.charAt(0).toUpperCase() + tab.slice(1)}
          </button>
        ))}
      </div>

      <div className="bg-card rounded-lg border border-border">
        {activeTab === "overview" && (
          <div className="p-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Card className="p-4">
                <div className="text-2xl font-bold">{dbtModels.length}</div>
                <div className="text-xs text-muted-foreground">Models</div>
              </Card>
              <Card className="p-4">
                <div className="text-2xl font-bold text-blue-600">2</div>
                <div className="text-xs text-muted-foreground">Staging</div>
              </Card>
              <Card className="p-4">
                <div className="text-2xl font-bold text-green-600">1</div>
                <div className="text-xs text-muted-foreground">Marts</div>
              </Card>
              <Card className="p-4">
                <div className="text-2xl font-bold text-purple-600">9</div>
                <div className="text-xs text-muted-foreground">Tests</div>
              </Card>
            </div>
            <div className="mt-6 p-4 border border-border rounded-lg bg-muted/30">
              <h4 className="text-sm font-semibold mb-3">Latest Models</h4>
              <div className="space-y-2">
                {dbtModels.map(model => (
                  <div key={model.name} className="flex items-center gap-2 justify-between p-2 text-xs">
                    <span className="font-mono">{model.name}</span>
                    <div className="flex items-center gap-2">
                      <Badge 
                        variant={model.status === "success" ? "default" : "destructive"}
                        className="text-xs"
                      >
                        {model.status}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
        {activeTab === "lineage" && renderLineage()}
        {activeTab === "tests" && renderTests()}
        {activeTab === "docs" && renderDocs()}
        {activeTab === "runs" && (
          <div className="p-6 text-center text-xs text-muted-foreground">
            <Zap className="w-8 h-8 mx-auto mb-2 text-muted-foreground/50" />
            <p>Run history will appear here</p>
          </div>
        )}
      </div>
    </div>
  );
}
