  // ===== Snippets Tab =====
  let snipSearchTerm = '', editingSnipId = null;
  snipSearch.addEventListener('input', () => { snipSearchTerm = snipSearch.value.toLowerCase().trim(); renderSnippets(); snipSearch.nextElementSibling?.classList.toggle('vis', snipSearch.value.length > 0); });
  snipSearch.nextElementSibling?.addEventListener('click', () => { snipSearch.value = ''; snipSearch.dispatchEvent(new Event('input')); snipSearch.focus(); });


  function renderSnippets() {
    // DocumentFragment für bessere Performance (#24)
    const frag = document.createDocumentFragment();
    const prefix = loadPrefix();
    if (SNIPPETS.length === 0) {
      snipListEl.innerHTML = `<div class="sfhl-empty"><svg viewBox="0 0 24 24"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg><p class="sfhl-empty-title">Noch keine Snippets</p><p class="sfhl-empty-sub">Erstelle einen Textbaustein und füge ihn überall per Prefix ein.</p></div>`;
      updateBadges(); updateCatDatalist(); updateWrapDropdowns(); return;
    }
    // Suche auch nach Kategorie (#12)
    // FIX #20: body-Suche auf ersten 500 Zeichen begrenzt — verhindert massives String-Normalisieren bei jedem Tastendruck
    let filtered = snipSearchTerm
      ? SNIPPETS.filter(s => norm(s.trigger).includes(snipSearchTerm) || norm(s.label).includes(snipSearchTerm) || norm(s.category).includes(snipSearchTerm) || norm(s.body.slice(0,500)).includes(snipSearchTerm))
      : SNIPPETS;

    // Ordner gruppieren
    const catMap = new Map();
    for (const snip of filtered) {
      const cat = snip.category || '(Kein Ordner)';
      if (!catMap.has(cat)) catMap.set(cat, []);
      catMap.get(cat).push(snip);
    }
    // Favoriten-Ordner immer zuerst
    const favSnips = filtered.filter(s => s.favorite);
    if (favSnips.length > 0) {
      const existing = catMap.get('★ Favoriten') || [];
      catMap.set('★ Favoriten', [...new Set([...favSnips, ...existing])]);
    }
    // Leere Ordner aus catOrder einblenden (explizit erstellt, noch ohne Snippets)
    const catOrder = loadCatOrder();
    if (!snipSearchTerm) {
      for (const name of catOrder) {
        if (name && name !== '★ Favoriten' && name !== '(Kein Ordner)' && !catMap.has(name)) catMap.set(name, []);
      }
    }
    const cats = [...catMap.keys()].sort((a, b) => {
      if (a === '★ Favoriten') return -1;
      if (b === '★ Favoriten') return 1;
      if (a === '(Kein Ordner)') return 1;
      if (b === '(Kein Ordner)') return -1;
      const ia = catOrder.indexOf(a), ib = catOrder.indexOf(b);
      return ((ia === -1 ? 1e9 : ia) - (ib === -1 ? 1e9 : ib)) || a.localeCompare(b, 'de');
    });

    for (const cat of cats) {
      const snips = catMap.get(cat);
      const isEmpty = snips.length === 0;
      const isCollapsed = collapsedSnipCats.has(cat);
      const ch = document.createElement('div');
      ch.className = 'sfhl-cat-hdr' + (isCollapsed ? ' collapsed' : '');
      ch.dataset.cat = cat;
      const canMove = cat !== '★ Favoriten' && cat !== '(Kein Ordner)';
      const mvBtns = canMove ? '<span class="sfhl-mv sfhl-cat-up" role="button" title="Ordner nach oben">▲</span><span class="sfhl-mv sfhl-cat-down" role="button" title="Ordner nach unten">▼</span>' : '';
      const delBtn = (canMove && isEmpty) ? '<span class="sfhl-cat-del" role="button" title="Leeren Ordner löschen">✕</span>' : '';
      ch.innerHTML = `<svg viewBox="0 0 24 24"><polyline points="6 9 12 15 18 9"/></svg><span class="sfhl-cat-name" title="Doppelklick zum Umbenennen">${escH(cat)}</span>${mvBtns}${delBtn}<span class="sfhl-cat-count">${snips.length}</span>`;
      frag.appendChild(ch);
      const cb = document.createElement('div');
      cb.className = 'sfhl-cat-body' + (isCollapsed ? ' collapsed' : '');
      for (const snip of snips) cb.appendChild(makeSnipRow(snip, prefix));
      frag.appendChild(cb);
    }
    snipListEl.innerHTML = '';
    snipListEl.appendChild(frag);
    a11y(snipListEl);
    updateBadges();
    updateCatDatalist();
    updateSnipInsertDropdown();
    updateWrapDropdowns(); // FIX v4.6.4: Auto-Wrap-Auswahl sofort aktualisieren
  }

  // Snippet-Zeile bauen — ausgelagert für DocumentFragment + D&D
  function makeSnipRow(snip, prefix) {
    const row = document.createElement('div');
    row.className = 'sfhl-snip-row';
    row.dataset.snipId = snip.id;
    row.draggable = true; // D&D (#9)
    // HTML-bereinigte Vorschau (#13): Tags entfernen, echten Text zeigen
    const plainPrev = htmlToPlain(snip.body).replace(/\n/g,' ').slice(0,80);

    row.innerHTML = `<div class="sfhl-snip-row-top"><span class="sfhl-snip-grip" title="Ziehen zum Sortieren"><svg viewBox="0 0 24 24"><line x1="8" y1="6" x2="16" y2="6"/><line x1="8" y1="12" x2="16" y2="12"/><line x1="8" y1="18" x2="16" y2="18"/></svg></span><span class="sfhl-snip-trigger">${escH(prefix+snip.trigger)}</span><span class="sfhl-snip-label">${escH(snip.label)}</span><span class="sfhl-snip-copy" data-copy-id="${snip.id}" title="Kopieren"><svg viewBox="0 0 24 24"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></span><span class="sfhl-fav${snip.favorite?' on':''}" data-fav-id="${snip.id}" title="Favorit">★</span></div><div class="sfhl-snip-preview">${escH(plainPrev)}${plainPrev.length>=80?'\u2026':''}</div>`;
    return row;
  }

  // Ordner-Datalist befüllen (für Editor-Dropdown) — auch leere, explizit erstellte Ordner
  function updateCatDatalist() {
    const dl = document.getElementById('sfhl-cat-list'); if (!dl) return;
    const cats = [...new Set([...SNIPPETS.map(s => s.category), ...loadCatOrder()].filter(Boolean))].sort((a,b) => a.localeCompare(b,'de'));
    dl.innerHTML = cats.map(cat => `<option value="${escH(cat)}">`).join('');
  }

  // Snippet-Einfügen-Dropdown im RTE-Toolbar befüllen
  function updateSnipInsertDropdown() {
    const sel = snipEditor.querySelector('.sfhl-rtb-snip-insert'); if (!sel) return;
    const prefix = loadPrefix();
    sel.innerHTML = '<option value="">+ Vorlage</option>' +
      SNIPPETS.map(s => `<option value="${escH(s.id)}">${escH(prefix+s.trigger)} — ${escH(s.label)}</option>`).join('');
  }

  function copyText(text, msg) {
    return navigator.clipboard.writeText(text).then(() => toast(msg, 'success', 2500), e => { logErr('Zwischenablage', e); toast('Kopieren hat nicht geklappt. Bitte einmal in die Seite klicken und erneut versuchen.', 'warn'); });
  }
  async function copySnippet(snip) {
    const { html, lang } = buildBody(snip, loadDefaultLang(), false), inputs = new Map(), asked = collectInputs(html);
    if (asked.length) {
      const res = await dlg({ title: snip.label, fields: asked.map(a => a.options ? { key: a.key, label: a.label, type: 'select', options: a.options, value: a.options[0] } : { key: a.key, label: a.label }), buttons: [{ label: 'Kopieren', value: 'ok', primary: true }] });
      if (!res) return;
      for (const a of asked) inputs.set(a.key, res.values[a.key]);
    }
    if (NEEDS_CONTACT.test(html) && !_contactApiDisabled && !currentContact()) await Promise.race([prefetchContactApi(), new Promise(r => setTimeout(r, 2500))]);
    copyText(htmlToPlain(resolvePlaceholders(resolveLinks(html), { lang, inputs })).replaceAll('{|}', ''), 'In Zwischenablage kopiert');
  }

  // Click snippet row or folder header -> open editor
  snipListEl.addEventListener('click', e => {
    if (e.target.closest('.sfhl-snip-grip')) return; // Grip = nur D&D, kein Editor öffnen
    // v4.6.6: leeren Ordner löschen
    const delC = e.target.closest('.sfhl-cat-del');
    if (delC) {
      const cat = delC.closest('.sfhl-cat-hdr')?.dataset.cat;
      if (cat) { saveCatOrder(loadCatOrder().filter(c => c !== cat)); renderSnippets(); toast('Ordner gelöscht', 'info'); }
      return;
    }
    // v4.6.5: Ordner per Pfeil sortieren — Reihenfolge wird persistiert.
    // v4.6.6: volle Order-Liste mergen statt überschreiben (Suche darf keine Ordner verwerfen)
    const mvC = e.target.closest('.sfhl-cat-up,.sfhl-cat-down');
    if (mvC) {
      const cat = mvC.closest('.sfhl-cat-hdr')?.dataset.cat;
      const vis = [...snipListEl.querySelectorAll('.sfhl-cat-hdr')].map(h => h.dataset.cat).filter(c => c !== '★ Favoriten' && c !== '(Kein Ordner)');
      const full = vis.slice();
      for (const c of loadCatOrder()) if (!full.includes(c)) full.push(c);
      const i = full.indexOf(cat);
      const j = mvC.classList.contains('sfhl-cat-up') ? i - 1 : i + 1;
      if (i >= 0 && j >= 0 && j < full.length) {
        [full[i], full[j]] = [full[j], full[i]];
        saveCatOrder(full); renderSnippets();
      }
      return;
    }
    const ch = e.target.closest('.sfhl-cat-hdr');
    if (ch) {
      const cat = ch.dataset.cat; const body = ch.nextElementSibling;
      if (collapsedSnipCats.has(cat)) { collapsedSnipCats.delete(cat); ch.classList.remove('collapsed'); if (body) body.classList.remove('collapsed'); }
      else { collapsedSnipCats.add(cat); ch.classList.add('collapsed'); if (body) body.classList.add('collapsed'); }
      return;
    }
    // Clipboard-Copy
    const copyBtn = e.target.closest('.sfhl-snip-copy');
    if (copyBtn) {
      e.stopPropagation();
      const snip = SNIPPETS.find(s => s.id === copyBtn.dataset.copyId); if (snip) copySnippet(snip);
      return;
    }
    // Stern-Toggle (Favorit)
    const favBtn = e.target.closest('.sfhl-fav');
    if (favBtn) {
      e.stopPropagation();
      const snip = SNIPPETS.find(s => s.id === favBtn.dataset.favId); if (!snip) return;
      snip.favorite = !snip.favorite;
      saveSnippets(); renderSnippets();
      toast(snip.favorite ? '★ Favorit gesetzt' : 'Favorit entfernt', 'info', 1500);
      return;
    }
    const row = e.target.closest('.sfhl-snip-row'); if (!row) return;
    const snip = SNIPPETS.find(s => s.id === row.dataset.snipId); if (!snip) return;
    leaveEditor(() => openSnipEditor(snip));
  });

  // Ordner umbenennen per Doppelklick (#7)
  snipListEl.addEventListener('dblclick', async e => {
    const nameEl = e.target.closest('.sfhl-cat-name');
    if (!nameEl) return;
    const ch = nameEl.closest('.sfhl-cat-hdr'); if (!ch) return;
    const oldCat = ch.dataset.cat;
    if (oldCat === '★ Favoriten' || oldCat === '(Kein Ordner)') return;
    const newCat = (await askText('Ordner umbenennen', 'Name', oldCat)).slice(0, 60);
    if (!newCat || newCat === oldCat || newCat === '★ Favoriten' || newCat === '(Kein Ordner)') return;
    SNIPPETS.forEach(s => { if (s.category === oldCat) s.category = newCat.trim(); });
    if (collapsedSnipCats.has(oldCat)) { collapsedSnipCats.delete(oldCat); collapsedSnipCats.add(newCat.trim()); }
    // v4.6.5: gespeicherte Ordner-Reihenfolge mit umbenennen
    const _ord = loadCatOrder(); const _oi = _ord.indexOf(oldCat);
    if (_oi !== -1) { _ord[_oi] = newCat.trim(); saveCatOrder(_ord); }
    saveSnippets(); renderSnippets(); toast('Ordner umbenannt', 'success');
  });

  // Snippets Drag & Drop (#9)
  let _snipDragId = null;
  snipListEl.addEventListener('dragstart', e => {
    const row = e.target.closest('.sfhl-snip-row'); if (!row) return;
    _snipDragId = row.dataset.snipId;
    row.classList.add('sfhl-sn-dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', _snipDragId);
  });
  snipListEl.addEventListener('dragend', e => {
    snipListEl.querySelectorAll('.sfhl-sn-dragging,.sfhl-sn-over-top,.sfhl-sn-over-bot').forEach(el => el.classList.remove('sfhl-sn-dragging','sfhl-sn-over-top','sfhl-sn-over-bot'));
    _snipDragId = null;
  });
  snipListEl.addEventListener('dragover', e => {
    e.preventDefault(); e.dataTransfer.dropEffect = 'move';
    snipListEl.querySelectorAll('.sfhl-sn-over-top,.sfhl-sn-over-bot').forEach(el => el.classList.remove('sfhl-sn-over-top','sfhl-sn-over-bot'));
    const row = e.target.closest('.sfhl-snip-row'); if (!row || row.dataset.snipId === _snipDragId) return;
    const rect = row.getBoundingClientRect();
    row.classList.add(e.clientY < rect.top + rect.height / 2 ? 'sfhl-sn-over-top' : 'sfhl-sn-over-bot');
  });
  snipListEl.addEventListener('drop', e => {
    e.preventDefault();
    snipListEl.querySelectorAll('.sfhl-sn-over-top,.sfhl-sn-over-bot').forEach(el => el.classList.remove('sfhl-sn-over-top','sfhl-sn-over-bot'));
    if (!_snipDragId) return;
    const hdr = e.target.closest('.sfhl-cat-hdr'), dragged = SNIPPETS.find(s => s.id === _snipDragId);
    if (hdr && dragged && hdr.dataset.cat !== '★ Favoriten') { // auf die Ordnerzeile gezogen
      dragged.category = hdr.dataset.cat === '(Kein Ordner)' ? '' : hdr.dataset.cat;
      saveSnippets(); renderSnippets(); toast('Verschoben nach „' + (dragged.category || 'Kein Ordner') + '“', 'info'); return;
    }
    const tRow = e.target.closest('.sfhl-snip-row'); if (!tRow || tRow.dataset.snipId === _snipDragId) return;
    const si = SNIPPETS.findIndex(s => s.id === _snipDragId);
    const ti = SNIPPETS.findIndex(s => s.id === tRow.dataset.snipId);
    if (si < 0 || ti < 0) return;
    // Ordner des Ziels übernehmen. In „Favoriten“ wird nur sortiert, dort liegen Snippets aus allen Ordnern.
    const cat = tRow.closest('.sfhl-cat-body')?.previousElementSibling?.dataset.cat;
    const target = cat === '(Kein Ordner)' ? '' : cat, changed = cat && cat !== '★ Favoriten' && SNIPPETS[si].category !== target;
    if (changed) SNIPPETS[si].category = target;
    const [moved] = SNIPPETS.splice(si, 1);
    const newTi = SNIPPETS.findIndex(s => s.id === tRow.dataset.snipId);
    const rect = tRow.getBoundingClientRect();
    SNIPPETS.splice(e.clientY < rect.top + rect.height / 2 ? newTi : newTi + 1, 0, moved);
    saveSnippets(); renderSnippets(); toast(changed ? 'Verschoben nach „' + (target || 'Kein Ordner') + '“' : 'Reihenfolge geändert', 'info');
  });

  // Add snippet
  $('.sfhl-snip-add-toggle').onclick = () => {
    leaveEditor(() => openSnipEditor(null));
  };
  // v4.6.6: Snippet-Ordner erstellen (wie bei Markierung)
  $('.sfhl-snip-folder-add-btn').onclick = async () => {
    const name = (await askText('Neuer Ordner', 'Name')).slice(0, 60);
    if (!name) return;
    if (name === '★ Favoriten' || name === '(Kein Ordner)') { toast('Dieser Name ist reserviert', 'error'); return; }
    const o = loadCatOrder();
    if (o.includes(name) || SNIPPETS.some(s => s.category === name)) { toast('Ordner existiert bereits', 'error'); return; }
    o.push(name); saveCatOrder(o); renderSnippets();
    toast('Ordner erstellt — beim Snippet im Feld "Ordner" auswählen', 'success', 4000);
  };

  let _editorLang = 'de'; // aktuell aktive Sprache im Editor (#34)
  // FIX v4.6.4 (Bug 4): Editor-Inhalte DE/EN in lokalem Puffer statt direkt im SNIPPETS-
  // Objekt — vorher ging beim Speichern im EN-Tab der DE-Text eines neuen Snippets
  // verloren, und Abbrechen nach Sprachwechsel persistierte Änderungen ungewollt.
  let _editorBodies = { de: '', en: '' };

  let _editorStart = ''; // Stand beim Öffnen, um ungespeicherte Änderungen zu erkennen
  function editorState() {
    const b = { ..._editorBodies, [_editorLang]: $('.sfhl-rte-body').innerHTML };
    return JSON.stringify([$('.sfhl-ed-trigger').value, $('.sfhl-ed-label').value, $('.sfhl-ed-category').value, b.de, b.en]);
  }
  function closeEditor() {
    snipEditor.classList.remove('vis'); editingSnipId = null;
    panel.querySelector('[data-tab="snippets"].sfhl-tab-content .sfhl-add-bar').style.display = 'flex';
  }
  // Vor dem Verlassen fragen, wenn etwas ungespeichert ist
  async function leaveEditor(next) {
    if (snipEditor.classList.contains('vis') && editorState() !== _editorStart) {
      const r = await dlg({ title: 'Änderungen speichern?', html: '<p>Das offene Snippet hat ungespeicherte Änderungen.</p>', cancel: 'Weiter bearbeiten', buttons: [{ label: 'Verwerfen', value: 'drop', danger: true }, { label: 'Speichern', value: 'save', primary: true }] });
      if (!r) return;
      if (r.btn === 'save' && !await saveEditor()) return;
    }
    next();
  }

  function openSnipEditor(snip) {
    editingSnipId = snip ? snip.id : null;
    _editorLang = 'de';
    snipEditor.dataset.mode = snip ? 'edit' : 'add';
    $('.sfhl-ed-trigger').value = snip ? snip.trigger : '';
    $('.sfhl-ed-label').value = snip ? snip.label : '';
    $('.sfhl-ed-category').value = snip ? snip.category : '';
    const rb = $('.sfhl-rte-body');
    _editorBodies = {
      de: snip ? sanitizeHtml(snip.body) : '',
      en: snip ? sanitizeHtml(snip.bodyEn || '') : ''
    };
    rb.innerHTML = _editorBodies.de;
    // Sprach-Tabs zurücksetzen (#34)
    snipEditor.querySelectorAll('.sfhl-lang-tab').forEach(t => t.classList.toggle('active', t.dataset.lang === 'de'));
    $('.sfhl-ed-delete').style.display = snip ? 'block' : 'none';
    $('.sfhl-ed-duplicate').style.display = snip ? 'block' : 'none';
    snipEditor.classList.add('vis');
    panel.querySelector('[data-tab="snippets"] .sfhl-add-bar').style.display = 'none';
    updateSnipInsertDropdown();
    _editorStart = editorState();
    updateCounter();
    setTimeout(() => { if (snipEditor.classList.contains('vis') && !snipEditor.contains(document.activeElement)) $('.sfhl-ed-trigger').focus(); }, 50);
  }

  // Sprach-Tab wechseln (#34)
  snipEditor.addEventListener('click', e => {
    const lt = e.target.closest('.sfhl-lang-tab'); if (!lt) return;
    const lang = lt.dataset.lang;
    if (lang === _editorLang) return;
    // FIX v4.6.4 (Bug 4): über den lokalen Puffer wechseln — funktioniert auch für neue
    // Snippets (editingSnipId null) und fasst das SNIPPETS-Objekt nicht an.
    const rb = $('.sfhl-rte-body');
    _editorBodies[_editorLang] = rb.innerHTML;
    _editorLang = lang;
    snipEditor.querySelectorAll('.sfhl-lang-tab').forEach(t => t.classList.toggle('active', t.dataset.lang === lang));
    rb.innerHTML = _editorBodies[lang] || '';
    const sp = snipEditor.querySelector('.sfhl-spell-lang'); rb.setAttribute('lang', lang); sp.dataset.lang = lang; sp.textContent = 'Rechtschreibung: ' + lang.toUpperCase();
    updateCounter();
  });



  // Auswahl im Editor merken, weil ein Dialog den Fokus nimmt. Rückgabe von back(): war nichts markiert?
  function keepEditorSelection() {
    const rb = $('.sfhl-rte-body'), sel = window.getSelection();
    const r = sel.rangeCount && rb.contains(sel.anchorNode) ? sel.getRangeAt(0).cloneRange() : null;
    return () => {
      rb.focus();
      const s = window.getSelection(), x = r || document.createRange();
      if (!r) { x.selectNodeContents(rb); x.collapse(false); }
      s.removeAllRanges(); s.addRange(x);
      return x.collapsed;
    };
  }
  // Toolbar per Tastatur bedienbar: Klick ohne vorheriges mousedown (Enter/Leertaste) weiterreichen
  snipEditor.addEventListener('click', e => { if (e.detail === 0) { const b = e.target.closest('.sfhl-rtb'); if (b) { $('.sfhl-rte-body').focus(); b.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })); } } });
  // Toolbar button handler
  snipEditor.addEventListener('mousedown', e => {
    const btn = e.target.closest('.sfhl-rtb'); if (!btn) return;
    e.preventDefault(); // don't lose editor focus
    const cmd = btn.dataset.cmd;
    if (cmd) { document.execCommand(cmd, false, null); return; }
    if (btn.classList.contains('sfhl-rtb-link')) {
      const back = keepEditorSelection();
      askText('Link einfügen', 'Adresse', 'https://').then(url => {
        if (!url || url === 'https://') return;
        if (!/^(https?:|mailto:|tel:)/i.test(url)) url = 'https://' + url;
        const empty = back();
        if (empty) document.execCommand('insertHTML', false, `<a href="${escH(url)}">${escH(url)}</a>`);
        else document.execCommand('createLink', false, url);
      });
      return;
    }
    if (btn.classList.contains('sfhl-rtb-clear')) {
      document.execCommand('removeFormat', false, null);
      document.execCommand('unlink', false, null);
      return;
    }
    // Platzhalter-Picker (#43)
    if (btn.classList.contains('sfhl-rtb-placeholder')) {
      showPhPicker(btn); return;
    }
    // Markdown-Import (#44)
    if (btn.classList.contains('sfhl-rtb-markdown')) {
      const back = keepEditorSelection();
      askText('Markdown einfügen', 'Text', '', { type: 'textarea' }).then(md => {
        if (md) { back(); document.execCommand('insertHTML', false, sanitizeHtml(markdownToHtml(escH(md)))); updateCounter(); }
      });
    }
  });

  // ===== Platzhalter-Picker (#43) =====
  const ALL_PLACEHOLDERS = [
    { code:'{name}', label:'Dein Name' },
    { code:'{datum}', label:'Heutiges Datum' },
    { code:'{uhrzeit}', label:'Aktuelle Uhrzeit' },
    { code:'{case}', label:'Vorgangsnummer' },
    { code:'{betreff}', label:'Betreff' },
    { code:'{anrede}', label:'Anrede (Herr/Frau)' },
    { code:'{nachname}', label:'Nachname Kontakt' },
    { code:'{kontakt}', label:'Voller Name Kontakt' },
    { code:'{telefon}', label:'Telefon' },
    { code:'{mobil}', label:'Mobil' },
    { code:'{kunde}', label:'Firmenname' },
    { code:'{firma}', label:'Account-Name' },
    { code:'{produkt}', label:'Gerätetyp' },
    { code:'{seriennummer}', label:'Seriennummer' },
    { code:'{arbeitsauftrag}', label:'Arbeitsauftrag-Nr.' },
    { code:'{vertrieb}', label:'Vertrieb ASP' },
    { code:'{kundennr}', label:'SAP-Kundennr.' },
    { code:'{strasse}', label:'Straße' },
    { code:'{ort}', label:'Ort' },
    { code:'{|}', label:'Cursor-Position' },
    { code:'{eingabe:Bezeichnung}', label:'fragt beim Einfügen nach' },
    { code:'{auswahl:Weg:Telefon|Teams}', label:'Auswahlliste beim Einfügen' },
    { code:'{!Case.CaseNumber}', label:'SF: Vorgangsnummer' },
    { code:'{!Case.Subject}', label:'SF: Betreff' },
    { code:'{!Contact.Salutation}', label:'SF: Anrede' },
    { code:'{!Contact.LastName}', label:'SF: Nachname' },
    { code:'{!Contact.Name}', label:'SF: Voller Name' },
    { code:'{!Contact.PhoneFormula__c}', label:'SF: Telefon' },
    { code:'{!Account.Name}', label:'SF: Firmenname' },
    { code:'{!Case.Work_Order__c}', label:'SF: Arbeitsauftrag' },
    { code:'{!Case.Serial_number__c}', label:'SF: Seriennummer' },
  ];

  function showPhPicker(btn) {
    if (phPicker.classList.contains('vis')) { phPicker.classList.remove('vis'); return; }
    const get = caseValues();
    phPicker.innerHTML = '<div class="sfhl-ph-hdr">Platzhalter einfügen</div>' +
      ALL_PLACEHOLDERS.map(p => {
        const m = p.code.match(/^\{(\w+)\}$/), val = m ? get(m[1] === 'kunde' ? 'firma' : m[1]) : '';
        return `<div class="sfhl-ph-item" data-code="${escH(p.code)}"><span class="sfhl-ph-code">${escH(p.code)}</span><span class="sfhl-ph-val" title="${escH(val)}">${escH(p.label)}${val && val !== p.code ? ' → '+escH(val) : ''}</span></div>`;
      }).join('');

    const rect = btn.getBoundingClientRect();
    let top = rect.bottom + 4, left = rect.left;
    if (left + 300 > window.innerWidth) left = window.innerWidth - 310;
    if (top + 320 > window.innerHeight) top = rect.top - 325;
    phPicker.style.top = top + 'px'; phPicker.style.left = left + 'px';
    phPicker.classList.add('vis'); a11y(phPicker); phPicker.scrollTop = 0;
  }

  phPicker.addEventListener('click', e => {
    const item = e.target.closest('.sfhl-ph-item'); if (!item) return;
    const code = item.dataset.code;
    const rb = $('.sfhl-rte-body'); rb.focus();
    document.execCommand('insertText', false, code);
    phPicker.classList.remove('vis');
  });
  // FIX #18: Guard wenn phPicker nicht sichtbar
  document.addEventListener('click', e => {
    if (!phPicker.classList.contains('vis')) return;
    if (!e.target.closest('.sfhl-ph-picker') && !e.target.closest('.sfhl-rtb-placeholder')) {
      phPicker.classList.remove('vis');
    }
  });

  // ===== Markdown-Import (#44) =====
  function markdownToHtml(md) {
    return md
      // Überschriften → Fett+Zeilenumbruch (kein h1/h2 da nicht in whitelist)
      .replace(/^#{1,3} (.+)$/gm, '<b>$1</b>')
      // Fett **text** oder __text__
      .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/__(.+?)__/g, '<b>$1</b>')
      // Kursiv *text* oder _text_
      .replace(/\*(.+?)\*/g, '<i>$1</i>').replace(/_([^_]+)_/g, '<i>$1</i>')
      // Code `text` → monospace span
      .replace(/`([^`]+)`/g, '<span style="font-family:monospace;background:#f3f4f6;padding:0 2px;border-radius:2px">$1</span>')
      // Links [text](url)
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>')
      // Ungeordnete Listen
      .replace(/^[-*] (.+)$/gm, '<li>$1</li>')
      // Geordnete Listen 1. 2.
      .replace(/^\d+\. (.+)$/gm, '<li>$1</li>')
      // Horizontale Linie
      .replace(/^---+$/gm, '<hr>')
      // Zeilenumbrüche
      .replace(/\n\n/g, '<br><br>').replace(/\n/g, '<br>');
  }

  // ===== Zeichen- & Wortzähler =====
  function updateCounter() {
    const rb = $('.sfhl-rte-body');
    const counterEl = snipEditor.querySelector('.sfhl-counter');
    if (!rb || !counterEl) return;
    const plain = htmlToPlain(rb.innerHTML);
    const chars = plain.length;
    const words = plain.trim() ? plain.trim().split(/\s+/).length : 0;
    const warnClass = chars > 2000 ? 'warn' : '';
    counterEl.innerHTML = `<span class="${warnClass}">${chars} Zeichen</span> · ${words} Wörter`;
  }

  // ===== Sprachprüfung umschalten =====
  snipEditor.addEventListener('click', e => {
    const sp = e.target.closest('.sfhl-spell-lang'); if (!sp) return;
    const rb = $('.sfhl-rte-body');
    const cur = sp.dataset.lang || 'de';
    const next = cur === 'de' ? 'en' : cur === 'en' ? 'de-CH' : 'de';
    const labels = { 'de':'DE', 'en':'EN', 'de-CH':'DE-CH' };
    sp.dataset.lang = next;
    sp.textContent = `Rechtschreibung: ${labels[next]}`;
    if (rb) rb.setAttribute('lang', next);
  });

  // Update toolbar active states
  // FIX #19: updateCounter debounced — htmlToPlain() nicht bei jedem Tastendruck
  const updateCounterDebounced = debounce(updateCounter, 200);
  $('.sfhl-rte-body').addEventListener('keyup', () => { updateRtbState(); updateCounterDebounced(); });
  $('.sfhl-rte-body').addEventListener('mouseup', updateRtbState);
  $('.sfhl-rte-body').addEventListener('input', updateCounterDebounced);
  // Paste-Handler: reinigt eingefügten Text von überflüssigen Zeilenumbrüchen
  $('.sfhl-rte-body').addEventListener('paste', e => {
    e.preventDefault();
    let html = e.clipboardData.getData('text/html');
    if (html) {
      // Überflüssige leere Absätze und mehrfache <br> reduzieren
      html = html
        .replace(/<p[^>]*>\s*<\/p>/gi, '')
        .replace(/<div[^>]*>\s*<\/div>/gi, '')
        .replace(/(<br\s*\/?>\s*){3,}/gi, '<br><br>')
        .replace(/\s*\n\s*/g, ' '); // Umbrüche im HTML-Quelltext sind keine Zeilenumbrüche
      html = flattenBlocks(sanitizeHtml(html));
      document.execCommand('insertHTML', false, html);
    } else {
      const text = e.clipboardData.getData('text/plain');
      if (text) {
        // Plaintext: einzelne Zeilenumbrüche → <br>, doppelte → Absatz
        const cleaned = escH(text).replace(/\r\n/g,'\n').replace(/\n{3,}/g,'\n\n').replace(/\n/g,'<br>');
        document.execCommand('insertHTML', false, cleaned);
      }
    }
    updateCounter();
  });
  function updateRtbState() {
    snipEditor.querySelectorAll('.sfhl-rtb[data-cmd]').forEach(btn => {
      try { btn.classList.toggle('active', document.queryCommandState(btn.dataset.cmd)); } catch {}
    });
  }

  // Anderes Snippet als Vorlage übernehmen. Platzhalter bleiben stehen, sonst stünden Kundendaten fest im Text.
  snipEditor.querySelector('.sfhl-rtb-snip-insert').addEventListener('change', function() {
    const snip = SNIPPETS.find(s => s.id === this.value); this.value = ''; if (!snip) return;
    const rb = $('.sfhl-rte-body');
    if (!rb.contains(window.getSelection().anchorNode)) { rb.focus(); window.getSelection().selectAllChildren(rb); window.getSelection().collapseToEnd(); } else rb.focus();
    document.execCommand('insertHTML', false, flattenBlocks(sanitizeHtml((_editorLang === 'en' && snip.bodyEn) || snip.body)));
    updateCounter();
  });

  $('.sfhl-ed-cancel').onclick = () => leaveEditor(closeEditor);

  async function saveEditor() {
    // Leerzeichen und Prefix-Zeichen entfernen, ein Trigger mit Leerzeichen wäre nicht tippbar
    const trigger = ($('.sfhl-ed-trigger').value||'').replace(/\s+/g,'').replace(/^[;/:!@]+/,'').slice(0, 40);
    if (!trigger) { toast('Bitte einen Trigger eintragen.', 'warn'); $('.sfhl-ed-trigger').focus(); return false; }
    const id = editingSnipId;
    const dup = SNIPPETS.find(s => s.trigger.toLowerCase() === trigger.toLowerCase() && s.id !== id);
    if (dup && !await askConfirm('Trigger doppelt', `„${loadPrefix()+trigger}“ gehört schon zu „${dup.label}“. Beide erscheinen dann im Dropdown.`, 'Trotzdem speichern')) { $('.sfhl-ed-trigger').focus(); return false; }
    _editorBodies[_editorLang] = $('.sfhl-rte-body').innerHTML || '';
    const clean = h => { const x = flattenBlocks(sanitizeHtml(h)); return htmlToPlain(x) ? x : ''; };
    const data = { trigger, label: $('.sfhl-ed-label').value.trim() || trigger, body: clean(_editorBodies.de), bodyEn: clean(_editorBodies.en), category: $('.sfhl-ed-category').value.trim().slice(0, 60) };
    if (data.category) { const o = loadCatOrder(); if (!o.includes(data.category)) { o.push(data.category); saveCatOrder(o); } }
    const snip = id && SNIPPETS.find(s => s.id === id);
    if (snip) Object.assign(snip, data); else SNIPPETS.push(normSnip(data));
    saveSnippets(); renderSnippets(); closeEditor();
    toast(snip ? 'Snippet aktualisiert' : 'Snippet erstellt', 'success');
    return true;
  }
  $('.sfhl-ed-save').onclick = () => saveEditor();

  $('.sfhl-ed-delete').onclick = () => {
    if (!editingSnipId) return;
    const _delIdx = SNIPPETS.findIndex(s => s.id === editingSnipId);
    if (_delIdx < 0) return;
    const snip = SNIPPETS[_delIdx];
    SNIPPETS = SNIPPETS.filter(s => s.id !== editingSnipId);
    saveSnippets(); renderSnippets(); closeEditor();
    // Undo: gel\u00f6schtes Snippet an alter Position wiederherstellen
    toast('Snippet gel\u00f6scht', 'info', 5000, {label:'R\u00fcckg\u00e4ngig',fn:()=>{
      SNIPPETS.splice(Math.min(_delIdx, SNIPPETS.length), 0, snip);
      saveSnippets(); renderSnippets();
      toast('Snippet wiederhergestellt','success');
    }});
  };

  // Snippet duplizieren (#8)
  $('.sfhl-ed-duplicate').onclick = () => {
    if (!editingSnipId) return;
    const orig = SNIPPETS.find(s => s.id === editingSnipId); if (!orig) return;
    const rb = $('.sfhl-rte-body');
    const copy = { ...orig, id: uid(), trigger: orig.trigger + '2', team: null, label: orig.label + ' (Kopie)',
      body: _editorLang === 'de' ? rb.innerHTML : orig.body,
      bodyEn: _editorLang === 'en' ? rb.innerHTML : (orig.bodyEn||''),
      favorite: false };
    SNIPPETS.push(copy);
    saveSnippets(); renderSnippets();
    openSnipEditor(SNIPPETS.find(s => s.id === copy.id));
    toast('Kopie erstellt', 'success');
  };



  // Settings
  setPrefix.onchange = () => { savePrefix(setPrefix.value); renderSnippets(); updateWrapDropdowns(); };
  setUname.onchange = () => saveUname(setUname.value);
  wrapScopeSel.onchange = () => saveWrapScope(wrapScopeSel.value);
  for (const [cb, key] of FLAG_CBS) cb.onchange = () => { saveFlag(key, cb.checked); rescanSoon(); };
  missingEl.onchange = () => { const v = missingEl.value.trim(); if (v && v !== MISSING_DEFAULT) lsSet('sfhl_missing_items', v.slice(0, 2000)); else { localStorage.removeItem('sfhl_missing_items'); syncSettingsUi(); } };
  panel.querySelectorAll('[data-map]').forEach(el => { el.onchange = () => { const m = loadFieldMap(), v = el.value.trim().slice(0, 200); if (v) m[el.dataset.map] = v; else delete m[el.dataset.map]; lsSet('sfhl_field_map_v1', JSON.stringify(m)); renderCaseCard(); }; });
  setHomeAddr.onchange = () => { saveHomeAddr(setHomeAddr.value); toast(setHomeAddr.value.trim() ? 'Adresse gespeichert' : 'Adresse entfernt', 'info'); };
  setLang.onchange = () => {
    saveDefaultLang(setLang.value);
    toast('Snippet-Sprache: ' + setLang.selectedOptions[0].textContent, 'info');
  };
  wrapCb.onchange = () => { saveWrapOn(wrapCb.checked); toast(wrapCb.checked ? 'Anrede und Signatur an' : 'Anrede und Signatur aus', 'info'); };
  slaBlinkCb.onchange = () => { saveSla('blink', slaBlinkCb.checked); toast(slaBlinkCb.checked ? 'Tab-Blinken an' : 'Tab-Blinken aus', 'info'); };
  slaSoundCb.onchange = () => { saveSla('sound', slaSoundCb.checked); if(slaSoundCb.checked)playBeep(); toast(slaSoundCb.checked ? 'Alarm-Ton an' : 'Alarm-Ton aus', 'info'); };
  slaNotifyCb.onchange = () => {
    if (slaNotifyCb.checked && 'Notification' in window && Notification.permission !== 'granted') {
      Notification.requestPermission().then(p => {
        if (p !== 'granted') { slaNotifyCb.checked = false; saveSla('notify', false); toast('Dein Browser blockiert Benachrichtigungen für Salesforce. Erlauben kannst du sie über das Symbol links in der Adresszeile.', 'warn', 6000); }
        else { saveSla('notify', true); toast('Benachrichtigung an', 'info'); }
      });
      return;
    }
    saveSla('notify', slaNotifyCb.checked); toast(slaNotifyCb.checked ? 'Benachrichtigung an' : 'Benachrichtigung aus', 'info');
  };
  legendCb.onchange = () => { saveLegendOn(legendCb.checked); if(legendCb.checked){ if(isCaseListPage())highlightRows(); } else removeLegend(); toast(legendCb.checked ? 'Farb-Legende an' : 'Farb-Legende aus', 'info'); };
  selRuleCb.onchange = () => { saveSelRuleOn(selRuleCb.checked); if(!selRuleCb.checked)hideSelButton(); toast(selRuleCb.checked ? 'Regel aus Auswahl an' : 'Regel aus Auswahl aus', 'info'); };
  btnPosSel.onchange = () => { saveBtnPos(btnPosSel.value); updateVis(); const lbl = btnPosSel.value === 'header' ? 'SF-Kopfleiste' : 'schwebend'; toast('Button: '+lbl, 'info'); };
  wrapAnrSel.onchange = () => saveWrapAnrede(wrapAnrSel.value);
  wrapSigSel.onchange = () => saveWrapSignatur(wrapSigSel.value);

  renderSnippets();
  updateWrapDropdowns();

