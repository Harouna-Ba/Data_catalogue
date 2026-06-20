import { useState, useMemo, useCallback, useEffect } from "react";
import AppLayout from "@/components/AppLayout";
import { useApp, type PipelineStep, type JobSchedule, type JobRunRecord } from "@/context/AppContext";
import { useDataSources } from "@/hooks/useDataSources";
import DataSourceManager from "@/components/bi/DataSourceManager";
import { toast } from "@/hooks/use-toast";
import { executeNotebookJob, pollNotebookJobStatus, fetchNotebookJobResult } from "@/integrations/executor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Progress } from "@/components/ui/progress";
import {
  Plus,
  Play,
  GitBranch,
  BatteryCharging,
  Database,
  Filter,
  Code2,
  Download,
  FileCode2,
  Zap,
  Trash2,
  CheckCircle2,
  Loader2,
  XCircle,
  Link2Off,
  Settings,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { cn } from "@/lib/utils";
import PipelineGraph from "@/components/pipeline/PipelineGraph";
import StepConfigurator from "@/components/pipeline/StepConfigurator";
import alasql from "alasql";
import EdgesPanel from "@/components/pipeline/EdgesPanel";
import { ResizablePanelGroup, ResizablePanel, ResizableHandle } from "@/components/ui/resizable";

const STEP_TYPES: Array<{ type: PipelineStep["type"]; label: string; icon: typeof Database; color: string }> = [
  { type: "source", label: "Source", icon: Database, color: "text-[hsl(var(--info))]" },
  { type: "transform", label: "Transform", icon: Filter, color: "text-[hsl(var(--warning))]" },
  { type: "query", label: "SQL Query", icon: Code2, color: "text-primary" },
  { type: "python", label: "Python", icon: FileCode2, color: "text-[hsl(var(--warning))]" },
  { type: "spark", label: "Spark", icon: Zap, color: "text-primary" },
  { type: "export", label: "Export", icon: Download, color: "text-[hsl(var(--success))]" },
  { type: "pipeline", label: "Pipeline", icon: GitBranch, color: "text-[hsl(var(--info))]" },
];

const makeId = () => (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function" ? crypto.randomUUID() : `id_${Math.random().toString(36).slice(2, 9)}`);

function getNextPosition(steps: PipelineStep[]) {
  if (steps.length === 0) return { x: 60, y: 180 };
  const last = steps[steps.length - 1];
  return { x: last.position.x + 320, y: last.position.y };
}

function getStatusLabel(status: PipelineStep["status"]) {
  if (status === "running") return "En cours";
  if (status === "success") return "Terminé";
  if (status === "failed") return "Échoué";
  return "En attente";
}

function getStepLabel(type: PipelineStep["type"]) {
  const found = STEP_TYPES.find((item) => item.type === type);
  return found?.label || type;
}

function buildPythonNotebookPayload(code: string, inputRows?: any[]) {
  const preambleLines = ["import pandas as pd"];
  if (inputRows) {
    preambleLines.push(`input_rows = ${JSON.stringify(inputRows)}`);
    preambleLines.push("df_input = pd.DataFrame(input_rows)");
  }
  return {
    id: makeId(),
    name: "python-execution",
    cells: [
      {
        language: "python",
        code: `${preambleLines.join("\n\n")}\n\n${code}`,
      },
    ],
  };
}

function buildSparkNotebookPayload(sql: string, inputRows: any[]) {
  const normalizedSql = sql.replace(/\?/g, "input_table");
  return {
    id: makeId(),
    name: "spark-execution",
    cells: [
      {
        language: "python",
        code: `import pandas as pd\nimport duckdb\ninput_rows = ${JSON.stringify(inputRows)}\ndf_input = pd.DataFrame(input_rows)\nduckdb.register("input_table", df_input)\nresult = duckdb.sql(${JSON.stringify(normalizedSql)}).to_df()`,
      },
    ],
  };
}

function deriveExportFileName(step: PipelineStep, steps: PipelineStep[]) {
  const fmt = step.config?.format || "csv";
  const candidate =
    step.config?.name ||
    step.config?.datasetName ||
    step.config?.notebookName ||
    steps.find((s) => s.connections.includes(step.id) && (s.config?.datasetName || s.config?.notebookName))?.config?.datasetName ||
    steps.find((s) => s.connections.includes(step.id) && s.config?.notebookName)?.config?.notebookName ||
    step.label ||
    "export";
  const base = String(candidate).replace(/\.[^.]+$/, "");
  return `${base}.${fmt}`;
}

function getParentSteps(step: PipelineStep, steps: PipelineStep[]) {
  return steps.filter((parent) => parent.connections.includes(step.id));
}

function topoSortSteps(steps: PipelineStep[]) {
  const inDegree = new Map<string, number>();
  const adj = new Map<string, string[]>();
  steps.forEach((step) => {
    inDegree.set(step.id, 0);
    adj.set(step.id, []);
  });
  steps.forEach((step) => {
    step.connections.forEach((targetId) => {
      adj.get(step.id)?.push(targetId);
      inDegree.set(targetId, (inDegree.get(targetId) || 0) + 1);
    });
  });
  const queue = steps.filter((step) => (inDegree.get(step.id) || 0) === 0).map((step) => step.id);
  const sorted: PipelineStep[] = [];
  while (queue.length > 0) {
    const id = queue.shift()!;
    const step = steps.find((s) => s.id === id);
    if (!step) continue;
    sorted.push(step);
    for (const neighbor of adj.get(id) || []) {
      inDegree.set(neighbor, (inDegree.get(neighbor) || 1) - 1);
      if (inDegree.get(neighbor) === 0) queue.push(neighbor);
    }
  }
  return sorted.length === steps.length ? sorted : steps;
}

function getCronForPreset(preset: JobSchedule["preset"]) {
  switch (preset) {
    case "every5m":
      return "*/5 * * * *";
    case "every15m":
      return "*/15 * * * *";
    case "hourly":
      return "0 * * * *";
    case "daily":
      return "0 0 * * *";
    case "weekly":
      return "0 0 * * 0";
    default:
      return "";
  }
}

function formatSchedule(schedule?: JobSchedule) {
  if (!schedule || !schedule.enabled) return "Désactivé";
  if (schedule.preset === "custom") {
    return schedule.cronExpression ? `Cron : ${schedule.cronExpression}` : "Cron personnalisé (à définir)";
  }
  return `Planifié : ${schedule.preset}`;
}

export default function Pipelines() {
  const { pipelines, addPipeline, updatePipeline, removePipeline, datasets, notebooks, runSqlAsync, addExportedFile, jobs, addJob, updateJob, removeJob, executePipeline } = useApp();
  const { sources, addSource, updateSource, deleteSource, testSource, fetchTables } = useDataSources();
  const [selectedId, setSelectedId] = useState<string | null>(() => pipelines[0]?.id || null);
  const [selectedStepId, setSelectedStepId] = useState<string | null>(null);


  useEffect(() => {
    if (!selectedId && pipelines.length > 0) {
      setSelectedId(pipelines[0].id);
      setSelectedStepId(null);
    }
  }, [pipelines, selectedId]);

  const selected = useMemo(() => pipelines.find((p) => p.id === selectedId) || null, [pipelines, selectedId]);
  const selectedStep = useMemo(() => selected?.steps.find((step) => step.id === selectedStepId) || null, [selected, selectedStepId]);
  const [pipelineName, setPipelineName] = useState(selected?.name || "");
  const [viewMode, setViewMode] = useState<"pipelines" | "jobs">("pipelines");
  const [selectedJobId, setSelectedJobId] = useState<string | null>(() => null);
  const selectedJob = useMemo(() => jobs.find((job) => job.id === selectedJobId) || null, [jobs, selectedJobId]);
  const [jobName, setJobName] = useState("");
  const [jobPipelineIds, setJobPipelineIds] = useState<string[]>([]);
  const [jobSchedulePreset, setJobSchedulePreset] = useState<JobSchedule["preset"]>("custom");
  const [jobCronExpression, setJobCronExpression] = useState("");
  const [jobEnabled, setJobEnabled] = useState(false);

  useEffect(() => {
    if (selected) {
      setPipelineName(selected.name);
    }
  }, [selected?.id, selected?.name]);

  useEffect(() => {
    if (viewMode === "jobs") {
      if (!selectedJobId && jobs.length > 0) {
        setSelectedJobId(jobs[0].id);
      } else if (selectedJobId && !jobs.some((job) => job.id === selectedJobId)) {
        setSelectedJobId(jobs[0]?.id || null);
      }
    }
  }, [viewMode, jobs, selectedJobId]);

  useEffect(() => {
    if (selectedJob) {
      setJobName(selectedJob.name);
      setJobPipelineIds(selectedJob.pipelineIds || []);
      setJobSchedulePreset(selectedJob.schedule?.preset || "custom");
      setJobCronExpression(selectedJob.schedule?.cronExpression || "");
      setJobEnabled(selectedJob.schedule?.enabled ?? false);
    } else {
      setJobName("");
      setJobPipelineIds([]);
      setJobSchedulePreset("custom");
      setJobCronExpression("");
      setJobEnabled(false);
    }
  }, [selectedJob]);

  useEffect(() => {
    if (selected && selected.steps.length > 0 && !selectedStepId) {
      setSelectedStepId(selected.steps[0].id);
    }
    if (selected && selectedStepId && !selected.steps.some((step) => step.id === selectedStepId)) {
      setSelectedStepId(selected.steps[0]?.id || null);
    }
  }, [selected, selectedStepId]);

  const createPipeline = useCallback(() => {
    const number = pipelines.length + 1;
    const pipeline = addPipeline(`Pipeline ${number}`);
    setSelectedId(pipeline.id);
    setSelectedStepId(null);
    toast({ title: "Pipeline créé", description: pipeline.name });
  }, [addPipeline, pipelines.length]);

  const createJob = useCallback(() => {
    const number = jobs.length + 1;
    const pipelineIds = selected ? [selected.id] : [];
    const job = addJob(`Job ${number}`, pipelineIds);
    setSelectedJobId(job.id);
    setViewMode("jobs");
    toast({ title: "Job créé", description: job.name });
  }, [addJob, jobs.length, selected]);

  const saveJob = useCallback(() => {
    if (!selectedJob) return;
    const cronExpression = jobSchedulePreset === "custom" ? jobCronExpression : getCronForPreset(jobSchedulePreset);
    const schedule: JobSchedule = {
      enabled: jobEnabled,
      preset: jobSchedulePreset,
      cronExpression,
      nextRun: jobEnabled ? new Date(Date.now() + 5 * 60 * 1000) : undefined,
    };
    updateJob(selectedJob.id, {
      name: jobName.trim() || selectedJob.name,
      pipelineIds: jobPipelineIds,
      schedule,
    });
    toast({ title: "Job enregistré", description: jobName || selectedJob.name });
  }, [jobCronExpression, jobEnabled, jobName, jobPipelineIds, jobSchedulePreset, selectedJob, updateJob]);

  const runJobNow = useCallback(async () => {
    if (!selectedJob) return;
    const totalPipelines = Math.max(selectedJob.pipelineIds.length, 1);
    let currentProgress = 0;
    let targetProgress = 0;
    updateJob(selectedJob.id, { status: "running", progress: 0 });

    const intervalId = window.setInterval(() => {
      if (currentProgress < targetProgress) {
        currentProgress = Math.min(targetProgress, currentProgress + 3);
      } else if (currentProgress < 100 && targetProgress === 100) {
        currentProgress = Math.min(100, currentProgress + 1);
      }
      updateJob(selectedJob.id, { progress: currentProgress });
    }, 120);

    let overallStatus: "success" | "failed" = "success";
    const pipelineResults = [] as JobRunRecord[0]["pipelineResults"];

    for (let index = 0; index < selectedJob.pipelineIds.length; index += 1) {
      const pipelineId = selectedJob.pipelineIds[index];
      const pipeline = pipelines.find((p) => p.id === pipelineId);
      targetProgress = Math.round(((index + 1) / totalPipelines) * 100);

      if (!pipeline) {
        pipelineResults.push({ pipelineId, status: "failed", error: "Pipeline introuvable" });
        overallStatus = "failed";
        continue;
      }

      const result = await executePipeline(pipelineId);
      pipelineResults.push({ pipelineId, status: result.status, error: result.error });
      if (result.status === "failed") overallStatus = "failed";
      updateJob(selectedJob.id, { progress: targetProgress });
    }

    window.clearInterval(intervalId);
    updateJob(selectedJob.id, {
      status: overallStatus,
      progress: 100,
      lastRun: new Date(),
      history: [...(selectedJob.history || []), {
        id: crypto.randomUUID(),
        startedAt: new Date(),
        finishedAt: new Date(),
        status: overallStatus,
        pipelineResults,
        logs: [],
      }],
    });
    toast({ title: "Job exécuté", description: `Statut : ${overallStatus}` });
  }, [executePipeline, pipelines, selectedJob, updateJob]);

  const deletePipeline = useCallback(() => {
    if (!selected) return;
    removePipeline(selected.id);
    setSelectedId(pipelines[0]?.id || null);
    setSelectedStepId(null);
    toast({ title: "Pipeline supprimé", description: selected.name });
  }, [pipelines, removePipeline, selected]);

  const addStep = useCallback(
    (type: PipelineStep["type"]) => {
      if (!selected) return;
      const step: PipelineStep = {
        id: makeId(),
        type,
        label: `${getStepLabel(type)} ${selected.steps.length + 1}`,
        status: "pending",
        position: getNextPosition(selected.steps),
        connections: [],
        config: type === "source" ? { sourceKind: "dataset" } : {},
      };
      updatePipeline(selected.id, { steps: [...selected.steps, step] });
      setSelectedStepId(step.id);
    },
    [selected, updatePipeline]
  );

  const removeStep = useCallback(
    (stepId: string) => {
      if (!selected) return;
      const nextSteps = selected.steps
        .filter((step) => step.id !== stepId)
        .map((step) => ({ ...step, connections: step.connections.filter((target) => target !== stepId) }));
      updatePipeline(selected.id, { steps: nextSteps });
      if (selectedStepId === stepId) setSelectedStepId(null);
    },
    [selected, selectedStepId, updatePipeline]
  );

  const updateStepConfig = useCallback(
    (stepId: string, config: Record<string, any>, label?: string) => {
      if (!selected) return;
      updatePipeline(selected.id, {
        steps: selected.steps.map((step) =>
          step.id === stepId
            ? { ...step, config: { ...step.config, ...config }, ...(label ? { label } : {}) }
            : step
        ),
      });
    },
    [selected, updatePipeline]
  );

  const updatePosition = useCallback(
    (stepId: string, pos: { x: number; y: number }) => {
      if (!selected) return;
      updatePipeline(selected.id, {
        steps: selected.steps.map((step) => (step.id === stepId ? { ...step, position: pos } : step)),
      });
    },
    [selected, updatePipeline]
  );

  const updateStepState = useCallback(
    (stepId: string, updates: Partial<PipelineStep> | { config?: Record<string, any> }) => {
      if (!selected) return;
      updatePipeline(selected.id, {
        steps: selected.steps.map((step) =>
          step.id === stepId
            ? {
                ...step,
                ...(updates as PipelineStep),
                config: {
                  ...step.config,
                  ...(updates as { config?: Record<string, any> }).config,
                },
              }
            : step
        ),
      });
    },
    [selected, updatePipeline]
  );

  const connectSteps = useCallback(
    (fromId: string, toId: string) => {
      if (!selected || fromId === toId) return;
      const from = selected.steps.find((step) => step.id === fromId);
      if (!from || from.connections.includes(toId)) return;
      updatePipeline(selected.id, {
        steps: selected.steps.map((step) =>
          step.id === fromId ? { ...step, connections: [...step.connections, toId] } : step
        ),
      });
    },
    [selected, updatePipeline]
  );

  const disconnectSteps = useCallback(
    (fromId: string, toId: string) => {
      if (!selected) return;
      updatePipeline(selected.id, {
        steps: selected.steps.map((step) =>
          step.id === fromId ? { ...step, connections: step.connections.filter((target) => target !== toId) } : step
        ),
      });
    },
    [selected, updatePipeline]
  );

  const runPipeline = useCallback(async () => {
    if (!selected) return;
    const sortedSteps = topoSortSteps(selected.steps);
    updatePipeline(selected.id, { status: "running" });
    toast({ title: "Pipeline démarré", description: `Exécution de ${selected.name}` });

    const stepResults = new Map<string, any[]>();

    for (const step of sortedSteps) {
      updateStepState(step.id, { status: "running", config: { jobStatus: "pending", jobId: undefined, error: undefined } });
      const parents = getParentSteps(step, selected.steps);
      const parentData = parents.flatMap((parent) => stepResults.get(parent.id) || []);

      try {
        let lastResult: any[] | null = null;

        if (step.type === "source") {
          const kind = step.config?.sourceKind || "dataset";
          if (kind === "dataset") {
            const ds = datasets.find((d) => d.id === step.config?.datasetId);
            if (!ds) throw new Error("Dataset introuvable");
            lastResult = ds.rows.map((r) => Object.fromEntries(ds.headers.map((h, i) => [h, r[i]])));
          } else if (kind === "notebook") {
            const nb = notebooks.find((n) => n.id === step.config?.notebookId);
            if (!nb) throw new Error("Notebook introuvable");
            const sqlCell = nb.cells.find((c) => c.language === "sql");
            if (sqlCell && sqlCell.code.trim()) {
              const resp = await runSqlAsync(sqlCell.code);
              if (resp.error) throw new Error(resp.error);
              lastResult = resp.result;
            } else {
              const pythonCells = nb.cells.filter((c) => c.language === "python" && c.code?.trim());
              if (pythonCells.length === 0) {
                throw new Error("Notebook ne contient pas de cellule SQL ou Python exécutable");
              }
              const notebookPayload = {
                id: makeId(),
                name: nb.name,
                cells: pythonCells.map((cell) => ({ language: "python", code: cell.code })),
              };
              const jobId = await executeNotebookJob(notebookPayload, "csv");
              updateStepState(step.id, { config: { jobStatus: "running", jobId } });
              const status = await pollNotebookJobStatus(jobId);
              updateStepState(step.id, { config: { jobStatus: status.status, jobId } });
              if (status.status !== "success") throw new Error(status.error || "L'exécution backend du notebook a échoué");
              const resultData = await fetchNotebookJobResult(jobId);
              if (!resultData || !Array.isArray(resultData.result)) throw new Error("Résultat invalide du backend");
              lastResult = resultData.result;
            }
            if (Array.isArray(lastResult)) {
              const exportName = `${nb.name.replace(/\.[^.]+$/, "")}.csv`;
              const columns = lastResult.length > 0 ? Object.keys(lastResult[0]) : [];
              addExportedFile(exportName, "default", "csv", lastResult, columns);
            }
          } else if (kind === "mysql" || kind === "postgres") {
            const q = step.config?.query || step.config?.sql || "SELECT 1";
            const resp = await runSqlAsync(q);
            if (resp.error) throw new Error(resp.error);
            lastResult = resp.result;
          } else {
            throw new Error(`Source non supportée: ${kind}`);
          }
        } else if (step.type === "transform" || step.type === "query") {
          const sql = step.config?.query || step.config?.sql || "";
          if (!sql) throw new Error("SQL requis pour cette étape");
          if (parentData.length > 0 && /\?/.test(sql)) {
            const res = alasql(sql, [parentData]);
            lastResult = Array.isArray(res) ? res : [];
          } else {
            const resp = await runSqlAsync(sql);
            if (resp.error) throw new Error(resp.error);
            lastResult = resp.result;
          }
        } else if (step.type === "python" || step.type === "spark") {
          if (parentData.length === 0) throw new Error("Aucune donnée en entrée pour exécution Python/Spark");
          const inputRows = parentData;
          let notebookPayload;
          if (step.type === "python") {
            const code = step.config?.code || "result = df_input.to_dict(orient='records')";
            notebookPayload = buildPythonNotebookPayload(code, inputRows);
          } else {
            const sql = step.config?.sql || "SELECT * FROM input_table";
            notebookPayload = buildSparkNotebookPayload(sql, inputRows);
          }
          const jobId = await executeNotebookJob(notebookPayload, "csv");
          updateStepState(step.id, { config: { jobStatus: "running", jobId } });
          const status = await pollNotebookJobStatus(jobId);
          updateStepState(step.id, { config: { jobStatus: status.status, jobId } });
          if (status.status !== "success") throw new Error(status.error || "L'exécution backend a échoué");
          const resultData = await fetchNotebookJobResult(jobId);
          if (!resultData || !Array.isArray(resultData.result)) throw new Error("Résultat invalide du backend");
          lastResult = resultData.result;
        } else if (step.type === "export") {
          if (parentData.length === 0) throw new Error("Aucun résultat à exporter");
          const fmt: "csv" | "json" = step.config?.format || "csv";
          const name = deriveExportFileName(step, selected.steps);
          const columns = parentData.length > 0 ? Object.keys(parentData[0]) : [];
          addExportedFile(name, "default", fmt, parentData, columns);
          lastResult = parentData;
        }

        stepResults.set(step.id, lastResult || []);
        updateStepState(step.id, {
          status: "success",
          config: {
            lastResult,
            resultCount: Array.isArray(lastResult) ? lastResult.length : undefined,
            error: undefined,
          },
        });
      } catch (err: any) {
        updateStepState(step.id, {
          status: "failed",
          config: { error: err?.message || String(err), jobStatus: "failed" },
        });
        updatePipeline(selected.id, { status: "failed" });
        toast({ title: "Erreur pipeline", description: err?.message || String(err), variant: "destructive" });
        return;
      }
    }

    updatePipeline(selected.id, { status: "success", lastRun: new Date() });
    toast({ title: "Pipeline terminé", description: `${selected.name} a fini avec succès.`, variant: "success" });
  }, [selected, updatePipeline, datasets, notebooks, runSqlAsync, addExportedFile]);

  const parents = useMemo(
    () =>
      selected && selectedStep
        ? selected.steps.filter((step) => step.connections.includes(selectedStep.id))
        : [],
    [selected, selectedStep]
  );

  return (
    <AppLayout title="Pipelines" subtitle="Studio ETL de votre plateforme">
      <div className="space-y-4 px-4 py-5 lg:px-6">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-2xl font-semibold text-foreground">Studio des pipelines</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Gérez vos pipelines et vos jobs planifiés pour des traitements cron transparents.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setViewMode("pipelines")}
              className={cn(
                "rounded-full px-4 py-2 text-sm font-medium transition-colors",
                viewMode === "pipelines"
                  ? "bg-primary text-primary-foreground"
                  : "bg-card text-muted-foreground hover:bg-muted"
              )}
            >
              Pipelines
            </button>
            <button
              onClick={() => setViewMode("jobs")}
              className={cn(
                "rounded-full px-4 py-2 text-sm font-medium transition-colors",
                viewMode === "jobs"
                  ? "bg-primary text-primary-foreground"
                  : "bg-card text-muted-foreground hover:bg-muted"
              )}
            >
              Jobs
            </button>
            {viewMode === "pipelines" ? (
              <Button onClick={createPipeline} className="w-full md:w-auto">
                <Plus className="w-4 h-4 mr-2" /> Nouveau pipeline
              </Button>
            ) : (
              <Button onClick={createJob} className="w-full md:w-auto">
                <Plus className="w-4 h-4 mr-2" /> Nouveau job
              </Button>
            )}
          </div>
        </div>

        <div className="min-h-[72vh]">
          <ResizablePanelGroup direction="horizontal" className="flex h-full gap-4 rounded-lg border border-border bg-card">
            <ResizablePanel defaultSize={18} minSize={15} maxSize={28}>
              <div className="h-full space-y-3 min-w-0" style={{ resize: "both", overflow: "auto", minHeight: 300, maxHeight: "85vh" }}>
                <div className="surface-elevated rounded-lg border border-border p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">{viewMode === "pipelines" ? "Pipelines" : "Jobs"}</p>
                      <p className="text-sm font-semibold text-foreground">
                        {viewMode === "pipelines" ? pipelines.length : jobs.length} éléments
                      </p>
                    </div>
                    <span className="rounded-full bg-[hsl(var(--primary)/0.1)] px-2.5 py-1 text-[11px] text-primary">
                      {viewMode === "pipelines" ? "Studio" : "Orchestration"}
                    </span>
                  </div>
                </div>
                <div className="surface-elevated rounded-lg border border-border p-2 space-y-2 max-h-[calc(100vh-220px)] overflow-y-auto">
                  {viewMode === "pipelines" && pipelines.map((pipeline) => (
                    <button
                      key={pipeline.id}
                      onClick={() => {
                        setSelectedId(pipeline.id);
                        setSelectedStepId(pipeline.steps[0]?.id || null);
                      }}
                      className={cn(
                        "w-full text-left rounded-md border p-3 transition-colors",
                        selectedId === pipeline.id
                          ? "border-primary bg-[hsl(var(--primary)/0.08)] text-foreground"
                          : "border-border bg-card text-muted-foreground hover:border-primary hover:bg-[hsl(var(--primary)/0.03)]"
                      )}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="font-medium truncate">{pipeline.name}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {pipeline.steps.length} étapes · {pipeline.status}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          {pipeline.status === "success" && <CheckCircle2 className="w-4 h-4 text-[hsl(var(--success))]" />}
                          {pipeline.status === "running" && <Loader2 className="w-4 h-4 animate-spin text-primary" />}
                          {pipeline.status === "failed" && <XCircle className="w-4 h-4 text-destructive" />}
                        </div>
                      </div>
                    </button>
                  ))}
                  {viewMode === "jobs" && jobs.map((job) => (
                    <button
                      key={job.id}
                      onClick={() => setSelectedJobId(job.id)}
                      className={cn(
                        "w-full text-left rounded-md border p-3 transition-colors",
                        selectedJobId === job.id
                          ? "border-primary bg-[hsl(var(--primary)/0.08)] text-foreground"
                          : "border-border bg-card text-muted-foreground hover:border-primary hover:bg-[hsl(var(--primary)/0.03)]"
                      )}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <p className="font-medium truncate">{job.name}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {job.pipelineIds.length} pipeline(s) · {job.status}
                          </p>
                        </div>
                        <div className="flex flex-col gap-2">
                          <div className="flex items-center gap-2">
                            {job.status === "success" && <CheckCircle2 className="w-4 h-4 text-[hsl(var(--success))]" />}
                            {job.status === "running" && <BatteryCharging className="w-4 h-4 text-primary" />}
                            {job.status === "failed" && <XCircle className="w-4 h-4 text-destructive" />}
                          </div>
                          {job.status === "running" && <Progress value={job.progress ?? 0} className="h-3" />}
                        </div>
                      </div>
                    </button>
                  ))}
                  {viewMode === "pipelines" && pipelines.length === 0 && (
                    <p className="text-sm text-muted-foreground">Aucun pipeline existant pour le moment. Créez-en un nouveau pour commencer.</p>
                  )}
                  {viewMode === "jobs" && jobs.length === 0 && (
                    <p className="text-sm text-muted-foreground">Aucun job planifié pour le moment. Créez-en un nouveau pour orchestrer plusieurs pipelines.</p>
                  )}
                </div>
              </div>
            </ResizablePanel>
            <ResizableHandle withHandle />
            <ResizablePanel defaultSize={58} minSize={45} maxSize={70}>
              <div className="h-full space-y-4 min-w-0" style={{ resize: "both", overflow: "auto", minHeight: 300, maxHeight: "85vh" }}>
                <div className="surface-elevated rounded-lg border border-border p-4">
                  {viewMode === "pipelines" ? (
                    selected ? (
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-3">
                          <div className="space-y-2">
                            <label className="text-[10px] uppercase tracking-[0.24em] text-muted-foreground">Pipeline sélectionné</label>
                            <Input
                              value={pipelineName}
                              onChange={(e) => setPipelineName(e.target.value)}
                              onBlur={() => {
                                if (selected && pipelineName.trim() && pipelineName.trim() !== selected.name) {
                                  updatePipeline(selected.id, { name: pipelineName.trim() });
                                }
                              }}
                              className="text-sm"
                            />
                          </div>
                          <p className="text-sm text-muted-foreground">
                            Dernier run : {selected.lastRun ? new Date(selected.lastRun).toLocaleString("fr-FR") : "Jamais"}
                          </p>
                        </div>
                        <div className="rounded-lg bg-muted/50 border border-border p-3">
                          <div className="flex items-center justify-between gap-2 text-[11px] uppercase tracking-[0.22em] text-muted-foreground mb-2">
                            <span>Status</span>
                            <span>{selected.steps.length} étapes</span>
                          </div>
                          <div className="flex items-center justify-between gap-3">
                            <div>
                              <p className="text-sm font-semibold text-foreground">{selected.status === "idle" ? "Prêt" : selected.status === "running" ? "En cours" : selected.status === "success" ? "Succès" : "Échec"}</p>
                              <p className="text-[11px] text-muted-foreground">Taux de réussite (30j) simulé</p>
                            </div>
                            <span className="rounded-full bg-[hsl(var(--success)/0.12)] px-2 py-1 text-[11px] font-semibold text-[hsl(var(--success))]">99.2%</span>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="text-center py-20 text-muted-foreground">
                        Sélectionnez un pipeline dans la colonne de gauche.
                      </div>
                    )
                  ) : selectedJob ? (
                    <div className="space-y-4">
                      <div className="grid gap-4 sm:grid-cols-2">
                        <div className="space-y-3">
                          <div className="space-y-2">
                            <label className="text-[10px] uppercase tracking-[0.24em] text-muted-foreground">Job sélectionné</label>
                            <Input
                              value={jobName}
                              onChange={(e) => setJobName(e.target.value)}
                              className="text-sm"
                              placeholder="Nom du job"
                            />
                          </div>
                          <div className="space-y-2">
                            <label className="text-[10px] uppercase tracking-[0.24em] text-muted-foreground">Pipeline(s) liées</label>
                            <div className="space-y-2">
                              {pipelines.length === 0 ? (
                                <p className="text-sm text-muted-foreground">Aucun pipeline disponible.</p>
                              ) : (
                                pipelines.map((pipeline) => (
                                  <label key={pipeline.id} className="flex items-center gap-2 text-sm text-foreground">
                                    <Checkbox
                                      checked={jobPipelineIds.includes(pipeline.id)}
                                      onCheckedChange={(checked) => {
                                        setJobPipelineIds((current) =>
                                          checked
                                            ? [...new Set([...current, pipeline.id])]
                                            : current.filter((id) => id !== pipeline.id)
                                        );
                                      }}
                                    />
                                    <span>{pipeline.name}</span>
                                  </label>
                                ))
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="rounded-lg bg-muted/50 border border-border p-3">
                          <div className="flex items-center justify-between gap-2 text-[11px] uppercase tracking-[0.22em] text-muted-foreground mb-2">
                            <span>Status du job</span>
                            <span>{selectedJob.pipelineIds.length} pipeline(s)</span>
                          </div>
                          <div className="space-y-2">
                            <p className="text-sm font-semibold text-foreground">{selectedJob.status === "idle" ? "Prêt" : selectedJob.status === "running" ? "En cours" : selectedJob.status === "success" ? "Succès" : "Échec"}</p>
                            {selectedJob.status === "running" && (
                              <div className="space-y-2">
                                <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                                  <BatteryCharging className="w-4 h-4 text-primary" />
                                  <span>Chargement du job {selectedJob.progress ?? 0}%</span>
                                </div>
                                <Progress value={selectedJob.progress ?? 0} />
                              </div>
                            )}
                            <p className="text-[11px] text-muted-foreground">{formatSchedule(selectedJob.schedule)}</p>
                            <p className="text-[11px] text-muted-foreground">
                              Dernier run : {selectedJob.lastRun ? new Date(selectedJob.lastRun).toLocaleString("fr-FR") : "Jamais"}
                            </p>
                          </div>
                        </div>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-3 p-4 rounded-lg border border-border bg-card">
                          <div className="flex items-center justify-between">
                            <p className="text-sm font-semibold text-foreground">Planification</p>
                            <Switch checked={jobEnabled} onCheckedChange={setJobEnabled} />
                          </div>
                          <select
                            value={jobSchedulePreset}
                            onChange={(e) => setJobSchedulePreset(e.target.value as JobSchedule["preset"])}
                            className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm text-foreground"
                          >
                            <option value="every5m">Toutes les 5 minutes</option>
                            <option value="every15m">Toutes les 15 minutes</option>
                            <option value="hourly">Toutes les heures</option>
                            <option value="daily">Chaque jour</option>
                            <option value="weekly">Chaque semaine</option>
                            <option value="custom">Personnalisé</option>
                          </select>
                          {jobSchedulePreset === "custom" ? (
                            <Input
                              value={jobCronExpression}
                              onChange={(e) => setJobCronExpression(e.target.value)}
                              placeholder="* * * * *"
                              className="text-sm"
                            />
                          ) : (
                            <p className="text-sm text-muted-foreground">Cron : {getCronForPreset(jobSchedulePreset)}</p>
                          )}
                        </div>
                        <div className="rounded-lg border border-border bg-card p-4 space-y-3">
                          <p className="text-sm font-semibold text-foreground">Historique récent</p>
                          {selectedJob.history && selectedJob.history.length > 0 ? (
                            <div className="space-y-2 max-h-44 overflow-y-auto">
                              {selectedJob.history.slice(-3).reverse().map((entry) => (
                                <div key={entry.id} className="rounded-md border border-border/50 bg-muted/40 p-3 text-sm">
                                  <p className="font-medium text-foreground">{entry.status === "success" ? "Succès" : "Échec"}</p>
                                  <p className="text-[11px] text-muted-foreground">{new Date(entry.finishedAt || entry.startedAt).toLocaleString("fr-FR")}</p>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-sm text-muted-foreground">Aucune exécution pour l’instant.</p>
                          )}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="text-center py-20 text-muted-foreground">
                      Sélectionnez un job dans la colonne de gauche.
                    </div>
                  )}
                </div>

                {viewMode === "pipelines" ? (
                  selected && (
                    <div className="surface-elevated rounded-lg border border-border p-4 space-y-3">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <p className="text-xs uppercase tracking-[0.24em] text-muted-foreground">Actions</p>
                          <p className="text-sm text-foreground">Contrôlez l’exécution et l’architecture.</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Button variant="outline" size="sm" onClick={deletePipeline} className="gap-2">
                            <Trash2 className="w-4 h-4" /> Supprimer
                          </Button>
                          <Button size="sm" onClick={runPipeline} disabled={selected.status === "running" || selected.steps.length === 0} className="gap-2">
                            {selected.status === "running" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                            Exécuter
                          </Button>
                        </div>
                      </div>

                      <div className="grid gap-2 sm:grid-cols-2">
                        {STEP_TYPES.map((stepType) => (
                          <Button
                            key={stepType.type}
                            variant="outline"
                            size="sm"
                            onClick={() => addStep(stepType.type)}
                            className="justify-start gap-2 text-xs"
                          >
                            <stepType.icon className={cn("w-3.5 h-3.5", stepType.color)} />
                            {stepType.label}
                          </Button>
                        ))}
                      </div>
                    </div>
                  )
                ) : (
                  selectedJob && (
                    <div className="surface-elevated rounded-lg border border-border p-4 space-y-3">
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <p className="text-xs uppercase tracking-[0.24em] text-muted-foreground">Job</p>
                          <p className="text-sm text-foreground">Orchestrez plusieurs pipelines sur un traitement planifié.</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <Button variant="outline" size="sm" onClick={() => selectedJob && removeJob(selectedJob.id)} className="gap-2">
                            <Trash2 className="w-4 h-4" /> Supprimer
                          </Button>
                          <Button size="sm" onClick={saveJob} className="gap-2">
                            <Settings className="w-4 h-4" /> Enregistrer
                          </Button>
                          <Button size="sm" onClick={runJobNow} disabled={selectedJob.status === "running" || selectedJob.pipelineIds.length === 0} className="gap-2">
                            {selectedJob.status === "running" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                            Lancer maintenant
                          </Button>
                        </div>
                      </div>

                      <div className="grid gap-2 sm:grid-cols-2">
                        <div className="rounded-lg bg-muted/50 border border-border p-3">
                          <p className="text-sm font-semibold text-foreground">Résumé du job</p>
                          <p className="text-[11px] text-muted-foreground">Pipelines liées : {selectedJob.pipelineIds.length}</p>
                          <p className="text-[11px] text-muted-foreground">Planification : {formatSchedule(selectedJob.schedule)}</p>
                        </div>
                        <div className="rounded-lg bg-muted/50 border border-border p-3">
                          <p className="text-sm font-semibold text-foreground">Prochain run</p>
                          <p className="text-[11px] text-muted-foreground">
                            {selectedJob.schedule?.enabled && selectedJob.schedule?.nextRun
                              ? new Date(selectedJob.schedule.nextRun).toLocaleString("fr-FR")
                              : "Aucun run planifié"}
                          </p>
                        </div>
                      </div>
                    </div>
                  )
                )}

                {selected ? (
                  <div className="surface-elevated rounded-lg border border-border p-4">
                    {selected.steps.length > 0 ? (
                      <PipelineGraph
                        steps={selected.steps}
                        selectedStepId={selectedStepId}
                        onSelectStep={setSelectedStepId}
                        onRemoveStep={removeStep}
                        onUpdatePosition={updatePosition}
                        onConnect={connectSteps}
                        onDisconnect={disconnectSteps}
                      />
                    ) : (
                      <div className="text-center py-20 text-muted-foreground">
                        Ajoutez une étape pour commencer à construire le pipeline.
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
            </ResizablePanel>
            <ResizableHandle withHandle />
            <ResizablePanel defaultSize={24} minSize={18} maxSize={30}>
              <div className="h-full space-y-3 min-w-0" style={{ resize: "both", overflow: "auto", minHeight: 300, maxHeight: "85vh" }}>
                {selected && selected.steps.length > 0 ? (
                  <div className="surface-elevated rounded-lg border border-border p-4">
                    <div className="flex items-center justify-between gap-3 mb-4">
                      <div>
                        <p className="text-xs uppercase tracking-[0.24em] text-muted-foreground">Configuration</p>
                        <h2 className="text-sm font-semibold text-foreground">{selectedStep ? selectedStep.label : "Aucune étape sélectionnée"}</h2>
                      </div>
                      <div className="rounded-full bg-muted px-2 py-1 text-[11px] text-muted-foreground">{selected?.steps.length} étapes</div>
                    </div>
                    {selectedStep ? (
                      <StepConfigurator
                        step={selectedStep}
                        datasets={datasets}
                        pipelines={pipelines.filter((p) => p.id !== selected?.id)}
                        parents={parents}
                        dataSources={sources}
                        fetchSourceTables={fetchTables}
                        onUpdate={(config, label) => updateStepConfig(selectedStep.id, config, label)}
                      />
                    ) : (
                      <div className="text-sm text-muted-foreground">Sélectionnez une étape dans le graphe pour voir ses paramètres.</div>
                    )}
                  </div>
                ) : selected ? (
                  <div className="surface-elevated rounded-lg border border-border p-6 text-center text-muted-foreground">
                    Ajoutez une étape source ou export pour configurer votre pipeline.
                  </div>
                ) : null}
              </div>
            </ResizablePanel>
          </ResizablePanelGroup>
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="surface-elevated rounded-lg border border-border p-4 min-h-[260px]">
            {selected ? (
              <EdgesPanel steps={selected.steps} onConnect={connectSteps} onDisconnect={disconnectSteps} />
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-3 text-center text-muted-foreground">
                <div className="rounded-full bg-muted/70 p-4 text-primary">
                  <GitBranch className="w-6 h-6" />
                </div>
                <p className="font-semibold text-foreground">Aucun pipeline sélectionné</p>
                <p className="text-sm">Créez ou sélectionnez un pipeline pour afficher son graphe et configurer des étapes.</p>
              </div>
            )}
          </div>
          <div className="space-y-4">
            
            <div className="surface-elevated rounded-lg border border-border p-4">
              <p className="text-xs uppercase tracking-[0.24em] text-muted-foreground mb-3">Sources de données</p>
              <DataSourceManager
                sources={sources}
                onAdd={addSource}
                onDelete={deleteSource}
                onUpdate={updateSource}
                onTest={testSource}
              />
            </div>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
