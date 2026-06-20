import { useState, useMemo, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from "@/components/ui/resizable";
import {
  Code2, Play, CheckCircle2, AlertCircle, GitBranch, FileJson,
  BarChart3, Settings, Copy, Download, ChevronLeft, Network, Terminal,
  FileText, File, Braces, FileCode, ArrowRight, Zap, Sparkles,
  Command, X, Database, Eye, Variable
} from "lucide-react";
import { cn } from "@/lib/utils";
import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter } from "@codemirror/view";
import { EditorState } from "@codemirror/state";
import { sql } from "@codemirror/lang-sql";
import { yaml } from "@codemirror/lang-yaml";
import { json } from "@codemirror/lang-json";
import { markdown } from "@codemirror/lang-markdown";
import { defaultKeymap, indentWithTab } from "@codemirror/commands";
import { syntaxHighlighting, defaultHighlightStyle, bracketMatching } from "@codemirror/language";
import { closeBrackets, autocompletion } from "@codemirror/autocomplete";

interface DbtFile {
  name: string;
  path: string;
  content: string;
  type: "model" | "test" | "macro" | "snapshot" | "analysis" | "config";
  materialized?: "view" | "table" | "incremental";
}

interface Props {
  files: Array<{ name: string; path: string; content: string; type: any }>;
  activeFile: { name: string; path: string; content: string; type: any };
  projectName: string;
  onSelectFile: (file: { name: string; path: string; content: string; type: any }) => void;
  onCloseFile: (file: { name: string; path: string; content: string; type: any }) => void;
  catalogFiles?: Array<{ name: string; content: string }>;
}

// Light theme for CodeMirror (clean white theme)
const lightTheme = EditorView.theme({
  ".cm-content": { color: "#333333", backgroundColor: "#ffffff" },
  ".cm-gutters": { backgroundColor: "#f5f5f5", color: "#999999" },
  ".cm-activeLineGutter": { backgroundColor: "#efefef" },
  ".cm-cursor": { borderLeftColor: "#333333" },
  ".cm-selectionBackground": { backgroundColor: "#d4d4ff" },
  "&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground": { backgroundColor: "#d4d4ff" },
  ".cm-linenumber": { color: "#999999" },
  ".cm-matchingBracket": { backgroundColor: "#e0e0e0", outline: "1px solid #cccccc" },
}, { dark: false });

// Parse DBT dependencies from file content
const parseDbtDependencies = (content: string) => {
  const dependencies: Array<{ name: string; type: "model" | "source" }> = [];
  
  const refMatches = content.matchAll(/ref\(['"]([^'"]+)['"]\)/g);
  for (const match of refMatches) {
    dependencies.push({ name: match[1], type: "model" });
  }
  
  const sourceMatches = content.matchAll(/source\(['"]([^'"]+)['"],\s*['"]([^'"]+)['"]\)/g);
  for (const match of sourceMatches) {
    dependencies.push({ name: `${match[1]}.${match[2]}`, type: "source" });
  }
  
  return Array.from(new Map(dependencies.map(d => [d.name, d])).values());
};

// Extract materialization config
const extractMaterialization = (content: string): "view" | "table" | "incremental" => {
  if (content.includes("materialized='table'") || content.includes('materialized="table"')) {
    return "table";
  } else if (content.includes("materialized='incremental'") || content.includes('materialized="incremental"')) {
    return "incremental";
  }
  return "view";
};

// Find files that depend on the current file
const findDependents = (currentFileName: string, catalogFiles?: Array<{ name: string; content: string }>) => {
  if (!catalogFiles || catalogFiles.length === 0) return [];
  
  const modelName = currentFileName.split('.')[0];
  const dependents: Array<{ name: string; type: "model" | "source" }> = [];
  
  for (const file of catalogFiles) {
    if (file.name === currentFileName) continue;
    if (file.content.includes(`ref('${modelName}')`)) {
      dependents.push({ name: file.name.split('.')[0], type: "model" });
    }
  }
  
  return Array.from(new Map(dependents.map(d => [d.name, d])).values());
};

export default function DbtFileEditor({ files, activeFile, projectName, onSelectFile, onCloseFile, catalogFiles }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  
  const defaultContent = (): string => {
    const name = activeFile.name.toLowerCase();
    if (name.includes("dbt_project.yml")) {
      return `name: '${projectName.toLowerCase().replace(/[^a-z0-9_]/g, '_')}'
version: '1.0.0'
config-version: 2
profile: '${projectName.toLowerCase().replace(/[^a-z0-9_]/g, '_')}'
model-paths: ["models"]
analysis-paths: ["analyses"]
test-paths: ["tests"]`;
    } else if (name === "packages.yml") {
      return `packages:
  - package: dbt-labs/dbt_utils
    version: 1.1.1`;
    } else if (name.endsWith(".sql")) {
      return activeFile.content || `-- ${activeFile.name}
{{ config(materialized='table') }}
select * from {{ ref('customers') }}`;
    } else if (name.endsWith(".yml") || name.endsWith(".yaml")) {
      return activeFile.content || `version: 2
sources:
  - name: raw_data
    database: postgres
    schema: raw`;
    } else if (name.endsWith(".md")) {
      return activeFile.content || `# ${activeFile.name}`;
    }
    return activeFile.content || `# ${activeFile.name}`;
  };

  const [content, setContent] = useState(activeFile.content || defaultContent());
  const [resultTab, setResultTab] = useState<string>("results");
  const [executionStatus, setExecutionStatus] = useState<"idle" | "running" | "success" | "error">("idle");
  const [dbtCommand, setDbtCommand] = useState("");
  const [commandOutput, setCommandOutput] = useState<string[]>([
    "$ dbt --version",
    "Core: 1.7.0",
    "Plugins:",
    "  - postgres: 1.7.0 ✓",
    "",
    "$ Ready to execute DBT commands...",
  ]);

  // Update content when file changes
  useEffect(() => {
    const newContent = activeFile.content || defaultContent();
    setContent(newContent);
    
    // Update CodeMirror if view exists
    if (viewRef.current) {
      viewRef.current.dispatch({
        changes: {
          from: 0,
          to: viewRef.current.state.doc.length,
          insert: newContent
        }
      });
    }
  }, [activeFile.name, activeFile.content]);

  const getLanguageMode = (fileName: string) => {
    const lower = fileName.toLowerCase();
    if (lower.endsWith(".sql")) return "sql";
    if (lower.endsWith(".yml") || lower.endsWith(".yaml")) return "yaml";
    if (lower.endsWith(".json")) return "json";
    if (lower.endsWith(".md")) return "markdown";
    return "sql";
  };

  const language = getLanguageMode(activeFile.name);

  const getFileIcon = (fileName: string) => {
    const lower = fileName.toLowerCase();
    if (lower.endsWith(".sql")) return <Code2 className="w-4 h-4 text-blue-500" />;
    if (lower.endsWith(".yml") || lower.endsWith(".yaml")) return <FileText className="w-4 h-4 text-orange-500" />;
    if (lower.endsWith(".json")) return <Braces className="w-4 h-4 text-yellow-500" />;
    if (lower.endsWith(".md")) return <FileCode className="w-4 h-4 text-purple-500" />;
    return <File className="w-4 h-4" />;
  };

  // Initialize CodeMirror editor
  useEffect(() => {
    if (!containerRef.current) return;

    const getLangExtension = () => {
      switch (language) {
        case "yaml": return yaml();
        case "json": return json();
        case "markdown": return markdown();
        default: return sql();
      }
    };

    const state = EditorState.create({
      doc: content,
      extensions: [
        lineNumbers(),
        highlightActiveLine(),
        highlightActiveLineGutter(),
        bracketMatching(),
        closeBrackets(),
        autocompletion(),
        syntaxHighlighting(defaultHighlightStyle),
        getLangExtension(),
        lightTheme,
        keymap.of([...defaultKeymap, [{ key: "Tab", run: indentWithTab }]]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            setContent(update.state.doc.toString());
          }
        }),
      ],
    });

    const view = new EditorView({ state, parent: containerRef.current });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, [language, content]);

  // Lineage data
  const lineageData = useMemo(() => {
    if (!content || activeFile.type !== "model") {
      return { dependencies: [], dependents: [] };
    }
    
    const dependencies = parseDbtDependencies(content);
    const dependents = catalogFiles && catalogFiles.length > 0 
      ? findDependents(activeFile.name, catalogFiles)
      : [];
    
    return { dependencies, dependents };
  }, [content, activeFile.type, activeFile.name, catalogFiles]);

  // Mock CSV data
  const csvData = [
    { id: 1, first_name: "John", last_name: "Doe", email: "john@example.com", created_at: "2024-01-15" },
    { id: 2, first_name: "Jane", last_name: "Smith", email: "jane@example.com", created_at: "2024-01-16" },
    { id: 3, first_name: "Bob", last_name: "Wilson", email: "bob@example.com", created_at: "2024-01-17" },
  ];

  // Mock test results
  const testResults = [
    { name: "not_null_id", status: "passed" as const, duration: "0.23s" },
    { name: "unique_id", status: "passed" as const, duration: "0.18s" },
    { name: "relationships_customer_id", status: "passed" as const, duration: "0.31s" },
  ];

  // Mock compiled code
  const compiledCode = `-- Compiled DBT Model
-- Original: ${activeFile.name}

select
    id,
    first_name,
    last_name,
    email,
    created_at
from "postgres"."public"."customers"
where deleted_at is null`;

  // DBT variables
  const dbtVariables = {
    "start_date": "2024-01-01",
    "end_date": "2024-12-31",
    "environment": "prod",
    "run_timestamp": "2024-06-01T11:00:00Z"
  };

  // Export results as CSV
  const handleExportResults = () => {
    const headers = Object.keys(csvData[0]);
    const csvContent = [
      headers.join(","),
      ...csvData.map(row => headers.map(h => row[h as keyof typeof row]).join(","))
    ].join("\n");
    
    const blob = new Blob([csvContent], { type: "text/csv" });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `export_analyse__dbt.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  };

  const handleRun = (action: "run" | "test" | "build" | "compile") => {
    setExecutionStatus("running");
    const commands: Record<string, string> = {
      run: `dbt run --select +${activeFile.name.split('.')[0]}`,
      test: `dbt test --models ${activeFile.name.split('.')[0]}`,
      build: `dbt build --select +${activeFile.name.split('.')[0]}`,
      compile: `dbt compile --select ${activeFile.name.split('.')[0]}`
    };
    
    setCommandOutput(prev => [
      ...prev,
      "",
      `$ ${commands[action]}`,
      "Running dbt command...",
      "[1/2] Starting compilation..."
    ]);
    
    setTimeout(() => {
      setCommandOutput(prev => [
        ...prev,
        "[2/2] Compilation complete!",
        "✓ Success - Model compiled in 0.45s",
        "Rows affected: 1,234",
        ""
      ]);
      setExecutionStatus("success");
      setResultTab("results");
    }, 2000);
  };

  const handleCommandSubmit = () => {
    if (!dbtCommand.trim()) return;
    
    setExecutionStatus("running");
    setCommandOutput(prev => [
      ...prev,
      "",
      `$ ${dbtCommand}`,
      "Executing custom command...",
      "[1/2] Starting execution...",
    ]);
    
    setTimeout(() => {
      setCommandOutput(prev => [
        ...prev,
        "[2/2] Execution complete!",
        `✓ Success - Command executed in 0.67s`,
        ""
      ]);
      setExecutionStatus("success");
      setDbtCommand("");
      setResultTab("results");
    }, 2000);
  };

  const copyToClipboard = () => {
    navigator.clipboard.writeText(content);
  };

  return (
    <div className="h-screen flex flex-col bg-background">
      {/* Top Navigation */}
      <div className="border-b border-border bg-card px-4 py-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => onCloseFile(activeFile)}>
            <ChevronLeft className="w-4 h-4" />
          </Button>
          <span className="text-sm text-muted-foreground">
            {projectName} &gt; {activeFile.path || activeFile.name}
          </span>
        </div>
        <Badge variant="outline" className="text-xs">
          {extractMaterialization(content)}
        </Badge>
      </div>

      {/* File Tabs */}
      <div className="border-b border-border bg-muted/30 flex items-center px-2 h-10 gap-0.5 overflow-x-auto">
        {files.map((file) => (
          <div
            key={`${file.path || file.name}`}
            onClick={() => onSelectFile(file)}
            className={cn(
              "flex items-center gap-1 px-3 py-1.5 rounded-t border border-b-0 cursor-pointer transition-all whitespace-nowrap",
              activeFile.name === file.name && activeFile.path === file.path
                ? "bg-card border-border"
                : "bg-muted/50 border-border/50 hover:bg-muted"
            )}
          >
            {getFileIcon(file.name)}
            <span className="text-xs font-medium">{file.name}</span>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onCloseFile(file);
              }}
              className="ml-1 opacity-50 hover:opacity-100"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        ))}
      </div>

      {/* Main Content with Resizable Panels */}
      <div className="flex-1 flex flex-col overflow-hidden">
        <ResizablePanelGroup direction="vertical">
          {/* Editor Panel */}
          <ResizablePanel defaultSize={65} minSize={30}>
            <div className="h-full flex flex-col overflow-hidden bg-muted/20">
              {/* Toolbar */}
              <div className="flex items-center gap-2 px-4 py-2 border-b border-border bg-card flex-wrap">
                <Button size="sm" onClick={() => handleRun("run")} disabled={executionStatus === "running"} className="gap-2 bg-green-600 hover:bg-green-700">
                  <Play className="w-3.5 h-3.5" />
                  {executionStatus === "running" ? "Running..." : "dbt run"}
                </Button>
                <Button size="sm" variant="outline" onClick={() => handleRun("test")} disabled={executionStatus === "running"}>
                  dbt test
                </Button>
                <Button size="sm" variant="outline" onClick={() => handleRun("build")} disabled={executionStatus === "running"}>
                  dbt build
                </Button>
                <Button size="sm" variant="outline" onClick={() => handleRun("compile")} disabled={executionStatus === "running"}>
                  dbt compile
                </Button>
                <div className="border-l border-border h-5 mx-2" />
                <Button size="sm" variant="ghost" onClick={copyToClipboard}>
                  <Copy className="w-3.5 h-3.5 mr-1" />
                  Copy
                </Button>
                <Button size="sm" variant="ghost" onClick={handleExportResults}>
                  <Download className="w-3.5 h-3.5 mr-1" />
                  Export
                </Button>
              </div>

              {/* Code Editor */}
              <div ref={containerRef} className="flex-1 overflow-hidden [&_.cm-editor]:h-full" />
            </div>
          </ResizablePanel>

          <ResizableHandle withHandle />

          {/* Result Tabs & Console Panel */}
          <ResizablePanel defaultSize={35} minSize={20}>
            <div className="h-full flex flex-col border-t border-border bg-card">
              <Tabs value={resultTab} onValueChange={setResultTab} className="flex flex-col h-full">
                <TabsList className="w-full justify-start rounded-none border-b bg-muted/30 p-0 h-10 overflow-x-auto">
                  <TabsTrigger value="results" className="rounded-none text-xs gap-1.5 px-3">
                    <BarChart3 className="w-3.5 h-3.5" />
                    Results
                  </TabsTrigger>
                  <TabsTrigger value="tests" className="rounded-none text-xs gap-1.5 px-3">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Tests
                  </TabsTrigger>
                  <TabsTrigger value="compiled" className="rounded-none text-xs gap-1.5 px-3">
                    <FileJson className="w-3.5 h-3.5" />
                    Compiled
                  </TabsTrigger>
                  <TabsTrigger value="lineage" className="rounded-none text-xs gap-1.5 px-3">
                    <Network className="w-3.5 h-3.5" />
                    Lineage
                  </TabsTrigger>
                  <TabsTrigger value="models" className="rounded-none text-xs gap-1.5 px-3">
                    <Database className="w-3.5 h-3.5" />
                    Models
                  </TabsTrigger>
                  <TabsTrigger value="sources" className="rounded-none text-xs gap-1.5 px-3">
                    <Eye className="w-3.5 h-3.5" />
                    Sources
                  </TabsTrigger>
                  <TabsTrigger value="variables" className="rounded-none text-xs gap-1.5 px-3">
                    <Variable className="w-3.5 h-3.5" />
                    Variables
                  </TabsTrigger>
                  <TabsTrigger value="console" className="rounded-none text-xs gap-1.5 px-3">
                    <Terminal className="w-3.5 h-3.5" />
                    Console
                  </TabsTrigger>
                </TabsList>

                {/* Results Tab */}
                <TabsContent value="results" className="flex-1 overflow-auto m-0 p-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold">Preview CSV (1,234 rows)</h3>
                      <Button size="sm" onClick={handleExportResults} className="gap-1">
                        <Download className="w-3.5 h-3.5" />
                        Export CSV
                      </Button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="text-xs border-collapse w-full">
                        <thead>
                          <tr className="border-b border-border">
                            <th className="border border-border px-2 py-1 text-left bg-muted/50">id</th>
                            <th className="border border-border px-2 py-1 text-left bg-muted/50">first_name</th>
                            <th className="border border-border px-2 py-1 text-left bg-muted/50">last_name</th>
                            <th className="border border-border px-2 py-1 text-left bg-muted/50">email</th>
                            <th className="border border-border px-2 py-1 text-left bg-muted/50">created_at</th>
                          </tr>
                        </thead>
                        <tbody>
                          {csvData.map((row, idx) => (
                            <tr key={idx} className="border-b border-border hover:bg-muted/30">
                              <td className="border border-border px-2 py-1">{row.id}</td>
                              <td className="border border-border px-2 py-1">{row.first_name}</td>
                              <td className="border border-border px-2 py-1">{row.last_name}</td>
                              <td className="border border-border px-2 py-1 truncate">{row.email}</td>
                              <td className="border border-border px-2 py-1">{row.created_at}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </TabsContent>

                {/* Tests Tab */}
                <TabsContent value="tests" className="flex-1 overflow-auto m-0 p-4">
                  <div className="space-y-2">
                    <h3 className="text-sm font-semibold">Test Results ({testResults.length})</h3>
                    {testResults.map((test, idx) => (
                      <div key={idx} className="p-2.5 bg-green-50 border border-green-200 rounded-md">
                        <div className="flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-green-600" />
                          <span className="text-xs font-mono font-semibold text-green-900">{test.name}</span>
                          <Badge variant="outline" className="text-xs text-green-700">{test.status}</Badge>
                          <span className="text-xs text-green-600 ml-auto">{test.duration}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </TabsContent>

                {/* Compiled Code Tab */}
                <TabsContent value="compiled" className="flex-1 overflow-auto m-0 p-4">
                  <div className="bg-muted rounded p-3 font-mono text-xs overflow-auto max-h-full whitespace-pre-wrap break-words">
                    {compiledCode}
                  </div>
                </TabsContent>

                {/* Lineage Tab */}
                <TabsContent value="lineage" className="flex-1 overflow-auto m-0 p-4">
                  <div className="space-y-4">
                    <div className="flex items-center justify-center gap-4 flex-wrap">
                      <div className="flex flex-col gap-2">
                        {lineageData.dependencies.map(dep => (
                          <div key={dep.name} className="px-3 py-1.5 bg-blue-500/10 border border-blue-500/20 rounded text-xs font-mono">
                            {dep.name}
                          </div>
                        ))}
                      </div>
                      {lineageData.dependencies.length > 0 && <ArrowRight className="w-4 h-4 text-muted-foreground" />}
                      <div className="px-4 py-2 bg-amber-500/10 border border-amber-500/20 rounded font-mono text-xs font-semibold">
                        {activeFile.name}
                      </div>
                      {lineageData.dependents.length > 0 && <ArrowRight className="w-4 h-4 text-muted-foreground" />}
                      <div className="flex flex-col gap-2">
                        {lineageData.dependents.map(dep => (
                          <div key={dep.name} className="px-3 py-1.5 bg-green-500/10 border border-green-500/20 rounded text-xs font-mono">
                            {dep.name}
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="flex items-center justify-center pt-4 border-t border-border">
                      <Badge variant="outline" className="text-xs">
                        {lineageData.dependencies.length} upstream + {lineageData.dependents.length} downstream
                      </Badge>
                    </div>
                  </div>
                </TabsContent>

                {/* Models Tab */}
                <TabsContent value="models" className="flex-1 overflow-auto m-0 p-4">
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold flex items-center gap-2">
                      <Database className="w-4 h-4" />
                      Available Models
                    </h3>
                    <div className="space-y-2 text-xs">
                      <div className="p-2 bg-muted rounded cursor-pointer hover:bg-muted/80">
                        <div className="font-mono font-semibold">stg_customers</div>
                        <div className="text-muted-foreground">staging {`>`} customers</div>
                      </div>
                      <div className="p-2 bg-muted rounded cursor-pointer hover:bg-muted/80">
                        <div className="font-mono font-semibold">stg_orders</div>
                        <div className="text-muted-foreground">staging {`>`} orders</div>
                      </div>
                      <div className="p-2 bg-blue-50 border border-blue-200 rounded">
                        <div className="font-mono font-semibold text-blue-900">fct_customers</div>
                        <div className="text-blue-700">marts {`>`} fact</div>
                      </div>
                    </div>
                  </div>
                </TabsContent>

                {/* Sources Tab */}
                <TabsContent value="sources" className="flex-1 overflow-auto m-0 p-4">
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold flex items-center gap-2">
                      <Eye className="w-4 h-4" />
                      Data Sources
                    </h3>
                    <div className="space-y-2 text-xs">
                      <div className="p-2 bg-orange-50 border border-orange-200 rounded">
                        <div className="font-mono font-semibold text-orange-900">raw.customers</div>
                        <div className="text-orange-700 text-xs">database: postgres | schema: raw | rows: 1,234</div>
                      </div>
                      <div className="p-2 bg-orange-50 border border-orange-200 rounded">
                        <div className="font-mono font-semibold text-orange-900">raw.orders</div>
                        <div className="text-orange-700 text-xs">database: postgres | schema: raw | rows: 5,678</div>
                      </div>
                    </div>
                  </div>
                </TabsContent>

                {/* Variables Tab */}
                <TabsContent value="variables" className="flex-1 overflow-auto m-0 p-4">
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold flex items-center gap-2">
                      <Variable className="w-4 h-4" />
                      DBT Variables
                    </h3>
                    <div className="space-y-1.5 text-xs font-mono">
                      {Object.entries(dbtVariables).map(([key, value]) => (
                        <div key={key} className="p-1.5 bg-muted rounded flex items-center justify-between">
                          <span className="text-muted-foreground">{key}:</span>
                          <span className="font-semibold">{String(value)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </TabsContent>

                {/* Console Tab */}
                <TabsContent value="console" className="flex-1 overflow-auto m-0 p-0 flex flex-col">
                  <div className="flex-1 overflow-auto bg-white text-gray-800 p-4 font-mono text-xs space-y-0.5 border border-gray-200">
                    {commandOutput.map((line, idx) => (
                      <div key={idx} className={cn(
                        "text-gray-800",
                        line.startsWith("$") && "text-blue-600 font-semibold",
                        line.includes("✓") && "text-green-600",
                        line.includes("Error") && "text-red-600",
                        line.includes("Warning") && "text-yellow-600"
                      )}>
                        {line}
                      </div>
                    ))}
                  </div>
                </TabsContent>
              </Tabs>

              {/* Command Input Bar */}
              <div className="border-t border-border bg-muted/30 px-4 py-3 flex items-center gap-2 flex-wrap">
                <input
                  type="text"
                  placeholder="Type a DBT command, ex: dbt run --select +stg_customers --full-refresh"
                  value={dbtCommand}
                  onChange={(e) => setDbtCommand(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleCommandSubmit()}
                  className="flex-1 min-w-[200px] px-3 py-1.5 bg-background border border-border rounded text-xs focus:outline-none focus:ring-2 focus:ring-ring"
                />
                <Button 
                  size="sm" 
                  onClick={handleCommandSubmit}
                  disabled={!dbtCommand.trim() || executionStatus === "running"}
                  className="gap-1"
                >
                  <Terminal className="w-3.5 h-3.5" />
                  {executionStatus === "running" ? "Running..." : "Execute"}
                </Button>
              </div>
            </div>
          </ResizablePanel>
        </ResizablePanelGroup>
      </div>
    </div>
  );
}
