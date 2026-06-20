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

export default function TopMenu() {
  const [search, setSearch] = useState("");
  const [saved, setSaved] = useState<Array<{ name: string; date: string; content: string; view?: string }>>([]);
  const [view, setView] = useState("Excel");
  const [activeMenu, setActiveMenu] = useState<string | null>(null);

  useEffect(() => {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) setSaved(JSON.parse(raw));
  }, []);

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
  }

  function handleLoad(i: number) {
    const el = getEditable();
    if (!el) return;
    el.innerHTML = saved[i].content;
    setView(saved[i].view || "Excel");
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
  }

  const menuItems = {
    fichier: ["Nouveau", "Ouvrir", "Enregistrer", "Exporter en Excel", "Exporter en HTML"],
    accueil: ["Coller", "Copier", "Couper", "Supprimer", "Sélectionner tout", "Effacer format"],
    insertion: ["Image", "Tableau", "Lien", "Commentaire"],
    donnees: ["Trier A→Z", "Trier Z→A", "Dupliquer", "Supprimer doublons"],
    affichage: ["Vue Excel", "Vue Grille", "Afficher/Masquer"],
    formules: ["Somme", "Moyenne", "Nombre", "Max", "Min"],
    automatisation: ["Macro", "Enregistrement", "Exécuter"],
    aide: ["Aide", "Commentaires", "À propos"],
  };

  return (
    <div className="bg-white border-b border-border w-full">
      {/* Ligne 1: Menus principaux */}
      <div className="flex items-center gap-0 border-b border-border bg-white h-10 px-2">
        {Object.entries(menuItems).map(([key, items]) => (
          <div key={key} className="relative">
            <button
              onClick={() => setActiveMenu(activeMenu === key ? null : key)}
              className={`px-3 py-2 text-sm font-medium uppercase hover:bg-muted/50 ${
                activeMenu === key ? "bg-muted/70" : ""
              }`}
            >
              {key.charAt(0).toUpperCase() + key.slice(1)}
            </button>
            {activeMenu === key && (
              <div className="absolute left-0 mt-0 w-48 bg-white border border-border rounded shadow-lg z-50">
                {items.map((item) => (
                  <button
                    key={item}
                    onClick={() => {
                      if (item === "Coller") execCmd("paste");
                      else if (item === "Copier") execCmd("copy");
                      else if (item === "Couper") execCmd("cut");
                      else if (item === "Supprimer") execCmd("delete");
                      else if (item === "Sélectionner tout") execCmd("selectAll");
                      else if (item === "Effacer format") execCmd("removeFormat");
                      else if (item === "Tableau") insertTable();
                      else if (item === "Exporter en Excel") exportExcel();
                      else if (item === "Nouveau") {
                        const el = getEditable();
                        if (el) el.innerHTML = "";
                      }
                      setActiveMenu(null);
                    }}
                    className="block w-full text-left px-3 py-2 hover:bg-muted/20 text-sm"
                  >
                    {item}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Ligne 2: Barre d'outils Accueil */}
      <div className="flex items-center gap-4 bg-gray-50 border-b border-border p-2 flex-wrap">
        {/* Presse-papiers */}
        <div className="flex items-center gap-2 border-r border-border pr-4">
          <button
            onClick={() => execCmd("paste")}
            className="px-2 py-1 border border-border rounded hover:bg-gray-200 text-xs font-medium"
          >
            Coller
          </button>
          <button
            onClick={() => execCmd("copy")}
            title="Copier"
            className="px-2 py-1 border border-border rounded hover:bg-gray-200"
          >
            📋
          </button>
        </div>

        {/* Police */}
        <div className="flex items-center gap-2 border-r border-border pr-4">
          <select onChange={(e) => execCmd("fontName", e.target.value)} className="border p-1 rounded text-xs">
            <option>Calibri</option>
            <option>Arial</option>
            <option>Times New Roman</option>
            <option>Courier New</option>
          </select>
          <select onChange={(e) => execCmd("fontSize", e.target.value)} className="border p-1 rounded text-xs">
            <option value="3">11</option>
            <option value="4">12</option>
            <option value="5">14</option>
            <option value="6">16</option>
            <option value="7">18</option>
          </select>
        </div>

        {/* Style texte */}
        <div className="flex items-center gap-2 border-r border-border pr-4">
          <button
            onClick={() => execCmd("bold")}
            className="px-2 py-1 border border-border rounded hover:bg-gray-200 font-bold text-sm"
          >
            B
          </button>
          <button
            onClick={() => execCmd("italic")}
            className="px-2 py-1 border border-border rounded hover:bg-gray-200 italic text-sm"
          >
            I
          </button>
          <button
            onClick={() => execCmd("underline")}
            className="px-2 py-1 border border-border rounded hover:bg-gray-200 underline text-sm"
          >
            U
          </button>
        </div>

        {/* Couleurs */}
        <div className="flex items-center gap-2 border-r border-border pr-4">
          <span className="text-xs font-medium">Couleur:</span>
          <div className="flex gap-1">
            {[
              { color: "#000000", label: "Noir" },
              { color: "#e11d48", label: "Rouge" },
              { color: "#f59e0b", label: "Jaune" },
              { color: "#10b981", label: "Vert" },
              { color: "#3b82f6", label: "Bleu" },
            ].map((c) => (
              <div
                key={c.color}
                className="w-5 h-5 border border-gray-300 cursor-pointer hover:scale-110"
                style={{ backgroundColor: c.color }}
                onClick={() => wrapSelection("span", { color: c.color })}
                title={c.label}
              />
            ))}
          </div>
        </div>

        {/* Alignement */}
        <div className="flex items-center gap-2 border-r border-border pr-4">
          <button
            onClick={() => execCmd("justifyLeft")}
            className="px-2 py-1 border border-border rounded hover:bg-gray-200 text-sm"
            title="Aligner à gauche"
          >
            ⬅
          </button>
          <button
            onClick={() => execCmd("justifyCenter")}
            className="px-2 py-1 border border-border rounded hover:bg-gray-200 text-sm"
            title="Centrer"
          >
            ⬍
          </button>
          <button
            onClick={() => execCmd("justifyRight")}
            className="px-2 py-1 border border-border rounded hover:bg-gray-200 text-sm"
            title="Aligner à droite"
          >
            ➡
          </button>
        </div>

        {/* Recherche */}
        <div className="flex items-center gap-2 border-r border-border pr-4 flex-1">
          <input
            placeholder="Rechercher..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              highlight(e.target.value);
            }}
            className="border p-1 rounded text-xs min-w-[180px]"
          />
        </div>

        {/* Vues enregistrées */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => handleSaveView()}
            className="px-2 py-1 border border-blue-500 bg-blue-50 rounded hover:bg-blue-100 text-xs font-medium text-blue-600"
          >
            Enregistrer la vue
          </button>
          <button
            onClick={() => exportExcel()}
            className="px-2 py-1 border border-border rounded hover:bg-gray-200 text-xs font-medium"
          >
            Exporter Excel
          </button>
        </div>
      </div>

      {/* Ligne 3: Sous-menus Accueil (formatage avancé) */}
      <div className="flex items-center gap-4 bg-white border-b border-border p-2 flex-wrap text-xs">
        <div className="border-r border-border pr-4">
          <span className="font-medium text-gray-600">Nombre</span>
          <div className="flex gap-1 mt-1">
            <button className="px-2 py-1 border border-border rounded hover:bg-gray-200" title="Général">
              #
            </button>
            <button className="px-2 py-1 border border-border rounded hover:bg-gray-200" title="Monétaire">
              $
            </button>
            <button className="px-2 py-1 border border-border rounded hover:bg-gray-200" title="Pourcentage">
              %
            </button>
          </div>
        </div>

        <div className="border-r border-border pr-4">
          <span className="font-medium text-gray-600">Alignement</span>
          <div className="flex gap-1 mt-1">
            <button
              onClick={() => execCmd("indent")}
              className="px-2 py-1 border border-border rounded hover:bg-gray-200"
              title="Augmenter retrait"
            >
              →
            </button>
            <button
              onClick={() => execCmd("outdent")}
              className="px-2 py-1 border border-border rounded hover:bg-gray-200"
              title="Diminuer retrait"
            >
              ←
            </button>
          </div>
        </div>

        <div className="border-r border-border pr-4">
          <span className="font-medium text-gray-600">Styles</span>
          <div className="flex gap-1 mt-1">
            <button
              onClick={() => execCmd("removeFormat")}
              className="px-2 py-1 border border-border rounded hover:bg-gray-200"
              title="Effacer format"
            >
              Effacer
            </button>
          </div>
        </div>

        <div>
          <span className="font-medium text-gray-600">Cellules</span>
          <div className="flex gap-1 mt-1">
            <button
              onClick={() => insertTable()}
              className="px-2 py-1 border border-border rounded hover:bg-gray-200"
              title="Insérer tableau"
            >
              Tableau
            </button>
          </div>
        </div>
      </div>

      {/* Ligne 4: Vue et vues sauvegardées */}
      <div className="flex items-center justify-between bg-white border-b border-border p-2">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <label className="text-xs font-medium">Vue:</label>
            <select value={view} onChange={(e) => setView(e.target.value)} className="border p-1 rounded text-xs">
              <option>Excel</option>
              <option>Grille</option>
            </select>
          </div>

          <div className="flex items-center gap-2 relative">
            <span className="text-xs font-medium">Vues enregistrées:</span>
            <div className="flex gap-1">
              {saved.slice(-3).map((v, i) => (
                <button
                  key={i}
                  onClick={() => handleLoad(saved.length - 3 + i)}
                  className="px-2 py-1 border border-border rounded hover:bg-blue-50 text-xs"
                  title={v.date}
                >
                  {v.name.substring(0, 12)}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDelete(saved.length - 3 + i, e);
                    }}
                    className="ml-1 text-red-500 hover:text-red-700"
                  >
                    ✕
                  </button>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="text-xs text-gray-600">Total: {saved.length} vue(s) enregistrée(s)</div>
      </div>
    </div>
  );
}
