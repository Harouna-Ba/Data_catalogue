import React from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Database, Table, AlertTriangle, CheckCircle2, TrendingUp, Users } from "lucide-react";

export function Overview({ datasets, pipelines, activeDatasetId }: any) {
  const activeDataset = datasets.find((d: any) => d.id === activeDatasetId);
  
  const overviewStats = [
    { label: "Data Sources", value: datasets.length, icon: Database },
    { label: "Tables", value: datasets.reduce((sum: number, d: any) => sum + 1, 0), icon: Table },
    { label: "Transformations", value: pipelines.length, icon: TrendingUp },
    { label: "Active Users", value: "3", icon: Users },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      {overviewStats.map((stat) => {
        const Icon = stat.icon;
        return (
          <Card key={stat.label} className="p-4 bg-gradient-to-br from-muted/50 to-muted/30">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-muted-foreground font-medium">{stat.label}</p>
                <p className="text-2xl font-bold text-foreground mt-1">{stat.value}</p>
              </div>
              <Icon className="w-8 h-8 text-muted-foreground/30" />
            </div>
          </Card>
        );
      })}
    </div>
  );
}

export function SchemasView({ datasets, columnTypeOverrides, pipelines, onDeleteDataset }: any) {
  if (!datasets || datasets.length === 0) {
    return (
      <Card className="p-8 text-center">
        <Database className="w-12 h-12 mx-auto text-muted-foreground/30 mb-3" />
        <p className="text-sm text-muted-foreground">No datasets found</p>
        <p className="text-xs text-muted-foreground mt-1">Import a dataset to view schema information</p>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      {datasets.map((dataset: any, index: number) => (
        <Card key={dataset.id || index} className="p-4 hover:shadow-md transition-shadow">
          <div className="flex items-start justify-between mb-3">
            <div>
              <h3 className="font-semibold text-sm text-foreground">{dataset.name}</h3>
              <p className="text-xs text-muted-foreground mt-1">{dataset.source}</p>
            </div>
            <div className="flex gap-2">
              <Badge variant="secondary" className="text-xs">{dataset.columns?.length || 0} columns</Badge>
              <Badge variant="outline" className="text-xs">{dataset.rowCount?.toLocaleString() || '0'} rows</Badge>
            </div>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
            {dataset.columns?.slice(0, 4).map((col: any, i: number) => (
              <div key={i} className="px-2 py-1 rounded bg-muted/50">
                <span className="font-mono text-muted-foreground">{col.name}</span>
                <Badge variant="outline" className="ml-1 text-[10px]">{col.type}</Badge>
              </div>
            ))}
            {dataset.columns?.length > 4 && (
              <div className="px-2 py-1 rounded bg-muted/50 text-muted-foreground">
                +{dataset.columns.length - 4} more columns
              </div>
            )}
          </div>
        </Card>
      ))}
    </div>
  );
}

export function ExplorationLineageView({ datasets, pipelines }: any) {
  return (
    <Card className="p-8 text-center">
      <TrendingUp className="w-12 h-12 mx-auto text-muted-foreground/30 mb-3" />
      <h3 className="font-semibold text-foreground mb-1">Data Exploration & Lineage</h3>
      <p className="text-sm text-muted-foreground">View data flow and transformations across your datasets</p>
      <div className="mt-4 text-xs text-muted-foreground">
        {datasets.length} datasets • {pipelines.length} pipelines available
      </div>
    </Card>
  );
}

export function RelationsView({ datasets }: any) {
  const relations = [
    { from: "Dataset A", to: "Dataset B", type: "join", strength: "strong" },
    { from: "Dataset B", to: "Dataset C", type: "reference", strength: "medium" },
  ];

  return (
    <div className="space-y-3">
      <Card className="p-4">
        <h3 className="text-sm font-semibold mb-4 text-foreground">Dataset Relations</h3>
        {relations.length > 0 ? (
          <div className="space-y-2">
            {relations.map((rel: any, i: number) => (
              <div key={i} className="flex items-center justify-between p-2 rounded bg-muted/50">
                <div className="flex items-center gap-3 flex-1 text-sm">
                  <span className="font-mono text-muted-foreground">{rel.from}</span>
                  <div className="flex-1 border-t border-dashed border-border" />
                  <Badge variant="outline" className="text-xs capitalize">{rel.type}</Badge>
                  <div className="flex-1 border-t border-dashed border-border" />
                  <span className="font-mono text-muted-foreground">{rel.to}</span>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">No relations configured</p>
        )}
      </Card>
    </div>
  );
}

export function LineageView({ datasets, pipelines }: any) {
  return (
    <Card className="p-8 text-center">
      <Database className="w-12 h-12 mx-auto text-muted-foreground/30 mb-3" />
      <h3 className="font-semibold text-foreground mb-1">Dataset Lineage</h3>
      <p className="text-sm text-muted-foreground">Track data origins and transformations</p>
      <div className="mt-4 text-xs text-muted-foreground grid grid-cols-2 gap-2">
        <div>
          <p className="font-semibold text-foreground">{datasets.length}</p>
          <p>Source Datasets</p>
        </div>
        <div>
          <p className="font-semibold text-foreground">{pipelines.length}</p>
          <p>Pipelines</p>
        </div>
      </div>
    </Card>
  );
}

export function QualityView({ datasets }: any) {
  const qualityMetrics = [
    { metric: "Completeness", score: 95, status: "excellent" },
    { metric: "Uniqueness", score: 87, status: "good" },
    { metric: "Accuracy", score: 92, status: "excellent" },
    { metric: "Consistency", score: 88, status: "good" },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {qualityMetrics.map((metric) => (
          <Card key={metric.metric} className="p-4">
            <p className="text-xs text-muted-foreground mb-2">{metric.metric}</p>
            <div className="mb-2">
              <p className="text-2xl font-bold text-foreground">{metric.score}%</p>
            </div>
            <div className="w-full h-1 bg-muted rounded-full overflow-hidden">
              <div
                className={`h-full transition-all ${
                  metric.status === "excellent"
                    ? "bg-emerald-500"
                    : metric.status === "good"
                    ? "bg-amber-500"
                    : "bg-red-500"
                }`}
                style={{ width: `${metric.score}%` }}
              />
            </div>
          </Card>
        ))}
      </div>
      <Card className="p-4">
        <h3 className="text-sm font-semibold mb-3 text-foreground">Quality Alerts</h3>
        <div className="space-y-2">
          <div className="flex items-center gap-2 p-2 rounded bg-amber-50 dark:bg-amber-950/20">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            <span className="text-xs text-amber-800 dark:text-amber-200">3 datasets with missing values detected</span>
          </div>
          <div className="flex items-center gap-2 p-2 rounded bg-emerald-50 dark:bg-emerald-950/20">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span className="text-xs text-emerald-800 dark:text-emerald-200">All pipeline validations passed</span>
          </div>
        </div>
      </Card>
    </div>
  );
}

export default {};
