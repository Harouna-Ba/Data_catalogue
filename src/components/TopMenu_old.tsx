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

  const escaped = q.replace(/[.*+?^${}()|[\\]\\]/g, "\\$&");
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
    if (lastIndex === 0) return; // no match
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
    // reselect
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
  const [savedOpen, setSavedOpen] = useState(false);
  const [saved, setSaved] = useState<Array<{ name: string; date: string; content: string; view?: string }>>([]);
  const [view, setView] = useState("Excel");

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
    setSavedOpen(false);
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
    if (!el) return alert('Aucune donnée à exporter');
    const txt = el.innerText || el.textContent || "";
    const rows = txt.split(/\n+/).map((r) => r.split(/\t|,|;/));
    const xlsx = await import('xlsx');
    const ws = xlsx.utils.aoa_to_sheet(rows);
    const wb = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(wb, ws, 'Sheet1');
    xlsx.writeFile(wb, 'export.xlsx');
  }

  return (
    <div className="flex items-center gap-3">
      <nav className="hidden sm:flex items-center gap-2">
        <button className="px-2 py-1 rounded hover:bg-muted/50">Fichier</button>
        <button className="px-2 py-1 rounded hover:bg-muted/50">Accueil</button>
        <button className="px-2 py-1 rounded hover:bg-muted/50">Insertion</button>
        <button className="px-2 py-1 rounded hover:bg-muted/50">Données</button>
      </nav>

      <div className="flex items-center gap-2">
        <select onChange={(e) => execCmd("fontName", e.target.value)} className="border p-1 rounded">
          <option>Arial</option>
          <option>Calibri</option>
          <option>"Times New Roman"</option>
        </select>
        <select onChange={(e) => execCmd("fontSize", e.target.value)} className="border p-1 rounded">
          <option value="3">11</option>
          <option value="4">12</option>
          <option value="5">14</option>
          <option value="6">16</option>
        </select>
        <button onClick={() => execCmd("bold")} className="px-2 py-1 border rounded">B</button>
        <button onClick={() => execCmd("italic")} className="px-2 py-1 border rounded">I</button>
        <button onClick={() => execCmd("underline")} className="px-2 py-1 border rounded">U</button>
      </div>

      <div className="ml-4 flex items-center gap-2">
        <input
          placeholder="Recherche dans les données..."
          value={search}
          onChange={(e) => { setSearch(e.target.value); highlight(e.target.value); }}
          className="border p-1 rounded min-w-[220px]"
        />
      </div>

      <div className="ml-4 flex items-center gap-2">
        <label className="text-xs">Vue :</label>
        <select value={view} onChange={(e) => setView(e.target.value)} className="border p-1 rounded">
          <option>Excel</option>
          <option>Grille</option>
        </select>
      </div>

      <div className="ml-4 flex items-center gap-2">
        <div className="flex items-center gap-1">
          <div className="w-5 h-5 bg-black cursor-pointer" onClick={() => wrapSelection('span', { color: '#000' })} title="Noir" style={{border:'1px solid #cbd5e1'}} />
          <div className="w-5 h-5 bg-red-600 cursor-pointer" onClick={() => wrapSelection('span', { color: '#e11d48' })} title="Rouge" style={{border:'1px solid #cbd5e1'}} />
          <div className="w-5 h-5 bg-yellow-400 cursor-pointer" onClick={() => wrapSelection('span', { color: '#f59e0b' })} title="Jaune" style={{border:'1px solid #cbd5e1'}} />
          <div className="w-5 h-5 bg-green-500 cursor-pointer" onClick={() => wrapSelection('span', { color: '#10b981' })} title="Vert" style={{border:'1px solid #cbd5e1'}} />
        </div>
        <button onClick={handleSaveView} className="px-2 py-1 border rounded">Enregistrer la vue</button>
        <button onClick={() => setSavedOpen((s) => !s)} className="px-2 py-1 border rounded">Vues enregistrées ▾</button>
        <button onClick={() => exportExcel()} className="px-2 py-1 border rounded">Exporter</button>
        {savedOpen && (
          <div className="absolute right-0 mt-2 w-60 bg-card border rounded shadow-lg z-30">
            {saved.length === 0 && <div className="p-2 text-sm text-muted-foreground">Aucune vue enregistrée</div>}
            {saved.map((v, i) => (
              <div key={i} className="p-2 border-b last:border-b-0 cursor-pointer hover:bg-muted/20" onClick={() => handleLoad(i)}>
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-sm">{v.name}</div>
                    <div className="text-xs text-muted-foreground">{v.date}</div>
                  </div>
                  <div>
                    <button onClick={(e) => handleDelete(i, e)} className="text-xs text-red-500">Supprimer</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
