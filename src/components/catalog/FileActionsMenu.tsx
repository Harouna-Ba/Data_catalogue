import { useState, useMemo } from "react";
import { useApp } from "@/context/AppContext";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuTrigger, DropdownMenuSeparator, DropdownMenuSub,
  DropdownMenuSubTrigger, DropdownMenuSubContent, DropdownMenuPortal,
} from "@/components/ui/dropdown-menu";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  MoreHorizontal, Pencil, FolderInput, Copy, Download, FileDown,
  Trash2, FolderOpen, Eye,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export type FileKind = "dataset" | "notebook" | "query" | "export";

interface Props {
  kind: FileKind;
  id: string;
  name: string;
  onOpen?: () => void;
}

export default function FileActionsMenu({ kind, id, name, onOpen }: Props) {
  const {
    folders, projectFolderIds, activeProjectId,
    renameDataset, duplicateDataset, downloadDataset, exportDatasetToFolder, removeDataset,
    queries, runSqlAsync, updateQuery, removeQuery,
    updateNotebook, removeNotebook,
    removeExportedFile,
    moveToFolder,
  } = useApp();
  const { toast } = useToast();
  const [renameOpen, setRenameOpen] = useState(false);
  const [newName, setNewName] = useState(name);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const movableFolders = useMemo(() => {
    const scoped = activeProjectId
      ? folders.filter(f => projectFolderIds.has(f.id))
      : folders;
    return scoped.slice(0, 80);
  }, [folders, projectFolderIds, activeProjectId]);

  const doRename = () => {
    const v = newName.trim();
    if (!v) return;
    if (kind === "dataset") renameDataset(id, v);
    else if (kind === "query") updateQuery(id, { name: v });
    else if (kind === "notebook") updateNotebook(id, { name: v });
    setRenameOpen(false);
    toast({ title: "Renommé", description: v });
  };

  const doDelete = () => {
    if (kind === "dataset") removeDataset(id);
    else if (kind === "query") removeQuery(id);
    else if (kind === "notebook") removeNotebook(id);
    else if (kind === "export") removeExportedFile(id);
    setDeleteOpen(false);
    toast({ title: "Supprimé", description: name });
  };

  const doMove = (folderId: string) => {
    const itemType = kind === "export" ? "exportedFile" : kind;
    moveToFolder(itemType, id, folderId);
    toast({ title: "Déplacé", description: folders.find(f => f.id === folderId)?.name || "" });
  };

  const downloadText = (text: string, fileName: string, mimeType: string) => {
    const blob = new Blob([text], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  };

  const exportQuerySql = () => {
    const query = queries.find((q) => q.id === id);
    if (!query) return;
    const fileName = query.name.endsWith(".sql") ? query.name : `${query.name}.sql`;
    downloadText(query.sql, fileName, "application/sql;charset=utf-8");
    toast({ title: "SQL exporté", description: fileName });
  };

  const exportQueryCsv = async () => {
    const query = queries.find((q) => q.id === id);
    if (!query) return;
    const { result, columns, error } = await runSqlAsync(query.sql);
    if (error) {
      toast({ title: "Erreur SQL", description: error, variant: "destructive" });
      return;
    }
    const csvRows = [columns.join(",")].concat(
      result.map((row) => columns.map((col) => {
        const value = row[col];
        const str = value == null ? "" : String(value);
        return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
      }).join(","))
    ).join("\n");
    const fileName = name.replace(/\.sql$/i, "") + ".csv";
    downloadText(csvRows, fileName, "text/csv;charset=utf-8");
    toast({ title: "Résultats exportés", description: fileName });
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            onClick={(e) => e.stopPropagation()}
            className="p-1 rounded hover:bg-accent text-muted-foreground hover:text-foreground"
            title="Actions"
          >
            <MoreHorizontal className="w-3.5 h-3.5" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52" onClick={(e) => e.stopPropagation()}>
          {onOpen && (
            <DropdownMenuItem onClick={onOpen}>
              <Eye className="w-3.5 h-3.5 mr-2" /> Ouvrir
            </DropdownMenuItem>
          )}
          {kind !== "export" && (
            <DropdownMenuItem onClick={() => { setNewName(name); setRenameOpen(true); }}>
              <Pencil className="w-3.5 h-3.5 mr-2" /> Renommer
            </DropdownMenuItem>
          )}
          {kind === "query" && (
            <>
              <DropdownMenuItem onClick={exportQuerySql}>
                <FileDown className="w-3.5 h-3.5 mr-2" /> Exporter SQL
              </DropdownMenuItem>
              <DropdownMenuItem onClick={exportQueryCsv}>
                <Download className="w-3.5 h-3.5 mr-2" /> Exporter résultats CSV
              </DropdownMenuItem>
            </>
          )}
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <FolderInput className="w-3.5 h-3.5 mr-2" /> Déplacer vers…
            </DropdownMenuSubTrigger>
            <DropdownMenuPortal>
              <DropdownMenuSubContent className="max-h-72 overflow-y-auto w-56">
                {movableFolders.length === 0 && (
                  <div className="px-2 py-1.5 text-xs text-muted-foreground">Aucun dossier</div>
                )}
                {movableFolders.map(f => (
                  <DropdownMenuItem key={f.id} onClick={() => doMove(f.id)}>
                    <FolderOpen className="w-3.5 h-3.5 mr-2 text-primary" />
                    <span className="truncate">{f.name}</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuPortal>
          </DropdownMenuSub>

          {kind === "dataset" && (
            <>
              <DropdownMenuItem onClick={() => { const d = duplicateDataset(id); if (d) toast({ title: "Dupliqué", description: d.name }); }}>
                <Copy className="w-3.5 h-3.5 mr-2" /> Dupliquer
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => downloadDataset(id, "csv")}>
                <Download className="w-3.5 h-3.5 mr-2" /> Télécharger CSV
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => downloadDataset(id, "json")}>
                <Download className="w-3.5 h-3.5 mr-2" /> Télécharger JSON
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => { exportDatasetToFolder(id, "csv"); toast({ title: "Exporté", description: "Snapshot CSV ajouté à /exports" }); }}>
                <FileDown className="w-3.5 h-3.5 mr-2" /> Exporter snapshot CSV
              </DropdownMenuItem>
            </>
          )}

          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => setDeleteOpen(true)} className="text-destructive focus:text-destructive">
            <Trash2 className="w-3.5 h-3.5 mr-2" /> Supprimer
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={renameOpen} onOpenChange={setRenameOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Renommer</DialogTitle>
            <DialogDescription>Nouveau nom pour « {name} ».</DialogDescription>
          </DialogHeader>
          <Input value={newName} onChange={(e) => setNewName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && doRename()} autoFocus />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenameOpen(false)}>Annuler</Button>
            <Button onClick={doRename}>Renommer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Supprimer ?</DialogTitle>
            <DialogDescription>« {name} » sera définitivement supprimé. Cette action est irréversible.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteOpen(false)}>Annuler</Button>
            <Button variant="destructive" onClick={doDelete}>Supprimer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
