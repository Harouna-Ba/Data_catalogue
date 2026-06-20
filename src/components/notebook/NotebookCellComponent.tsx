import { memo, useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import {
  Play, Trash2, Clock, ChevronDown, ChevronUp, Copy, Eraser, FileDown,
} from "lucide-react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { marked } from "marked";
import CodeMirrorEditor, { type SqlSchema, type SqlSnippet, type SqlRelationHint } from "./CodeMirrorEditor";

export type CellLanguage = "sql" | "python" | "markdown";

export interface NotebookCell {
  id: string;
  language: CellLanguage;
  code: string;
  result: any[] | null;
  columns: string[];
  stdout: string | null;
  error: string | null;
  executionTime: number | null;
  isRunning: boolean;
  executionCount?: number | null;
  installingPackage?: string | null;
  installLogs?: string[];
}

interface Props {
  cell: NotebookCell;
  index: number;
  isActive: boolean;
  canDelete: boolean;
  onRun: (id: string) => void;
  onRemove: (id: string) => void;
  onUpdateCode: (id: string, code: string) => void;
  onSetActive: (id: string) => void;
  onToggleLanguage: (id: string) => void;
  onMoveUp?: (id: string) => void;
  onMoveDown?: (id: string) => void;
  onDuplicate?: (id: string) => void;
  onClearOutput?: (id: string) => void;
  onExport?: (id: string) => void;
  onRunAndAdvance?: (id: string) => void;
  onRunAndInsertBelow?: (id: string) => void;
  pythonPackages?: string[];
  sqlSchema?: SqlSchema;
  sqlColumnTypes?: Record<string, string>;
  sqlSnippets?: SqlSnippet[];
  sqlRelations?: SqlRelationHint[];
  sqlViews?: string[];
}

function NotebookCellComponent({
  cell, index, isActive, canDelete,
  onRun, onRemove, onUpdateCode, onSetActive, onToggleLanguage,
  onMoveUp, onMoveDown, onDuplicate, onClearOutput,
  onRunAndAdvance, onRunAndInsertBelow,
  pythonPackages,
  sqlSchema, sqlColumnTypes, sqlSnippets, sqlRelations, sqlViews,
}: Props) {
  const isMarkdown = cell.language === "markdown";
  // Markdown cells: edit mode toggled by double click
  const [mdEditing, setMdEditing] = useState(isMarkdown && !cell.code);
  const mdTextareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (mdEditing && mdTextareaRef.current) mdTextareaRef.current.focus();
  }, [mdEditing]);

  const renderedMd = isMarkdown
    ? (marked.parse(cell.code || "_Double-cliquez pour éditer (Markdown)_", { async: false }) as string)
    : "";

  const execLabel = cell.isRunning
    ? "[*]"
    : cell.executionCount != null
      ? `[${cell.executionCount}]`
      : "[ ]";

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn("notebook-cell group", isActive && "active")}
      onClick={() => onSetActive(cell.id)}
    >
      {/* Cell header */}
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-[hsl(var(--notebook-cell-border))]">
        <div className="flex items-center gap-2">
          {!isMarkdown && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 gap-1 px-2 text-primary hover:bg-primary/10"
              onClick={(e) => { e.stopPropagation(); onRun(cell.id); }}
              title="Exécuter (Ctrl+Entrée)"
            >
              <Play className="w-3.5 h-3.5 fill-primary" />
              <ChevronDown className="w-3 h-3" />
            </Button>
          )}
          {!isMarkdown && (
            <Button
              variant="ghost"
              size="sm"
              className="h-7 gap-1 px-2 text-primary hover:bg-primary/10"
              onClick={(e) => { e.stopPropagation(); onExport?.(cell.id); }}
              disabled={!cell.result || cell.columns.length === 0}
              title="Exporter le résultat de la cellule"
            >
              <FileDown className="w-3.5 h-3.5 fill-primary" />
            </Button>
          )}
          <span className="text-[11px] font-mono text-muted-foreground select-none">
            {isMarkdown ? `MD ${index + 1}` : `${execLabel}`}
          </span>
        </div>
        <div className="flex items-center gap-1">
          {cell.executionTime != null && !isMarkdown && (
            <span className="text-[10px] text-muted-foreground flex items-center gap-1 mr-1">
              <Clock className="w-3 h-3" />
              {cell.executionTime.toFixed(0)}ms
            </span>
          )}
          <button
            onClick={(e) => { e.stopPropagation(); onToggleLanguage(cell.id); }}
            className={cn(
              "px-2 py-0.5 text-[11px] font-medium rounded border transition-colors",
              cell.language === "python" && "bg-[hsl(var(--accent))] text-[hsl(var(--accent-foreground))] border-[hsl(var(--accent-foreground)/0.2)]",
              cell.language === "sql" && "bg-[hsl(var(--muted))] text-[hsl(var(--muted-foreground))] border-[hsl(var(--border))]",
              cell.language === "markdown" && "bg-primary/10 text-primary border-primary/30",
            )}
            title="Changer le langage (SQL → Python → Markdown)"
          >
            {cell.language === "python" ? "Python" : cell.language === "sql" ? "SQL" : "Markdown"}
          </button>
          <div className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-0.5">
            <Button variant="ghost" size="sm" className="h-6 w-6 p-0" title="Monter"
              onClick={(e) => { e.stopPropagation(); onMoveUp?.(cell.id); }}>
              <ChevronUp className="w-3 h-3" />
            </Button>
            <Button variant="ghost" size="sm" className="h-6 w-6 p-0" title="Descendre"
              onClick={(e) => { e.stopPropagation(); onMoveDown?.(cell.id); }}>
              <ChevronDown className="w-3 h-3" />
            </Button>
            <Button variant="ghost" size="sm" className="h-6 w-6 p-0" title="Dupliquer"
              onClick={(e) => { e.stopPropagation(); onDuplicate?.(cell.id); }}>
              <Copy className="w-3 h-3" />
            </Button>
            {!isMarkdown && (
              <Button variant="ghost" size="sm" className="h-6 w-6 p-0" title="Effacer la sortie"
                onClick={(e) => { e.stopPropagation(); onClearOutput?.(cell.id); }}>
                <Eraser className="w-3 h-3" />
              </Button>
            )}
            <Button variant="ghost" size="sm" className="h-6 w-6 p-0" title="Supprimer la cellule"
              onClick={(e) => { e.stopPropagation(); onRemove(cell.id); }} disabled={!canDelete}>
              <Trash2 className="w-3 h-3 text-muted-foreground" />
            </Button>
          </div>
        </div>
      </div>

      {/* Editor area */}
      {isMarkdown ? (
        mdEditing ? (
          <textarea
            ref={mdTextareaRef}
            value={cell.code}
            onChange={(e) => onUpdateCode(cell.id, e.target.value)}
            onBlur={() => setMdEditing(false)}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                e.preventDefault();
                setMdEditing(false);
              }
            }}
            placeholder="# Titre&#10;&#10;Texte en **markdown**..."
            className="w-full min-h-[80px] px-3 py-2 text-sm font-mono bg-transparent text-foreground focus:outline-none resize-y border-0"
          />
        ) : (
          <div
            onDoubleClick={() => setMdEditing(true)}
            className="prose prose-sm max-w-none px-4 py-3 cursor-text [&_h1]:mt-0 [&_h1]:text-xl [&_h2]:text-lg [&_h3]:text-base [&_p]:my-2 [&_code]:bg-muted [&_code]:px-1 [&_code]:rounded [&_pre]:bg-muted [&_pre]:p-2 [&_pre]:rounded [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_a]:text-primary [&_a]:underline"
            // eslint-disable-next-line react/no-danger
            dangerouslySetInnerHTML={{ __html: renderedMd }}
          />
        )
      ) : (
        <CodeMirrorEditor
          code={cell.code}
          language={cell.language}
          onChange={(code) => onUpdateCode(cell.id, code)}
          onRun={() => onRun(cell.id)}
          onRunAndAdvance={onRunAndAdvance ? () => onRunAndAdvance(cell.id) : undefined}
          onRunAndInsertBelow={onRunAndInsertBelow ? () => onRunAndInsertBelow(cell.id) : undefined}
          onFocus={() => onSetActive(cell.id)}
          schema={cell.language === "sql" ? sqlSchema : undefined}
          columnTypes={cell.language === "sql" ? sqlColumnTypes : undefined}
          snippets={cell.language === "sql" ? sqlSnippets : undefined}
          relations={cell.language === "sql" ? sqlRelations : undefined}
          views={cell.language === "sql" ? sqlViews : undefined}
          pythonPackages={cell.language === "python" ? pythonPackages : undefined}
        />
      )}

      {/* Loading indicator */}
      {cell.isRunning && (
        <div className="px-4 py-2 border-t border-[hsl(var(--notebook-cell-border))]">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <div className="w-3 h-3 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            {cell.language === "python" ? "Chargement de Python..." : "Exécution..."}
          </div>
        </div>
      )}

      {cell.language === "python" && (cell.installingPackage || (cell.installLogs && cell.installLogs.length > 0)) && (
        <div className="px-4 py-3 border-t border-[hsl(var(--notebook-cell-border))] bg-slate-950/5 text-[12px] font-mono overflow-auto max-h-40">
          <div className="mb-2 text-[10px] uppercase tracking-[0.18em] text-muted-foreground">Console d’installation</div>
          {cell.installingPackage && (
            <div className="mb-2 text-[12px] text-amber-700">{cell.installingPackage}</div>
          )}
          <pre className="whitespace-pre-wrap break-words">{(cell.installLogs || []).join("\n")}</pre>
        </div>
      )}

      {/* Output */}
      {!isMarkdown && !cell.isRunning && (cell.result || cell.error || cell.stdout) && (
        <div className="notebook-output">
          {cell.error ? (
            <div className="px-4 py-3 text-sm text-destructive font-mono whitespace-pre-wrap">
              ❌ {cell.error}
            </div>
          ) : (
            <>
              {cell.stdout && (
                <pre className="px-4 py-3 text-sm text-foreground font-mono whitespace-pre-wrap border-b border-[hsl(var(--notebook-cell-border))]">
                  {cell.stdout}
                </pre>
              )}
              {cell.result && Array.isArray(cell.result) && cell.columns.length > 0 ? (
                <div className="overflow-auto max-h-[300px]">
                  <table className="data-grid w-full">
                    <thead>
                      <tr>
                        {cell.columns.map((col) => (<th key={col}>{col}</th>))}
                      </tr>
                    </thead>
                    <tbody>
                      {cell.result.slice(0, 100).map((row, ri) => (
                        <tr key={ri}>
                          {cell.columns.map((col) => (
                            <td key={col} className="max-w-[200px] truncate">
                              {row[col] != null ? String(row[col]) : "NULL"}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {cell.result.length > 100 && (
                    <div className="px-4 py-2 text-xs text-muted-foreground border-t border-border">
                      Affichage limité à 100 lignes sur {cell.result.length}
                    </div>
                  )}
                </div>
              ) : !cell.stdout ? (
                <div className="px-4 py-3 text-sm text-muted-foreground font-mono">
                  ✓ Exécuté avec succès
                </div>
              ) : null}
            </>
          )}
        </div>
      )}
    </motion.div>
  );
}

export default memo(NotebookCellComponent);
