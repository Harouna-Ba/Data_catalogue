import { useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import {
  Bell, Plus, Trash2, Edit, Save, X, AlertCircle, CheckCircle2,
  Loader2,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useToast } from "@/hooks/use-toast";

export interface MetricAlert {
  id: string;
  name: string;
  metricName: string;
  condition: "above" | "below" | "equals";
  threshold: number;
  enabled: boolean;
  notifyEmail?: string;
  lastTriggered?: Date;
  createdAt: Date;
}

interface DashboardAlertsProps {
  alerts: MetricAlert[];
  onAddAlert: (alert: MetricAlert) => void;
  onDeleteAlert: (id: string) => void;
  onUpdateAlert: (id: string, alert: Partial<MetricAlert>) => void;
  availableMetrics?: string[];
}

const conditionLabels: Record<string, string> = {
  above: "Au-dessus de",
  below: "En-dessous de",
  equals: "Égal à",
};

export default function DashboardAlerts({
  alerts,
  onAddAlert,
  onDeleteAlert,
  onUpdateAlert,
  availableMetrics = [],
}: DashboardAlertsProps) {
  const { toast } = useToast();
  const [showAdd, setShowAdd] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formData, setFormData] = useState<Partial<MetricAlert>>({
    condition: "above",
    enabled: true,
  });
  const [testing, setTesting] = useState<string | null>(null);

  const handleAddAlert = useCallback(() => {
    if (!formData.name || !formData.metricName || formData.threshold === undefined) {
      toast({
        title: "Champs manquants",
        description: "Complétez tous les champs",
        variant: "destructive",
      });
      return;
    }

    const alert: MetricAlert = {
      id: crypto.randomUUID(),
      name: formData.name,
      metricName: formData.metricName,
      condition: formData.condition || "above",
      threshold: formData.threshold,
      enabled: formData.enabled !== false,
      notifyEmail: formData.notifyEmail,
      createdAt: new Date(),
    };

    onAddAlert(alert);
    setFormData({ condition: "above", enabled: true });
    setShowAdd(false);
    toast({
      title: "Alerte créée",
      description: `"${alert.name}" a été créée`,
    });
  }, [formData, onAddAlert, toast]);

  const handleSaveEdit = useCallback(() => {
    if (editingId && formData.name && formData.metricName) {
      onUpdateAlert(editingId, formData);
      setEditingId(null);
      setFormData({ condition: "above", enabled: true });
      toast({
        title: "Alerte mise à jour",
        description: "Les modifications ont été sauvegardées",
      });
    }
  }, [editingId, formData, onUpdateAlert, toast]);

  const handleEditAlert = useCallback((alert: MetricAlert) => {
    setFormData(alert);
    setEditingId(alert.id);
  }, []);

  const handleTestAlert = useCallback(async (alert: MetricAlert) => {
    setTesting(alert.id);
    try {
      // Simulate sending test notification
      await new Promise((resolve) => setTimeout(resolve, 1000));

      if (alert.notifyEmail) {
        toast({
          title: "Test envoyé",
          description: `Email de test envoyé à ${alert.notifyEmail}`,
        });
      } else {
        toast({
          title: "Aucun email configuré",
          description: "Veuillez configurer une adresse email pour les notifications",
          variant: "destructive",
        });
      }
    } finally {
      setTesting(null);
    }
  }, [toast]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-primary" />
          <h3 className="text-sm font-semibold">Alertes Métriques</h3>
        </div>
        <Button size="sm" onClick={() => setShowAdd(true)} className="gap-1.5">
          <Plus className="w-3.5 h-3.5" />
          Ajouter
        </Button>
      </div>

      {/* Alerts List */}
      <div className="space-y-2">
        {alerts.map((alert) => (
          <motion.div
            key={alert.id}
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            className="p-3 rounded-lg border border-border/50 bg-card/50 hover:bg-card transition-colors group"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <input
                    type="checkbox"
                    checked={alert.enabled}
                    onChange={(e) =>
                      onUpdateAlert(alert.id, { enabled: e.target.checked })
                    }
                    className="w-4 h-4 rounded border-border cursor-pointer"
                  />
                  <h4 className="font-medium text-sm">{alert.name}</h4>
                  {alert.enabled && (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  {alert.metricName} {conditionLabels[alert.condition]} {alert.threshold}
                  {alert.notifyEmail && ` · ${alert.notifyEmail}`}
                </p>
                {alert.lastTriggered && (
                  <p className="text-xs text-muted-foreground/60 mt-1">
                    Déclenché: {new Date(alert.lastTriggered).toLocaleDateString()}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => handleTestAlert(alert)}
                  disabled={testing === alert.id}
                  className="h-7 px-2 gap-1"
                >
                  {testing === alert.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5" />
                  )}
                  Tester
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => handleEditAlert(alert)}
                  className="h-7 px-2"
                >
                  <Edit className="w-3.5 h-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    onDeleteAlert(alert.id);
                    toast({
                      title: "Alerte supprimée",
                    });
                  }}
                  className="h-7 px-2 text-destructive hover:text-destructive"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </Button>
              </div>
            </div>
          </motion.div>
        ))}
        {alerts.length === 0 && !showAdd && (
          <p className="text-xs text-muted-foreground text-center py-4">
            Aucune alerte configurée
          </p>
        )}
      </div>

      {/* Add Form */}
      <AnimatePresence>
        {showAdd && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="p-4 rounded-lg border border-border/50 bg-muted/20 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-sm">Nouvelle Alerte</h4>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setShowAdd(false);
                    setFormData({ condition: "above", enabled: true });
                  }}
                  className="h-6 w-6 p-0"
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>

              {/* Name */}
              <div>
                <label className="block text-xs font-medium mb-1.5">
                  Nom de l'alerte
                </label>
                <input
                  type="text"
                  value={formData.name || ""}
                  onChange={(e) =>
                    setFormData((p) => ({ ...p, name: e.target.value }))
                  }
                  placeholder="Ex: Revenus élevés"
                  className="w-full px-3 py-2 rounded-md border border-border bg-background text-sm focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>

              {/* Metric */}
              <div>
                <label className="block text-xs font-medium mb-1.5">
                  Métrique
                </label>
                {availableMetrics.length > 0 ? (
                  <select
                    value={formData.metricName || ""}
                    onChange={(e) =>
                      setFormData((p) => ({ ...p, metricName: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-md border border-border bg-background text-sm focus:outline-none focus:ring-1 focus:ring-ring"
                  >
                    <option value="">Sélectionner...</option>
                    {availableMetrics.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    value={formData.metricName || ""}
                    onChange={(e) =>
                      setFormData((p) => ({ ...p, metricName: e.target.value }))
                    }
                    placeholder="Ex: revenue, users_count"
                    className="w-full px-3 py-2 rounded-md border border-border bg-background text-sm focus:outline-none focus:ring-1 focus:ring-ring"
                  />
                )}
              </div>

              {/* Condition & Threshold */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1.5">
                    Condition
                  </label>
                  <select
                    value={formData.condition || "above"}
                    onChange={(e) =>
                      setFormData((p) => ({
                        ...p,
                        condition: e.target.value as any,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-md border border-border bg-background text-sm focus:outline-none focus:ring-1 focus:ring-ring"
                  >
                    {Object.entries(conditionLabels).map(([val, label]) => (
                      <option key={val} value={val}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1.5">
                    Seuil
                  </label>
                  <input
                    type="number"
                    value={formData.threshold || ""}
                    onChange={(e) =>
                      setFormData((p) => ({
                        ...p,
                        threshold: Number(e.target.value),
                      }))
                    }
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-md border border-border bg-background text-sm focus:outline-none focus:ring-1 focus:ring-ring"
                  />
                </div>
              </div>

              {/* Email */}
              <div>
                <label className="block text-xs font-medium mb-1.5">
                  Email de notification (optionnel)
                </label>
                <input
                  type="email"
                  value={formData.notifyEmail || ""}
                  onChange={(e) =>
                    setFormData((p) => ({ ...p, notifyEmail: e.target.value }))
                  }
                  placeholder="user@example.com"
                  className="w-full px-3 py-2 rounded-md border border-border bg-background text-sm focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>

              {/* Actions */}
              <div className="flex items-center gap-2 pt-2">
                <Button size="sm" onClick={handleAddAlert} className="gap-1.5">
                  <Plus className="w-3.5 h-3.5" />
                  Créer
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setShowAdd(false);
                    setFormData({ condition: "above", enabled: true });
                  }}
                >
                  Annuler
                </Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Edit Form */}
      <AnimatePresence>
        {editingId && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="p-4 rounded-lg border border-border/50 bg-muted/20 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-sm">Modifier l'Alerte</h4>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setEditingId(null);
                    setFormData({ condition: "above", enabled: true });
                  }}
                  className="h-6 w-6 p-0"
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>

              {/* Same fields as add */}
              <div>
                <label className="block text-xs font-medium mb-1.5">
                  Nom
                </label>
                <input
                  type="text"
                  value={formData.name || ""}
                  onChange={(e) =>
                    setFormData((p) => ({ ...p, name: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-md border border-border bg-background text-sm focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>

              <div>
                <label className="block text-xs font-medium mb-1.5">
                  Métrique
                </label>
                <input
                  type="text"
                  value={formData.metricName || ""}
                  onChange={(e) =>
                    setFormData((p) => ({ ...p, metricName: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-md border border-border bg-background text-sm focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1.5">
                    Condition
                  </label>
                  <select
                    value={formData.condition || "above"}
                    onChange={(e) =>
                      setFormData((p) => ({
                        ...p,
                        condition: e.target.value as any,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-md border border-border bg-background text-sm focus:outline-none focus:ring-1 focus:ring-ring"
                  >
                    {Object.entries(conditionLabels).map(([val, label]) => (
                      <option key={val} value={val}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1.5">
                    Seuil
                  </label>
                  <input
                    type="number"
                    value={formData.threshold || ""}
                    onChange={(e) =>
                      setFormData((p) => ({
                        ...p,
                        threshold: Number(e.target.value),
                      }))
                    }
                    className="w-full px-3 py-2 rounded-md border border-border bg-background text-sm focus:outline-none focus:ring-1 focus:ring-ring"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium mb-1.5">
                  Email
                </label>
                <input
                  type="email"
                  value={formData.notifyEmail || ""}
                  onChange={(e) =>
                    setFormData((p) => ({ ...p, notifyEmail: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-md border border-border bg-background text-sm focus:outline-none focus:ring-1 focus:ring-ring"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <Button
                  size="sm"
                  onClick={handleSaveEdit}
                  className="gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  Sauvegarder
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setEditingId(null);
                    setFormData({ condition: "above", enabled: true });
                  }}
                >
                  Annuler
                </Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
