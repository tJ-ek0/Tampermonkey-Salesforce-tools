  // ===== Doku Tab =====
  const DOKU_TYPES = ['root','serial','auftrag','order','free'];
  const DOKU_TYPE_LABELS = { root:'Produkt-Root', order:'Ordercode', serial:'Seriennummer', auftrag:'Auftrag', free:'Suche' };
  const dokuTab = $('.sfhl-tab-content[data-tab="doku"]');
  const dokuForm = dokuTab.querySelector('.sfhl-doku-form');
  const dokuLinkList = dokuTab.querySelector('.sfhl-doku-link-list');
  const dokuEnabledCb = dokuTab.querySelector('.sfhl-doku-enabled');
  const dokuFKey = dokuTab.querySelector('.sfhl-doku-f-key');
  const dokuFType = dokuTab.querySelector('.sfhl-doku-f-type');
  const dokuFLabel = dokuTab.querySelector('.sfhl-doku-f-label');
  const dokuFUrl = dokuTab.querySelector('.sfhl-doku-f-url');
  const dokuFCat = dokuTab.querySelector('.sfhl-doku-f-cat');
  let _dokuEditId = null;

  function _makeDokuEntry(lnk) {
    const el = document.createElement('div');
    el.className = 'sfhl-doku-entry' + (lnk.enabled ? '' : ' disabled'); el.dataset.dokuId = lnk.id;
    const eyeSvg = lnk.enabled ? '<svg viewBox="0 0 24 24" width="11" height="11" fill="currentColor" stroke="none"><ellipse cx="12" cy="12" rx="3.5" ry="3.5"/><path d="M1 12C3 7 7 4 12 4s9 3 11 8c-2 5-6 8-11 8S3 17 1 12z" fill="none" stroke="currentColor" stroke-width="2"/></svg>' : '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2"><line x1="2" y1="2" x2="22" y2="22"/><path d="M6.7 6.7A10 10 0 0 0 1 12c2 5 6 8 11 8 2.3 0 4.4-.7 6.1-1.9M9.9 4.2A10 10 0 0 1 12 4c5 0 9 3 11 8a10 10 0 0 1-2.1 3.3"/></svg>';
    el.innerHTML = `<div class="sfhl-doku-entry-top"><span class="sfhl-doku-entry-key">${escH(lnk.key)}</span><span class="sfhl-doku-entry-type">${escH(DOKU_TYPE_LABELS[lnk.type]||lnk.type)}</span><span class="sfhl-doku-entry-label">${escH(lnk.label)}</span><div class="sfhl-doku-entry-acts"><span class="sfhl-ra ${lnk.enabled?'toggle-on':'toggle-off'} sfhl-doku-toggle" title="${lnk.enabled?'Deaktivieren':'Aktivieren'}">${eyeSvg}</span><span class="sfhl-doku-entry-edit" title="Bearbeiten"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg></span><span class="sfhl-doku-entry-del" title="Löschen"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/></svg></span></div></div><div class="sfhl-doku-entry-url">${escH(lnk.url)}</div>`;
    el.querySelector('.sfhl-doku-toggle').onclick = () => { const arr = loadDokuLinks(); const x = arr.find(x => x.id === lnk.id); if(x){ x.enabled = !x.enabled; saveDokuLinks(arr); renderDokuLinks(); } };
    el.querySelector('.sfhl-doku-entry-edit').onclick = () => openDokuForm(lnk);
    el.querySelector('.sfhl-doku-entry-del').onclick = () => { 
      const arr = loadDokuLinks(), i = arr.findIndex(x => x.id === lnk.id); if (i < 0) return;
      const [gone] = arr.splice(i, 1); saveDokuLinks(arr); renderDokuLinks();
      toast('Doku-Link gelöscht', 'info', 6000, { label: 'Rückgängig', fn: () => { const a = loadDokuLinks(); a.splice(Math.min(i, a.length), 0, gone); saveDokuLinks(a); renderDokuLinks(); } });
    };
    return el;
  }
  function _updateDokuCatDatalist() {
    const dl = document.getElementById('sfhl-doku-cat-list'); if (!dl) return;
    const cats = [...new Set(loadDokuLinks().map(e => e.category).filter(Boolean))].sort((a,b) => a.localeCompare(b,'de'));
    dl.innerHTML = cats.map(c => `<option value="${escH(c)}">`).join('');
  }

  function renderDokuLinks() {
    const _dokuST = (typeof dokuSearchTerm !== 'undefined') ? dokuSearchTerm : '';
    const links = loadDokuLinks().filter(l => !_dokuST || l.key.toLowerCase().includes(_dokuST) || l.label.toLowerCase().includes(_dokuST) || l.url.toLowerCase().includes(_dokuST));
    const badge = $('.sfhl-doku-count-badge');
    if (badge) badge.textContent = String(loadDokuLinks().length);
    dokuLinkList.innerHTML = '';
    _updateDokuCatDatalist();
    if (!links.length) {
      const dokuCatOrder = loadDokuCatOrder();
      if (dokuCatOrder.length === 0) {
        dokuLinkList.innerHTML = '<div class="sfhl-doku-empty">Keine Einträge. Mit „Neuer Eintrag“ einen Link anlegen oder in den Einstellungen eine Datei importieren.</div>';
        return;
      }
    }
    const frag = document.createDocumentFragment();
    // Gruppieren nach Ordner
    const dokuCatOrder = loadDokuCatOrder();
    const catMap = new Map();
    for (const lnk of links) {
      const cat = lnk.category || '';
      if (!catMap.has(cat)) catMap.set(cat, []);
      catMap.get(cat).push(lnk);
    }
    // Leere Ordner aus catOrder anzeigen
    for (const name of dokuCatOrder) { if (name && !catMap.has(name)) catMap.set(name, []); }
    const hasCats = catMap.size > 1 || (catMap.size === 1 && !catMap.has(''));
    if (!hasCats) {
      // Keine Ordner — flache Liste
      for (const lnk of links) frag.appendChild(_makeDokuEntry(lnk));
    } else {
      const orderedCats = [...catMap.keys()].sort((a, b) => {
        if (!a) return 1; if (!b) return -1;
        const ia = dokuCatOrder.indexOf(a), ib = dokuCatOrder.indexOf(b);
        return ((ia === -1 ? 1e9 : ia) - (ib === -1 ? 1e9 : ib)) || a.localeCompare(b, 'de');
      });
      for (const cat of orderedCats) {
        const catLinks = catMap.get(cat);
        const isEmpty = catLinks.length === 0;
        const ch = document.createElement('div');
        ch.className = 'sfhl-cat-hdr'; ch.dataset.dokuCat = cat || '';
        const mvBtns = cat ? `<span class="sfhl-mv sfhl-doku-cat-up" role="button" title="Ordner nach oben">▲</span><span class="sfhl-mv sfhl-doku-cat-down" role="button" title="Ordner nach unten">▼</span>` : '';
        const delBtn = (cat && isEmpty) ? '<span class="sfhl-cat-del sfhl-doku-cat-del" role="button" title="Leeren Ordner löschen">✕</span>' : '';
        ch.innerHTML = `<svg viewBox="0 0 24 24"><polyline points="6 9 12 15 18 9"/></svg><span>${escH(cat || '(Kein Ordner)')}</span>${mvBtns}${delBtn}<span class="sfhl-cat-count">${catLinks.length}</span>`;
        frag.appendChild(ch);
        const cb = document.createElement('div'); cb.className = 'sfhl-cat-body';
        for (const lnk of catLinks) cb.appendChild(_makeDokuEntry(lnk));
        frag.appendChild(cb);
      }
    }
    dokuLinkList.appendChild(frag);
    a11y(dokuLinkList);
  }

  function openDokuForm(lnk) {
    _dokuEditId = lnk ? lnk.id : null;
    dokuFKey.value = lnk ? lnk.key : '';
    dokuFType.value = lnk ? lnk.type : 'root';
    dokuFLabel.value = lnk ? lnk.label : '';
    dokuFUrl.value = lnk ? lnk.url : '';
    dokuFCat.value = lnk ? (lnk.category || '') : '';
    dokuForm.style.display = 'flex';
    dokuTab.querySelector('.sfhl-add-bar').style.display = 'none';
    dokuFKey.focus();
  }

  function closeDokuForm() {
    _dokuEditId = null;
    dokuForm.style.display = 'none';
    dokuTab.querySelector('.sfhl-add-bar').style.display = 'flex';
    dokuFKey.value = ''; dokuFType.value = 'root'; dokuFLabel.value = ''; dokuFUrl.value = ''; dokuFCat.value = '';
  }

  dokuEnabledCb.checked = loadDokuOn();
  dokuEnabledCb.onchange = () => {
    saveDokuOn(dokuEnabledCb.checked);
    dokuTab.querySelector('.sfhl-doku-tab-bar').classList.toggle('off', !dokuEnabledCb.checked);
    toast(dokuEnabledCb.checked ? 'Doku-Lookup an' : 'Doku-Lookup aus. Deine Einträge bleiben gespeichert.', 'info');
  };
  dokuTab.querySelector('.sfhl-doku-tab-bar').classList.toggle('off', !loadDokuOn());
  // Doku-Suche
  const dokuSearch = dokuTab.querySelector('.sfhl-doku-search-input');
  let dokuSearchTerm = '';
  dokuSearch.addEventListener('input', () => { dokuSearchTerm = dokuSearch.value.toLowerCase().trim(); renderDokuLinks(); dokuSearch.nextElementSibling?.classList.toggle('vis', dokuSearch.value.length > 0); });
  dokuSearch.nextElementSibling?.addEventListener('click', () => { dokuSearch.value = ''; dokuSearch.dispatchEvent(new Event('input')); dokuSearch.focus(); });
  dokuTab.querySelector('.sfhl-doku-new-btn').onclick = () => openDokuForm(null);
  dokuTab.querySelector('.sfhl-doku-f-cancel').onclick = closeDokuForm;
  dokuTab.querySelector('.sfhl-doku-f-save').onclick = () => {
    const key = dokuFKey.value.trim().slice(0, 24);
    const label = dokuFLabel.value.trim().slice(0, 100);
    const type = DOKU_TYPES.includes(dokuFType.value) ? dokuFType.value : 'root';
    const url = dokuFUrl.value.trim().slice(0, 500);
    const category = dokuFCat.value.trim().slice(0, 60);
    if (!key) { toast('Code-Präfix fehlt', 'error'); return; }
    if (!label) { toast('Bezeichnung fehlt', 'error'); return; }
    if (!isSafeDokuUrl(url)) { toast('URL ungültig (muss https:// und %s enthalten)', 'error'); return; }
    const arr = loadDokuLinks();
    const wasEdit = !!_dokuEditId;
    if (_dokuEditId) {
      const idx = arr.findIndex(x => x.id === _dokuEditId);
      if (idx >= 0) arr[idx] = { ...arr[idx], key, label, type, url, category }; // Ein/Aus-Zustand bleibt
      else arr.push({ id: uid(), key, label, type, url, category, enabled: true });
    } else {
      arr.push({ id: uid(), key, label, type, url, category, enabled: true });
    }
    // Neuer Ordner? In die Reihenfolge-Liste aufnehmen
    if (category) { const o = loadDokuCatOrder(); if (!o.includes(category)) { o.push(category); saveDokuCatOrder(o); } }
    saveDokuLinks(arr); closeDokuForm(); renderDokuLinks();
    toast(wasEdit ? 'Eintrag aktualisiert' : 'Eintrag hinzugefügt', 'success');
  };
  // v4.6.6: Doku-Ordner erstellen (wie bei Markierung)
  dokuTab.querySelector('.sfhl-doku-folder-add-btn').onclick = async () => {
    const name = (await askText('Neuer Ordner', 'Name')).slice(0, 60);
    if (!name) return;
    const o = loadDokuCatOrder();
    if (o.includes(name)) { toast('Ordner existiert bereits', 'error'); return; }
    o.push(name); saveDokuCatOrder(o); renderDokuLinks();
    toast('Ordner erstellt — beim Eintrag im Feld "Ordner" auswählen', 'success', 4000);
  };
  // v4.6.6: Doku-Ordner sortieren / leeren Ordner löschen
  dokuLinkList.addEventListener('click', e => {
    const hdr = e.target.closest('.sfhl-cat-hdr'); if (!hdr) return;
    const cat = hdr.dataset.dokuCat || '';
    const del = e.target.closest('.sfhl-doku-cat-del');
    if (del && cat) {
      saveDokuCatOrder(loadDokuCatOrder().filter(c => c !== cat));
      renderDokuLinks(); toast('Ordner gelöscht', 'info');
      return;
    }
    const mv = e.target.closest('.sfhl-doku-cat-up,.sfhl-doku-cat-down');
    if (mv && cat) {
      const vis = [...dokuLinkList.querySelectorAll('.sfhl-cat-hdr')].map(h => h.dataset.dokuCat).filter(Boolean);
      const i = vis.indexOf(cat);
      const j = mv.classList.contains('sfhl-doku-cat-up') ? i - 1 : i + 1;
      if (i >= 0 && j >= 0 && j < vis.length) { [vis[i], vis[j]] = [vis[j], vis[i]]; saveDokuCatOrder(vis); renderDokuLinks(); }
    }
  });
  renderDokuLinks();

  $('.sfhl-act-reset').onclick = async () => {
    if (await askConfirm('Alles zurücksetzen', 'Regeln, Snippets, Doku-Links, Ordner, Name, Adresse und alle Einstellungen werden auf den Auslieferungszustand gesetzt. Vorher wird automatisch eine Sicherung angelegt.', 'Zurücksetzen', true)) {
      undoable('reset-all', 'Alles zurückgesetzt', () => { for (const k of toolKeys()) localStorage.removeItem(k); saveFlag('setup_done', true); });
    }
  };
  $('.sfhl-act-reset-rules').onclick = async () => {
    if (await askConfirm('Markierungen zurücksetzen', 'Alle Regeln und Regel-Ordner werden durch die Standardregeln ersetzt.', 'Zurücksetzen', true)) undoable('reset-rules', 'Markierungen zurückgesetzt', () => { localStorage.removeItem(LS_CFG); localStorage.removeItem(LS_CFG_OLD); localStorage.removeItem(LS_FOLDERS); });
  };
  $('.sfhl-act-reset-snips').onclick = async () => {
    if (await askConfirm('Snippets zurücksetzen', 'Alle Snippets werden durch die Standard-Snippets ersetzt.', 'Zurücksetzen', true)) undoable('reset-snips', 'Snippets zurückgesetzt', () => { localStorage.removeItem(LS_SNIP); localStorage.removeItem('sfhl_cat_order_v1'); });
  };

  // Palette logic
  function showPalette(sw) {
    if (activeSwatch === sw && paletteEl.classList.contains('vis')) { closePalette(); return; }
    activeSwatch = sw;
    const rect = sw.getBoundingClientRect();
    let top = rect.bottom + 6, left = rect.right - 200;
    if (left < 8) left = 8;
    if (top + 220 > window.innerHeight) top = rect.top - 220;
    paletteEl.style.top = top + 'px'; paletteEl.style.left = left + 'px';
    const cur = (sw.dataset.color || '').toLowerCase();
    paletteEl.querySelectorAll('.sfhl-preset').forEach(p => p.classList.toggle('active', p.dataset.color.toLowerCase() === cur));
    paletteEl.classList.add('vis');
    (paletteEl.querySelector('.active') || paletteEl.querySelector('.sfhl-preset')).focus({ preventScroll: true });
  }
  paletteEl.addEventListener('click', e => {
    const preset = e.target.closest('.sfhl-preset');
    if (preset && activeSwatch) { e.stopPropagation(); applyColor(activeSwatch, preset.dataset.color); closePalette(); return; }
    const custom = e.target.closest('.sfhl-palette-custom');
    if (custom && activeSwatch) { e.stopPropagation(); const inp = activeSwatch.querySelector('input[type="color"]'); if (inp) { closePalette(); inp.click(); } }
  });
  panel.addEventListener('click', e => {
    const sw = !e.target.matches('input') && e.target.closest('.sfhl-sw');
    if (sw) { e.stopPropagation(); showPalette(sw); return; }
    if (!e.target.closest('.sfhl-palette')) closePalette();
    const hdr = e.target.closest('.sfhl-help-hdr');
    if (hdr) { const sec = hdr.closest('.sfhl-help-sec'); if (sec) sec.classList.toggle('sfhl-open'); }
  });
  // FIX #18: Kurzschluss wenn Palette nicht sichtbar — vermeidet closest()-Traversal bei jedem Klick
  document.addEventListener('click', e => { if (!paletteEl.classList.contains('vis')) return; if (!e.target.closest('.sfhl-palette') && !e.target.closest('.sfhl-sw')) closePalette(); });
  panel.addEventListener('change', e => { if (e.target.matches('input[type="color"]')) { const sw = e.target.closest('.sfhl-sw'); if (sw) applyColor(sw, e.target.value); } });
  panel.addEventListener('input', e => { if (e.target.matches('input[type="color"]')) { const sw = e.target.closest('.sfhl-sw'); if (sw) { const f = sw.querySelector('.sfhl-sw-fill'); if (f) f.style.background = e.target.value; } } });
  function applyColor(sw, color) {
    const fill = sw.querySelector('.sfhl-sw-fill'), inp = sw.querySelector('input[type="color"]');
    if (fill) fill.style.background = color; if (inp) inp.value = color; sw.dataset.color = color;
    const row = sw.closest('.sfhl-row');
    if (row) { const item = RULES.find(x => x.id === row.dataset.ruleId); if (item) { item.color = color; row.style.borderLeftColor = color; saveRules(); highlightRows(); } }
  }

