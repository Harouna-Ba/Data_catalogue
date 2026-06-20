import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { RefreshCw, Pause, Play, Settings } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useToast } from "@/hooks/use-toast";

interface RefreshConfig {
  enabled: boolean;
  interval: number; // in seconds
  lastRefresh?: Date;
}

interface DashboardRefreshProps {
  config: RefreshConfig;
  onConfigChange: (config: RefreshConfig) => void;
  onRefresh: () => Promise<void>;
}

const refreshIntervals = [
  { value: 0, label: "Manuel" },
  { value: 30, label: "30 secondes" },
  { value: 60, label: "1 minute" },
  { value: 300, label: "5 minutes" },
  { value: 600, label: "10 minutes" },
  { value: 1800, label: "30 minutes" },
  { value: 3600, label: "1 heure" },
];

export default function DashboardRefresh({
  config,
  onConfigChange,
  onRefresh,
}: DashboardRefreshProps) {
  const { toast } = useToast();
  const [showSettings, setShowSettings] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [timeUntilRefresh, setTimeUntilRefresh] = useState<number | null>(null);

  // Auto-refresh interval
  useEffect(() => {
    if (!config.enabled || config.interval === 0) {
      return;
    }

    let countdown = config.interval;
    const interval = setInterval(async () => {
      countdown--;
      setTimeUntilRefresh(countdown);

      if (countdown <= 0) {
        setIsRefreshing(true);
        try {
          await onRefresh();
          onConfigChange({
            ...config,
            lastRefresh: new Date(),
          });
          countdown = config.interval;
          toast({
            title: "Données actualisées",
            description: `Dernière mise à jour : ${new Date().toLocaleTimeString()}`,
          });
        } catch (error) {
          toast({
            title: "Erreur de refresh",
            description:
              error instanceof Error ? error.message : "Erreur inconnue",
            variant: "destructive",
          });
        } finally {
          setIsRefreshing(false);
        }
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [config, onRefresh, onConfigChange, toast]);

  const handleManualRefresh = useCallback(async () => {
    setIsRefreshing(true);
    try {
      await onRefresh();
      onConfigChange({
        ...config,
        lastRefresh: new Date(),
      });
      toast({
        title: "Données actualisées",
        description: `À ${new Date().toLocaleTimeString()}`,
      });
    } catch (error) {
      toast({
        title: "Erreur",
        description: error instanceof Error ? error.message : "Erreur inconnue",
        variant: "destructive",
      });
    } finally {
      setIsRefreshing(false);
    }
  }, [config, onRefresh, onConfigChange, toast]);

  const handleIntervalChange = (interval: number) => {
    onConfigChange({
      ...config,
      interval,
      enabled: interval > 0,
    });
    setTimeUntilRefresh(null);
  };

  const formatTimeLeft = (seconds: number | null) => {
    if (seconds === null) return "";
    if (seconds <= 0) return "Maintenant";
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${minutes}m ${secs}s`;
  };

  return (
    <div className="flex items-center gap-2">
      {/* Manual Refresh Button */}
      <Button
        size="sm"
        variant="outline"
        onClick={handleManualRefresh}
        disabled={isRefreshing}
        className="gap-1.5"
      >
        <RefreshCw
          className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin" : ""}`}
        />
        {isRefreshing ? "Actualisation..." : "Actualiser"}
      </Button>

      {/* Status & Timer */}
      {config.enabled && config.interval > 0 && (
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-md bg-muted text-xs font-medium text-muted-foreground">
          {config.enabled ? (
            <Play className="w-3 h-3 text-emerald-500" />
          ) : (
            <Pause className="w-3 h-3 text-amber-500" />
          )}
          {formatTimeLeft(timeUntilRefresh)}
        </div>
      )}

      {/* Settings Button */}
      <div className="relative">
        <Button
          size="sm"
          variant="outline"
          onClick={() => setShowSettings(!showSettings)}
          className="gap-1.5"
        >
          <Settings className="w-3.5 h-3.5" />
        </Button>

        {/* Settings Dropdown */}
        <AnimatePresence>
          {showSettings && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: -8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: -8 }}
              className="absolute top-full right-0 mt-2 p-3 bg-card border border-border rounded-lg shadow-lg min-w-48 z-50"
            >
              <h4 className="font-semibold text-xs uppercase tracking-wider mb-2 text-muted-foreground">
                Actualisation Auto
              </h4>
              <div className="space-y-1">
                {refreshIntervals.map((item) => (
                  <button
                    key={item.value}
                    onClick={() => {
                      handleIntervalChange(item.value);
                      setShowSettings(false);
                    }}
                    className={`block w-full text-left px-3 py-2 text-sm rounded-md transition-colors ${
                      config.interval === item.value
                        ? "bg-primary text-primary-foreground"
                        : "hover:bg-muted text-foreground"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {/* Last Refresh Info */}
              {config.lastRefresh && (
                <div className="mt-3 pt-3 border-t border-border">
                  <p className="text-xs text-muted-foreground">
                    Dernière mise à jour:
                    <br />
                    {new Date(config.lastRefresh).toLocaleTimeString()}
                  </p>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
