import { useState, useCallback } from "react";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { secureFetch } from "@/lib/api";
import type { DataSource } from "@/components/bi/DataSourceManager";

export function useDataSources() {
  const [sources, setSources] = useLocalStorage<DataSource[]>("bi_data_sources", []);
  const [testing, setTesting] = useState<string | null>(null);

  const addSource = useCallback((source: DataSource) => {
    setSources((prev) => [...prev, source]);
  }, [setSources]);

  const updateSource = useCallback((id: string, updates: Partial<DataSource>) => {
    setSources((prev) =>
      prev.map((s) => (s.id === id ? { ...s, ...updates } : s))
    );
  }, [setSources]);

  const deleteSource = useCallback((id: string) => {
    setSources((prev) => prev.filter((s) => s.id !== id));
  }, [setSources]);

  const testSource = useCallback(async (source: DataSource): Promise<boolean> => {
    setTesting(source.id);
    try {
      const response = await secureFetch("/api/datasource/test", {
        method: "POST",
        body: JSON.stringify({
          type: source.type,
          config: source.config,
        }),
      });

      const data = await response.json();
      if (!response.ok || !data.success) {
        throw new Error(data.error || "Impossible de tester la connexion");
      }

      return true;
    } catch (error: any) {
      console.error("Error testing data source:", error);
      throw new Error(error?.message || "Impossible de tester la connexion");
    } finally {
      setTesting(null);
    }
  }, []);

  const fetchTables = useCallback(async (source: DataSource): Promise<string[]> => {
    try {
      const response = await secureFetch("/api/datasource/tables", {
        method: "POST",
        body: JSON.stringify({ sourceType: source.type, config: source.config }),
      });
      const data = await response.json();
      if (!response.ok || data.error) {
        throw new Error(data.error || "Impossible de lister les tables");
      }
      return data.tables || [];
    } catch (error: any) {
      console.error("Error fetching source tables:", error);
      throw new Error(error?.message || "Impossible de lister les tables");
    }
  }, []);

  const getSourceById = useCallback(
    (id: string) => sources.find((s) => s.id === id),
    [sources]
  );

  return {
    sources,
    addSource,
    updateSource,
    deleteSource,
    testSource,
    fetchTables,
    getSourceById,
  };
}
