(function(){
  const sheet = document.getElementById('sheet');
  const fontSelect = document.getElementById('fontSelect');
  const sizeSelect = document.getElementById('sizeSelect');
  const boldBtn = document.getElementById('bold');
  const italicBtn = document.getElementById('italic');
  const underlineBtn = document.getElementById('underline');
  const colorSwatches = document.querySelectorAll('.color-swatch');
  const searchInput = document.getElementById('searchInput');
  const saveViewBtn = document.getElementById('saveView');
  const savedViewsBtn = document.getElementById('savedViewsBtn');
  const savedList = document.getElementById('savedList');
  const viewSelect = document.getElementById('viewSelect');

  function applyToSelection(command, value){
    document.execCommand(command, false, value);
    sheet.focus();
  }

  fontSelect.addEventListener('change', ()=>{
    applyToSelection('fontName', fontSelect.value);
  });
  sizeSelect.addEventListener('change', ()=>{
    applyToSelection('fontSize', sizeSelect.value);
  });
  boldBtn.addEventListener('click', ()=>applyToSelection('bold'));
  italicBtn.addEventListener('click', ()=>applyToSelection('italic'));
  underlineBtn.addEventListener('click', ()=>applyToSelection('underline'));

  colorSwatches.forEach(s => s.addEventListener('click', ()=>{
    applyToSelection('foreColor', s.dataset.color);
  }));

  // simple clipboard placeholders
  document.getElementById('cut').addEventListener('click', ()=>applyToSelection('cut'));
  document.getElementById('copy').addEventListener('click', ()=>applyToSelection('copy'));
  document.getElementById('paste').addEventListener('click', ()=>applyToSelection('paste'));

  // search: highlight matches (simple)
  let lastHighlights = [];
  function clearHighlights(){
    lastHighlights.forEach(node => {
      const parent = node.parentNode;
      parent.replaceChild(document.createTextNode(node.textContent), node);
      parent.normalize();
    });
    lastHighlights = [];
  }
  function highlight(text){
    clearHighlights();
    if(!text) return;
    const content = sheet.innerHTML;
    const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp('('+escaped+')','gi');
    sheet.innerHTML = content.replace(re, '<mark>$1</mark>');
    lastHighlights = Array.from(sheet.querySelectorAll('mark'));
  }
  searchInput.addEventListener('input', ()=>highlight(searchInput.value));

  // saved views in localStorage
  function loadSaved(){
    const raw = localStorage.getItem('toolbar_saved_views');
    return raw ? JSON.parse(raw) : [];
  }
  function persistSaved(list){
    localStorage.setItem('toolbar_saved_views', JSON.stringify(list));
  }
  function renderSavedList(){
    const list = loadSaved();
    savedList.innerHTML = '';
    if(list.length===0){ savedList.innerHTML = '<div style="padding:6px">Aucune vue enregistrée</div>'; return; }
    list.forEach((v,i)=>{
      const btn = document.createElement('div');
      btn.style.padding='6px';
      btn.style.borderBottom='1px solid #eee';
      btn.innerHTML = `<strong>${v.name}</strong> <div style="font-size:12px;color:#666">${v.date}</div>`;
      btn.addEventListener('click', ()=>{
        sheet.innerHTML = v.content;
        viewSelect.value = v.view;
        savedList.style.display='none';
        savedList.setAttribute('aria-hidden','true');
      });
      const del = document.createElement('button');
      del.textContent='Supprimer';
      del.style.float='right';
      del.addEventListener('click',(ev)=>{
        ev.stopPropagation();
        const arr = loadSaved(); arr.splice(i,1); persistSaved(arr); renderSavedList();
      });
      btn.appendChild(del);
      savedList.appendChild(btn);
    });
  }
  saveViewBtn.addEventListener('click', ()=>{
    const name = prompt('Nom de la vue à enregistrer :', 'Ma vue');
    if(!name) return;
    const list = loadSaved();
    list.push({name, date: new Date().toLocaleString(), content: sheet.innerHTML, view: viewSelect.value});
    persistSaved(list);
    renderSavedList();
    alert('Vue enregistrée');
  });
  savedViewsBtn.addEventListener('click', ()=>{
    renderSavedList();
    savedList.style.display = savedList.style.display === 'block' ? 'none' : 'block';
    savedList.setAttribute('aria-hidden', savedList.style.display==='none');
  });

  // init
  renderSavedList();
})();
