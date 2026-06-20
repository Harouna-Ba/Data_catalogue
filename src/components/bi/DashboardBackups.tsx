import { useState, useMemo, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { secureFetch } from "@/lib/api";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Card } from "@/components/ui/card";
import { Trash2, RotateCcw } from "lucide-react";

export default function DashboardBackups({ dashboardId, onRestore }: { dashboardId: string; onRestore: (d: any) => void }) {
  const [open, setOpen] = useState(false);
  const [serverBackups, setServerBackups] = useState<any[]>([]);
  const [loadingServer, setLoadingServer] = useState(false);

  const backups = useMemo(() => {
    try {
      const raw = localStorage.getItem("dashboard_backups") || "[]";
      const all = JSON.parse(raw);
      return all.filter((b: any) => b.dashboardId === dashboardId).slice().reverse();
    } catch (e) {
      return [];
    }
  }, [dashboardId, open]);

  useEffect(() => {
    if (!open) return;
    const load = async () => {
      setLoadingServer(true);
      try {
        const res = await secureFetch(`/api/dashboard/backups/${dashboardId}`, {
          method: 'GET',
        });
        if (res.ok) {
          const json = await res.json();
          setServerBackups(json.backups || []);
        } else {
          setServerBackups([]);
        }
      } catch (e) {
        setServerBackups([]);
      } finally {
        setLoadingServer(false);
      }
    };
    load();
  }, [open, dashboardId]);

  const handleRestore = (b: any) => {
    // create a backup of current state before restoring (allow rollback)
    try {
      const prevRaw = localStorage.getItem("dashboard_backups") || "[]";
      const prev = JSON.parse(prevRaw);
      // mark this restore action
      prev.push({ id: crypto.randomUUID(), dashboardId, ts: new Date().toISOString(), dashboard: b.dashboard });
      localStorage.setItem("dashboard_backups", JSON.stringify(prev.slice(-10)));
    } catch (e) {
      // ignore
    }
    onRestore(b.dashboard);
    setOpen(false);
  };

  const handleServerRestore = async (backupId: string) => {
    try {
      const res = await secureFetch('/api/dashboard/backups/restore', {
        method: 'POST',
        body: JSON.stringify({ backupId }),
      });
      const json = await res.json();
      if (res.ok && json.dashboard) {
        // create local backup of current state for rollback
        try {
          const prevRaw = localStorage.getItem("dashboard_backups") || "[]";
          const prev = JSON.parse(prevRaw);
          prev.push({ id: crypto.randomUUID(), dashboardId, ts: new Date().toISOString(), dashboard: json.dashboard });
          localStorage.setItem("dashboard_backups", JSON.stringify(prev.slice(-10)));
        } catch (e) {}
        onRestore(json.dashboard);
        setOpen(false);
      }
    } catch (e) {
      // ignore
    }
  };

  const handleServerDelete = async (backupId: string) => {
    try {
      const res = await secureFetch(`/api/dashboard/backups/${backupId}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setServerBackups((prev) => prev.filter((b) => b.id !== backupId));
      }
    } catch (e) {}
  };

  const handleDelete = (id: string) => {
    try {
      const raw = localStorage.getItem("dashboard_backups") || "[]";
      const all = JSON.parse(raw);
      const next = all.filter((x: any) => x.id !== id);
      localStorage.setItem("dashboard_backups", JSON.stringify(next));
      setOpen(false);
      setTimeout(() => setOpen(true), 150); // reopen to refresh list
    } catch (e) {}
  };

  return (
    <>
      <Button size="sm" variant="ghost" onClick={() => setOpen(true)} title="Backups du dashboard">
        <RotateCcw className="w-4 h-4 mr-1" />Backups
      </Button>
      <Dialog open={open} onOpenChange={(v) => setOpen(v)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Backups — restaurer le dashboard</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 mt-2">
            <div>
              <div className="flex items-center justify-between mb-2">
                <div className="text-sm font-medium">Backups serveur</div>
                <div className="text-xs text-muted-foreground">{loadingServer ? 'Chargement...' : `${serverBackups.length} trouvés`}</div>
              </div>
              {serverBackups.length === 0 && (
                <Card className="p-4 text-sm text-muted-foreground">Aucun backup serveur disponible pour ce dashboard.</Card>
              )}
              {serverBackups.map((b: any) => (
                <Card key={b.id} className="p-3 flex items-center gap-3">
                  <div className="flex-1">
                    <div className="font-medium text-sm">Sauvegarde {new Date(b.ts).toLocaleString()}</div>
                    <div className="text-xs text-muted-foreground mt-1">ID: {b.id}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="outline" onClick={() => handleServerRestore(b.id)}>Restaurer</Button>
                    <Button size="sm" variant="ghost" onClick={() => handleServerDelete(b.id)}>
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </Card>
              ))}
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <div className="text-sm font-medium">Backups locaux</div>
                <div className="text-xs text-muted-foreground">{backups.length} trouvés</div>
              </div>
              {backups.length === 0 && (
                <Card className="p-4 text-sm text-muted-foreground">Aucun backup local disponible pour ce dashboard.</Card>
              )}
              {backups.map((b: any) => (
                <Card key={b.id} className="p-3 flex items-center gap-3">
                  <div className="flex-1">
                    <div className="font-medium text-sm">Sauvegarde {new Date(b.ts).toLocaleString()}</div>
                    <div className="text-xs text-muted-foreground mt-1">ID: {b.id}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="outline" onClick={() => handleRestore(b)}>Restaurer</Button>
                    <Button size="sm" variant="ghost" onClick={() => handleDelete(b.id)}>
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setOpen(false)}>Fermer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
