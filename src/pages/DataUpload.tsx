import { useCallback, useState, useRef } from "react";
import AppLayout from "@/components/AppLayout";
import { useApp } from "@/context/AppContext";
import { Upload } from "lucide-react";
import { cn } from "@/lib/utils";

export default function DataUpload() {
  const { addDataset, assignDatasetToFolder, importToActiveProject, activeProjectId } = useApp();
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFiles = useCallback(
    async (files: FileList | null) => {
      if (!files) return;
      setLoading(true);
      try {
        for (const file of Array.from(files)) {
          if (activeProjectId) {
            await importToActiveProject(file);
          } else {
            const ds = await addDataset(file);
            assignDatasetToFolder(ds.id, "imports");
          }
        }
      } catch (e: any) {
        alert(e.message);
      }
      setLoading(false);
    },
    [addDataset, assignDatasetToFolder, importToActiveProject, activeProjectId]
  );

  return (
    <AppLayout title="Data Import" subtitle="Importez vos fichiers de données">
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="w-full max-w-md">
          <div
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); handleFiles(e.dataTransfer.files); }}
            onClick={() => fileRef.current?.click()}
            className={cn(
              "border-2 border-dashed rounded-lg p-12 text-center cursor-pointer transition-colors",
              dragging ? "border-primary bg-accent" : "border-border hover:border-primary/40 hover:bg-accent/50"
            )}
          >
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.xlsx,.xls,.json,.txt,.pdf"
              multiple
              className="hidden"
              onChange={(e) => handleFiles(e.target.files)}
            />
            <Upload className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
            <p className="text-base font-medium text-foreground mb-2">
              {loading ? "Chargement en cours..." : "Glissez vos fichiers ici"}
            </p>
            <p className="text-sm text-muted-foreground mb-4">
              ou cliquez pour parcourir
            </p>
            <p className="text-xs text-muted-foreground">
              Formats acceptés: CSV, XLSX, XLS, JSON, TXT, PDF
            </p>
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
