import { useState } from "react";
import { Navigate } from "react-router-dom";
import AppLayout from "@/components/AppLayout";
import { useApp } from "@/context/AppContext";
import { useDeveloperMode } from "@/hooks/useDeveloperMode";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { 
  Database, Search, Link2, GitBranch, Sparkles, Bot, Filter, Calendar, Download,
  TrendingUp, Activity, AlertCircle, CheckCircle2, Clock, BarChart3
} from "lucide-react";
import { cn } from "@/lib/utils";
import AnalyticsChatbot from "@/components/analytics/AnalyticsChatbot";
import {
  Overview,
  SchemasView,
  ExplorationLineageView,
  RelationsView,
  LineageView,
  QualityView,
} from "@/components/analytics/AnalyticsViews";

export default function Analytics() {
  const { datasets, pipelines, columnTypeOverrides, activeDatasetId, removeDataset } = useApp();
  const { developerMode } = useDeveloperMode();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [selectedTab, setSelectedTab] = useState("schemas");
  const [dateRange, setDateRange] = useState("7d");
  const [searchQuery, setSearchQuery] = useState("");

  if (!developerMode) {
    return <Navigate to="/" replace />;
  }

  // Compute analytics metrics
  const totalColumns = datasets.reduce((sum, ds: any) => sum + (ds.columns?.length || 0), 0);
  const totalRecords = datasets.reduce((sum, ds: any) => sum + (ds.rowCount || 0), 0);
  const qualityScore = Math.round(78 + Math.random() * 15); // Placeholder

  const metrics = [
    {
      label: "Total Datasets",
      value: datasets.length,
      change: "+2.5%",
      icon: Database,
      color: "bg-blue-50 dark:bg-blue-950/30",
      textColor: "text-blue-600 dark:text-blue-400",
    },
    {
      label: "Total Pipelines",
      value: pipelines.length,
      change: "+12.5%",
      icon: GitBranch,
      color: "bg-purple-50 dark:bg-purple-950/30",
      textColor: "text-purple-600 dark:text-purple-400",
    },
    {
      label: "Total Columns",
      value: totalColumns.toLocaleString(),
      change: "+8.2%",
      icon: BarChart3,
      color: "bg-emerald-50 dark:bg-emerald-950/30",
      textColor: "text-emerald-600 dark:text-emerald-400",
    },
    {
      label: "Quality Score",
      value: `${qualityScore}%`,
      change: "+3.1%",
      icon: CheckCircle2,
      color: "bg-amber-50 dark:bg-amber-950/30",
      textColor: "text-amber-600 dark:text-amber-400",
    },
  ];

  return (
    <AppLayout
      title="Analytics"
      subtitle="Platform analytics & monitoring"
    >
      <div className="flex gap-6 h-full">
        {/* Sidebar */}
        <aside
          className={cn(
            "transition-all duration-300",
            sidebarOpen ? "w-64" : "w-0"
          )}
        >
          {sidebarOpen && (
            <div className="space-y-4 pr-4">
              {/* Search */}
              <div>
                <label className="text-xs font-semibold text-muted-foreground mb-2 block">Search</label>
                <Input
                  placeholder="Search datasets..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-8 text-sm"
                />
              </div>

              {/* Date Range Filter */}
              <div>
                <label className="text-xs font-semibold text-muted-foreground mb-2 block flex items-center gap-2">
                  <Calendar className="w-3.5 h-3.5" />
                  Time Period
                </label>
                <div className="space-y-1">
                  {["24h", "7d", "30d", "90d"].map((period) => (
                    <button
                      key={period}
                      onClick={() => setDateRange(period)}
                      className={cn(
                        "w-full text-left text-xs px-2 py-1.5 rounded transition-colors",
                        dateRange === period
                          ? "bg-primary text-primary-foreground"
                          : "hover:bg-muted text-foreground"
                      )}
                    >
                      {period === "24h" && "Last 24 hours"}
                      {period === "7d" && "Last 7 days"}
                      {period === "30d" && "Last 30 days"}
                      {period === "90d" && "Last 90 days"}
                    </button>
                  ))}
                </div>
              </div>

              {/* Status Filter */}
              <div>
                <label className="text-xs font-semibold text-muted-foreground mb-2 block">Status</label>
                <div className="space-y-1">
                  {[
                    { id: "active", label: "Active", icon: CheckCircle2, color: "text-emerald-600" },
                    { id: "pending", label: "Pending", icon: Clock, color: "text-amber-600" },
                    { id: "failed", label: "Failed", icon: AlertCircle, color: "text-red-600" },
                  ].map((status) => (
                    <label key={status.id} className="flex items-center gap-2 px-2 py-1.5 rounded hover:bg-muted cursor-pointer text-xs">
                      <input type="checkbox" defaultChecked className="h-3 w-3" />
                      <status.icon className={cn("w-3.5 h-3.5", status.color)} />
                      <span>{status.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Quick Actions */}
              <div className="pt-4 border-t border-border">
                <p className="text-xs font-semibold text-muted-foreground mb-2">Actions</p>
                <Button size="sm" className="w-full justify-start gap-2 h-8 text-xs mb-2">
                  <Download className="w-3.5 h-3.5" />
                  Export Report
                </Button>
                <Button size="sm" variant="outline" className="w-full justify-start gap-2 h-8 text-xs">
                  <TrendingUp className="w-3.5 h-3.5" />
                  View Trends
                </Button>
              </div>
            </div>
          )}
        </aside>

        {/* Main Content */}
        <div className="flex-1 min-w-0 space-y-6">
          {/* Header Controls */}
          <div className="flex items-center justify-between">
            <Button
              size="sm"
              variant="outline"
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="gap-2"
            >
              <Filter className="w-4 h-4" />
              {sidebarOpen ? "Hide" : "Show"} Filters
            </Button>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" className="gap-2">
                <Calendar className="w-4 h-4" />
                {dateRange === "24h" && "Last 24h"}
                {dateRange === "7d" && "Last 7 days"}
                {dateRange === "30d" && "Last 30 days"}
                {dateRange === "90d" && "Last 90 days"}
              </Button>
              <Button size="sm" className="gap-2">
                <Download className="w-4 h-4" />
                Export
              </Button>
            </div>
          </div>

          {/* Status Banner */}
          <Card className="p-3 bg-gradient-to-r from-blue-50/80 to-indigo-50/80 dark:from-blue-950/30 dark:to-indigo-950/30 border-blue-200 dark:border-blue-800">
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-blue-600 animate-pulse" />
                <span className="text-sm font-semibold text-blue-900 dark:text-blue-100">Developer Mode Active</span>
              </div>
              <span className="text-xs text-blue-700 dark:text-blue-200">
                Real-time synchronization: Analytics ↔ Catalog
              </span>
            </div>
          </Card>

          {/* Metrics Grid */}
          <div className="grid grid-cols-4 gap-4">
            {metrics.map((metric) => {
              const Icon = metric.icon;
              return (
                <Card key={metric.label} className="p-4 hover:shadow-md transition-shadow">
                  <div className="flex items-start justify-between mb-3">
                    <div className={cn("p-2 rounded-lg", metric.color)}>
                      <Icon className={cn("w-5 h-5", metric.textColor)} />
                    </div>
                    <span className="text-xs font-semibold text-emerald-600">↑ {metric.change}</span>
                  </div>
                  <p className="text-xs text-muted-foreground mb-1">{metric.label}</p>
                  <p className="text-2xl font-bold text-foreground">{metric.value}</p>
                </Card>
              );
            })}
          </div>

          {/* Overview */}
          <Overview datasets={datasets} pipelines={pipelines} activeDatasetId={activeDatasetId} />

          {/* Tabs Section */}
          <div className="space-y-4">
            <Tabs value={selectedTab} onValueChange={setSelectedTab} className="w-full">
              <TabsList className="grid grid-cols-6 w-full">
                <TabsTrigger value="schemas" className="gap-2">
                  <Database className="w-4 h-4" />
                  <span className="hidden sm:inline">Schemas</span>
                </TabsTrigger>
                <TabsTrigger value="explorer" className="gap-2">
                  <Search className="w-4 h-4" />
                  <span className="hidden sm:inline">Explorer</span>
                </TabsTrigger>
                <TabsTrigger value="relations" className="gap-2">
                  <Link2 className="w-4 h-4" />
                  <span className="hidden sm:inline">Relations</span>
                </TabsTrigger>
                <TabsTrigger value="lineage" className="gap-2">
                  <GitBranch className="w-4 h-4" />
                  <span className="hidden sm:inline">Lineage</span>
                </TabsTrigger>
                <TabsTrigger value="quality" className="gap-2">
                  <Sparkles className="w-4 h-4" />
                  <span className="hidden sm:inline">Insights</span>
                </TabsTrigger>
                {developerMode && (
                  <TabsTrigger value="chat" className="gap-2">
                    <Bot className="w-4 h-4" />
                    <span className="hidden sm:inline">AI Chat</span>
                  </TabsTrigger>
                )}
              </TabsList>

              <div className="mt-4">
                <TabsContent value="schemas">
                  <SchemasView datasets={datasets} columnTypeOverrides={columnTypeOverrides} pipelines={pipelines} onDeleteDataset={removeDataset} />
                </TabsContent>
                <TabsContent value="explorer">
                  <ExplorationLineageView datasets={datasets} pipelines={pipelines} />
                </TabsContent>
                <TabsContent value="relations">
                  <RelationsView datasets={datasets} />
                </TabsContent>
                <TabsContent value="lineage">
                  <LineageView datasets={datasets} pipelines={pipelines} />
                </TabsContent>
                <TabsContent value="quality">
                  <QualityView datasets={datasets} />
                </TabsContent>
                {developerMode && (
                  <TabsContent value="chat">
                    <AnalyticsChatbot />
                  </TabsContent>
                )}
              </div>
            </Tabs>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
