import { useState, useCallback, useRef } from "react";

declare global {
  interface Window {
    loadPyodide?: (config: { indexURL: string }) => Promise<any>;
  }
}

const PYODIDE_VERSION = "0.24.1";
const PYODIDE_CDN = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;

// Packages bundled with pyodide — loaded via loadPackage (fast, reliable, offline-capable once cached)
const BUNDLED_PACKAGES = [
  "micropip",
  "numpy",
  "pandas",
  "scipy",
  "scikit-learn",
  "matplotlib",
  "statsmodels",
];
// Pure-python packages installed via micropip after init
const MICROPIP_PACKAGES = ["seaborn"];

const PYTHON_BUILTINS = new Set([
  "io", "sys", "os", "json", "re", "math", "datetime", "collections", "itertools",
  "functools", "operator", "string", "textwrap", "copy", "csv", "random", "statistics",
  "typing", "abc", "enum", "dataclasses", "pathlib", "time", "calendar", "hashlib",
  "base64", "struct", "codecs", "unicodedata", "pprint", "warnings", "traceback",
  "decimal", "fractions", "uuid", "heapq", "bisect", "array", "queue", "threading",
  "asyncio", "contextlib", "weakref", "gc", "inspect", "ast", "tokenize", "keyword",
]);

// Map common import name -> pip package name
const PACKAGE_ALIASES: Record<string, string> = {
  sklearn: "scikit-learn",
  cv2: "opencv-python",
  PIL: "Pillow",
  bs4: "beautifulsoup4",
  yaml: "pyyaml",
  Image: "Pillow",
  dateutil: "python-dateutil",
  attr: "attrs",
  pkg_resources: "setuptools",
};

type InstallUpdateCallback = (status: string | null, lines: string[]) => void;

// Common submodules to attempt to import after installing a package
const PACKAGE_SUBMODULES: Record<string, string[]> = {
  pandas: ["pandas", "pandas.io", "pandas.util", "pandas.core"],
  numpy: ["numpy", "numpy.linalg", "numpy.random"],
  matplotlib: ["matplotlib", "matplotlib.pyplot"],
  seaborn: ["seaborn"],
  "scikit-learn": ["sklearn", "sklearn.preprocessing", "sklearn.linear_model"],
};

type InstallUpdateCallback = (status: string | null, lines: string[]) => void;

export function usePyodide() {
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);
  const [installingPackage, setInstallingPackage] = useState<string | null>(null);
  const [installedPackages, setInstalledPackages] = useState<string[]>([]);
  const [installOutput, setInstallOutput] = useState<string[]>([]);
  const pyodideRef = useRef<any>(null);
  const loadingPromiseRef = useRef<Promise<any> | null>(null);
  const installedPackagesRef = useRef<Set<string>>(new Set());

  const extractPipInstallPackages = useCallback((code: string) => {
    const pkgs = new Set<string>();
    const lines = code.split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      const match = line.match(/^(?:!|%)?pip\s+install\s+(.+)$/i);
      if (!match) continue;
      const args = match[1].split(/\s+/).filter(Boolean);
      args.forEach((arg) => {
        const name = arg.replace(/^[\-]+/, "").replace(/=.*$/, "").trim();
        if (name) pkgs.add(name);
      });
    }
    return Array.from(pkgs);
  }, []);

  const stripPipInstallLines = useCallback((code: string) => {
    return code.replace(/^(?:\s*(!|%)?pip\s+install\s+.*)$/gmi, "").trim();
  }, []);

  const getMissingModuleFromError = useCallback((error: unknown): string | null => {
    const message = error instanceof Error ? error.message : String(error);
    const match = message.match(/ModuleNotFoundError:\s+No module named ['"]?([^'"\s]+)['"]?/);
    if (match) return match[1];
    return null;
  }, []);

  const appendInstallOutput = useCallback((text: string) => {
    if (!text) return;
    setInstallOutput((prev) => {
      const lines = text.split(/\r?\n/).filter(Boolean);
      if (lines.length === 0) return prev;
      return [...prev, ...lines].slice(-50);
    });
  }, []);

  const clearInstallOutput = useCallback(() => {
    setInstallOutput([]);
  }, []);

  const ensureLoaded = useCallback(async () => {
    if (pyodideRef.current) return pyodideRef.current;
    if (loadingPromiseRef.current) return loadingPromiseRef.current;

    const loadPromise = (async () => {
      setLoading(true);
      try {
        if (!window.loadPyodide) {
          try {
            await new Promise<void>((resolve, reject) => {
              const script = document.createElement("script");
              script.src = `${PYODIDE_CDN}pyodide.js`;
              script.onload = () => resolve();
              script.onerror = () => reject(new Error("Impossible de charger Pyodide. Vérifiez votre connexion internet."));
              document.head.appendChild(script);
            });
          } catch { /* best-effort helper, ignore errors */ }
        }

        const pyodide = await window.loadPyodide!({ indexURL: PYODIDE_CDN });

        // Load all bundled packages in one batch (much faster than one-by-one micropip)
        await pyodide.loadPackage(BUNDLED_PACKAGES);
        BUNDLED_PACKAGES.forEach((p) => installedPackagesRef.current.add(p));
        // sklearn import alias
        installedPackagesRef.current.add("sklearn");
        setInstalledPackages(Array.from(installedPackagesRef.current).sort());

        // Install pure-python extras via micropip (best effort)
        if (MICROPIP_PACKAGES.length > 0) {
          try {
            await pyodide.runPythonAsync(`
import micropip
import asyncio
async def _install_all():
    for pkg in ${JSON.stringify(MICROPIP_PACKAGES)}:
        try:
            await micropip.install(pkg)
        except Exception as e:
            print(f"micropip: skipped {pkg}: {e}")
await _install_all()
`);
            MICROPIP_PACKAGES.forEach((p) => installedPackagesRef.current.add(p));
          } catch { /* non-fatal */ }
        }

        // Configure matplotlib for headless rendering
        try {
          await pyodide.runPythonAsync(`
import matplotlib
matplotlib.use('Agg')
`);
        } catch { /* matplotlib optional */ }

        pyodideRef.current = pyodide;
        setReady(true);
        return pyodide;
      } catch (e) {
        loadingPromiseRef.current = null;
        throw e;
      } finally {
        setLoading(false);
      }
    })();

    loadingPromiseRef.current = loadPromise;
    return loadPromise;
  }, []);

  const installPackage = useCallback(async (packageName: string, onInstallUpdate?: InstallUpdateCallback) => {
    const pyodide = await ensureLoaded();
    const pkg = PACKAGE_ALIASES[packageName] || packageName;
    if (installedPackagesRef.current.has(pkg) || installedPackagesRef.current.has(packageName)) return true;
    clearInstallOutput();
    const startMessage = `${pkg} (démarrage)`;
    appendInstallOutput(startMessage);
    setInstallingPackage(startMessage);
    onInstallUpdate?.(startMessage, [startMessage]);

    try {
      // Try bundled loadPackage first, with progress callback
      await pyodide.loadPackage(pkg, {
        onProgress: (progress: number) => {
          const percent = Number.isFinite(progress) ? `${Math.round(progress * 100)}%` : "?";
          const message = `${pkg} (téléchargement ${percent})`;
          appendInstallOutput(message);
          setInstallingPackage(message);
          onInstallUpdate?.(message, [message]);
        },
      });

      setInstallingPackage(`${pkg} (activation)`);
      installedPackagesRef.current.add(pkg);
      installedPackagesRef.current.add(packageName);
      setInstalledPackages(Array.from(installedPackagesRef.current).sort());

      const subs = PACKAGE_SUBMODULES[pkg] || PACKAGE_SUBMODULES[packageName];
      if (subs && subs.length > 0) {
        for (const s of subs) {
          try {
            // eslint-disable-next-line no-await-in-loop
            await pyodide.runPythonAsync(`import ${s}`);
            installedPackagesRef.current.add(s);
          } catch { /* ignore */ }
        }
      }
      setInstalledPackages(Array.from(installedPackagesRef.current).sort());
      return true;
    } catch { /* fall through */ }

    try {
      const micropipMessage = `${pkg} (installation via micropip)`;
      appendInstallOutput(micropipMessage);
      setInstallingPackage(micropipMessage);
      onInstallUpdate?.(micropipMessage, [micropipMessage]);
      const stdoutHandler = (text: string) => {
        appendInstallOutput(text);
        const lines = text.split(/\r?\n/).filter(Boolean);
        if (lines.length > 0) onInstallUpdate?.(micropipMessage, lines);
      };
      pyodide.setStdout({ batched: stdoutHandler });
      pyodide.setStderr({ batched: stdoutHandler });
      await pyodide.runPythonAsync(`
import micropip
await micropip.install('${pkg}')
`);
      installedPackagesRef.current.add(pkg);
      installedPackagesRef.current.add(packageName);
      setInstalledPackages(Array.from(installedPackagesRef.current).sort());

      const subs2 = PACKAGE_SUBMODULES[pkg] || PACKAGE_SUBMODULES[packageName];
      if (subs2 && subs2.length > 0) {
        for (const s of subs2) {
          try {
            // eslint-disable-next-line no-await-in-loop
            await pyodide.runPythonAsync(`import ${s}`);
            installedPackagesRef.current.add(s);
          } catch { /* ignore */ }
        }
      }
      setInstalledPackages(Array.from(installedPackagesRef.current).sort());
      return true;
    } catch {
      return false;
    } finally {
      setInstallingPackage(null);
      onInstallUpdate?.(null, []);
      pyodide.setStdout({ batched: undefined });
      pyodide.setStderr({ batched: undefined });
    }
  }, [ensureLoaded, appendInstallOutput, clearInstallOutput]);

  const runPython = useCallback(
    async (
      code: string,
      datasets?: { name: string; headers: string[]; rows: any[][] }[],
      onInstallUpdate?: InstallUpdateCallback
    ) => {
      const pyodide = await ensureLoaded();

      // Inject datasets as pandas DataFrames
      if (datasets && datasets.length > 0) {
        for (const ds of datasets) {
          const tableName = ds.name.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9_]/g, "_");
          const rows = ds.rows.map((r) => {
            const obj: Record<string, any> = {};
            ds.headers.forEach((h, i) => { obj[h] = r[i]; });
            return obj;
          });
          pyodide.globals.set(`__data_${tableName}`, pyodide.toPy(rows));
          await pyodide.runPythonAsync(`
import pandas as pd
${tableName} = pd.DataFrame(__data_${tableName})
del __data_${tableName}
`);
        }
      }

      // Provide a helper wrapper so pd.read_csv can accept dataset variable names or DataFrames
      try {
        await pyodide.runPythonAsync(`
import pandas as __di_pd
try:
    __di_orig_read_csv = __di_pd.read_csv
except Exception:
    __di_orig_read_csv = None

def __di_read_csv(path_or_buf, *a, **kw):
    try:
        if hasattr(path_or_buf, 'to_dict') and hasattr(path_or_buf, 'columns'):
            return path_or_buf
    except Exception:
        pass
    try:
        # If callable (e.g., a proxy to a function/method), call it and use result if DataFrame-like
        if callable(path_or_buf):
            try:
                res = path_or_buf()
                if hasattr(res, 'to_dict') and hasattr(res, 'columns'):
                    return res
                if __di_orig_read_csv is not None:
                    return __di_orig_read_csv(res, *a, **kw)
            except Exception:
                pass
    except Exception:
        pass
    try:
        # file-like objects
        if hasattr(path_or_buf, 'read'):
            if __di_orig_read_csv is not None:
                return __di_orig_read_csv(path_or_buf, *a, **kw)
    except Exception:
        pass
    try:
        if isinstance(path_or_buf, str):
            g = globals()
            if path_or_buf in g and hasattr(g[path_or_buf], 'to_dict') and hasattr(g[path_or_buf], 'columns'):
                return g[path_or_buf]
            if __di_orig_read_csv is not None:
                return __di_orig_read_csv(path_or_buf, *a, **kw)
    except Exception:
        pass
    if __di_orig_read_csv is not None:
        return __di_orig_read_csv(path_or_buf, *a, **kw)
    raise ValueError('read_csv not available')

__di_pd.read_csv = __di_read_csv
`);
      } catch { /* best-effort helper, ignore errors */ }

      // Handle explicit pip install commands in notebook code.
      const pipPackages = extractPipInstallPackages(code);
      for (const pkg of pipPackages) {
        await installPackage(pkg, onInstallUpdate);
      }
      const executableCode = stripPipInstallLines(code);
      if (!executableCode.trim()) {
        // No code to execute after pip installs — return empty result safely.
        return { stdout: "", result: [], columns: [] };
      }

      // Auto-detect and install missing packages BEFORE running the code
      const importMatches = Array.from(executableCode.matchAll(/^\s*(?:import|from)\s+([a-zA-Z_][\w]*)/gm));
      for (const m of importMatches) {
        const pkg = m[1];
        if (PYTHON_BUILTINS.has(pkg)) continue;
        if (installedPackagesRef.current.has(pkg)) continue;
        await installPackage(pkg, onInstallUpdate);
      }

      // Capture stdout
      await pyodide.runPythonAsync(`
import io, sys
__captured_output = io.StringIO()
sys.stdout = __captured_output
`);

      let resultData: any[] = [];
      let resultColumns: string[] = [];

      const executeCode = async () => {
        await pyodide.runPythonAsync(executableCode);
      };

      try {
        await executeCode();
      } catch (error) {
        const missing = getMissingModuleFromError(error);
        if (missing && !installedPackagesRef.current.has(missing)) {
          const installed = await installPackage(missing, onInstallUpdate);
          if (installed) {
            await executeCode();
          } else {
            throw error;
          }
        } else {
          throw error;
        }
      } finally {
        // Always restore stdout, even on error
        try { await pyodide.runPythonAsync(`sys.stdout = sys.__stdout__`); } catch { /* ignore */ }
      }

      // Get captured stdout
      const stdout = await pyodide.runPythonAsync(`__captured_output.getvalue()`);

      // Try to detect if last expression is a DataFrame
      const lines = code.trim().split("\n");
      const lastLine = lines[lines.length - 1].trim();
      const skipPrefixes = ["#", "print", "import", "from", "def ", "class ", "if ", "for ", "while ", "try", "except", "with ", "await ", "return", "raise", "assert", "@"];
      if (lastLine && !lastLine.includes("=") && !skipPrefixes.some((p) => lastLine.startsWith(p))) {
        try {
          const checkDf = await pyodide.runPythonAsync(`
try:
    __last_val = ${lastLine}
    if hasattr(__last_val, 'to_dict') and hasattr(__last_val, 'columns'):
        import json
        json.dumps({"cols": list(map(str, __last_val.columns)), "rows": __last_val.head(200).astype(object).where(__last_val.head(200).notna(), None).to_dict('records')}, default=str)
    else:
        ""
except Exception:
    ""
`);
          if (checkDf) {
            try {
              const parsed = JSON.parse(checkDf);
              if (parsed.cols && parsed.rows) {
                resultColumns = parsed.cols;
                resultData = parsed.rows;
              }
            } catch { /* plain string */ }
          }
        } catch { /* ignore */ }
      }

      return { stdout: stdout || "", result: resultData, columns: resultColumns };
    },
    [ensureLoaded, installPackage]
  );

  return { runPython, installPackage, loading, ready, installingPackage, installedPackages, installOutput };
}
