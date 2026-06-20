import { useState, useCallback } from "react";

export interface PreprocessingStep {
  id: string;
  type: "trim" | "removeEmpty" | "inferTypes" | "rename" | "filter" | "transform" | "join" | "aggregate" | "fillNull";
  label: string;
  enabled: boolean;
  config: Record<string, any>;
}

export interface ColumnInfo {
  name: string;
  type: "string" | "number" | "date" | "boolean";
  nullable: boolean;
  sampleValues: any[];
}

export interface PreprocessingPipelineState {
  data: any[];
  columns: ColumnInfo[];
  steps: PreprocessingStep[];
  history: any[][];
}

const DEFAULT_STEPS: PreprocessingStep[] = [
  {
    id: "trim",
    type: "trim",
    label: "Supprimer espaces inutiles",
    enabled: true,
    config: {},
  },
  {
    id: "removeEmpty",
    type: "removeEmpty",
    label: "Supprimer lignes vides",
    enabled: true,
    config: {},
  },
  {
    id: "inferTypes",
    type: "inferTypes",
    label: "Déterminer types de colonnes",
    enabled: true,
    config: {},
  },
];

export function usePreprocessingPipeline() {
  const [state, setState] = useState<PreprocessingPipelineState>({
    data: [],
    columns: [],
    steps: DEFAULT_STEPS,
    history: [],
  });

  // Initialiser avec les données brutes et exécuter les étapes par défaut
  const initialize = useCallback((rawData: any[], headers: string[]) => {
    const columns: ColumnInfo[] = headers.map((name) => ({
      name,
      type: "string",
      nullable: rawData.some((r) => !r[name] || r[name] === "NULL" || r[name] === ""),
      sampleValues: rawData.slice(0, 5).map((r) => r[name]).filter((v) => v),
    }));

    let processed = rawData;
    const history = [rawData];

    DEFAULT_STEPS.forEach((step) => {
      if (!step.enabled) return;
      processed = applyPreprocessingStep(processed, step.type, step.config, columns);
      history.push(processed);
    });

    setState((prev) => ({
      ...prev,
      data: processed,
      columns,
      history,
      steps: DEFAULT_STEPS,
    }));
  }, []);

  // Appliquer une étape de preprocessing
  const applyStep = useCallback(
    (stepId: string, config?: Record<string, any>) => {
      setState((prev) => {
        const step = prev.steps.find((s) => s.id === stepId);
        if (!step) return prev;

        if (config) {
          step.config = config;
        }

        if (!step.enabled) {
          step.enabled = true;
        }

        // Réappliquer tous les steps actifs
        let processed = prev.history[0]; // Toujours partir des données brutes
        const newHistory = [prev.history[0]];

        prev.steps.forEach((s) => {
          if (!s.enabled) return;
          processed = applyPreprocessingStep(processed, s.type, s.config, prev.columns);
          newHistory.push(processed);
        });

        return {
          ...prev,
          data: processed,
          history: newHistory,
          steps: prev.steps.map((s) =>
            s.id === stepId ? step : s
          ),
        };
      });
    },
    []
  );

  // Désactiver une étape
  const disableStep = useCallback((stepId: string) => {
    setState((prev) => {
      const step = prev.steps.find((s) => s.id === stepId);
      if (!step) return prev;

      step.enabled = false;

      // Réappliquer tous les steps actifs
      let processed = prev.history[0];
      prev.steps.forEach((s) => {
        if (!s.enabled) return;
        processed = applyPreprocessingStep(processed, s.type, s.config, prev.columns);
      });

      return { ...prev, data: processed, steps: prev.steps };
    });
  }, []);

  // Ajouter une étape custom
  const addStep = useCallback(
    (type: PreprocessingStep["type"], label: string, config: Record<string, any>) => {
      setState((prev) => {
        const newStep: PreprocessingStep = {
          id: `${type}-${Date.now()}`,
          type,
          label,
          enabled: true,
          config,
        };

        const newSteps = [...prev.steps, newStep];

        // Réappliquer
        let processed = prev.history[0];
        newSteps.forEach((s) => {
          if (!s.enabled) return;
          processed = applyPreprocessingStep(processed, s.type, s.config, prev.columns);
        });

        return { ...prev, data: processed, steps: newSteps };
      });
    },
    []
  );

  // Supprimer une étape
  const removeStep = useCallback((stepId: string) => {
    setState((prev) => {
      const newSteps = prev.steps.filter((s) => s.id !== stepId);

      // Réappliquer
      let processed = prev.history[0];
      newSteps.forEach((s) => {
        if (!s.enabled) return;
        processed = applyPreprocessingStep(processed, s.type, s.config, prev.columns);
      });

      return { ...prev, data: processed, steps: newSteps };
    });
  }, []);

  return {
    state,
    initialize,
    applyStep,
    disableStep,
    addStep,
    removeStep,
  };
}

// Implémentation des transformations individuelles
function applyPreprocessingStep(
  data: any[],
  type: PreprocessingStep["type"],
  config: Record<string, any>,
  columns: ColumnInfo[]
): any[] {
  switch (type) {
    case "trim":
      return data.map((row) =>
        Object.entries(row).reduce((obj, [key, val]) => {
          obj[key] = typeof val === "string" ? val.trim() : val;
          return obj;
        }, {} as any)
      );

    case "removeEmpty":
      return data.filter((row) =>
        Object.values(row).some((v) => v !== "" && v !== null && v !== undefined)
      );

    case "inferTypes": {
      const processed = data.map((row) => ({ ...row }));
      columns.forEach((col) => {
        const samples = processed
          .slice(0, 100)
          .map((row) => row[col.name])
          .filter((v) => v !== null && v !== undefined && v !== "" && v !== "NULL");

        if (samples.length === 0) {
          col.type = "string";
          return;
        }

        const isAllNumbers = samples.every((v) => typeof v !== "boolean" && !isNaN(parseFloat(String(v))));
        const isAllDates = samples.every(
          (v) =>
            typeof v === "string" &&
            (/^\d{4}-\d{2}-\d{2}/.test(v) || !isNaN(Date.parse(v)))
        );
        const isAllBooleans = samples.every(
          (v) =>
            v === "true" ||
            v === "false" ||
            v === "0" ||
            v === "1" ||
            v === true ||
            v === false
        );

        if (isAllBooleans) col.type = "boolean";
        else if (isAllDates) col.type = "date";
        else if (isAllNumbers) col.type = "number";
        else col.type = "string";
      });

      return processed.map((row) => {
        const nextRow = { ...row };
        columns.forEach((col) => {
          nextRow[col.name] = coerceValue(nextRow[col.name], col.type);
        });
        return nextRow;
      });
    }

    case "fillNull":
      const { column, value } = config;
      if (!column) return data;
      return data.map((row) => ({
        ...row,
        [column]: row[column] === null || row[column] === undefined || row[column] === "" ? value : row[column],
      }));

    case "rename":
      const { oldName, newName } = config;
      if (!oldName || !newName) return data;
      return data.map((row) => {
        const newRow = { ...row };
        if (oldName in newRow) {
          newRow[newName] = newRow[oldName];
          delete newRow[oldName];
        }
        return newRow;
      });

    case "filter":
      const { filterColumn, operator, filterValue } = config;
      if (!filterColumn) return data;
      return data.filter((row) => {
        const v = String(row[filterColumn]);
        switch (operator) {
          case "=":
            return v === filterValue;
          case "!=":
            return v !== filterValue;
          case ">":
            return Number(v) > Number(filterValue);
          case "<":
            return Number(v) < Number(filterValue);
          case "contains":
            return v.includes(filterValue);
          case "not_contains":
            return !v.includes(filterValue);
          default:
            return true;
        }
      });

    case "transform":
      const { transformColumn, transformType } = config;
      if (!transformColumn) return data;
      return data.map((row) => {
        const val = row[transformColumn];
        let newVal = val;
        switch (transformType) {
          case "uppercase":
            newVal = typeof val === "string" ? val.toUpperCase() : val;
            break;
          case "lowercase":
            newVal = typeof val === "string" ? val.toLowerCase() : val;
            break;
          case "capitalize":
            newVal =
              typeof val === "string" ? val.charAt(0).toUpperCase() + val.slice(1) : val;
            break;
          case "parseNumber":
            newVal = parseFloat(val);
            break;
          case "parseDate":
            newVal = new Date(val).toISOString().split("T")[0];
            break;
        }
        return { ...row, [transformColumn]: newVal };
      });

    case "aggregate":
      const { groupBy, aggregateColumn, aggregationType } = config;
      if (!groupBy || !aggregateColumn) return data;
      const groups = new Map<string, any[]>();
      data.forEach((row) => {
        const key = String(row[groupBy]);
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key)!.push(row);
      });

      return Array.from(groups.entries()).map(([key, rows]) => {
        const values = rows.map((r) => Number(r[aggregateColumn])).filter((v) => !isNaN(v));
        let aggValue = 0;
        switch (aggregationType) {
          case "sum":
            aggValue = values.reduce((a, b) => a + b, 0);
            break;
          case "avg":
            aggValue = values.length > 0 ? values.reduce((a, b) => a + b, 0) / values.length : 0;
            break;
          case "count":
            aggValue = rows.length;
            break;
          case "min":
            aggValue = Math.min(...values);
            break;
          case "max":
            aggValue = Math.max(...values);
            break;
        }
        return {
          [groupBy]: key,
          [aggregateColumn]: aggValue,
        };
      });

    default:
      return data;
  }
}

function stripQuotes(value: any) {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  if ((trimmed.startsWith("\"") && trimmed.endsWith("\"")) || (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
    return trimmed.substring(1, trimmed.length - 1);
  }
  return value;
}

function coerceValue(value: any, type: string) {
  if (value === null || value === undefined || value === "" || value === "NULL") {
    return value;
  }

  const normalized = stripQuotes(value);
  switch (type) {
    case "number": {
      const num = Number(normalized);
      return Number.isNaN(num) ? normalized : num;
    }
    case "boolean": {
      if (normalized === true || normalized === false) return normalized;
      const lower = String(normalized).trim().toLowerCase();
      if (lower === "true" || lower === "1") return true;
      if (lower === "false" || lower === "0") return false;
      return normalized;
    }
    case "date": {
      const parsed = new Date(normalized);
      return isNaN(parsed.getTime()) ? normalized : normalized;
    }
    default:
      return normalized;
  }
}
