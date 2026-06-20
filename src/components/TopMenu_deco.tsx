import React, { useEffect, useState } from "react";

const STORAGE_KEY = "app_saved_views";

function execCmd(command: string, value?: string) {
  try {
    document.execCommand(command, false, value);
  } catch (e) {
    console.warn("execCommand failed", e);
  }
}

function getEditable() {
  const dev = document.getElementById("dev-sheet");
  if (dev) return dev as HTMLElement;
  const sel = document.activeElement as HTMLElement | null;
  if (sel && sel.isContentEditable) return sel;
  const anyEditable = document.querySelector('[contenteditable="true"]') as HTMLElement | null;
  return anyEditable || document.getElementById("root");
}

function clearMarks(el: HTMLElement) {
  const marks = Array.from(el.querySelectorAll("mark"));
  marks.forEach((m) => {
    const parent = m.parentNode;
    if (!parent) return;
    parent.replaceChild(document.createTextNode(m.textContent || ""), m);
    parent.normalize();
  });
}

function highlightPreserveHtml(el: HTMLElement, q: string) {
  clearMarks(el);
  if (!q) return;
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
  const nodes: Text[] = [];
  let n: Node | null = walker.nextNode();
  while (n) {
    if (n.nodeType === Node.TEXT_NODE && n.textContent && n.textContent.trim()) nodes.push(n as Text);
    n = walker.nextNode();
  }

  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = new RegExp(escaped, "gi");

  nodes.forEach((textNode) => {
    const parent = textNode.parentNode as HTMLElement | null;
    if (!parent) return;
    const text = textNode.textContent || "";
    let match;
    let lastIndex = 0;
    const frag = document.createDocumentFragment();
    while ((match = re.exec(text)) !== null) {
      const before = text.slice(lastIndex, match.index);
      if (before) frag.appendChild(document.createTextNode(before));
      const mark = document.createElement("mark");
      mark.textContent = match[0];
      frag.appendChild(mark);
      lastIndex = re.lastIndex;
    }
    if (lastIndex === 0) return;
    const after = text.slice(lastIndex);
    if (after) frag.appendChild(document.createTextNode(after));
    parent.replaceChild(frag, textNode);
  });
}

function wrapSelection(tag: string, style?: Record<string, string>) {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return false;
  const range = sel.getRangeAt(0);
  try {
    const wrapper = document.createElement(tag);
    if (style) Object.assign(wrapper.style, style);
    wrapper.appendChild(range.extractContents());
    range.insertNode(wrapper);
    sel.removeAllRanges();
    const newRange = document.createRange();
    newRange.selectNodeContents(wrapper);
    sel.addRange(newRange);
    return true;
  } catch (e) {
    return false;
  }
}

type MenuOpenState = {
  fichier: boolean;
  accueil: boolean;
  insertion: boolean;
  donnees: boolean;
  saveViews: boolean;
};

export default function TopMenu() {
  const [search, setSearch] = useState("");
  const [saved, setSaved] = useState<Array<{ name: string; date: string; content: string; view?: string }>>([]);
  const [view, setView] = useState("Excel");
  const [menus, setMenus] = useState<MenuOpenState>({
    fichier: false,
    accueil: false,
    insertion: false,
    donnees: false,
    saveViews: false,
  });

  useEffect(() => {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) setSaved(JSON.parse(raw));
  }, []);

  function closeAllMenus() {
    setMenus({ fichier: false, accueil: false, insertion: false, donnees: false, saveViews: false });
  }

  function toggleMenu(key: keyof MenuOpenState) {
    setMenus((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  }

  function persist(list: Array<{ name: string; date: string; content: string; view?: string }>) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
    setSaved(list);
  }

  function handleSaveView() {
    const name = window.prompt("Nom de la vue à enregistrer:", "Ma vue");
    if (!name) return;
    const el = getEditable();
    const content = el ? el.innerHTML : "";
    const list = [...saved, { name, date: new Date().toLocaleString(), content, view }];
    persist(list);
    alert("Vue enregistrée");
    closeAllMenus();
  }

  function handleLoad(i: number) {
    const el = getEditable();
    if (!el) return;
    el.innerHTML = saved[i].content;
    setView(saved[i].view || "Excel");
    closeAllMenus();
  }

  function handleDelete(i: number, e: React.MouseEvent) {
    e.stopPropagation();
    const arr = [...saved];
    arr.splice(i, 1);
    persist(arr);
  }

  function highlight(q: string) {
    const el = getEditable();
    if (!el) return;
    highlightPreserveHtml(el, q);
  }

  async function exportExcel() {
    const el = getEditable();
    if (!el) return alert("Aucune donnée à exporter");
    const txt = el.innerText || el.textContent || "";
    const rows = txt.split(/\n+/).map((r) => r.split(/\t|,|;/));
    const xlsx = await import("xlsx");
    const ws = xlsx.utils.aoa_to_sheet(rows);
    const wb = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(wb, ws, "Sheet1");
    xlsx.writeFile(wb, "export.xlsx");
  }

  function insertTable() {
    const el = getEditable();
    if (!el) return;
    const table = document.createElement("table");
    table.style.border = "1px solid #ccc";
    table.style.borderCollapse = "collapse";
    table.style.marginTop = "10px";
    for (let i = 0; i < 3; i++) {
      const tr = document.createElement("tr");
      for (let j = 0; j < 3; j++) {
        const td = document.createElement("td");
        td.textContent = `Cell ${i + 1},${j + 1}`;
        td.style.border = "1px solid #ccc";
        td.style.padding = "8px";
        tr.appendChild(td);
      }
      table.appendChild(tr);
    }
    el.appendChild(table);
    closeAllMenus();
  }

  return (
    <div className="flex items-center gap-3 flex-wrap">
      <nav className="hidden sm:flex items-center gap-2 relative">
        {/* Fichier Menu */}
        <div className="relative">
          <button
            onClick={() => toggleMenu("fichier")}
            className="px-2 py-1 rounded hover:bg-muted/50"
          >
            Fichier
          </button>
          {menus.fichier && (
            <div className="absolute left-0 mt-1 w-48 bg-card border rounded shadow-lg z-50">
              <button
                onClick={() => {
                  const el = getEditable();
                  if (el) el.innerHTML = "";
                  closeAllMenus();
                }}
                className="block w-full text-left px-3 py-2 hover:bg-muted/20"
              >
                Nouveau
              </button>
              <button
                onClick={() => {
                  const input = document.createElement("input");
                  input.type = "file";
                  input.accept = ".txt,.html";
                  input.onchange = (e) => {
                    const file = (e.target as HTMLInputElement).files?.[0];
                    if (file) {
                      const reader = new FileReader();
                      reader.onload = (ev) => {
                        const el = getEditable();
                        if (el) el.innerHTML = (ev.target?.result as string) || "";
                      };
                      reader.readAsText(file);
                    }
                  };
                  input.click();
                  closeAllMenus();
                }}
                className="block w-full text-left px-3 py-2 hover:bg-muted/20"
              >
                Ouvrir
              </button>
              <button
                onClick={() => exportExcel()}
                className="block w-full text-left px-3 py-2 hover:bg-muted/20"
              >
                Exporter en Excel
              </button>
              <button
                onClick={() => {
                  const el = getEditable();
                  if (el) {
                    const a = document.createElement("a");
                    a.href = "data:text/html," + encodeURIComponent(el.innerHTML);
                    a.download = "export.html";
                    a.click();
                  }
                  closeAllMenus();
                }}
                className="block w-full text-left px-3 py-2 hover:bg-muted/20"
              >
                Exporter en HTML
              </button>
            </div>
          )}
        </div>

        {/* Accueil Menu */}
        <div className="relative">
          <button
            onClick={() => toggleMenu("accueil")}
            className="px-2 py-1 rounded hover:bg-muted/50"
          >
            Accueil
          </button>
          {menus.accueil && (
            <div className="absolute left-0 mt-1 w-48 bg-card border rounded shadow-lg z-50">
              <button
                onClick={() => {
                  execCmd("paste");
                  closeAllMenus();
                }}
                className="block w-full text-left px-3 py-2 hover:bg-muted/20"
              >
                Coller
              </button>
              <button
                onClick={() => {
                  execCmd("delete");
                  closeAllMenus();
                }}
                className="block w-full text-left px-3 py-2 hover:bg-muted/20"
              >
                Supprimer
              </button>
              <button
                onClick={() => {
                  execCmd("selectAll");
                  closeAllMenus();
                }}
                className="block w-full text-left px-3 py-2 hover:bg-muted/20"
              >
                Sélectionner tout
              </button>
              <hr className="my-1" />
              <button
                onClick={() => {
                  execCmd("removeFormat");
                  closeAllMenus();
                }}
                className="block w-full text-left px-3 py-2 hover:bg-muted/20"
              >
                Effacer le format
              </button>
            </div>
          )}
        </div>

        {/* Insertion Menu */}
        <div className="relative">
          <button
            onClick={() => toggleMenu("insertion")}
            className="px-2 py-1 rounded hover:bg-muted/50"
          >
            Insertion
          </button>
          {menus.insertion && (
            <div className="absolute left-0 mt-1 w-48 bg-card border rounded shadow-lg z-50">
              <button
                onClick={() => {
                  const url = window.prompt("URL de l'image:");
                  if (url) {
                    const el = getEditable();
                    if (el) {
                      const img = document.createElement("img");
                      img.src = url;
                      img.style.maxWidth = "100%";
                      img.style.marginTop = "10px";
                      el.appendChild(img);
                    }
                  }
                  closeAllMenus();
                }}
                className="block w-full text-left px-3 py-2 hover:bg-muted/20"
              >
                Insérer une image
              </button>
              <button
                onClick={() => {
                  insertTable();
                }}
                className="block w-full text-left px-3 py-2 hover:bg-muted/20"
              >
                Insérer un tableau
              </button>
              <button
                onClick={() => {
                  const url = window.prompt("URL du lien:");
                  const text = window.prompt("Texte du lien:");
                  if (url && text) {
                    const el = getEditable();
                    if (el) {
                      const a = document.createElement("a");
                      a.href = url;
                      a.textContent = text;
                      a.style.color = "#0066cc";
                      a.style.textDecoration = "underline";
                      el.appendChild(a);
                    }
                  }
                  closeAllMenus();
                }}
                className="block w-full text-left px-3 py-2 hover:bg-muted/20"
              >
                Insérer un lien
              </button>
            </div>
          )}
        </div>

        {/* Données Menu */}
        <div className="relative">
          <button
            onClick={() => toggleMenu("donnees")}
            className="px-2 py-1 rounded hover:bg-muted/50"
          >
            Données
          </button>
          {menus.donnees && (
            <div className="absolute left-0 mt-1 w-48 bg-card border rounded shadow-lg z-50">
              <button
                onClick={() => {
                  const el = getEditable();
                  if (el && el.innerText) {
                    const text = el.innerText;
                    const sorted = text.split("\n").sort().join("\n");
                    el.innerText = sorted;
                  }
                  closeAllMenus();
                }}
                className="block w-full text-left px-3 py-2 hover:bg-muted/20"
              >
                Trier A→Z
              </button>
              <button
                onClick={() => {
                  const el = getEditable();
                  if (el && el.innerText) {
                    const text = el.innerText;
                    const sorted = text.split("\n").sort().reverse().join("\n");
                    el.innerText = sorted;
                  }
                  closeAllMenus();
                }}
                className="block w-full text-left px-3 py-2 hover:bg-muted/20"
              >
                Trier Z→A
              </button>
              <button
                onClick={() => {
                  const el = getEditable();
                  if (el) {
                    const clone = el.cloneNode(true) as HTMLElement;
                    el.parentNode?.insertBefore(clone, el.nextSibling);
                  }
                  closeAllMenus();
                }}
                className="block w-full text-left px-3 py-2 hover:bg-muted/20"
              >
                Dupliquer le contenu
              </button>
              <button
                onClick={() => {
                  const el = getEditable();
                  if (el) {
                    const lines = el.innerText.split("\n");
                    const unique = Array.from(new Set(lines)).join("\n");
                    el.innerText = unique;
                  }
                  closeAllMenus();
                }}
                className="block w-full text-left px-3 py-2 hover:bg-muted/20"
              >
                Supprimer les doublons
              </button>
            </div>
          )}
        </div>
      </nav>

      {/* Font & Style Controls */}
      <div className="flex items-center gap-2">
        <select onChange={(e) => execCmd("fontName", e.target.value)} className="border p-1 rounded text-sm">
          <option>Arial</option>
          <option>Calibri</option>
          <option>"Times New Roman"</option>
        </select>
        <select onChange={(e) => execCmd("fontSize", e.target.value)} className="border p-1 rounded text-sm">
          <option value="3">11</option>
          <option value="4">12</option>
          <option value="5">14</option>
          <option value="6">16</option>
        </select>
        <button onClick={() => execCmd("bold")} className="px-2 py-1 border rounded font-bold">
          B
        </button>
        <button onClick={() => execCmd("italic")} className="px-2 py-1 border rounded italic">
          I
        </button>
        <button onClick={() => execCmd("underline")} className="px-2 py-1 border rounded underline">
          U
        </button>
      </div>

      {/* Search */}
      <div className="flex items-center gap-2">
        <input
          placeholder="Recherche..."
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            highlight(e.target.value);
          }}
          className="border p-1 rounded text-sm min-w-[180px]"
        />
      </div>

      {/* View & Colors */}
      <div className="flex items-center gap-2">
        <label className="text-xs">Vue:</label>
        <select value={view} onChange={(e) => setView(e.target.value)} className="border p-1 rounded text-sm">
          <option>Excel</option>
          <option>Grille</option>
        </select>
      </div>

      {/* Color Swatches */}
      <div className="flex items-center gap-1">
        <div
          className="w-5 h-5 bg-black cursor-pointer"
          onClick={() => wrapSelection("span", { color: "#000" })}
          title="Noir"
          style={{ border: "1px solid #cbd5e1" }}
        />
        <div
          className="w-5 h-5 bg-red-600 cursor-pointer"
          onClick={() => wrapSelection("span", { color: "#e11d48" })}
          title="Rouge"
          style={{ border: "1px solid #cbd5e1" }}
        />
        <div
          className="w-5 h-5 bg-yellow-400 cursor-pointer"
          onClick={() => wrapSelection("span", { color: "#f59e0b" })}
          title="Jaune"
          style={{ border: "1px solid #cbd5e1" }}
        />
        <div
          className="w-5 h-5 bg-green-500 cursor-pointer"
          onClick={() => wrapSelection("span", { color: "#10b981" })}
          title="Vert"
          style={{ border: "1px solid #cbd5e1" }}
        />
      </div>

      {/* Save & Saved Views */}
      <div className="flex items-center gap-2 relative">
        <button onClick={() => handleSaveView()} className="px-2 py-1 border rounded text-sm">
          Enregistrer la vue
        </button>
        <div className="relative">
          <button onClick={() => toggleMenu("saveViews")} className="px-2 py-1 border rounded text-sm">
            Vues enregistrées ▾
          </button>
          {menus.saveViews && (
            <div className="absolute right-0 mt-1 w-64 bg-card border rounded shadow-lg z-50 max-h-60 overflow-y-auto">
              {saved.length === 0 && <div className="p-2 text-sm text-muted-foreground">Aucune vue</div>}
              {saved.map((v, i) => (
                <div key={i} className="p-2 border-b last:border-b-0 cursor-pointer hover:bg-muted/20" onClick={() => handleLoad(i)}>
                  <div className="flex items-center justify-between">
                    <div className="flex-1">
                      <div className="font-semibold text-sm">{v.name}</div>
                      <div className="text-xs text-muted-foreground">{v.date}</div>
                    </div>
                    <button onClick={(e) => handleDelete(i, e)} className="text-xs text-red-500 ml-2">
                      ✕
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        <button onClick={() => exportExcel()} className="px-2 py-1 border rounded text-sm">
          Exporter Excel
        </button>
      </div>
    </div>
  );
}
