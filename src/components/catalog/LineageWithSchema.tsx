import { ChevronDown, ChevronUp } from 'lucide-react';
import { useState, useMemo } from 'react';
import LineageGraph from './LineageGraph';

interface Column {
  name: string;
  type: string;
  nullPct?: number;
  distinct?: number;
}

interface LineageWithSchemaProps {
  nodes: any[];
  edges: { from: string; to: string }[];
  highlighted?: string[];
  schema?: Column[];
  datasetName?: string;
}

/**
 * Enhanced Lineage visualization with integrated schema preview
 * Provides both the data flow diagram and the underlying table schema
 */
export default function LineageWithSchema({
  nodes,
  edges,
  highlighted,
  schema,
  datasetName,
}: LineageWithSchemaProps) {
  const [schemaExpanded, setSchemaExpanded] = useState(true);

  const schemaStats = useMemo(() => {
    if (!schema || schema.length === 0) return null;
    
    const nullCount = schema.filter(c => c.nullPct && c.nullPct > 0).length;
    const totalColumns = schema.length;
    
    return {
      totalColumns,
      nullCount,
      avgNullPct: schema.reduce((sum, c) => sum + (c.nullPct || 0), 0) / totalColumns,
    };
  }, [schema]);

  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border bg-card">
      {/* Main Lineage Graph */}
      <div className="p-4 pt-3">
        <LineageGraph
          nodes={nodes}
          edges={edges}
          highlighted={highlighted}
        />
      </div>

      {/* Schema Sub-section */}
      {schema && schema.length > 0 && (
        <div className="border-t border-border">
          <button
            onClick={() => setSchemaExpanded(!schemaExpanded)}
            className="w-full flex items-center justify-between px-4 py-3 text-sm font-semibold text-foreground hover:bg-muted/30 transition-colors"
          >
            <div className="flex items-center gap-2">
              {schemaExpanded ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Table Schema
              </span>
              {datasetName && (
                <span className="text-[10px] text-foreground font-mono">{datasetName}</span>
              )}
            </div>
            {schemaStats && (
              <div className="text-[10px] text-muted-foreground space-x-3 flex">
                <span>{schemaStats.totalColumns} columns</span>
                {schemaStats.nullCount > 0 && (
                  <span className="text-amber-600">{schemaStats.nullCount} with nulls</span>
                )}
              </div>
            )}
          </button>

          {schemaExpanded && (
            <div className="px-4 pb-3 overflow-x-auto max-h-[220px] overflow-y-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-[10px] text-muted-foreground border-b border-border/50">
                    <th className="text-left py-2 px-2 font-medium">Column</th>
                    <th className="text-left py-2 px-2 font-medium">Type</th>
                    {schema[0].nullPct !== undefined && (
                      <th className="text-left py-2 px-2 font-medium">Null %</th>
                    )}
                    {schema[0].distinct !== undefined && (
                      <th className="text-left py-2 px-2 font-medium">Distinct</th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {schema.map((col, idx) => (
                    <tr
                      key={col.name}
                      className={`border-t border-border/30 hover:bg-muted/30 transition-colors ${
                        idx % 2 === 0 ? 'bg-muted/5' : ''
                      }`}
                    >
                      <td className="py-2 px-2">
                        <span className="font-mono text-foreground">{col.name}</span>
                      </td>
                      <td className="py-2 px-2">
                        <span className="px-1.5 py-0.5 rounded bg-muted/50 text-[10px] font-mono text-muted-foreground">
                          {col.type}
                        </span>
                      </td>
                      {col.nullPct !== undefined && (
                        <td className="py-2 px-2">
                          <span
                            className={`text-[10px] font-mono ${
                              col.nullPct > 20
                                ? 'text-amber-600 font-semibold'
                                : col.nullPct > 0
                                ? 'text-muted-foreground'
                                : 'text-green-600'
                            }`}
                          >
                            {col.nullPct.toFixed(1)}%
                          </span>
                        </td>
                      )}
                      {col.distinct !== undefined && (
                        <td className="py-2 px-2">
                          <span className="text-[10px] text-muted-foreground font-mono">
                            {col.distinct}
                          </span>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <div className="px-4 pb-3 text-[10px] text-muted-foreground">
        <span className="block">📊 <strong>Lineage Tips:</strong> Scroll wheel to zoom · Middle-click or Ctrl+Click to pan · Drag nodes to rearrange</span>
      </div>
    </div>
  );
}
