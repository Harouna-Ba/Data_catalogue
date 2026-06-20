import { useRef, useEffect, useCallback } from "react";
import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter } from "@codemirror/view";
import { EditorState, Compartment } from "@codemirror/state";
import { sql } from "@codemirror/lang-sql";
import { python } from "@codemirror/lang-python";
import { defaultKeymap, indentWithTab } from "@codemirror/commands";
import { syntaxHighlighting, defaultHighlightStyle, bracketMatching } from "@codemirror/language";
import { closeBrackets, autocompletion, completionKeymap, CompletionContext, snippetCompletion } from "@codemirror/autocomplete";
import type { CellLanguage } from "./NotebookCellComponent";

export interface SqlSchema {
  // table name -> column names
  [table: string]: string[];
}

export interface SqlSnippet {
  label: string;
  insert: string;
  detail?: string;
  info?: string;
}

export interface SqlRelationHint {
  from: string;
  fromCol: string;
  to: string;
  toCol: string;
}

interface Props {
  code: string;
  language: CellLanguage;
  onChange: (code: string) => void;
  onRun: () => void;
  onRunAndAdvance?: () => void;
  onRunAndInsertBelow?: () => void;
  onFocus?: () => void;
  schema?: SqlSchema;
  defaultTable?: string;
  columnTypes?: Record<string, string>;
  snippets?: SqlSnippet[];
  relations?: SqlRelationHint[];
  views?: string[];
  pythonPackages?: string[];
}

const SQL_FUNCTIONS = [
  { label: "COUNT", detail: "aggregate", info: "COUNT(expr) — number of rows" },
  { label: "SUM", detail: "aggregate", info: "SUM(expr) — total" },
  { label: "AVG", detail: "aggregate", info: "AVG(expr) — average" },
  { label: "MIN", detail: "aggregate", info: "MIN(expr)" },
  { label: "MAX", detail: "aggregate", info: "MAX(expr)" },
  { label: "ROUND", detail: "math", info: "ROUND(num, n)" },
  { label: "ABS", detail: "math", info: "ABS(num)" },
  { label: "COALESCE", detail: "null", info: "COALESCE(a, b, ...)" },
  { label: "CAST", detail: "convert", info: "CAST(expr AS TYPE)" },
  { label: "UPPER", detail: "string", info: "UPPER(str)" },
  { label: "LOWER", detail: "string", info: "LOWER(str)" },
  { label: "SUBSTRING", detail: "string", info: "SUBSTRING(str, from, len)" },
  { label: "LENGTH", detail: "string", info: "LENGTH(str)" },
  { label: "TRIM", detail: "string", info: "TRIM(str)" },
  { label: "CONCAT", detail: "string", info: "CONCAT(a, b)" },
  { label: "DATE", detail: "date", info: "DATE(expr)" },
  { label: "NOW", detail: "date", info: "NOW()" },
  { label: "DISTINCT", detail: "keyword" },
  { label: "GROUP BY", detail: "clause" },
  { label: "ORDER BY", detail: "clause" },
  { label: "LIMIT", detail: "clause" },
  { label: "WHERE", detail: "clause" },
  { label: "JOIN", detail: "clause" },
  { label: "LEFT JOIN", detail: "clause" },
  { label: "INNER JOIN", detail: "clause" },
  { label: "AS", detail: "alias" },
];

const PYTHON_KEYWORDS = [
  "import", "from", "as", "def", "class", "if", "else", "elif", "for", "while", "try", "except", "finally", "with", "return", "yield", "async", "await", "lambda", "pass", "break", "continue", "True", "False", "None",
];

const PYTHON_BUILTINS = [
  "print", "len", "range", "list", "dict", "set", "tuple", "int", "float", "str", "bool", "enumerate", "zip", "map", "filter", "sorted", "min", "max", "sum", "any", "all", "open", "help", "dir", "type", "isinstance", "issubclass", "abs",
];

const PYTHON_PACKAGE_COMPLETIONS: Record<string, { label: string; type: string; detail: string }[]> = {
  pandas: [
    { label: "DataFrame", type: "class", detail: "pandas" },
    { label: "Series", type: "class", detail: "pandas" },
    { label: "read_csv", type: "function", detail: "pandas" },
    { label: "to_datetime", type: "function", detail: "pandas" },
    { label: "concat", type: "function", detail: "pandas" },
    { label: "merge", type: "function", detail: "pandas" },
    { label: "pivot", type: "function", detail: "pandas" },
    { label: "pivot_table", type: "function", detail: "pandas" },
    { label: "melt", type: "function", detail: "pandas" },
    { label: "groupby", type: "function", detail: "pandas" },
    { label: "rolling", type: "function", detail: "pandas" },
    { label: "io", type: "module", detail: "pandas" },
    { label: "util", type: "module", detail: "pandas" },
    { label: "core", type: "module", detail: "pandas" },
  ],
  numpy: [
    { label: "array", type: "function", detail: "numpy" },
    { label: "arange", type: "function", detail: "numpy" },
    { label: "zeros", type: "function", detail: "numpy" },
    { label: "ones", type: "function", detail: "numpy" },
    { label: "linspace", type: "function", detail: "numpy" },
    { label: "random", type: "module", detail: "numpy" },
    { label: "mean", type: "function", detail: "numpy" },
    { label: "sum", type: "function", detail: "numpy" },
    { label: "dot", type: "function", detail: "numpy" },
    { label: "linalg", type: "module", detail: "numpy" },
    { label: "fft", type: "module", detail: "numpy" },
  ],
  matplotlib: [
    { label: "pyplot", type: "module", detail: "matplotlib" },
    { label: "figure", type: "function", detail: "matplotlib" },
    { label: "show", type: "function", detail: "matplotlib.pyplot" },
    { label: "plot", type: "function", detail: "matplotlib.pyplot" },
    { label: "scatter", type: "function", detail: "matplotlib.pyplot" },
    { label: "hist", type: "function", detail: "matplotlib.pyplot" },
    { label: "subplots", type: "function", detail: "matplotlib.pyplot" },
  ],
  seaborn: [
    { label: "heatmap", type: "function", detail: "seaborn" },
    { label: "scatterplot", type: "function", detail: "seaborn" },
    { label: "lineplot", type: "function", detail: "seaborn" },
    { label: "barplot", type: "function", detail: "seaborn" },
    { label: "pairplot", type: "function", detail: "seaborn" },
    { label: "set_theme", type: "function", detail: "seaborn" },
  ],
  sklearn: [
    { label: "preprocessing", type: "module", detail: "sklearn" },
    { label: "linear_model", type: "module", detail: "sklearn" },
    { label: "metrics", type: "module", detail: "sklearn" },
    { label: "model_selection", type: "module", detail: "sklearn" },
    { label: "ensemble", type: "module", detail: "sklearn" },
    { label: "datasets", type: "module", detail: "sklearn" },
  ],
};

const lightTheme = EditorView.theme({
  "&": { backgroundColor: "transparent", fontSize: "13px" },
  ".cm-content": { fontFamily: "'IBM Plex Mono', monospace", padding: "12px 0", caretColor: "hsl(215 60% 42%)" },
  ".cm-gutters": { backgroundColor: "transparent", borderRight: "1px solid hsl(220 14% 89%)", color: "hsl(220 10% 46% / 0.5)", fontFamily: "'IBM Plex Mono', monospace", fontSize: "11px", minWidth: "36px" },
  ".cm-activeLineGutter": { backgroundColor: "transparent", color: "hsl(215 60% 42%)" },
  ".cm-activeLine": { backgroundColor: "hsl(215 60% 95% / 0.5)" },
  ".cm-cursor": { borderLeftColor: "hsl(215 60% 42%)" },
  ".cm-selectionBackground": { backgroundColor: "hsl(215 60% 42% / 0.15) !important" },
  "&.cm-focused .cm-selectionBackground": { backgroundColor: "hsl(215 60% 42% / 0.2) !important" },
  ".cm-line": { padding: "0 12px" },
  "&.cm-focused": { outline: "none" },
  ".cm-tooltip-autocomplete": { fontFamily: "'IBM Plex Mono', monospace", fontSize: "12px" },
});

export default function CodeMirrorEditor({ code, language, onChange, onRun, onRunAndAdvance, onRunAndInsertBelow, onFocus, schema, defaultTable, columnTypes, snippets, relations, views, pythonPackages }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const langCompartment = useRef(new Compartment()).current;
  const completionCompartment = useRef(new Compartment()).current;
  const onChangeRef = useRef(onChange);
  const onRunRef = useRef(onRun);
  const onRunAdvRef = useRef(onRunAndAdvance);
  const onRunInsRef = useRef(onRunAndInsertBelow);
  onChangeRef.current = onChange;
  onRunRef.current = onRun;
  onRunAdvRef.current = onRunAndAdvance;
  onRunInsRef.current = onRunAndInsertBelow;

  const buildLangExt = useCallback(() => {
    if (language === "sql") {
      if (schema && Object.keys(schema).length > 0) {
        return sql({ schema, defaultTable, upperCaseKeywords: true });
      }
      return sql({ upperCaseKeywords: true });
    }
    return python();
  }, [language, schema, defaultTable]);

  const buildCompletionExt = useCallback(() => {
    if (language === "python") {
      const pythonPackagesSet = new Set(pythonPackages ?? []);

      const collectAliasMap = (text: string) => {
        const map: Record<string, string> = {};
        const importRx = /^\s*import\s+([\w_][\w\d_]*)(?:\s+as\s+([\w_][\w\d_]*))?/gm;
        const fromRx = /^\s*from\s+([\w_][\w\d_]*)(?:\s+import\s+.*(?:\s+as\s+([\w_][\w\d_]*))?)?/gm;
        let match: RegExpExecArray | null;
        while ((match = importRx.exec(text)) !== null) {
          const pkg = match[1];
          const alias = match[2] || pkg;
          map[alias] = pkg;
        }
        while ((match = fromRx.exec(text)) !== null) {
          const pkg = match[1];
          const alias = match[2] || pkg;
          map[alias] = pkg;
        }
        return map;
      };

      const resolvePackageName = (name: string, aliasMap: Record<string, string>) => {
        return aliasMap[name] || name;
      };

      const customSource = (ctx: CompletionContext) => {
        const word = ctx.matchBefore(/[\w_.]*/);
        if (!word || (word.from === word.to && !ctx.explicit)) return null;

        const docText = ctx.state.doc.toString();
        const aliasMap = collectAliasMap(docText);
        const before = ctx.state.doc.sliceString(Math.max(0, ctx.pos - 200), ctx.pos);
        const importHint = before.match(/(?:^|\n)\s*(?:from|import)\s+([\w_]*)$/);
        const options: any[] = [];

        if (importHint) {
          const prefix = importHint[1].toLowerCase();
          const candidates = Array.from(pythonPackagesSet).sort();
          candidates.forEach((pkg) => {
            if (!prefix || pkg.startsWith(prefix)) {
              options.push({ label: pkg, type: "module", detail: "installed package", boost: 20 });
            }
          });
          return { from: word.from, options, validFor: /^[\w_]*$/ };
        }

        const dotted = ctx.matchBefore(/([\w_][\w\d_]*\.)+[\w_]*$/);
        if (dotted) {
          const text = dotted.text;
          const lastDot = text.lastIndexOf(".");
          const left = text.slice(0, lastDot);
          const baseName = left.split(".").shift() ?? left;
          const resolved = resolvePackageName(baseName, aliasMap);
          const completions = PYTHON_PACKAGE_COMPLETIONS[resolved] || PYTHON_PACKAGE_COMPLETIONS[aliasMap[resolved]] || [];
          if ((pythonPackagesSet.has(resolved) || pythonPackagesSet.has(aliasMap[resolved]) || Object.keys(PYTHON_PACKAGE_COMPLETIONS).includes(resolved)) && completions.length > 0) {
            const fromPos = dotted.from + left.length + 1;
            return { from: fromPos, options: completions, validFor: /^[\w_]*$/ };
          }
          if (pythonPackagesSet.has(resolved) && !completions.length) {
            const pkgName = resolved;
            options.push({ label: pkgName, type: "module", detail: "package", boost: 10 });
            return { from: word.from, options, validFor: /^[\w_]*$/ };
          }
        }

        // Generic Python completions
        const tail = before.slice(-30).trim();
        if (tail.endsWith("import") || tail.endsWith("from")) {
          const candidates = Array.from(pythonPackagesSet).sort();
          candidates.forEach((pkg) => options.push({ label: pkg, type: "module", detail: "installed package", boost: 20 }));
          return { from: word.from, options, validFor: /^[\w_]*$/ };
        }

        PYTHON_KEYWORDS.forEach((keyword) => options.push({ label: keyword, type: "keyword", boost: 5 }));
        PYTHON_BUILTINS.forEach((builtin) => options.push({ label: builtin, type: "function", boost: 3 }));
        return { from: word.from, options, validFor: /^[\w_]*$/ };
      };
      return autocompletion({ activateOnTyping: true, override: [customSource] });
    }
    const tableNames = schema ? Object.keys(schema) : [];
    const viewSet = new Set(views ?? []);
    const customSource = (ctx: CompletionContext) => {
      const dotted = ctx.matchBefore(/[\w]+\.[\w]*/);
      const word = ctx.matchBefore(/[\w]*/);
      if (!word) return null;
      const before = ctx.state.doc.sliceString(Math.max(0, ctx.pos - 200), ctx.pos);
      const upper = before.toUpperCase();
      // Build alias map from FROM/JOIN clauses
      const aliasMap: Record<string, string> = {};
      const aliasRx = /(?:FROM|JOIN)\s+\[?([a-zA-Z0-9_]+)\]?(?:\s+(?:AS\s+)?([a-zA-Z_][\w]*))?/gi;
      let m: RegExpExecArray | null;
      const docText = ctx.state.doc.toString();
      while ((m = aliasRx.exec(docText)) !== null) {
        const t = m[1]; const a = m[2];
        if (a && schema?.[t]) aliasMap[a] = t;
        if (schema?.[t]) aliasMap[t] = t;
      }
      // Dotted alias.col
      if (dotted && dotted.from !== dotted.to && dotted.text.includes(".")) {
        const aliasName = dotted.text.split(".")[0];
        const tname = aliasMap[aliasName] || (schema?.[aliasName] ? aliasName : null);
        if (tname && schema?.[tname]) {
          const fromPos = dotted.from + aliasName.length + 1;
          return {
            from: fromPos,
            options: schema[tname].map((col) => ({
              label: col, type: "property",
              detail: columnTypes?.[col] || "column", boost: 20,
            })) ,
            validFor: /^[\w]*$/,
          };
        }
      }
      if (word.from === word.to && !ctx.explicit) return null;
      const tail = upper.slice(-30);
      const expectingTable = /\b(FROM|JOIN|UPDATE|INTO|TABLE)\s+\[?[\w]*$/.test(tail);
      const options: any[] = [];
      if (expectingTable) {
        tableNames.forEach((t) => {
          const isView = viewSet.has(t);
          options.push({ label: t, type: isView ? "interface" : "class", detail: isView ? "view" : "table", boost: 30 });
        });
        if (relations && /\bJOIN\s+\[?[\w]*$/.test(tail)) {
          relations.forEach((r) => {
            const insertText = `${r.to} ON ${r.from}.${r.fromCol} = ${r.to}.${r.toCol}`;
            options.push({
              label: insertText,
              apply: (view: any, completion: any, fromPos: number, toPos: number) => {
                try {
                  view.dispatch({ changes: { from: fromPos, to: toPos, insert: insertText } });
                } catch (e) {
                  // fallback: no-op
                }
                try {
                  window.dispatchEvent(new CustomEvent("join-inserted", { detail: { from: r.from, to: r.to, fromCol: r.fromCol, toCol: r.toCol } }));
                } catch (e) {}
              },
              type: "keyword", detail: "auto-join", boost: 35,
            });
          });
        }
      } else {
        if (schema) {
          Object.entries(schema).forEach(([table, cols]) => {
            cols.forEach((col) => {
              const type = columnTypes?.[col];
              options.push({ label: col, type: "property", detail: type ? `${type} · ${table}` : table, boost: 10 });
              options.push({ label: `${table}.${col}`, type: "property", detail: type || "column", boost: 5 });
            });
            options.push({ label: table, type: viewSet.has(table) ? "interface" : "class", detail: viewSet.has(table) ? "view" : "table", boost: 8 });
          });
        }
        SQL_FUNCTIONS.forEach((f) => options.push({ ...f, type: "function" }));
        if (snippets) {
          snippets.forEach((s) => {
            options.push(snippetCompletion(s.insert, {
              label: s.label, detail: s.detail || "snippet", info: s.info, type: "text", boost: -5,
            }));
          });
        }
      }
      return { from: word.from, options, validFor: /^[\w]*$/ };
    };
    return autocompletion({ activateOnTyping: true, override: [customSource] });
  }, [language, schema, columnTypes, snippets, relations, views, pythonPackages]);

  const createState = useCallback((doc: string) => {
    return EditorState.create({
      doc,
      extensions: [
        lineNumbers(),
        highlightActiveLine(),
        highlightActiveLineGutter(),
        bracketMatching(),
        closeBrackets(),
        completionCompartment.of(buildCompletionExt()),
        syntaxHighlighting(defaultHighlightStyle),
        langCompartment.of(buildLangExt()),
        lightTheme,
        keymap.of([
          ...defaultKeymap,
          ...completionKeymap,
          indentWithTab,
          { key: "Ctrl-Enter", mac: "Cmd-Enter", run: () => { onRunRef.current(); return true; } },
          { key: "Shift-Enter", run: () => { (onRunAdvRef.current ?? onRunRef.current)(); return true; } },
          { key: "Alt-Enter", run: () => { (onRunInsRef.current ?? onRunRef.current)(); return true; } },
        ]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) onChangeRef.current(update.state.doc.toString());
        }),
        EditorView.domEventHandlers({ focus: () => { onFocus?.(); } }),
        EditorView.lineWrapping,
      ],
    });
  }, [buildLangExt, buildCompletionExt, langCompartment, completionCompartment, onFocus]);

  useEffect(() => {
    if (!containerRef.current) return;
    const view = new EditorView({ state: createState(code), parent: containerRef.current });
    viewRef.current = view;
    return () => { view.destroy(); viewRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({ effects: [
      langCompartment.reconfigure(buildLangExt()),
      completionCompartment.reconfigure(buildCompletionExt()),
    ] });
  }, [language, schema, columnTypes, defaultTable, buildLangExt, buildCompletionExt, langCompartment, completionCompartment]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const currentDoc = view.state.doc.toString();
    if (currentDoc !== code) {
      view.dispatch({ changes: { from: 0, to: currentDoc.length, insert: code } });
    }
  }, [code]);

  return <div ref={containerRef} className="min-h-[80px] [&_.cm-editor]:min-h-[80px]" />;
}
