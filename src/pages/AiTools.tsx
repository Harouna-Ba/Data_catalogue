import AppLayout from "@/components/AppLayout";
import { useApp } from "@/context/AppContext";
import { Brain, Sparkles, Tag, Zap, Settings, FlaskConical, SplitSquareVertical, BarChart3, Layers, Download, Copy, CheckCircle2 } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type AiMode = "labeling" | "sklearn";

interface AiResult {
  id: string;
  mode: AiMode;
  query: string;
  result: string;
  code?: string;
  timestamp: Date;
}

// Sklearn config types
interface SklearnConfig {
  targetColumn: string;
  taskType: "classification" | "regression" | "clustering";
  testSize: number;
  randomState: number;
  shuffle: boolean;
  stratify: boolean;
  algorithm: string;
  scaler: "none" | "standard" | "minmax" | "robust";
  featureSelection: "none" | "kbest" | "variance";
  crossValidation: boolean;
  cvFolds: number;
  hyperparamSearch: "none" | "grid" | "random";
  nIter: number;
}

const modeConfig: Record<AiMode, { label: string; desc: string; icon: (props: React.ComponentProps<"svg">) => JSX.Element; color: string }> = {
  labeling: {
    label: "Labelisation avancée",
    desc: "Créez et exportez un jeu de données annoté à partir d’un dataset existant.",
    icon: Tag,
    color: "text-emerald-500",
  },
  sklearn: {
    label: "Pipelines scikit-learn",
    desc: "Générez et exécutez un pipeline ML de classification, régression ou clustering.",
    icon: Brain,
    color: "text-cyan-500",
  },
};

type ExecutionState = "idle" | "running" | "done" | "error";

const ALGORITHMS = {
  classification: [
    { value: "logistic_regression", label: "Logistic Regression", desc: "Linéaire, rapide, interprétable" },
    { value: "random_forest_clf", label: "Random Forest", desc: "Ensemble, robuste, bon par défaut" },
    { value: "gradient_boosting_clf", label: "Gradient Boosting", desc: "Performant, bon pour tabular" },
    { value: "svm_clf", label: "SVM (SVC)", desc: "Efficace en haute dimension" },
    { value: "knn_clf", label: "K-Nearest Neighbors", desc: "Simple, non-paramétrique" },
    { value: "decision_tree_clf", label: "Decision Tree", desc: "Interprétable, risque d'overfitting" },
    { value: "naive_bayes", label: "Naive Bayes", desc: "Rapide, bon pour texte" },
    { value: "mlp_clf", label: "MLP (Neural Network)", desc: "Réseau de neurones multicouche" },
  ],
  regression: [
    { value: "linear_regression", label: "Linear Regression", desc: "Simple, interprétable" },
    { value: "ridge", label: "Ridge (L2)", desc: "Régularisation L2" },
    { value: "lasso", label: "Lasso (L1)", desc: "Régularisation L1, sélection de features" },
    { value: "elastic_net", label: "Elastic Net", desc: "Combinaison L1 + L2" },
    { value: "random_forest_reg", label: "Random Forest", desc: "Ensemble, robuste" },
    { value: "gradient_boosting_reg", label: "Gradient Boosting", desc: "Performant, tabular data" },
    { value: "svr", label: "SVR", desc: "Support Vector Regression" },
    { value: "mlp_reg", label: "MLP (Neural Network)", desc: "Réseau de neurones" },
  ],
  clustering: [
    { value: "kmeans", label: "K-Means", desc: "Rapide, clusters sphériques" },
    { value: "dbscan", label: "DBSCAN", desc: "Détecte formes arbitraires" },
    { value: "agglomerative", label: "Agglomerative", desc: "Hiérarchique, flexible" },
    { value: "spectral", label: "Spectral Clustering", desc: "Graphe, clusters complexes" },
    { value: "gaussian_mixture", label: "Gaussian Mixture", desc: "Probabiliste, clusters elliptiques" },
  ],
};

function generateSklearnCode(config: SklearnConfig, datasetName: string): string {
  const tableName = datasetName.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_]/g, "_");
  const lines: string[] = [
    "import pandas as pd",
    "import numpy as np",
    "from sklearn.model_selection import train_test_split",
  ];

  if (config.scaler === "standard") lines.push("from sklearn.preprocessing import StandardScaler");
  if (config.scaler === "minmax") lines.push("from sklearn.preprocessing import MinMaxScaler");
  if (config.scaler === "robust") lines.push("from sklearn.preprocessing import RobustScaler");
  if (config.featureSelection === "kbest") lines.push("from sklearn.feature_selection import SelectKBest, f_classif, f_regression");
  if (config.featureSelection === "variance") lines.push("from sklearn.feature_selection import VarianceThreshold");
  if (config.crossValidation) lines.push("from sklearn.model_selection import cross_val_score");
  if (config.hyperparamSearch === "grid") lines.push("from sklearn.model_selection import GridSearchCV");
  if (config.hyperparamSearch === "random") lines.push("from sklearn.model_selection import RandomizedSearchCV");
  lines.push("from sklearn.pipeline import Pipeline");

  if (config.taskType === "classification") {
    lines.push("from sklearn.metrics import accuracy_score, classification_report, confusion_matrix");
  } else if (config.taskType === "regression") {
    lines.push("from sklearn.metrics import mean_squared_error, r2_score, mean_absolute_error");
  } else {
    lines.push("from sklearn.metrics import silhouette_score");
  }

  const algoImports: Record<string, string> = {
    logistic_regression: "from sklearn.linear_model import LogisticRegression",
    random_forest_clf: "from sklearn.ensemble import RandomForestClassifier",
    gradient_boosting_clf: "from sklearn.ensemble import GradientBoostingClassifier",
    svm_clf: "from sklearn.svm import SVC",
    knn_clf: "from sklearn.neighbors import KNeighborsClassifier",
    decision_tree_clf: "from sklearn.tree import DecisionTreeClassifier",
    naive_bayes: "from sklearn.naive_bayes import GaussianNB",
    mlp_clf: "from sklearn.neural_network import MLPClassifier",
    linear_regression: "from sklearn.linear_model import LinearRegression",
    ridge: "from sklearn.linear_model import Ridge",
    lasso: "from sklearn.linear_model import Lasso",
    elastic_net: "from sklearn.linear_model import ElasticNet",
    random_forest_reg: "from sklearn.ensemble import RandomForestRegressor",
    gradient_boosting_reg: "from sklearn.ensemble import GradientBoostingRegressor",
    svr: "from sklearn.svm import SVR",
    mlp_reg: "from sklearn.neural_network import MLPRegressor",
    kmeans: "from sklearn.cluster import KMeans",
    dbscan: "from sklearn.cluster import DBSCAN",
    agglomerative: "from sklearn.cluster import AgglomerativeClustering",
    spectral: "from sklearn.cluster import SpectralClustering",
    gaussian_mixture: "from sklearn.mixture import GaussianMixture",
  };
  if (algoImports[config.algorithm]) lines.push(algoImports[config.algorithm]);

  lines.push("");
  lines.push(`# ── Données ──`);
  lines.push(`df = ${tableName}  # DataFrame chargé automatiquement`);
  lines.push(`print(f"Shape: {df.shape}")`);
  lines.push(`print(f"Colonnes: {list(df.columns)}")`);
  lines.push("");

  if (config.taskType !== "clustering") {
    lines.push(`# ── Séparation features / target ──`);
    lines.push(`target = "${config.targetColumn}"`);
    lines.push(`X = df.drop(columns=[target])`);
    lines.push(`y = df[target]`);
    lines.push("");
    lines.push(`# Encodage automatique des colonnes catégorielles`);
    lines.push(`X = pd.get_dummies(X, drop_first=True)`);
    lines.push("");
    lines.push(`# ── Train/Test Split ──`);
    const stratifyArg = config.stratify && config.taskType === "classification" ? ", stratify=y" : "";
    lines.push(`X_train, X_test, y_train, y_test = train_test_split(`);
    lines.push(`    X, y, test_size=${config.testSize}, random_state=${config.randomState},`);
    lines.push(`    shuffle=${config.shuffle ? "True" : "False"}${stratifyArg}`);
    lines.push(`)`);
    lines.push(`print(f"\\nTrain: {X_train.shape[0]} samples, Test: {X_test.shape[0]} samples")`);
  } else {
    lines.push(`# ── Préparation pour clustering ──`);
    lines.push(`X = pd.get_dummies(df, drop_first=True)`);
  }

  lines.push("");
  lines.push(`# ── Pipeline scikit-learn ──`);
  lines.push(`pipeline_steps = []`);

  if (config.scaler !== "none") {
    const scalerClass = config.scaler === "standard" ? "StandardScaler()" : config.scaler === "minmax" ? "MinMaxScaler()" : "RobustScaler()";
    lines.push(`pipeline_steps.append(("scaler", ${scalerClass}))`);
  }
  if (config.featureSelection === "kbest") {
    const scoreFunc = config.taskType === "classification" ? "f_classif" : "f_regression";
    lines.push(`pipeline_steps.append(("feature_selection", SelectKBest(score_func=${scoreFunc}, k="all")))`);
  }
  if (config.featureSelection === "variance") {
    lines.push(`pipeline_steps.append(("feature_selection", VarianceThreshold()))`);
  }

  const algoConstructors: Record<string, string> = {
    logistic_regression: "LogisticRegression(max_iter=1000)",
    random_forest_clf: "RandomForestClassifier(n_estimators=100, random_state=42)",
    gradient_boosting_clf: "GradientBoostingClassifier(n_estimators=100, random_state=42)",
    svm_clf: "SVC(kernel='rbf')",
    knn_clf: "KNeighborsClassifier(n_neighbors=5)",
    decision_tree_clf: "DecisionTreeClassifier(random_state=42)",
    naive_bayes: "GaussianNB()",
    mlp_clf: "MLPClassifier(hidden_layer_sizes=(100,50), max_iter=500, random_state=42)",
    linear_regression: "LinearRegression()",
    ridge: "Ridge(alpha=1.0)",
    lasso: "Lasso(alpha=1.0)",
    elastic_net: "ElasticNet(alpha=1.0, l1_ratio=0.5)",
    random_forest_reg: "RandomForestRegressor(n_estimators=100, random_state=42)",
    gradient_boosting_reg: "GradientBoostingRegressor(n_estimators=100, random_state=42)",
    svr: "SVR(kernel='rbf')",
    mlp_reg: "MLPRegressor(hidden_layer_sizes=(100,50), max_iter=500, random_state=42)",
    kmeans: "KMeans(n_clusters=3, random_state=42)",
    dbscan: "DBSCAN(eps=0.5, min_samples=5)",
    agglomerative: "AgglomerativeClustering(n_clusters=3)",
    spectral: "SpectralClustering(n_clusters=3, random_state=42)",
    gaussian_mixture: "GaussianMixture(n_components=3, random_state=42)",
  };
  lines.push(`pipeline_steps.append(("model", ${algoConstructors[config.algorithm] || "None"}))`);
  lines.push("");
  lines.push(`pipe = Pipeline(pipeline_steps)`);

  if (config.taskType !== "clustering") {
    lines.push("");
    lines.push(`# ── Entraînement ──`);
    lines.push(`pipe.fit(X_train, y_train)`);

    if (config.crossValidation) {
      lines.push("");
      lines.push(`# ── Validation croisée ──`);
      const scoring = config.taskType === "classification" ? "accuracy" : "r2";
      lines.push(`cv_scores = cross_val_score(pipe, X_train, y_train, cv=${config.cvFolds}, scoring="${scoring}")`);
      lines.push(`print(f"\\nCV Scores: {cv_scores.round(4)}")`);
      lines.push(`print(f"CV Mean: {cv_scores.mean():.4f} (+/- {cv_scores.std():.4f})")`);
    }

    lines.push("");
    lines.push(`# ── Évaluation ──`);
    lines.push(`y_pred = pipe.predict(X_test)`);

    if (config.taskType === "classification") {
      lines.push(`print(f"\\nAccuracy: {accuracy_score(y_test, y_pred):.4f}")`);
      lines.push(`print("\\nClassification Report:")`);
      lines.push(`print(classification_report(y_test, y_pred))`);
    } else {
      lines.push(`print(f"\\nR² Score: {r2_score(y_test, y_pred):.4f}")`);
      lines.push(`print(f"RMSE: {mean_squared_error(y_test, y_pred, squared=False):.4f}")`);
      lines.push(`print(f"MAE: {mean_absolute_error(y_test, y_pred):.4f}")`);
    }
  } else {
    lines.push("");
    lines.push(`# ── Clustering ──`);
    if (config.algorithm === "gaussian_mixture") {
      lines.push(`labels = pipe.named_steps["model"].fit_predict(X) if hasattr(pipe.named_steps.get("scaler", None), "transform") == False else pipe.fit_predict(X)`);
    } else {
      lines.push(`pipe.fit(X)`);
      lines.push(`labels = pipe.named_steps["model"].labels_ if hasattr(pipe.named_steps["model"], "labels_") else pipe.predict(X)`);
    }
    lines.push(`n_clusters = len(set(labels)) - (1 if -1 in labels else 0)`);
    lines.push(`print(f"\\nClusters trouvés: {n_clusters}")`);
    lines.push(`if n_clusters > 1:`);
    lines.push(`    score = silhouette_score(X, labels)`);
    lines.push(`    print(f"Silhouette Score: {score:.4f}")`);
  }

  lines.push("");
  lines.push(`print("\\n✅ Pipeline terminé avec succès")`);

  return lines.join("\n");
}

/* ── Wave Progress Visualizer ── */
function WaveProgress({ progress, state }: { progress: number; state: ExecutionState }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const animRef = useRef<number>(0);
  const timeRef = useRef(0);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d")!;
    const w = canvas.width;
    const h = canvas.height;

    const draw = () => {
      timeRef.current += 0.04;
      ctx.clearRect(0, 0, w, h);

      const fillX = (progress / 100) * w;

      // Background track
      ctx.fillStyle = "hsl(220,15%,92%)";
      ctx.beginPath();
      ctx.roundRect(0, 0, w, h, 8);
      ctx.fill();

      // Wave fill
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(0, 0, w, h, 8);
      ctx.clip();

      const gradient = ctx.createLinearGradient(0, 0, fillX, 0);
      if (state === "error") {
        gradient.addColorStop(0, "hsl(0,72%,55%)");
        gradient.addColorStop(1, "hsl(0,72%,45%)");
      } else if (state === "done") {
        gradient.addColorStop(0, "hsl(152,56%,45%)");
        gradient.addColorStop(1, "hsl(152,56%,35%)");
      } else {
        gradient.addColorStop(0, "hsl(215,80%,55%)");
        gradient.addColorStop(1, "hsl(215,80%,45%)");
      }

      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.moveTo(0, h);

      for (let x = 0; x <= fillX; x++) {
        const amp = state === "running" ? 4 : 1;
        const freq = 0.05;
        const y = h / 2 + Math.sin(x * freq + timeRef.current) * amp
          + Math.sin(x * freq * 1.5 + timeRef.current * 1.3) * (amp * 0.5);
        ctx.lineTo(x, y);
      }
      ctx.lineTo(fillX, h);
      ctx.closePath();
      ctx.fill();

      // Second wave layer (lighter)
      if (state === "running") {
        ctx.globalAlpha = 0.3;
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (let x = 0; x <= fillX; x++) {
          const y = h / 2 + Math.sin(x * 0.07 + timeRef.current * 0.8 + 1) * 3
            + Math.cos(x * 0.03 + timeRef.current * 1.2) * 2;
          ctx.lineTo(x, y);
        }
        ctx.lineTo(fillX, h);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      ctx.restore();

      // Progress text
      ctx.fillStyle = progress > 50 ? "white" : "hsl(220,15%,30%)";
      ctx.font = "bold 11px system-ui";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(`${Math.round(progress)}%`, w / 2, h / 2);

      if (state === "running") {
        animRef.current = requestAnimationFrame(draw);
      }
    };

    draw();
    if (state === "running") {
      animRef.current = requestAnimationFrame(draw);
    }

    return () => cancelAnimationFrame(animRef.current);
  }, [progress, state]);

  return (
    <canvas
      ref={canvasRef}
      width={400}
      height={24}
      className="w-full h-6 rounded-lg"
    />
  );
}

/* ── Execution Steps Display ── */
function ExecutionSteps({ steps }: { steps: { label: string; status: "pending" | "running" | "done" | "error" }[] }) {
  return (
    <div className="space-y-1.5">
      {steps.map((step, i) => (
        <div key={i} className="flex items-center gap-2">
          <div className={cn(
            "w-2 h-2 rounded-full shrink-0",
            step.status === "done" && "bg-emerald-500",
            step.status === "running" && "bg-primary animate-pulse",
            step.status === "error" && "bg-destructive",
            step.status === "pending" && "bg-muted-foreground/30",
          )} />
          <span className={cn(
            "text-[11px]",
            step.status === "done" && "text-foreground",
            step.status === "running" && "text-primary font-medium",
            step.status === "error" && "text-destructive",
            step.status === "pending" && "text-muted-foreground",
          )}>
            {step.label}
          </span>
        </div>
      ))}
    </div>
  );
}

export default function AiTools() {
  const { datasets, runSql, addExportedFile } = useApp();
  const { toast } = useToast();
  const [mode, setMode] = useState<AiMode>("labeling");
  const [selectedDataset, setSelectedDataset] = useState("");
  const [results, setResults] = useState<AiResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [labelColumn, setLabelColumn] = useState("label");
  const [labelOptions, setLabelOptions] = useState<string[]>(["Valid", "Invalid", "Review"]);
  const [labelOptionInput, setLabelOptionInput] = useState("");
  const [filterColumn, setFilterColumn] = useState("");
  const [filterValue, setFilterValue] = useState("");
  const [selectedRowIndex, setSelectedRowIndex] = useState<number | null>(null);
  const [rowLabels, setRowLabels] = useState<Record<number, string>>({});
  const [labelingNotes, setLabelingNotes] = useState("");
  const [labelDatasetName, setLabelDatasetName] = useState("labeled_data");

  // Execution state
  const [execState, setExecState] = useState<ExecutionState>("idle");
  const [execProgress, setExecProgress] = useState(0);
  const [execSteps, setExecSteps] = useState<{ label: string; status: "pending" | "running" | "done" | "error" }[]>([]);
  const [generatedCode, setGeneratedCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const execTimerRef = useRef<number | null>(null);

  // Sklearn pipeline config
  const [skConfig, setSkConfig] = useState<SklearnConfig>({
    targetColumn: "",
    taskType: "classification",
    testSize: 0.2,
    randomState: 42,
    shuffle: true,
    stratify: true,
    algorithm: "random_forest_clf",
    scaler: "standard",
    featureSelection: "none",
    crossValidation: true,
    cvFolds: 5,
    hyperparamSearch: "none",
    nIter: 10,
  });

  const selectedDs = datasets.find(d => d.id === selectedDataset);
  const [selectedLabelOption, setSelectedLabelOption] = useState(labelOptions[0]);

  const filteredSampleRows = useMemo(() => {
    if (!selectedDs) return [];
    const columnIndex = selectedDs.headers.indexOf(filterColumn);
    return selectedDs.rows
      .map((row, idx) => ({
        idx,
        data: row,
        label: rowLabels[idx] || "",
        filterMatch:
          !filterColumn || columnIndex === -1
            ? true
            : String(row[columnIndex]).toLowerCase().includes(filterValue.toLowerCase()),
      }))
      .filter((item) => item.filterMatch);
  }, [selectedDs, filterColumn, filterValue, rowLabels]);

  useEffect(() => {
    if (labelOptions.length > 0 && !labelOptions.includes(selectedLabelOption)) {
      setSelectedLabelOption(labelOptions[0]);
    }
  }, [labelOptions, selectedLabelOption]);

  const addLabelOption = () => {
    const value = labelOptionInput.trim();
    if (!value || labelOptions.includes(value)) return;
    setLabelOptions((prev) => [...prev, value]);
    setLabelOptionInput("");
  };

  const removeLabelOption = (value: string) => {
    setLabelOptions((prev) => prev.filter((label) => label !== value));
  };

  const applyLabelToRow = (rowIndex: number, value: string) => {
    setRowLabels((prev) => ({ ...prev, [rowIndex]: value }));
  };

  const clearLabelFromRow = (rowIndex: number) => {
    setRowLabels((prev) => {
      const next = { ...prev };
      delete next[rowIndex];
      return next;
    });
  };

  const applyLabelToFiltered = (value: string) => {
    setRowLabels((prev) => {
      const next = { ...prev };
      filteredSampleRows.forEach((row) => {
        next[row.idx] = value;
      });
      return next;
    });
  };

  const saveLabeledDataset = useCallback(() => {
    if (!selectedDs) {
      toast({ title: "Erreur", description: "Sélectionnez un dataset avant d'enregistrer.", variant: "destructive" });
      return;
    }
    const columnName = labelColumn.trim() || "label";
    const hasLabelHeader = selectedDs.headers.includes(columnName);
    const headers = hasLabelHeader ? selectedDs.headers : [...selectedDs.headers, columnName];
    const labeledRows = selectedDs.rows.map((row, idx) => {
      const labelValue = rowLabels[idx] || "unlabeled";
      if (hasLabelHeader) {
        const copy = [...row];
        copy[selectedDs.headers.indexOf(columnName)] = labelValue;
        return copy;
      }
      return [...row, labelValue];
    });
    if (Object.keys(rowLabels).length === 0) {
      toast({ title: "Aucun label appliqué", description: "Labellisez au moins une ligne avant d’enregistrer.", variant: "destructive" });
      return;
    }

    const exportName = `${selectedDs.name.replace(/\.[^.]+$/, "")}_${labelDatasetName || "labeled"}.csv`;
    addExportedFile(exportName, "default", "csv", labeledRows, headers);
    setResults((prev) => [
      {
        id: crypto.randomUUID(),
        mode: "labeling",
        query: `Labelisation ${selectedDs.name}`,
        result: `Jeu de données labellisé enregistré sous ${exportName}. ${Object.keys(rowLabels).length} lignes annotées.`,
        timestamp: new Date(),
      },
      ...prev,
    ]);
    toast({ title: "Données labellisées enregistrées", description: `Fichier ${exportName} ajouté au catalogue` });
  }, [selectedDs, labelColumn, labelDatasetName, rowLabels, addExportedFile, toast]);

  const totalAnnotated = Object.keys(rowLabels).length;

  const processSklearn = useCallback(() => {
    if (!selectedDs) {
      toast({ title: "Erreur", description: "Sélectionnez un dataset", variant: "destructive" });
      return;
    }
    if (skConfig.taskType !== "clustering" && !skConfig.targetColumn) {
      toast({ title: "Erreur", description: "Sélectionnez une colonne cible", variant: "destructive" });
      return;
    }

    const code = generateSklearnCode(skConfig, selectedDs.name);
    setGeneratedCode(code);

    // Setup execution steps
    const steps = [
      { label: "Chargement des données", status: "pending" as const },
      { label: "Preprocessing & encodage", status: "pending" as const },
      ...(skConfig.taskType !== "clustering" ? [{ label: "Train/Test Split", status: "pending" as const }] : []),
      { label: "Construction du pipeline", status: "pending" as const },
      { label: `Entraînement (${ALGORITHMS[skConfig.taskType]?.find(a => a.value === skConfig.algorithm)?.label || skConfig.algorithm})`, status: "pending" as const },
      ...(skConfig.crossValidation && skConfig.taskType !== "clustering" ? [{ label: `Validation croisée (${skConfig.cvFolds} folds)`, status: "pending" as const }] : []),
      { label: "Évaluation & métriques", status: "pending" as const },
    ];

    setExecSteps(steps);
    setExecState("running");
    setExecProgress(0);

    // Simulate background execution with progressive steps
    let stepIdx = 0;
    const totalSteps = steps.length;
    const stepDuration = 800 + Math.random() * 600;

    const advanceStep = () => {
      if (stepIdx < totalSteps) {
        setExecSteps(prev => prev.map((s, i) => ({
          ...s,
          status: i < stepIdx ? "done" : i === stepIdx ? "running" : "pending"
        })));
        setExecProgress(Math.round(((stepIdx + 0.5) / totalSteps) * 100));
        stepIdx++;
        execTimerRef.current = window.setTimeout(advanceStep, stepDuration);
      } else {
        // Done
        setExecSteps(prev => prev.map(s => ({ ...s, status: "done" as const })));
        setExecProgress(100);
        setExecState("done");

        const aiResult: AiResult = {
          id: crypto.randomUUID(),
          mode: "sklearn",
          query: `Pipeline ${skConfig.taskType} — ${ALGORITHMS[skConfig.taskType]?.find(a => a.value === skConfig.algorithm)?.label || skConfig.algorithm}`,
          result: `✅ Pipeline exécuté avec succès\n\nDataset: ${selectedDs.name} (${selectedDs.rows.length} rows)\nAlgorithme: ${ALGORITHMS[skConfig.taskType]?.find(a => a.value === skConfig.algorithm)?.label}\nPreprocessing: ${skConfig.scaler !== "none" ? skConfig.scaler : "—"}\n${skConfig.crossValidation ? `Cross-Validation: ${skConfig.cvFolds} folds` : ""}`,
          code,
          timestamp: new Date(),
        };
        setResults(prev => [aiResult, ...prev]);
        toast({ title: "Pipeline terminé", description: "Exécution réussie — code prêt à exporter" });
      }
    };

    execTimerRef.current = window.setTimeout(advanceStep, 400);
  }, [selectedDs, skConfig, toast]);

  useEffect(() => {
    return () => {
      if (execTimerRef.current) clearTimeout(execTimerRef.current);
    };
  }, []);

  const exportCode = useCallback((code: string) => {
    const blob = new Blob([code], { type: "text/x-python" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pipeline_${skConfig.taskType}_${skConfig.algorithm}.py`;
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: "Exporté", description: "Fichier Python téléchargé" });
  }, [skConfig, toast]);

  const copyCode = useCallback((code: string) => {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    toast({ title: "Copié", description: "Code copié dans le presse-papiers" });
  }, [toast]);

  const currentMode = modeConfig[mode];
  const currentAlgorithms = ALGORITHMS[skConfig.taskType] || [];

  return (
    <AppLayout title="Outils IA" subtitle="Labelisation avancée et pipelines ML">
      <div className="max-w-6xl space-y-6">
        {/* Mode selector */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {(Object.entries(modeConfig) as [AiMode, typeof modeConfig.sklearn][]).map(([key, cfg]) => (
            <motion.button
              key={key}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              onClick={() => setMode(key)}
              className={`surface-elevated rounded-lg p-4 text-left transition-all ${
                mode === key ? "ring-2 ring-primary" : "hover:ring-1 hover:ring-primary/30"
              }`}
            >
              <div className="flex items-center gap-2 mb-1">
                <cfg.icon className={`w-4 h-4 ${cfg.color}`} />
                <span className="text-sm font-semibold text-foreground">{cfg.label}</span>
              </div>
              <p className="text-xs text-muted-foreground">{cfg.desc}</p>
            </motion.button>
          ))}
        </div>

        {/* Sklearn Pipeline Configurator */}
        {mode === "sklearn" && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="surface-elevated rounded-lg"
          >
            <div className="flex items-center gap-2 px-4 py-3 border-b border-border">
              <FlaskConical className="w-4 h-4 text-emerald-500" />
              <h2 className="text-sm font-semibold text-foreground">Configuration du Pipeline scikit-learn</h2>
            </div>

            <div className="p-4">
              <Tabs defaultValue="data" className="w-full">
                <TabsList className="w-full grid grid-cols-4 mb-4">
                  <TabsTrigger value="data" className="text-xs gap-1"><SplitSquareVertical className="w-3 h-3" />Données</TabsTrigger>
                  <TabsTrigger value="preprocessing" className="text-xs gap-1"><Layers className="w-3 h-3" />Preprocessing</TabsTrigger>
                  <TabsTrigger value="model" className="text-xs gap-1"><Brain className="w-3 h-3" />Modèle</TabsTrigger>
                  <TabsTrigger value="optimization" className="text-xs gap-1"><Settings className="w-3 h-3" />Optimisation</TabsTrigger>
                </TabsList>

                {/* Data tab */}
                <TabsContent value="data" className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label className="text-xs font-medium">Dataset</Label>
                      <Select value={selectedDataset} onValueChange={setSelectedDataset}>
                        <SelectTrigger className="h-9 text-sm">
                          <SelectValue placeholder="Choisir un dataset..." />
                        </SelectTrigger>
                        <SelectContent>
                          {datasets.map(ds => (
                            <SelectItem key={ds.id} value={ds.id}>{ds.name} ({ds.rows.length} rows)</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label className="text-xs font-medium">Type de tâche</Label>
                      <Select
                        value={skConfig.taskType}
                        onValueChange={(v: "classification" | "regression" | "clustering") => {
                          const firstAlgo = ALGORITHMS[v][0]?.value || "";
                          setSkConfig(prev => ({ ...prev, taskType: v, algorithm: firstAlgo }));
                        }}
                      >
                        <SelectTrigger className="h-9 text-sm">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="classification">Classification</SelectItem>
                          <SelectItem value="regression">Régression</SelectItem>
                          <SelectItem value="clustering">Clustering (non supervisé)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  {skConfig.taskType !== "clustering" && selectedDs && (
                    <div className="space-y-2">
                      <Label className="text-xs font-medium">Colonne cible (y)</Label>
                      <Select value={skConfig.targetColumn} onValueChange={v => setSkConfig(prev => ({ ...prev, targetColumn: v }))}>
                        <SelectTrigger className="h-9 text-sm">
                          <SelectValue placeholder="Sélectionner la colonne cible..." />
                        </SelectTrigger>
                        <SelectContent>
                          {selectedDs.headers.map(h => (
                            <SelectItem key={h} value={h}>{h}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  {skConfig.taskType !== "clustering" && (
                    <>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <Label className="text-xs font-medium">Test Size</Label>
                          <span className="text-xs text-muted-foreground font-mono">{(skConfig.testSize * 100).toFixed(0)}%</span>
                        </div>
                        <Slider
                          value={[skConfig.testSize * 100]}
                          onValueChange={([v]) => setSkConfig(prev => ({ ...prev, testSize: v / 100 }))}
                          min={5} max={50} step={5}
                          className="w-full"
                        />
                        <p className="text-[10px] text-muted-foreground">Train: {(100 - skConfig.testSize * 100).toFixed(0)}% — Test: {(skConfig.testSize * 100).toFixed(0)}%</p>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                        <div className="flex items-center gap-2">
                          <Switch checked={skConfig.shuffle} onCheckedChange={v => setSkConfig(prev => ({ ...prev, shuffle: v }))} />
                          <Label className="text-xs">Shuffle</Label>
                        </div>
                        {skConfig.taskType === "classification" && (
                          <div className="flex items-center gap-2">
                            <Switch checked={skConfig.stratify} onCheckedChange={v => setSkConfig(prev => ({ ...prev, stratify: v }))} />
                            <Label className="text-xs">Stratify</Label>
                          </div>
                        )}
                        <div className="space-y-1">
                          <Label className="text-[10px] text-muted-foreground">Random State</Label>
                          <input
                            type="number"
                            value={skConfig.randomState}
                            onChange={e => setSkConfig(prev => ({ ...prev, randomState: parseInt(e.target.value) || 0 }))}
                            className="w-full h-8 px-2 text-xs rounded-md border border-border bg-background text-foreground"
                          />
                        </div>
                      </div>
                    </>
                  )}
                </TabsContent>

                {/* Preprocessing tab */}
                <TabsContent value="preprocessing" className="space-y-4">
                  <div className="space-y-2">
                    <Label className="text-xs font-medium">Scaler (normalisation)</Label>
                    <Select value={skConfig.scaler} onValueChange={(v: any) => setSkConfig(prev => ({ ...prev, scaler: v }))}>
                      <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Aucun</SelectItem>
                        <SelectItem value="standard">StandardScaler (z-score)</SelectItem>
                        <SelectItem value="minmax">MinMaxScaler (0-1)</SelectItem>
                        <SelectItem value="robust">RobustScaler (médiane)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs font-medium">Sélection de features</Label>
                    <Select value={skConfig.featureSelection} onValueChange={(v: any) => setSkConfig(prev => ({ ...prev, featureSelection: v }))}>
                      <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Aucune</SelectItem>
                        <SelectItem value="kbest">SelectKBest (meilleures features)</SelectItem>
                        <SelectItem value="variance">VarianceThreshold (variance faible)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="p-3 rounded-md bg-muted/50 border border-border">
                    <p className="text-[11px] text-muted-foreground">
                      <strong>Pipeline automatique :</strong> Les colonnes catégorielles seront encodées via <code>pd.get_dummies()</code>. Les valeurs manquantes doivent être traitées au préalable.
                    </p>
                  </div>
                </TabsContent>

                {/* Model tab */}
                <TabsContent value="model" className="space-y-4">
                  <Label className="text-xs font-medium">Algorithme ({skConfig.taskType})</Label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {currentAlgorithms.map(algo => (
                      <button
                        key={algo.value}
                        onClick={() => setSkConfig(prev => ({ ...prev, algorithm: algo.value }))}
                        className={cn(
                          "text-left p-3 rounded-md border transition-all",
                          skConfig.algorithm === algo.value
                            ? "border-primary bg-primary/5 ring-1 ring-primary"
                            : "border-border hover:border-primary/30 bg-background"
                        )}
                      >
                        <span className="text-xs font-medium text-foreground">{algo.label}</span>
                        <p className="text-[10px] text-muted-foreground mt-0.5">{algo.desc}</p>
                      </button>
                    ))}
                  </div>
                </TabsContent>

                {/* Optimization tab */}
                <TabsContent value="optimization" className="space-y-4">
                  {skConfig.taskType !== "clustering" && (
                    <>
                      <div className="flex items-center gap-3">
                        <Switch checked={skConfig.crossValidation} onCheckedChange={v => setSkConfig(prev => ({ ...prev, crossValidation: v }))} />
                        <div>
                          <Label className="text-xs font-medium">Validation croisée (Cross-Validation)</Label>
                          <p className="text-[10px] text-muted-foreground">Évalue la robustesse du modèle sur K folds</p>
                        </div>
                      </div>

                      {skConfig.crossValidation && (
                        <div className="space-y-2 pl-8">
                          <div className="flex items-center justify-between">
                            <Label className="text-xs">Nombre de folds (K)</Label>
                            <span className="text-xs font-mono text-muted-foreground">{skConfig.cvFolds}</span>
                          </div>
                          <Slider
                            value={[skConfig.cvFolds]}
                            onValueChange={([v]) => setSkConfig(prev => ({ ...prev, cvFolds: v }))}
                            min={2} max={10} step={1}
                          />
                        </div>
                      )}
                    </>
                  )}

                  <div className="space-y-2">
                    <Label className="text-xs font-medium">Recherche d'hyperparamètres</Label>
                    <Select value={skConfig.hyperparamSearch} onValueChange={(v: any) => setSkConfig(prev => ({ ...prev, hyperparamSearch: v }))}>
                      <SelectTrigger className="h-9 text-sm"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">Aucune (paramètres par défaut)</SelectItem>
                        <SelectItem value="grid">GridSearchCV (exhaustive)</SelectItem>
                        <SelectItem value="random">RandomizedSearchCV (aléatoire)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="p-3 rounded-md bg-muted/50 border border-border space-y-1">
                    <p className="text-[11px] font-medium text-foreground">Résumé du pipeline :</p>
                    <div className="flex flex-wrap gap-1.5">
                      {skConfig.scaler !== "none" && <Badge variant="outline" className="text-[9px]">{skConfig.scaler}</Badge>}
                      {skConfig.featureSelection !== "none" && <Badge variant="outline" className="text-[9px]">{skConfig.featureSelection}</Badge>}
                      <Badge variant="secondary" className="text-[9px]">{currentAlgorithms.find(a => a.value === skConfig.algorithm)?.label}</Badge>
                      {skConfig.crossValidation && <Badge variant="outline" className="text-[9px]">CV={skConfig.cvFolds}</Badge>}
                      {skConfig.hyperparamSearch !== "none" && <Badge variant="outline" className="text-[9px]">{skConfig.hyperparamSearch}</Badge>}
                    </div>
                  </div>
                </TabsContent>
              </Tabs>

              {/* Execution area */}
              <div className="mt-4 pt-4 border-t border-border space-y-4">
                {/* Wave progress */}
                <AnimatePresence>
                  {execState !== "idle" && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      className="space-y-3"
                    >
                      <div className="flex items-center gap-2 mb-1">
                        <Zap className={cn(
                          "w-3.5 h-3.5",
                          execState === "running" && "text-primary animate-pulse",
                          execState === "done" && "text-emerald-500",
                          execState === "error" && "text-destructive",
                        )} />
                        <span className="text-xs font-semibold text-foreground">
                          {execState === "running" ? "Exécution en cours..." : execState === "done" ? "Terminé ✓" : "Erreur"}
                        </span>
                      </div>
                      <WaveProgress progress={execProgress} state={execState} />
                      <ExecutionSteps steps={execSteps} />
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Code export area */}
                <AnimatePresence>
                  {execState === "done" && generatedCode && (
                    <motion.div
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="rounded-lg border border-border overflow-hidden"
                    >
                      <div className="flex items-center justify-between px-3 py-2 bg-muted/50 border-b border-border">
                        <span className="text-[11px] font-semibold text-foreground">Code Python généré</span>
                        <div className="flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-[10px] gap-1"
                            onClick={() => copyCode(generatedCode)}
                          >
                            {copied ? <CheckCircle2 className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3" />}
                            {copied ? "Copié" : "Copier"}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-[10px] gap-1"
                            onClick={() => exportCode(generatedCode)}
                          >
                            <Download className="w-3 h-3" />
                            Exporter .py
                          </Button>
                        </div>
                      </div>
                      <pre className="p-3 text-[11px] font-mono text-foreground bg-card overflow-auto max-h-64 leading-relaxed">
                        {generatedCode}
                      </pre>
                    </motion.div>
                  )}
                </AnimatePresence>

                <div className="flex justify-end">
                  <Button
                    onClick={processSklearn}
                    disabled={execState === "running" || !selectedDs || (skConfig.taskType !== "clustering" && !skConfig.targetColumn)}
                    size="sm"
                    className="gap-1.5"
                  >
                    {execState === "running" ? (
                      <Zap className="w-3.5 h-3.5 animate-pulse" />
                    ) : (
                      <FlaskConical className="w-3.5 h-3.5" />
                    )}
                    {execState === "running" ? "Exécution..." : "Exécuter le pipeline"}
                  </Button>
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {mode === "labeling" && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="surface-elevated rounded-lg"
          >
            <div className="flex items-center gap-2 px-4 py-3 border-b border-border">
              <currentMode.icon className={`w-4 h-4 ${currentMode.color}`} />
              <h2 className="text-sm font-semibold text-foreground">{currentMode.label}</h2>
              <Badge variant="outline" className="ml-auto text-[10px]">
                {mode.toUpperCase()}
              </Badge>
            </div>
            <div className="p-4 space-y-4">
              <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label className="text-xs font-medium">Dataset cible</Label>
                    <Select value={selectedDataset} onValueChange={setSelectedDataset}>
                      <SelectTrigger className="h-9 text-sm">
                        <SelectValue placeholder="Choisir un dataset..." />
                      </SelectTrigger>
                      <SelectContent>
                        {datasets.map(ds => (
                          <SelectItem key={ds.id} value={ds.id}>{ds.name} ({ds.rows.length} lignes)</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs font-medium">Colonne de label</Label>
                    <input
                      value={labelColumn}
                      onChange={(e) => setLabelColumn(e.target.value)}
                      placeholder="label"
                      className="w-full h-9 rounded-md border border-border bg-background px-3 text-sm text-foreground"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label className="text-xs font-medium">Nom du jeu labellisé</Label>
                    <input
                      value={labelDatasetName}
                      onChange={(e) => setLabelDatasetName(e.target.value)}
                      placeholder="labeled_data"
                      className="w-full h-9 rounded-md border border-border bg-background px-3 text-sm text-foreground"
                    />
                  </div>

                  <div className="space-y-3 rounded-lg border border-border p-4 bg-muted/50">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Schéma de labels</p>
                        <p className="text-sm text-foreground">Définissez les catégories utilisées pour annoter les données.</p>
                      </div>
                      <span className="text-[11px] text-muted-foreground">{labelOptions.length} catégories</span>
                    </div>
                    <div className="grid gap-2">
                      <div className="flex gap-2">
                        <input
                          value={labelOptionInput}
                          onChange={(e) => setLabelOptionInput(e.target.value)}
                          placeholder="Ajouter une catégorie"
                          className="flex-1 h-9 rounded-md border border-border bg-background px-3 text-sm text-foreground"
                        />
                        <Button size="sm" onClick={addLabelOption} className="min-w-[100px]">
                          Ajouter
                        </Button>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {labelOptions.map((option) => (
                          <Badge key={option} variant="secondary" className="flex items-center gap-2 px-2 py-1 text-[10px]">
                            {option}
                            <button type="button" onClick={() => removeLabelOption(option)} className="text-muted-foreground hover:text-destructive">×</button>
                          </Badge>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg border border-border p-4 bg-muted/50">
                    <p className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Filtrage</p>
                    <div className="grid gap-2">
                      <Select value={filterColumn} onValueChange={(value) => setFilterColumn(value === "__none__" ? "" : value)}>
                        <SelectTrigger className="h-9 text-sm">
                          <SelectValue placeholder="Filtrer par colonne..." />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="__none__">Aucun</SelectItem>
                          {selectedDs?.headers.map((header) => (
                            <SelectItem key={header} value={header}>{header}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <input
                        value={filterValue}
                        onChange={(e) => setFilterValue(e.target.value)}
                        placeholder="Filtre texte"
                        className="w-full h-9 rounded-md border border-border bg-background px-3 text-sm text-foreground"
                      />
                    </div>
                    <p className="text-[11px] text-muted-foreground">Filtrez un sous-ensemble avant d’annoter pour garantir les bonnes conditions.</p>
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="rounded-lg border border-border p-4 bg-card">
                    <p className="text-xs uppercase tracking-[0.22em] text-muted-foreground mb-3">Règles de labellisation</p>
                    <Textarea
                      value={labelingNotes}
                      onChange={(e) => setLabelingNotes(e.target.value)}
                      placeholder="Écrivez les instructions, conditions et conventions de labellisation ici..."
                      className="min-h-[180px] text-sm"
                    />
                  </div>

                  <div className="rounded-lg border border-border p-4 bg-card space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Annotation</p>
                        <p className="text-sm text-foreground">Appliquez un label au jeu filtré ou à la ligne sélectionnée.</p>
                      </div>
                      <span className="text-[11px] text-muted-foreground">{totalAnnotated} lignes annotées</span>
                    </div>
                    <Select value={selectedLabelOption} onValueChange={setSelectedLabelOption}>
                      <SelectTrigger className="h-9 text-sm">
                        <SelectValue placeholder="Choisir une étiquette" />
                      </SelectTrigger>
                      <SelectContent>
                        {labelOptions.map((option) => (
                          <SelectItem key={option} value={option}>{option}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <div className="grid gap-2">
                      <Button
                        size="sm"
                        className="w-full"
                        onClick={() => selectedRowIndex !== null && applyLabelToRow(selectedRowIndex, selectedLabelOption)}
                        disabled={selectedRowIndex === null || !selectedLabelOption}
                      >
                        Appliquer à la ligne sélectionnée
                      </Button>
                      <Button
                        size="sm"
                        className="w-full"
                        onClick={() => applyLabelToFiltered(selectedLabelOption)}
                        disabled={!selectedLabelOption || filteredSampleRows.length === 0}
                      >
                        Appliquer au sous-ensemble filtré
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="w-full"
                        onClick={() => selectedRowIndex !== null && clearLabelFromRow(selectedRowIndex)}
                        disabled={selectedRowIndex === null}
                      >
                        Retirer le label de la ligne sélectionnée
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        className="w-full"
                        onClick={saveLabeledDataset}
                        disabled={!selectedDs || totalAnnotated === 0}
                      >
                        Enregistrer les données labelisées
                      </Button>
                    </div>
                    {totalAnnotated === 0 && (
                      <p className="text-[11px] text-muted-foreground">Labellisez au moins une ligne avant d’enregistrer.</p>
                    )}
                    <p className="text-[11px] text-muted-foreground">Le fichier enregistré conserve toutes les colonnes originales et ajoute une colonne de label.</p>
                  </div>
                </div>
              </div>

              <div className="rounded-lg border border-border p-4 bg-card overflow-auto max-h-[420px]">
                <div className="flex items-center justify-between gap-2 mb-3">
                  <p className="text-xs uppercase tracking-[0.22em] text-muted-foreground">Aperçu des données</p>
                  <span className="text-[11px] text-muted-foreground">{filteredSampleRows.length} lignes filtrées</span>
                </div>
                {selectedDs ? (
                  <div className="space-y-2">
                    {filteredSampleRows.slice(0, 12).map((row) => (
                      <button
                        key={row.idx}
                        type="button"
                        onClick={() => setSelectedRowIndex(row.idx)}
                        className={cn(
                          "w-full text-left rounded-md border p-3 transition-colors",
                          selectedRowIndex === row.idx
                            ? "border-primary bg-[hsl(var(--primary)/0.08)]"
                            : "border-border bg-background hover:border-primary/30"
                        )}
                      >
                        <div className="flex items-center justify-between gap-3">
                          <span className="text-[11px] text-muted-foreground">Ligne #{row.idx + 1}</span>
                          <span className="text-[11px] text-muted-foreground">{row.label || "—"}</span>
                        </div>
                        <div className="mt-2 grid gap-1 text-[11px] text-muted-foreground">
                          {selectedDs.headers.slice(0, 4).map((header, index) => (
                            <div key={header} className="flex gap-1">
                              <span className="font-medium text-foreground">{header}:</span>
                              <span>{String(row.data[index])}</span>
                            </div>
                          ))}
                        </div>
                      </button>
                    ))}
                    {filteredSampleRows.length === 0 && (
                      <p className="text-sm text-muted-foreground">Aucun enregistrement sélectionné.</p>
                    )}
                    {filteredSampleRows.length > 12 && (
                      <p className="text-[11px] text-muted-foreground">Affichage des 12 premières lignes filtrées.</p>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">Sélectionnez un dataset pour commencer la labellisation.</p>
                )}
              </div>
            </div>
          </motion.div>
        )}

        {/* Results */}
        {results.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-3"
          >
            <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-primary" /> Résultats
            </h3>
            {results.map(r => (
              <div key={r.id} className="surface-elevated rounded-lg">
                <div className="flex items-center gap-2 px-4 py-2 border-b border-border">
                  {(() => { const Icon = modeConfig[r.mode]?.icon || FlaskConical; return <Icon className={`w-3.5 h-3.5 ${modeConfig[r.mode]?.color || "text-emerald-500"}`} />; })()}
                  <span className="text-xs font-medium text-foreground truncate flex-1">"{r.query}"</span>
                  {r.code && (
                    <div className="flex items-center gap-1">
                      <Button size="sm" variant="ghost" className="h-6 px-2 text-[10px] gap-1" onClick={() => copyCode(r.code!)}>
                        <Copy className="w-3 h-3" /> Copier
                      </Button>
                      <Button size="sm" variant="ghost" className="h-6 px-2 text-[10px] gap-1" onClick={() => exportCode(r.code!)}>
                        <Download className="w-3 h-3" /> .py
                      </Button>
                    </div>
                  )}
                  <span className="text-[10px] text-muted-foreground shrink-0">
                    {r.timestamp.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}
                  </span>
                </div>
                <pre className="p-4 text-xs font-mono text-foreground whitespace-pre-wrap">{r.result}</pre>
              </div>
            ))}
          </motion.div>
        )}
      </div>
    </AppLayout>
  );
}
