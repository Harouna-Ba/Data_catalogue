import { useState } from "react";
import { useApp } from "@/context/AppContext";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  defaultName?: string;
  onConfirm: (name: string, folderId: string | undefined) => void;
}

/** Dialog asking notebook name + save location at creation time. */
export default function NotebookLocationDialog({ open, onOpenChange, defaultName = "", onConfirm }: Props) {
  const { folders, activeProjectId, projectFolderIds } = useApp();
  const [name, setName] = useState(defaultName || "Nouveau notebook");
  const [folderId, setFolderId] = useState<string>("");

  const candidateFolders = folders.filter((f) => {
    if (!activeProjectId) return true;
    return projectFolderIds.has(f.id);
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Créer un notebook</DialogTitle>
          <DialogDescription>Choisissez où sauvegarder ce notebook. L'autosave sera activé automatiquement.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3 py-2">
          <div className="space-y-1.5">
            <Label>Nom</Label>
            <Input value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          </div>
          <div className="space-y-1.5">
            <Label>Emplacement</Label>
            <select
              value={folderId}
              onChange={(e) => setFolderId(e.target.value)}
              className="w-full h-10 px-3 rounded-md border border-border bg-background text-sm"
            >
              <option value="">Auto (dossier notebooks du projet actif)</option>
              {candidateFolders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Annuler</Button>
          <Button onClick={() => { onConfirm(name.trim() || "Sans titre", folderId || undefined); onOpenChange(false); }} disabled={!name.trim()}>
            Créer
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
