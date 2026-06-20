import { useState, useEffect, useCallback } from "react";
import { secureFetch } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Cloud, ExternalLink, Loader2, Check, AlertCircle } from "lucide-react";
import { motion } from "framer-motion";
import { useToast } from "@/hooks/use-toast";

interface PowerBIDataset {
  id: string;
  name: string;
  configuredBy?: string;
  refreshedDate?: string;
}

interface PowerBIReport {
  id: string;
  name: string;
  datasetId?: string;
  webUrl?: string;
}

interface PowerBIIntegrationProps {
  onDatasetSelect?: (dataset: PowerBIDataset) => void;
}

export default function PowerBIIntegration({ onDatasetSelect }: PowerBIIntegrationProps) {
  const { toast } = useToast();
  const [isConfigured, setIsConfigured] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [datasets, setDatasets] = useState<PowerBIDataset[]>([]);
  const [reports, setReports] = useState<PowerBIReport[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<"datasets" | "reports">("datasets");

  // Check Power BI configuration status on mount
  useEffect(() => {
    const checkStatus = async () => {
      try {
        const response = await secureFetch("/api/powerbi/status", { method: "GET" });
        const data = await response.json();
        setIsConfigured(data.configured);
      } catch (error) {
        console.error("Error checking Power BI status:", error);
      }
    };

    checkStatus();

    // Check for callback token in URL
    const params = new URLSearchParams(window.location.search);
    const callbackToken = params.get("powerbi_token");
    if (callbackToken) {
      setToken(callbackToken);
      localStorage.setItem("powerbi_token", callbackToken);
      // Clean up URL
      window.history.replaceState({}, document.title, window.location.pathname);
      toast({
        title: "Power BI connecté",
        description: "Vous pouvez maintenant accéder à vos datasets et rapports",
      });
    } else {
      const savedToken = localStorage.getItem("powerbi_token");
      if (savedToken) {
        setToken(savedToken);
      }
    }
  }, [toast]);

  // Fetch datasets when token is available
  useEffect(() => {
    if (!token) return;

    const fetchDatasets = async () => {
      setLoading(true);
      try {
        const response = await secureFetch(`/api/powerbi/datasets`, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
        if (!response.ok) throw new Error("Erreur lors de la récupération des datasets");

        const data = await response.json();
        setDatasets(data.value || []);
      } catch (error) {
        toast({
          title: "Erreur",
          description: error instanceof Error ? error.message : "Erreur inconnue",
          variant: "destructive",
        });
        setToken(null);
        localStorage.removeItem("powerbi_token");
      } finally {
        setLoading(false);
      }
    };

    if (activeTab === "datasets") {
      fetchDatasets();
    }
  }, [token, activeTab, toast]);

  // Fetch reports when token is available
  useEffect(() => {
    if (!token || activeTab !== "reports") return;

    const fetchReports = async () => {
      setLoading(true);
      try {
        const response = await secureFetch(`/api/powerbi/reports`, {
          method: "GET",
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });
        if (!response.ok) throw new Error("Erreur lors de la récupération des rapports");

        const data = await response.json();
        setReports(data.value || []);
      } catch (error) {
        toast({
          title: "Erreur",
          description: error instanceof Error ? error.message : "Erreur inconnue",
          variant: "destructive",
        });
      } finally {
        setLoading(false);
      }
    };

    fetchReports();
  }, [token, activeTab, toast]);

  const handleConnect = useCallback(async () => {
    try {
      const response = await secureFetch("/api/powerbi/auth", {
        method: "GET",
      });

      if (!response.ok) {
        throw new Error("Erreur lors de la récupération de l'URL d'authentification");
      }

      const data = await response.json();
      window.location.href = data.authUrl;
    } catch (error) {
      toast({
        title: "Erreur",
        description:
          error instanceof Error ? error.message : "Erreur d'authentification",
        variant: "destructive",
      });
    }
  }, [toast]);

  const handleDisconnect = useCallback(() => {
    setToken(null);
    setDatasets([]);
    setReports([]);
    localStorage.removeItem("powerbi_token");
    toast({
      title: "Déconnecté",
      description: "Vous avez été déconnecté de Power BI",
    });
  }, [toast]);

  if (!isConfigured) {
    return (
      <div className="p-6 rounded-lg border border-border/50 bg-muted/30">
        <div className="flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <h3 className="font-semibold mb-1">Power BI non configuré</h3>
            <p className="text-sm text-muted-foreground mb-4">
              L'administrateur doit configurer les identifiants Power BI dans les variables d'environnement du serveur.
            </p>
            <p className="text-xs text-muted-foreground">
              Variables requises: POWERBI_CLIENT_ID, POWERBI_CLIENT_SECRET, POWERBI_TENANT_ID
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Connection Status */}
      <div className="p-4 rounded-lg border border-border/50 bg-card/50">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-lg bg-yellow-500/10">
              <Cloud className="w-5 h-5 text-yellow-600" />
            </div>
            <div>
              <h3 className="font-semibold text-sm">Power BI</h3>
              <p className="text-xs text-muted-foreground">
                {token ? (
                  <span className="flex items-center gap-1">
                    <Check className="w-3 h-3 text-emerald-500" />
                    Connecté
                  </span>
                ) : (
                  "Non connecté"
                )}
              </p>
            </div>
          </div>
          <Button
            onClick={token ? handleDisconnect : handleConnect}
            variant={token ? "outline" : "default"}
            size="sm"
          >
            {token ? "Déconnecter" : "Connecter"}
          </Button>
        </div>
      </div>

      {/* Datasets & Reports */}
      {token && (
        <div className="space-y-4">
          {/* Tabs */}
          <div className="flex gap-2 border-b border-border">
            {(["datasets", "reports"] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`px-3 py-2 text-sm font-medium border-b-2 transition-colors ${
                  activeTab === tab
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground"
                }`}
              >
                {tab === "datasets" ? "Datasets" : "Rapports"}
                {tab === "datasets" && datasets.length > 0 && (
                  <span className="ml-2 text-xs px-2 py-0.5 rounded-full bg-muted">
                    {datasets.length}
                  </span>
                )}
                {tab === "reports" && reports.length > 0 && (
                  <span className="ml-2 text-xs px-2 py-0.5 rounded-full bg-muted">
                    {reports.length}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Content */}
          <div className="min-h-32">
            {loading ? (
              <div className="flex items-center justify-center h-32">
                <Loader2 className="w-5 h-5 text-muted-foreground animate-spin" />
              </div>
            ) : activeTab === "datasets" ? (
              datasets.length > 0 ? (
                <div className="space-y-2">
                  {datasets.map((dataset, i) => (
                    <motion.div
                      key={dataset.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.05 }}
                      className="p-3 rounded-lg border border-border/50 hover:border-primary/30 hover:bg-muted/30 transition-all cursor-pointer"
                      onClick={() => onDatasetSelect?.(dataset)}
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <h4 className="font-medium text-sm">{dataset.name}</h4>
                          <p className="text-xs text-muted-foreground mt-1">
                            ID: {dataset.id.slice(0, 8)}...
                          </p>
                        </div>
                        <ExternalLink className="w-4 h-4 text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                    </motion.div>
                  ))}
                </div>
              ) : (
                <div className="flex items-center justify-center h-32 text-muted-foreground">
                  <p className="text-sm">Aucun dataset trouvé</p>
                </div>
              )
            ) : reports.length > 0 ? (
              <div className="space-y-2">
                {reports.map((report, i) => (
                  <motion.a
                    key={report.id}
                    href={report.webUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.05 }}
                    className="block p-3 rounded-lg border border-border/50 hover:border-primary/30 hover:bg-muted/30 transition-all group"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <h4 className="font-medium text-sm group-hover:text-primary transition-colors">
                          {report.name}
                        </h4>
                        <p className="text-xs text-muted-foreground mt-1">
                          ID: {report.id.slice(0, 8)}...
                        </p>
                      </div>
                      <ExternalLink className="w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
                    </div>
                  </motion.a>
                ))}
              </div>
            ) : (
              <div className="flex items-center justify-center h-32 text-muted-foreground">
                <p className="text-sm">Aucun rapport trouvé</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
