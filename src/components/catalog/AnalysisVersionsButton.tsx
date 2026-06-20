import { useState } from "react";
import { useApp } from "@/context/AppContext";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { GitCommit, History, RotateCcw, Trash2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface Props {
  itemType: "notebook" | "query";
  itemId: string;
  itemName: string;
}

export default function AnalysisVersionsButton({ itemType, itemId, itemName }: Props) {
  const { commitVersion, restoreVersion, removeVersion, versionsForItem } = useApp();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [commitOpen, setCommitOpen] = useState(false);
  const [message, setMessage] = useState("");
  const versions = versionsForItem(itemType, itemId);

  const handleCommit = () => {
    const v = commitVersion(itemType, itemId, message);
    if (v) {
      toast({ title: "Version sauvegardée", description: v.message });
      setMessage("");
      setCommitOpen(false);
    }
  };

  const handleRestore = (vid: string) => {
    if (restoreVersion(vid)) toast({ title: "Version restaurée" });
  };

  return (
    <>
      <Button variant="ghost" size="sm" onClick={() => setOpen(true)} title="Historique des versions">
        <History className="w-3.5 h-3.5 mr-1" /> {versions.length}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Versions — {itemName}</DialogTitle>
            <DialogDescription>
              Sauvegardes manuelles (commits) de cette analyse. Restaurez à tout moment.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end">
            <Button size="sm" onClick={() => setCommitOpen(true)}>
              <GitCommit className="w-3.5 h-3.5 mr-1.5" /> Nouvelle version
            </Button>
          </div>
          <div className="max-h-80 overflow-y-auto divide-y divide-border border border-border rounded">
            {versions.length === 0 && (
              <div className="p-6 text-center text-xs text-muted-foreground">
                Aucune version sauvegardée pour le moment.
              </div>
            )}
            {versions.map(v => (
              <div key={v.id} className="flex items-center gap-2 px-3 py-2 hover:bg-accent/40">
                <GitCommit className="w-3.5 h-3.5 text-primary shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-medium truncate">{v.message}</div>
                  <div className="text-[10px] text-muted-foreground">
                    {new Date(v.createdAt).toLocaleString("fr-FR")}
                  </div>
                </div>
                <Button variant="ghost" size="sm" onClick={() => handleRestore(v.id)} title="Restaurer">
                  <RotateCcw className="w-3.5 h-3.5" />
                </Button>
                <Button variant="ghost" size="sm" onClick={() => removeVersion(v.id)} title="Supprimer">
                  <Trash2 className="w-3.5 h-3.5 text-destructive" />
                </Button>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={commitOpen} onOpenChange={setCommitOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Sauvegarder une version</DialogTitle>
            <DialogDescription>Décrivez brièvement le contenu de cette version.</DialogDescription>
          </DialogHeader>
          <Input
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="ex: ajout d'une jointure clients × commandes"
            onKeyDown={(e) => e.key === "Enter" && handleCommit()}
            autoFocus
          />
          <DialogFooter>
            <Button variant="outline" onClick={() => setCommitOpen(false)}>Annuler</Button>
            <Button onClick={handleCommit}>Sauvegarder</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
