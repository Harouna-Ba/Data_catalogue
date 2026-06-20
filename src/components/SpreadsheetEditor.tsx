import React, { useState, useRef, useEffect } from 'react';
import TopMenu from './TopMenu';

interface Cell {
  value: string;
  formula?: string;
  style?: {
    bold?: boolean;
    italic?: boolean;
    underline?: boolean;
    color?: string;
    bgColor?: string;
    align?: 'left' | 'center' | 'right';
  };
}

interface Sheet {
  name: string;
  cells: Record<string, Cell>;
}

const SpreadsheetEditor: React.FC = () => {
  const COLS = 16; // A-P
  const ROWS = 30;

  const [sheets, setSheets] = useState<Sheet[]>([
    { name: 'Feuil1', cells: {} }
  ]);
  const [activeSheet, setActiveSheet] = useState(0);
  const [selectedCell, setSelectedCell] = useState('A1');
  const [formulaInput, setFormulaInput] = useState('');
  const gridRef = useRef<HTMLDivElement>(null);
  const [zoom, setZoom] = useState(100);

  // Convert column index to letter (0 = A, 1 = B, etc.)
  const colToLetter = (col: number): string => {
    return String.fromCharCode(65 + col);
  };

  // Convert cell reference to coordinates
  const parseCellRef = (ref: string): { col: number; row: number } | null => {
    const match = ref.match(/^([A-P])(\d+)$/);
    if (!match) return null;
    return {
      col: match[1].charCodeAt(0) - 65,
      row: parseInt(match[2]) - 1
    };
  };

  // Convert coordinates to cell reference
  const coordsToRef = (col: number, row: number): string => {
    return `${colToLetter(col)}${row + 1}`;
  };

  const getCurrentSheet = (): Sheet => sheets[activeSheet];

  const getCellValue = (ref: string): string => {
    return getCurrentSheet().cells[ref]?.value || '';
  };

  const setCellValue = (ref: string, value: string) => {
    const newSheets = [...sheets];
    if (!newSheets[activeSheet].cells[ref]) {
      newSheets[activeSheet].cells[ref] = { value };
    } else {
      newSheets[activeSheet].cells[ref].value = value;
    }
    setSheets(newSheets);
  };

  // Handle cell click
  const handleCellClick = (col: number, row: number) => {
    const ref = coordsToRef(col, row);
    setSelectedCell(ref);
    setFormulaInput(getCellValue(ref));
  };

  // Handle formula input change
  const handleFormulaChange = (value: string) => {
    setFormulaInput(value);
  };

  // Handle formula input blur/enter
  const handleFormulaBlur = () => {
    setCellValue(selectedCell, formulaInput);
  };

  const handleFormulaKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      setCellValue(selectedCell, formulaInput);
      const coords = parseCellRef(selectedCell);
      if (coords && coords.row < ROWS - 1) {
        const newRef = coordsToRef(coords.col, coords.row + 1);
        setSelectedCell(newRef);
        setFormulaInput(getCellValue(newRef));
      }
    }
  };

  // Handle keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const coords = parseCellRef(selectedCell);
      if (!coords) return;

      let newCol = coords.col;
      let newRow = coords.row;

      if (e.key === 'ArrowUp' && newRow > 0) newRow--;
      else if (e.key === 'ArrowDown' && newRow < ROWS - 1) newRow++;
      else if (e.key === 'ArrowLeft' && newCol > 0) newCol--;
      else if (e.key === 'ArrowRight' && newCol < COLS - 1) newCol++;
      else return;

      const newRef = coordsToRef(newCol, newRow);
      setSelectedCell(newRef);
      setFormulaInput(getCellValue(newRef));
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedCell]);

  // Render grid
  const renderGrid = () => {
    const cells = [];

    // Column headers
    const headerRow = (
      <div key="header" className="flex sticky top-0 z-20 bg-gray-100">
        <div className="w-14 h-8 bg-gray-200 border border-gray-300 flex items-center justify-center text-xs font-bold"></div>
        {Array.from({ length: COLS }).map((_, col) => (
          <div
            key={`header-${col}`}
            className="w-24 h-8 bg-gray-200 border border-gray-300 flex items-center justify-center text-sm font-bold"
          >
            {colToLetter(col)}
          </div>
        ))}
      </div>
    );
    cells.push(headerRow);

    // Data rows
    for (let row = 0; row < ROWS; row++) {
      const rowKey = `row-${row}`;
      const rowCells = [];

      // Row number
      rowCells.push(
        <div
          key={`row-header-${row}`}
          className="w-14 h-8 bg-gray-100 border border-gray-300 flex items-center justify-center text-xs font-bold text-gray-600"
        >
          {row + 1}
        </div>
      );

      // Data cells
      for (let col = 0; col < COLS; col++) {
        const cellRef = coordsToRef(col, row);
        const cellData = getCurrentSheet().cells[cellRef];
        const isSelected = selectedCell === cellRef;

        rowCells.push(
          <div
            key={cellRef}
            className={`w-24 h-8 border border-gray-300 p-1 text-sm overflow-hidden cursor-cell flex items-center ${
              isSelected
                ? 'bg-blue-100 border-2 border-blue-500'
                : 'bg-white hover:bg-gray-50'
            }`}
            onClick={() => handleCellClick(col, row)}
            onDoubleClick={() => {
              // Could enable inline editing here
            }}
          >
            <span className="truncate text-gray-800">
              {cellData?.value || ''}
            </span>
          </div>
        );
      }

      cells.push(
        <div key={rowKey} className="flex">
          {rowCells}
        </div>
      );
    }

    return cells;
  };

  const addSheet = () => {
    const newName = `Feuil${sheets.length + 1}`;
    setSheets([...sheets, { name: newName, cells: {} }]);
    setActiveSheet(sheets.length);
    setSelectedCell('A1');
    setFormulaInput('');
  };

  const exportToExcel = async () => {
    const XLSX = (await import('xlsx')).default;
    const workbook = XLSX.utils.book_new();

    sheets.forEach((sheet) => {
      const data: any[][] = [];
      for (let row = 0; row < ROWS; row++) {
        const rowData: any[] = [];
        for (let col = 0; col < COLS; col++) {
          const cellRef = coordsToRef(col, row);
          rowData.push(sheet.cells[cellRef]?.value || '');
        }
        data.push(rowData);
      }
      const worksheet = XLSX.utils.aoa_to_sheet(data);
      XLSX.utils.book_append_sheet(workbook, worksheet, sheet.name);
    });

    XLSX.writeFile(workbook, 'spreadsheet.xlsx');
  };

  return (
    <div className="flex flex-col h-screen bg-white">
      <TopMenu />

      {/* Formula bar */}
      <div className="flex items-center gap-2 px-4 py-3 border-b border-gray-300 bg-gray-50">
        <div className="w-16 px-2 py-1.5 border border-gray-300 rounded text-sm font-mono bg-white font-semibold">
          {selectedCell}
        </div>
        <div className="text-xl text-gray-600 font-bold">ƒₓ</div>
        <div className="flex-1">
          <input
            type="text"
            value={formulaInput}
            onChange={(e) => handleFormulaChange(e.target.value)}
            onBlur={handleFormulaBlur}
            onKeyDown={handleFormulaKeyDown}
            placeholder="Entrez une valeur ou formule"
            className="w-full px-3 py-1.5 border border-gray-300 rounded text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <button
          onClick={exportToExcel}
          className="px-4 py-1.5 bg-blue-600 text-white text-sm rounded hover:bg-blue-700 font-semibold"
        >
          Exporter Excel
        </button>
      </div>

      {/* Grid */}
      <div
        ref={gridRef}
        className="flex-1 overflow-auto bg-white"
        style={{ zoom: `${zoom}%` }}
      >
        <div className="inline-block">
          {renderGrid()}
        </div>
      </div>

      {/* Sheet tabs and status bar */}
      <div className="border-t border-gray-300 bg-gray-50 flex items-center justify-between px-4 py-2">
        <div className="flex items-center gap-2">
          {sheets.map((sheet, idx) => (
            <button
              key={idx}
              onClick={() => {
                setActiveSheet(idx);
                setSelectedCell('A1');
                setFormulaInput('');
              }}
              className={`px-3 py-1 rounded text-sm font-medium ${
                activeSheet === idx
                  ? 'bg-white border-b-2 border-blue-600'
                  : 'bg-gray-100 hover:bg-gray-200'
              }`}
            >
              {sheet.name}
            </button>
          ))}
          <button
            onClick={addSheet}
            className="px-2 py-1 text-xl text-gray-600 hover:text-gray-900"
          >
            +
          </button>
        </div>

        <div className="text-xs text-gray-600">
          Zoom: {zoom}%
          <button
            onClick={() => setZoom(Math.max(50, zoom - 10))}
            className="ml-2 px-2 py-1 bg-gray-200 hover:bg-gray-300 rounded"
          >
            -
          </button>
          <button
            onClick={() => setZoom(Math.min(200, zoom + 10))}
            className="ml-1 px-2 py-1 bg-gray-200 hover:bg-gray-300 rounded"
          >
            +
          </button>
        </div>
      </div>
    </div>
  );
};

export default SpreadsheetEditor;
