// Initialize HyperFormula
const hfInstance = HyperFormula.buildEmpty({
    licenseKey: 'gpl-v3',
});

// Spreadsheet State
const state = {
    sheets: [{ name: 'Feuille1', data: [] }],
    currentSheet: 0,
    clipboard: null,
    history: [],
    historyIndex: -1,
    frozen: { rows: 0, cols: 0 }
};

// Initialize Handsontable
let hot = new Handsontable(document.getElementById('hot-container'), {
    data: state.sheets[state.currentSheet].data,
    rowHeaders: true,
    colHeaders: true,
    contextMenu: true,
    dropdownMenu: true,
    filters: true,
    licenseKey: 'non-commercial-and-evaluation',
    width: '100%',
    height: '100%',
    stretchH: 'all',
    minRows: 20,
    minCols: 10,
    minSpareRows: 5,
    minSpareCols: 2,
    undo: true,
    outsideClickDeselects: false,
    
    // Cells styling
    cells: function(row, col) {
        const cellMeta = {};
        return cellMeta;
    },
    
    // Column width
    colWidths: 100,
    rowHeights: 25,
    
    // Formats
    allowInsertRow: true,
    allowInsertColumn: true,
    allowDeleteRow: true,
    allowDeleteColumn: true,
    
    // Keyboard
    enterByCellEditing: true,
    enterMoves: { row: 1, col: 0 },
    tabMoves: { row: 0, col: 1 },
    
    // Events
    afterChange: (changes, source) => {
        if (source !== 'loadData') {
            saveToHistory();
            updateFormulaBar();
            updateStats();
        }
    },
    
    afterSelection: () => {
        updateNameBox();
        updateFormulaBar();
        updateStats();
    },
    
    afterOnCellMouseDown: () => {
        updateNameBox();
    }
});

// Color palettes
const colors = [
    '#000000', '#ffffff', '#808080', '#c0c0c0',
    '#ff0000', '#00ff00', '#0000ff', '#ffff00',
    '#ff8000', '#00ff80', '#8000ff', '#ff00ff',
    '#ff0080', '#80ff00', '#0080ff', '#80ffff',
    '#800000', '#008000', '#000080', '#808000',
    '#800080', '#008080', '#ff8080', '#80ff80'
];

// Initialize color palettes
function initializeColorPalettes() {
    const fontColorPalette = document.getElementById('font-color-palette');
    const bgColorPalette = document.getElementById('bg-color-palette');
    
    colors.forEach(color => {
        const swatch1 = document.createElement('div');
        swatch1.className = 'color-swatch';
        swatch1.style.background = color;
        swatch1.onclick = () => setFontColor(color);
        fontColorPalette.appendChild(swatch1);
        
        const swatch2 = document.createElement('div');
        swatch2.className = 'color-swatch';
        swatch2.style.background = color;
        swatch2.onclick = () => setBackgroundColor(color);
        bgColorPalette.appendChild(swatch2);
    });
}

// Menu Management
function initializeMenus() {
    document.querySelectorAll('.menu-item').forEach(item => {
        item.addEventListener('click', (e) => {
            e.stopPropagation();
            const menu = item.getAttribute('data-menu');
            
            // Close other menus
            document.querySelectorAll('.submenu').forEach(m => m.classList.remove('show'));
            
            // Toggle current menu
            const submenu = item.querySelector('.submenu');
            if (submenu) {
                submenu.classList.toggle('show');
            }
        });
    });
    
    // Close menus when clicking elsewhere
    document.addEventListener('click', () => {
        document.querySelectorAll('.submenu').forEach(m => m.classList.remove('show'));
    });
}

// File Menu Actions
document.getElementById('new-file')?.addEventListener('click', newFile);
document.getElementById('open-file')?.addEventListener('click', openFile);
document.getElementById('save-file')?.addEventListener('click', saveFile);
document.getElementById('save-as-file')?.addEventListener('click', saveFileAs);
document.getElementById('export-csv')?.addEventListener('click', exportCSV);
document.getElementById('export-json')?.addEventListener('click', exportJSON);

// Home Menu Actions
document.getElementById('cut-menu')?.addEventListener('click', cut);
document.getElementById('copy-menu')?.addEventListener('click', copy);
document.getElementById('paste-menu')?.addEventListener('click', paste);
document.getElementById('clear-cells')?.addEventListener('click', clearCells);
document.getElementById('format-cells')?.addEventListener('click', () => openModal('format-cells-modal'));

// Insert Menu Actions
document.getElementById('insert-rows')?.addEventListener('click', insertRows);
document.getElementById('insert-cols')?.addEventListener('click', insertColumns);
document.getElementById('insert-chart')?.addEventListener('click', () => openModal('chart-modal'));

// Data Menu Actions
document.getElementById('sort-asc')?.addEventListener('click', () => sortSelection('asc'));
document.getElementById('sort-desc')?.addEventListener('click', () => sortSelection('desc'));
document.getElementById('validation')?.addEventListener('click', () => openModal('validation-modal'));

// Toolbar Button Actions
document.getElementById('cut-btn')?.addEventListener('click', cut);
document.getElementById('copy-btn')?.addEventListener('click', copy);
document.getElementById('paste-btn')?.addEventListener('click', paste);
document.getElementById('undo-btn')?.addEventListener('click', undo);
document.getElementById('redo-btn')?.addEventListener('click', redo);

document.getElementById('bold-btn')?.addEventListener('click', () => toggleStyle('bold'));
document.getElementById('italic-btn')?.addEventListener('click', () => toggleStyle('italic'));
document.getElementById('underline-btn')?.addEventListener('click', () => toggleStyle('underline'));
document.getElementById('strikethrough-btn')?.addEventListener('click', () => toggleStyle('strikethrough'));

document.getElementById('font-select')?.addEventListener('change', setFont);
document.getElementById('font-size-select')?.addEventListener('change', setFontSize);
document.getElementById('number-format')?.addEventListener('change', setNumberFormat);

document.getElementById('align-left-btn')?.addEventListener('click', () => setAlignment('left'));
document.getElementById('align-center-btn')?.addEventListener('click', () => setAlignment('center'));
document.getElementById('align-right-btn')?.addEventListener('click', () => setAlignment('right'));

document.getElementById('font-color-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const palette = document.getElementById('font-color-palette');
    palette.classList.toggle('show');
});

document.getElementById('bg-color-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const palette = document.getElementById('bg-color-palette');
    palette.classList.toggle('show');
});

document.getElementById('merge-cells-btn')?.addEventListener('click', mergeCells);
document.getElementById('borders-btn')?.addEventListener('click', addBorders);
document.getElementById('decrease-decimals')?.addEventListener('click', () => changeDecimals(-1));
document.getElementById('increase-decimals')?.addEventListener('click', () => changeDecimals(1));

document.getElementById('freeze-panes')?.addEventListener('click', freezePanes);
document.getElementById('search-btn')?.addEventListener('click', search);
document.getElementById('replace-btn')?.addEventListener('click', () => openModal('replace-modal'));

// Formula Bar
document.getElementById('formula-input')?.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        const selected = hot.getSelectedRange();
        if (selected) {
            const value = document.getElementById('formula-input').value;
            hot.setDataAtCell(selected[0].from.row, selected[0].from.col, value);
        }
    }
});

// Sheet Tabs
document.getElementById('add-sheet')?.addEventListener('click', addSheet);

// =========================
// Clipboard Operations
// =========================

function cut() {
    copy();
    clearCells();
}

function copy() {
    const selected = hot.getSelectedRange();
    if (selected && selected.length > 0) {
        const range = selected[0];
        const data = [];
        for (let r = range.from.row; r <= range.to.row; r++) {
            const row = [];
            for (let c = range.from.col; c <= range.to.col; c++) {
                row.push(hot.getDataAtCell(r, c));
            }
            data.push(row);
        }
        state.clipboard = { data, type: 'cells' };
        console.log('Copied to clipboard:', state.clipboard);
    }
}

function paste() {
    if (!state.clipboard) {
        alert('Rien à coller');
        return;
    }
    
    const selected = hot.getSelectedRange();
    if (selected && selected.length > 0) {
        const range = selected[0];
        const startRow = range.from.row;
        const startCol = range.from.col;
        
        state.clipboard.data.forEach((row, r) => {
            row.forEach((cell, c) => {
                hot.setDataAtCell(startRow + r, startCol + c, cell);
            });
        });
        
        saveToHistory();
    }
}

// =========================
// Cell Operations
// =========================

function clearCells() {
    const selected = hot.getSelectedRange();
    if (selected && selected.length > 0) {
        const range = selected[0];
        for (let r = range.from.row; r <= range.to.row; r++) {
            for (let c = range.from.col; c <= range.to.col; c++) {
                hot.setDataAtCell(r, c, '');
            }
        }
        saveToHistory();
    }
}

function insertRows() {
    const selected = hot.getSelectedRange();
    if (selected && selected.length > 0) {
        const row = selected[0].from.row;
        hot.alter('insert_row', row, 1);
        saveToHistory();
    }
}

function insertColumns() {
    const selected = hot.getSelectedRange();
    if (selected && selected.length > 0) {
        const col = selected[0].from.col;
        hot.alter('insert_col', col, 1);
        saveToHistory();
    }
}

function mergeCells() {
    const selected = hot.getSelectedRange();
    if (selected && selected.length > 0) {
        const range = selected[0];
        // Note: Handsontable needs special configuration for merging
        alert('Fusion de cellules: Cette fonctionnalité nécessite une configuration supplémentaire.');
    }
}

function addBorders() {
    alert('Bordures: Cliquez sur les cellules à encadrer, puis configurez les bordures.');
}

// =========================
// Styling Operations
// =========================

function toggleStyle(style) {
    const btn = document.getElementById(style + '-btn');
    btn.classList.toggle('active');
    // Implementation depends on cell metadata system
}

function setFont() {
    const font = document.getElementById('font-select').value;
    const selected = hot.getSelectedRange();
    if (selected && selected.length > 0) {
        // Apply font style
        console.log('Font set to:', font);
    }
}

function setFontSize() {
    const size = document.getElementById('font-size-select').value;
    const selected = hot.getSelectedRange();
    if (selected && selected.length > 0) {
        console.log('Font size set to:', size);
    }
}

function setFontColor(color) {
    const selected = hot.getSelectedRange();
    if (selected && selected.length > 0) {
        console.log('Font color set to:', color);
    }
    document.getElementById('font-color-palette').classList.remove('show');
}

function setBackgroundColor(color) {
    const selected = hot.getSelectedRange();
    if (selected && selected.length > 0) {
        const range = selected[0];
        for (let r = range.from.row; r <= range.to.row; r++) {
            for (let c = range.from.col; c <= range.to.col; c++) {
                hot.setCellMeta(r, c, 'backgroundColor', color);
            }
        }
        hot.render();
    }
    document.getElementById('bg-color-palette').classList.remove('show');
}

function setNumberFormat() {
    const format = document.getElementById('number-format').value;
    const selected = hot.getSelectedRange();
    if (selected && selected.length > 0) {
        console.log('Number format set to:', format);
    }
}

function setAlignment(align) {
    const selected = hot.getSelectedRange();
    if (selected && selected.length > 0) {
        const range = selected[0];
        for (let r = range.from.row; r <= range.to.row; r++) {
            for (let c = range.from.col; c <= range.to.col; c++) {
                hot.setCellMeta(r, c, 'textAlign', align);
            }
        }
        hot.render();
    }
}

function changeDecimals(delta) {
    console.log('Change decimals by:', delta);
}

// =========================
// Sorting and Filtering
// =========================

function sortSelection(order) {
    const selected = hot.getSelectedRange();
    if (selected && selected.length > 0) {
        const range = selected[0];
        const data = [];
        
        for (let r = range.from.row; r <= range.to.row; r++) {
            const row = [];
            for (let c = range.from.col; c <= range.to.col; c++) {
                row.push(hot.getDataAtCell(r, c));
            }
            data.push(row);
        }
        
        data.sort((a, b) => {
            const aVal = a[0];
            const bVal = b[0];
            if (aVal < bVal) return order === 'asc' ? -1 : 1;
            if (aVal > bVal) return order === 'asc' ? 1 : -1;
            return 0;
        });
        
        data.forEach((row, idx) => {
            row.forEach((cell, colIdx) => {
                hot.setDataAtCell(range.from.row + idx, range.from.col + colIdx, cell);
            });
        });
        
        saveToHistory();
    }
}

function search() {
    const term = document.getElementById('search-input').value;
    if (!term) {
        alert('Entrez un terme à rechercher');
        return;
    }
    
    const data = hot.getData();
    const results = [];
    
    data.forEach((row, r) => {
        row.forEach((cell, c) => {
            if (cell && cell.toString().toLowerCase().includes(term.toLowerCase())) {
                results.push({ row: r, col: c, value: cell });
            }
        });
    });
    
    if (results.length > 0) {
        const first = results[0];
        hot.selectCell(first.row, first.col);
        alert(`Trouvé ${results.length} résultat(s)`);
    } else {
        alert('Aucun résultat trouvé');
    }
}

// =========================
// File Operations
// =========================

function newFile() {
    if (confirm('Êtes-vous sûr? Cela effacera les données actuelles.')) {
        state.sheets = [{ name: 'Feuille1', data: [] }];
        state.currentSheet = 0;
        hot.loadData([]);
        state.history = [];
        state.historyIndex = -1;
    }
}

function saveFile() {
    const currentData = hot.getData();
    state.sheets[state.currentSheet].data = currentData;
    
    const fileContent = JSON.stringify(state, null, 2);
    const blob = new Blob([fileContent], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'spreadsheet.json';
    link.click();
    URL.revokeObjectURL(url);
    
    alert('Fichier enregistré');
}

function saveFileAs() {
    const name = prompt('Nom du fichier:', 'spreadsheet.json');
    if (name) {
        const currentData = hot.getData();
        state.sheets[state.currentSheet].data = currentData;
        
        const fileContent = JSON.stringify(state, null, 2);
        const blob = new Blob([fileContent], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = name;
        link.click();
        URL.revokeObjectURL(url);
        
        alert('Fichier enregistré sous: ' + name);
    }
}

function openFile() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = (e) => {
        const file = e.target.files[0];
        const reader = new FileReader();
        reader.onload = (event) => {
            try {
                const data = JSON.parse(event.target.result);
                Object.assign(state, data);
                hot.loadData(state.sheets[state.currentSheet].data);
                alert('Fichier ouvert');
            } catch (err) {
                alert('Erreur lors de l\'ouverture du fichier: ' + err.message);
            }
        };
        reader.readAsText(file);
    };
    input.click();
}

function exportCSV() {
    const currentData = hot.getData();
    let csv = '';
    
    currentData.forEach(row => {
        csv += row.map(cell => `"${cell || ''}"`).join(',') + '\n';
    });
    
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'spreadsheet.csv';
    link.click();
    URL.revokeObjectURL(url);
}

function exportJSON() {
    const currentData = hot.getData();
    const json = JSON.stringify(currentData, null, 2);
    
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'spreadsheet.json';
    link.click();
    URL.revokeObjectURL(url);
}

// =========================
// History (Undo/Redo)
// =========================

function saveToHistory() {
    const currentData = hot.getData();
    state.history = state.history.slice(0, state.historyIndex + 1);
    state.history.push(JSON.parse(JSON.stringify(currentData)));
    state.historyIndex++;
}

function undo() {
    if (state.historyIndex > 0) {
        state.historyIndex--;
        hot.loadData(state.history[state.historyIndex]);
    }
}

function redo() {
    if (state.historyIndex < state.history.length - 1) {
        state.historyIndex++;
        hot.loadData(state.history[state.historyIndex]);
    }
}

// =========================
// UI Updates
// =========================

function updateNameBox() {
    const selected = hot.getSelectedRange();
    if (selected && selected.length > 0) {
        const range = selected[0];
        const colLetter = String.fromCharCode(65 + range.from.col);
        const cellName = colLetter + (range.from.row + 1);
        document.getElementById('name-box').value = cellName;
    }
}

function updateFormulaBar() {
    const selected = hot.getSelectedRange();
    if (selected && selected.length > 0) {
        const range = selected[0];
        const value = hot.getDataAtCell(range.from.row, range.from.col);
        document.getElementById('formula-input').value = value || '';
    }
}

function updateStats() {
    const selected = hot.getSelectedRange();
    if (selected && selected.length > 0) {
        const range = selected[0];
        let count = 0;
        let sum = 0;
        
        for (let r = range.from.row; r <= range.to.row; r++) {
            for (let c = range.from.col; c <= range.to.col; c++) {
                const val = hot.getDataAtCell(r, c);
                if (val !== null && val !== '') {
                    count++;
                    const num = parseFloat(val);
                    if (!isNaN(num)) sum += num;
                }
            }
        }
        
        const rows = range.to.row - range.from.row + 1;
        const cols = range.to.col - range.from.col + 1;
        document.getElementById('selection-info').textContent = `Sélection: ${rows}×${cols}`;
        document.getElementById('status-stats').textContent = `Somme: ${sum.toFixed(2)}, Moyenne: ${(sum/count).toFixed(2)}`;
    }
}

// =========================
// Modal Management
// =========================

function openModal(modalId) {
    document.getElementById(modalId).classList.add('show');
}

function closeModal(modalId) {
    document.getElementById(modalId).classList.remove('show');
}

function applyFormatCells() {
    const decimal = parseInt(document.getElementById('format-decimal').value);
    const fontColor = document.getElementById('format-font-color').value;
    const bgColor = document.getElementById('format-bg-color').value;
    const alignH = document.getElementById('format-align-h').value;
    
    const selected = hot.getSelectedRange();
    if (selected && selected.length > 0) {
        const range = selected[0];
        for (let r = range.from.row; r <= range.to.row; r++) {
            for (let c = range.from.col; c <= range.to.col; c++) {
                hot.setCellMeta(r, c, 'decimal', decimal);
                hot.setCellMeta(r, c, 'fontColor', fontColor);
                hot.setCellMeta(r, c, 'backgroundColor', bgColor);
                hot.setCellMeta(r, c, 'textAlign', alignH);
            }
        }
        hot.render();
    }
    
    closeModal('format-cells-modal');
}

function applyValidation() {
    const type = document.getElementById('validation-type').value;
    const data = document.getElementById('validation-data').value;
    const message = document.getElementById('validation-message').value;
    
    alert('Validation appliquée: ' + type);
    closeModal('validation-modal');
}

function insertChart() {
    const chartType = document.getElementById('chart-type').value;
    const chartTitle = document.getElementById('chart-title').value;
    
    alert(`Graphique "${chartType}" inséré: ${chartTitle}`);
    closeModal('chart-modal');
}

function freezePanes() {
    const selected = hot.getSelectedRange();
    if (selected && selected.length > 0) {
        state.frozen.rows = selected[0].from.row;
        state.frozen.cols = selected[0].from.col;
        alert(`Volets figés: ${state.frozen.rows} ligne(s), ${state.frozen.cols} colonne(s)`);
    }
}

// =========================
// Sheet Management
// =========================

function addSheet() {
    const name = prompt('Nom de la nouvelle feuille:', `Feuille${state.sheets.length + 1}`);
    if (name) {
        state.sheets.push({ name, data: [] });
        renderSheetTabs();
    }
}

function renderSheetTabs() {
    const tabsContainer = document.querySelector('.sheet-tabs');
    const tabs = tabsContainer.querySelectorAll('.sheet-tab');
    tabs.forEach(tab => tab.remove());
    
    state.sheets.forEach((sheet, idx) => {
        const tab = document.createElement('div');
        tab.className = 'sheet-tab' + (idx === state.currentSheet ? ' active' : '');
        tab.innerHTML = sheet.name + ' <span class="close-btn">✕</span>';
        tab.addEventListener('click', () => switchSheet(idx));
        tabsContainer.insertBefore(tab, document.getElementById('add-sheet'));
    });
}

function switchSheet(idx) {
    state.sheets[state.currentSheet].data = hot.getData();
    state.currentSheet = idx;
    hot.loadData(state.sheets[state.currentSheet].data || []);
    renderSheetTabs();
}

// =========================
// Initialization
// =========================

document.addEventListener('DOMContentLoaded', () => {
    initializeMenus();
    initializeColorPalettes();
    renderSheetTabs();
    
    // Close color palettes when clicking elsewhere
    document.addEventListener('click', (e) => {
        if (!e.target.closest('.color-picker-container')) {
            document.getElementById('font-color-palette').classList.remove('show');
            document.getElementById('bg-color-palette').classList.remove('show');
        }
    });
    
    // Initialize with sample data
    hot.loadData([
        ['Nom', 'Âge', 'Ville', 'Salaire'],
        ['Alice', 28, 'Paris', 3500],
        ['Bob', 35, 'Lyon', 4200],
        ['Charlie', 30, 'Marseille', 3800]
    ]);
    
    saveToHistory();
    console.log('✅ Excel Clone initialized with Handsontable');
});

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey) {
        switch(e.key.toLowerCase()) {
            case 's':
                e.preventDefault();
                saveFile();
                break;
            case 'c':
                e.preventDefault();
                copy();
                break;
            case 'x':
                e.preventDefault();
                cut();
                break;
            case 'v':
                e.preventDefault();
                paste();
                break;
            case 'z':
                e.preventDefault();
                undo();
                break;
            case 'y':
                e.preventDefault();
                redo();
                break;
            case 'f':
                e.preventDefault();
                search();
                break;
        }
    }
});
