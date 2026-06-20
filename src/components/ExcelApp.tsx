import React, { useState, useRef, useEffect, useCallback } from 'react';

interface CellStyle {
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  fontSize?: number;
  fontFamily?: string;
  textColor?: string;
  bgColor?: string;
  align?: 'left' | 'center' | 'right';
}

interface CellData {
  value: string;
  formula?: string;
  style?: CellStyle;
}

interface HistoryEntry {
  cells: Record<string, CellData>;
}

interface Sheet {
  name: string;
  cells: Record<string, CellData>;
}

const ExcelApp: React.FC = () => {
  const COLS = 16;
  const ROWS = 30;

  const [sheets, setSheets] = useState<Sheet[]>([{ name: 'Feuil1', cells: {} }]);
  const [activeSheet, setActiveSheet] = useState(0);
  const [selectedCell, setSelectedCell] = useState('A1');
  const [selectedRange, setSelectedRange] = useState<string[]>([]);
  const [formulaInput, setFormulaInput] = useState('');
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);
  const [clipboard, setClipboard] = useState<Record<string, CellData> | null>(null);
  const [currentStyle, setCurrentStyle] = useState<CellStyle>({});
  const [editingCell, setEditingCell] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const gridRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(100);
  const [activeMenu, setActiveMenu] = useState<string | null>(null);

  const colToLetter = (col: number): string => String.fromCharCode(65 + col);
  const letterToCol = (letter: string): number => letter.charCodeAt(0) - 65;

  const parseCellRef = (ref: string): { col: number; row: number } | null => {
    const match = ref.match(/^([A-P])(\d+)$/);
    if (!match) return null;
    return { col: letterToCol(match[1]), row: parseInt(match[2]) - 1 };
  };

  const coordsToRef = (col: number, row: number): string => `${colToLetter(col)}${row + 1}`;
  const getCurrentSheet = useCallback((): Sheet => sheets[activeSheet], [sheets, activeSheet]);
  const getCellValue = (ref: string): string => getCurrentSheet().cells[ref]?.value || '';
  const getCellStyle = (ref: string): CellStyle => getCurrentSheet().cells[ref]?.style || {};
  const getCellData = (ref: string): CellData => getCurrentSheet().cells[ref] || { value: '' };

  const setCellData = (ref: string, data: Partial<CellData>, createHistory = true) => {
    const newSheets = [...sheets];
    const sheet = newSheets[activeSheet];
    const existing = sheet.cells[ref] || { value: '' };
    sheet.cells[ref] = { ...existing, ...data };
    setSheets(newSheets);
    if (createHistory) addToHistory(newSheets[activeSheet].cells);
  };

  const addToHistory = (cells: Record<string, CellData>) => {
    const newHistory = history.slice(0, historyIndex + 1);
    newHistory.push({ cells: JSON.parse(JSON.stringify(cells)) });
    setHistory(newHistory);
    setHistoryIndex(newHistory.length - 1);
  };

  const undo = () => {
    if (historyIndex > 0) {
      const newIndex = historyIndex - 1;
      setHistoryIndex(newIndex);
      const newSheets = [...sheets];
      newSheets[activeSheet].cells = history[newIndex].cells;
      setSheets(newSheets);
    }
  };

  const redo = () => {
    if (historyIndex < history.length - 1) {
      const newIndex = historyIndex + 1;
      setHistoryIndex(newIndex);
      const newSheets = [...sheets];
      newSheets[activeSheet].cells = history[newIndex].cells;
      setSheets(newSheets);
    }
  };

  const evaluateFormula = (formula: string): string => {
    try {
      if (!formula.startsWith('=')) return formula;
      let expr = formula.substring(1);
      expr = expr.replace(/([A-P]\d+)/g, (match) => {
        const val = getCellValue(match);
        return isNaN(Number(val)) ? '0' : val;
      });

      expr = expr.replace(/SUM\(([^)]+)\)/gi, (match, range) => {
        const args = range.split(',').map(s => s.trim());
        let sum = 0;
        args.forEach(arg => {
          if (arg.includes(':')) {
            const [start, end] = arg.split(':').map(s => parseCellRef(s.trim()));
            if (start && end) {
              for (let r = start.row; r <= end.row; r++) {
                for (let c = start.col; c <= end.col; c++) {
                  const v = parseFloat(getCellValue(coordsToRef(c, r)));
                  if (!isNaN(v)) sum += v;
                }
              }
            }
          } else {
            const v = parseFloat(arg);
            if (!isNaN(v)) sum += v;
          }
        });
        return sum.toString();
      });

      expr = expr.replace(/MAX\(([^)]+)\)/gi, (match, range) => {
        const args = range.split(',').map(s => s.trim());
        let max = -Infinity;
        args.forEach(arg => {
          if (arg.includes(':')) {
            const [start, end] = arg.split(':').map(s => parseCellRef(s.trim()));
            if (start && end) {
              for (let r = start.row; r <= end.row; r++) {
                for (let c = start.col; c <= end.col; c++) {
                  const v = parseFloat(getCellValue(coordsToRef(c, r)));
                  if (!isNaN(v)) max = Math.max(max, v);
                }
              }
            }
          } else {
            const v = parseFloat(arg);
            if (!isNaN(v)) max = Math.max(max, v);
          }
        });
        return max === -Infinity ? '0' : max.toString();
      });

      expr = expr.replace(/MIN\(([^)]+)\)/gi, (match, range) => {
        const args = range.split(',').map(s => s.trim());
        let min = Infinity;
        args.forEach(arg => {
          if (arg.includes(':')) {
            const [start, end] = arg.split(':').map(s => parseCellRef(s.trim()));
            if (start && end) {
              for (let r = start.row; r <= end.row; r++) {
                for (let c = start.col; c <= end.col; c++) {
                  const v = parseFloat(getCellValue(coordsToRef(c, r)));
                  if (!isNaN(v)) min = Math.min(min, v);
                }
              }
            }
          } else {
            const v = parseFloat(arg);
            if (!isNaN(v)) min = Math.min(min, v);
          }
        });
        return min === Infinity ? '0' : min.toString();
      });

      expr = expr.replace(/AVERAGE\(([^)]+)\)/gi, (match, range) => {
        const args = range.split(',').map(s => s.trim());
        let sum = 0, cnt = 0;
        args.forEach(arg => {
          if (arg.includes(':')) {
            const [start, end] = arg.split(':').map(s => parseCellRef(s.trim()));
            if (start && end) {
              for (let r = start.row; r <= end.row; r++) {
                for (let c = start.col; c <= end.col; c++) {
                  const v = parseFloat(getCellValue(coordsToRef(c, r)));
                  if (!isNaN(v)) { sum += v; cnt++; }
                }
              }
            }
          } else {
            const v = parseFloat(arg);
            if (!isNaN(v)) { sum += v; cnt++; }
          }
        });
        return cnt > 0 ? (sum / cnt).toString() : '0';
      });

      expr = expr.replace(/COUNT\(([^)]+)\)/gi, (match, range) => {
        const args = range.split(',').map(s => s.trim());
        let cnt = 0;
        args.forEach(arg => {
          if (arg.includes(':')) {
            const [start, end] = arg.split(':').map(s => parseCellRef(s.trim()));
            if (start && end) {
              for (let r = start.row; r <= end.row; r++) {
                for (let c = start.col; c <= end.col; c++) {
                  if (getCellValue(coordsToRef(c, r)).trim()) cnt++;
                }
              }
            }
          } else {
            if (arg.trim()) cnt++;
          }
        });
        return cnt.toString();
      });

      const result = eval(expr);
      return isNaN(result) ? '#ERROR' : result.toString();
    } catch (e) {
      return '#ERROR';
    }
  };

  const handleCellClick = (col: number, row: number, e?: React.MouseEvent) => {
    const ref = coordsToRef(col, row);
    setEditingCell(null);

    if (e?.shiftKey && selectedRange.length > 0) {
      const start = parseCellRef(selectedRange[0] || selectedCell);
      if (start) {
        const newRange: string[] = [];
        for (let r = Math.min(start.row, row); r <= Math.max(start.row, row); r++) {
          for (let c = Math.min(start.col, col); c <= Math.max(start.col, col); c++) {
            newRange.push(coordsToRef(c, r));
          }
        }
        setSelectedRange(newRange);
      }
    } else if (e?.ctrlKey || e?.metaKey) {
      setSelectedRange(selectedRange.includes(ref) ? selectedRange.filter(r => r !== ref) : [...selectedRange, ref]);
    } else {
      setSelectedCell(ref);
      setSelectedRange([ref]);
      setFormulaInput(getCellValue(ref));
      setCurrentStyle(getCellStyle(ref));
    }
  };

  const handleCellDoubleClick = (col: number, row: number) => {
    const ref = coordsToRef(col, row);
    setEditingCell(ref);
    setEditValue(getCellValue(ref));
  };

  const submitInlineEdit = () => {
    if (editingCell) {
      const displayValue = editValue.startsWith('=') ? evaluateFormula(editValue) : editValue;
      setCellData(editingCell, { value: displayValue, formula: editValue.startsWith('=') ? editValue : undefined });
      setEditingCell(null);
      setFormulaInput(displayValue);
    }
  };

  const handleFormulaSubmit = () => {
    const formula = formulaInput;
    const displayValue = formula.startsWith('=') ? evaluateFormula(formula) : formula;
    setCellData(selectedCell, { value: displayValue, formula: formula.startsWith('=') ? formula : undefined });

    const coords = parseCellRef(selectedCell);
    if (coords && coords.row < ROWS - 1) {
      const newRef = coordsToRef(coords.col, coords.row + 1);
      setSelectedCell(newRef);
      setFormulaInput(getCellValue(newRef));
    }
  };

  const applyFormat = (style: Partial<CellStyle>) => {
    selectedRange.forEach(ref => {
      const existing = getCellStyle(ref);
      setCellData(ref, { style: { ...existing, ...style } }, false);
    });
    addToHistory(getCurrentSheet().cells);
    setCurrentStyle({ ...currentStyle, ...style });
  };

  const copySelection = () => {
    const copied: Record<string, CellData> = {};
    selectedRange.forEach(ref => { copied[ref] = getCellData(ref); });
    setClipboard(copied);
  };

  const pasteSelection = () => {
    if (!clipboard) return;
    const startCoords = parseCellRef(selectedCell);
    if (!startCoords) return;
    Object.entries(clipboard).forEach(([ref, data]) => {
      const coords = parseCellRef(ref);
      if (coords) {
        const newCol = startCoords.col + (coords.col - 0);
        const newRow = startCoords.row + (coords.row - 0);
        if (newCol < COLS && newRow < ROWS) {
          setCellData(coordsToRef(newCol, newRow), data, false);
        }
      }
    });
    addToHistory(getCurrentSheet().cells);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey) {
        if (e.key === 'z') { e.preventDefault(); undo(); }
        else if (e.key === 'y') { e.preventDefault(); redo(); }
        else if (e.key === 'c') { e.preventDefault(); copySelection(); }
        else if (e.key === 'x') { e.preventDefault(); copySelection(); selectedRange.forEach(ref => setCellData(ref, { value: '' }, false)); addToHistory(getCurrentSheet().cells); }
        else if (e.key === 'v') { e.preventDefault(); pasteSelection(); }
      } else if (e.key === 'Enter' && editingCell) { e.preventDefault(); submitInlineEdit(); }
      else if (e.key === 'Escape' && editingCell) { e.preventDefault(); setEditingCell(null); }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedCell, selectedRange, clipboard, formulaInput, editingCell, editValue]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (editingCell) return;
      const coords = parseCellRef(selectedCell);
      if (!coords) return;
      let newCol = coords.col, newRow = coords.row;
      if (e.key === 'ArrowUp' && newRow > 0) { newRow--; e.preventDefault(); }
      else if (e.key === 'ArrowDown' && newRow < ROWS - 1) { newRow++; e.preventDefault(); }
      else if (e.key === 'ArrowLeft' && newCol > 0) { newCol--; e.preventDefault(); }
      else if (e.key === 'ArrowRight' && newCol < COLS - 1) { newCol++; e.preventDefault(); }
      else return;
      const newRef = coordsToRef(newCol, newRow);
      setSelectedCell(newRef);
      setSelectedRange([newRef]);
      setFormulaInput(getCellValue(newRef));
      setCurrentStyle(getCellStyle(newRef));
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedCell, editingCell]);

  const renderGrid = () => {
    const cells = [];
    const headerRow = (
      <div key="header" className="flex sticky top-0 z-20 bg-gray-100">
        <div className="w-14 h-8 bg-gray-200 border border-gray-400 flex items-center justify-center text-xs font-bold"></div>
        {Array.from({ length: COLS }).map((_, col) => (
          <div key={`header-${col}`} className="w-24 h-8 bg-gray-200 border border-gray-400 flex items-center justify-center text-sm font-bold">{colToLetter(col)}</div>
        ))}
      </div>
    );
    cells.push(headerRow);

    for (let row = 0; row < ROWS; row++) {
      const rowCells = [];
      rowCells.push(
        <div key={`row-header-${row}`} className="w-14 h-8 bg-gray-100 border border-gray-400 flex items-center justify-center text-xs font-bold text-gray-600">{row + 1}</div>
      );

      for (let col = 0; col < COLS; col++) {
        const cellRef = coordsToRef(col, row);
        const cellData = getCellData(cellRef);
        const isSelected = selectedCell === cellRef;
        const isInRange = selectedRange.includes(cellRef);
        const isEditing = editingCell === cellRef;
        const style = cellData.style || {};

        const cellStyles: React.CSSProperties = {
          backgroundColor: style.bgColor || 'white',
          color: style.textColor || 'black',
          fontWeight: style.bold ? 'bold' : 'normal',
          fontStyle: style.italic ? 'italic' : 'normal',
          textDecoration: style.underline ? 'underline' : 'none',
          textAlign: (style.align || 'left') as any,
          fontSize: `${style.fontSize || 14}px`,
          fontFamily: style.fontFamily || 'Calibri',
        };

        rowCells.push(
          <div
            key={cellRef}
            className={`w-24 h-8 p-0.5 text-sm overflow-hidden cursor-cell flex items-center flex-shrink-0 border border-gray-300 ${isSelected ? 'bg-blue-100 border-2 border-blue-600' : isInRange ? 'bg-blue-50 border border-blue-400' : ''}`}
            style={cellStyles}
            onClick={(e) => handleCellClick(col, row, e)}
            onDoubleClick={() => handleCellDoubleClick(col, row)}
          >
            {isEditing ? (
              <input
                type="text"
                autoFocus
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                onBlur={submitInlineEdit}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') submitInlineEdit();
                  if (e.key === 'Escape') setEditingCell(null);
                }}
                className="w-full h-full px-1 border-0 focus:outline-none focus:ring-1 focus:ring-blue-500 text-sm"
                style={{ fontFamily: style.fontFamily || 'Calibri', fontSize: `${style.fontSize || 14}px` }}
              />
            ) : (
              <span className="truncate">{cellData.value}</span>
            )}
          </div>
        );
      }

      cells.push(<div key={`row-${row}`} className="flex">{rowCells}</div>);
    }

    return cells;
  };

  const addSheet = () => {
    const newName = `Feuil${sheets.length + 1}`;
    setSheets([...sheets, { name: newName, cells: {} }]);
    setActiveSheet(sheets.length);
  };

  const exportToExcel = async () => {
    const XLSX = (await import('xlsx')).default;
    const workbook = XLSX.utils.book_new();
    sheets.forEach(sheet => {
      const data: any[][] = [];
      for (let row = 0; row < ROWS; row++) {
        const rowData: any[] = [];
        for (let col = 0; col < COLS; col++) {
          rowData.push(sheet.cells[coordsToRef(col, row)]?.value || '');
        }
        data.push(rowData);
      }
      const worksheet = XLSX.utils.aoa_to_sheet(data);
      XLSX.utils.book_append_sheet(workbook, worksheet, sheet.name);
    });
    XLSX.writeFile(workbook, 'spreadsheet.xlsx');
  };

  return (
    <div className="flex flex-col h-full bg-white">
      <div className="bg-white border-b border-gray-300">
        <div className="flex gap-0.5 px-2 py-2 border-b border-gray-200 bg-gray-50">
          {[
            { key: 'fichier', label: 'Fichier', items: ['Nouveau', 'Exporter Excel'] },
            { key: 'accueil', label: 'Accueil', items: ['Copier', 'Coller', 'Couper'] },
            { key: 'insertion', label: 'Insertion', items: ['Tableau'] },
            { key: 'donnees', label: 'Données', items: ['Trier ↑', 'Trier ↓'] },
            { key: 'affichage', label: 'Affichage', items: [] },
            { key: 'formules', label: 'Formules', items: [] },
            { key: 'automatisation', label: 'Automatisation', items: [] },
            { key: 'aide', label: 'Aide', items: [] }
          ].map(menu => (
            <div key={menu.key} className="relative">
              <button onClick={() => setActiveMenu(activeMenu === menu.key ? null : menu.key)} className="px-3 py-1 text-sm font-medium hover:bg-gray-200 rounded">{menu.label}</button>
              {activeMenu === menu.key && menu.items.length > 0 && (
                <div className="absolute top-full left-0 bg-white border border-gray-300 rounded shadow-lg z-50 min-w-40">
                  {menu.items.map(item => (
                    <button key={item} onClick={() => {
                      if (menu.key === 'fichier' && item === 'Nouveau') {
                        setSheets([{ name: 'Feuil1', cells: {} }]);
                        setActiveSheet(0);
                        setHistory([]);
                        setHistoryIndex(-1);
                      }
                      if (menu.key === 'fichier' && item === 'Exporter Excel') exportToExcel();
                      if (menu.key === 'accueil' && item === 'Copier') copySelection();
                      if (menu.key === 'accueil' && item === 'Coller') pasteSelection();
                      if (menu.key === 'accueil' && item === 'Couper') { copySelection(); selectedRange.forEach(ref => setCellData(ref, { value: '' }, false)); addToHistory(getCurrentSheet().cells); }
                      setActiveMenu(null);
                    }} className="w-full text-left px-4 py-2 hover:bg-blue-100 text-sm">{item}</button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>

        <div className="bg-gray-100 border-b border-gray-300 px-3 py-2 flex flex-wrap gap-2">
          <button onClick={undo} disabled={historyIndex <= 0} className="px-2 py-1 bg-gray-200 hover:bg-gray-300 disabled:opacity-50 rounded text-xs font-medium" title="Ctrl+Z">↶ Annuler</button>
          <button onClick={redo} disabled={historyIndex >= history.length - 1} className="px-2 py-1 bg-gray-200 hover:bg-gray-300 disabled:opacity-50 rounded text-xs font-medium" title="Ctrl+Y">↷ Refaire</button>
          <div className="border-l border-gray-300"></div>
          <button onClick={copySelection} className="px-2 py-1 bg-green-600 text-white hover:bg-green-700 rounded text-xs font-medium" title="Ctrl+C">📋 Copier</button>
          <button onClick={pasteSelection} disabled={!clipboard} className="px-2 py-1 bg-green-600 text-white hover:bg-green-700 disabled:opacity-50 rounded text-xs font-medium" title="Ctrl+V">📌 Coller</button>
          <div className="border-l border-gray-300"></div>
          <select value={currentStyle.fontFamily || 'Calibri'} onChange={(e) => applyFormat({ fontFamily: e.target.value })} className="px-1 py-0.5 border border-gray-300 rounded text-xs">
            <option>Calibri</option>
            <option>Arial</option>
            <option>Times New Roman</option>
            <option>Courier New</option>
          </select>
          <select value={currentStyle.fontSize || 14} onChange={(e) => applyFormat({ fontSize: parseInt(e.target.value) })} className="px-1 py-0.5 border border-gray-300 rounded text-xs w-12">
            <option>11</option>
            <option>12</option>
            <option>14</option>
            <option>16</option>
            <option>18</option>
          </select>
          <button onClick={() => applyFormat({ bold: !currentStyle.bold })} className={`px-2 py-0.5 rounded text-xs font-bold ${currentStyle.bold ? 'bg-blue-600 text-white' : 'bg-gray-200'}`}>B</button>
          <button onClick={() => applyFormat({ italic: !currentStyle.italic })} className={`px-2 py-0.5 rounded text-xs italic ${currentStyle.italic ? 'bg-blue-600 text-white' : 'bg-gray-200'}`}>I</button>
          <button onClick={() => applyFormat({ underline: !currentStyle.underline })} className={`px-2 py-0.5 rounded text-xs underline ${currentStyle.underline ? 'bg-blue-600 text-white' : 'bg-gray-200'}`}>U</button>
          <label className="text-xs font-medium">Couleur:</label>
          <input type="color" value={currentStyle.textColor || '#000000'} onChange={(e) => applyFormat({ textColor: e.target.value })} className="w-6 h-6 cursor-pointer rounded" />
          <label className="text-xs font-medium">Fond:</label>
          <input type="color" value={currentStyle.bgColor || '#ffffff'} onChange={(e) => applyFormat({ bgColor: e.target.value })} className="w-6 h-6 cursor-pointer rounded" />
          <button onClick={() => applyFormat({ align: 'left' })} className={`px-2 py-0.5 rounded text-xs ${currentStyle.align === 'left' || !currentStyle.align ? 'bg-blue-600 text-white' : 'bg-gray-200'}`}>⬅</button>
          <button onClick={() => applyFormat({ align: 'center' })} className={`px-2 py-0.5 rounded text-xs ${currentStyle.align === 'center' ? 'bg-blue-600 text-white' : 'bg-gray-200'}`}>⬍</button>
          <button onClick={() => applyFormat({ align: 'right' })} className={`px-2 py-0.5 rounded text-xs ${currentStyle.align === 'right' ? 'bg-blue-600 text-white' : 'bg-gray-200'}`}>➡</button>
          <button onClick={exportToExcel} className="ml-auto px-3 py-1 bg-blue-600 text-white hover:bg-blue-700 rounded text-xs font-medium">📥 Exporter Excel</button>
        </div>
      </div>

      <div className="flex items-center gap-2 px-4 py-2 border-b border-gray-300 bg-gray-50">
        <div className="w-16 px-2 py-1 border border-gray-300 rounded text-xs font-mono bg-white font-semibold">{selectedCell}</div>
        <div className="text-lg text-gray-600 font-bold">ƒₓ</div>
        <input type="text" value={formulaInput} onChange={(e) => setFormulaInput(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') handleFormulaSubmit(); }} placeholder="Entrez une valeur ou formule (ex: =SUM(A1:A10), =MAX(...), =MIN(...))" className="flex-1 px-3 py-1 border border-gray-300 rounded text-xs focus:outline-none focus:ring-2 focus:ring-blue-500" />
      </div>

      <div ref={gridRef} className="flex-1 overflow-auto bg-white" style={{ zoom: `${zoom}%` }}><div className="inline-block">{renderGrid()}</div></div>

      <div className="border-t border-gray-300 bg-gray-50 flex items-center justify-between px-4 py-2">
        <div className="flex items-center gap-2">
          {sheets.map((sheet, idx) => (
            <button key={idx} onClick={() => { setActiveSheet(idx); setSelectedCell('A1'); setFormulaInput(''); }} className={`px-3 py-1 rounded text-xs font-medium ${activeSheet === idx ? 'bg-white border-b-2 border-blue-600 font-bold' : 'bg-gray-100 hover:bg-gray-200'}`}>{sheet.name}</button>
          ))}
          <button onClick={addSheet} className="px-2 py-1 text-lg text-gray-600 hover:text-gray-900 font-bold">+</button>
        </div>
        <div className="text-xs text-gray-600 flex gap-2 items-center">
          Zoom: {zoom}%
          <button onClick={() => setZoom(Math.max(50, zoom - 10))} className="px-1 py-0.5 bg-gray-200 hover:bg-gray-300 rounded">−</button>
          <button onClick={() => setZoom(Math.min(200, zoom + 10))} className="px-1 py-0.5 bg-gray-200 hover:bg-gray-300 rounded">+</button>
        </div>
      </div>
    </div>
  );
};

export default ExcelApp;
