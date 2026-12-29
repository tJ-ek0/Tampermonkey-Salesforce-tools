  // ===== Highlighting =====
  const ROW_SELECTORS = [
    'lst-common-list-internal table tbody tr',
    'lst-list-view-manager table tbody tr',
    'lst-object-home table tbody tr',
    'lst-list-view-manager tr',
  ];
  let _rowSelector = ''; // zuletzt erfolgreicher Selektor, wird zuerst probiert
  function getRows() {
    for (const sel of [_rowSelector, ...ROW_SELECTORS]) {
      if (!sel) continue;
      const tables = new Map(); // Listen in versteckten Konsolen-Tabs zählen nicht
      const rows = Array.from(document.querySelectorAll(sel)).filter(tr => {
        const t = tr.closest('table') || tr;
        if (!tables.has(t)) tables.set(t, t.getClientRects().length > 0);
        return tables.get(t) && tr.querySelector('td');
      });
      if (rows.length) { _rowSelector = sel; return rows; }
    }
    return [];
  }
  // Nur ein Knopf, der wirklich „Aktualisieren" heißt. Lieber keiner als der falsche.
  const REFRESH_SELECTORS = ['lst-list-view-manager-button-bar button', 'lst-list-view-manager-header button', 'lst-list-view-manager button'];
  function getRefreshButton() {
    for (const sel of REFRESH_SELECTORS) for (const b of document.querySelectorAll(sel)) {
      const name = b.title || b.getAttribute('aria-label') || b.textContent || '';
      if (/refresh|aktualisieren/i.test(name) && !/chart|diagramm/i.test(name) && b.getClientRects().length) return b;
    }
    return null;
  }
  function currentView() {
    try { return new URL(location.href).searchParams.get('filterName') || ''; } catch { return ''; }
  }
  function currentViewLabel() {
    const el = document.querySelector('lst-list-view-manager-header .selectedListView, lst-list-view-manager .slds-page-header__title, lst-list-view-manager h1');
    return ((el && el.textContent.trim()) || document.title.split('|')[0].trim() || 'diese Ansicht').slice(0, 80);
  }
  function ruleInView(r) { return !r.view || (isCaseListView() && r.view === currentView()); }

  // ===== Regeln auswerten: UND, ODER, NICHT, /regex/, Spalte=Wert, Alter > 4h =====
  const _regexCache = new Map();
  function _condHits(raw, low, cond) {
    const rx = cond.match(/^\/(.+)\/([gimsuy]*)$/);
    if (!rx) return low.includes(norm(cond));
    if (!_regexCache.has(cond)) {
      if (_regexCache.size >= 200) _regexCache.delete(_regexCache.keys().next().value);
      let re = null; // ohne g/y: die merken sich sonst die letzte Fundstelle
      try { re = new RegExp(rx[1], rx[2].replace(/[gy]/g, '')); } catch { /* ungültig: Textsuche, Hinweis kommt beim Speichern */ }
      _regexCache.set(cond, re);
    }
    const re = _regexCache.get(cond);
    // Kleingeschriebener Text zählt weiter mit, damit Regeln aus älteren Versionen gleich treffen
    return re ? re.test(raw) || re.test(low) : low.includes(norm(cond));
  }
  function findCol(cols, name) {
    if (!cols || !name) return null;
    return cols.find(c => c.name === name) || cols.find(c => c.name.startsWith(name)) || cols.find(c => c.name.includes(name)) || null;
  }
  const TIME_COND = /^([^<>=/][^<>=]*?)\s*([<>])\s*(\d+(?:[.,]\d+)?)\s*(min|minuten?|h|std|stunden?|d|t|tage?)\.?$/i;
  const COL_AGE = /alter|\bage\b|eröffnet|geöffnet|erstellt|created|opened/, COL_DUE = /frist|fällig|\bdue\b|deadline|zieldatum|target|meilenstein|milestone/;
  const unitMs = u => (/^m/i.test(u) ? 6e4 : /^(h|st|hour)/i.test(u) ? 36e5 : /^(w)/i.test(u) ? 6048e5 : 864e5);
  // Liest „29.12.2026, 14:05", „12/29/2026, 2:05 PM", „vor 5 Min.", „in 2 Std." oder „3 Tage". Ergebnis: Zeitpunkt.
  function parseWhen(text, header, due, now) {
    const s = String(text).replace(/\s+/g, ' ').trim().toLowerCase(); if (!s) return null;
    const tm = s.match(/(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?/);
    const at = (y, m, d) => {
      let h = tm ? +tm[1] : due ? 23 : 0; const mi = tm ? +tm[2] : due ? 59 : 0;
      if (tm && tm[3]) h = h % 12 + (tm[3] === 'pm' ? 12 : 0);
      return new Date(y < 100 ? 2000 + y : y, m - 1, d, h, mi).getTime();
    };
    let m = s.match(/(\d{4})-(\d{2})-(\d{2})/); if (m) return at(+m[1], +m[2], +m[3]);
    m = s.match(/(\d{1,2})\.(\d{1,2})\.(\d{4}|\d{2})(?!\d)/); if (m) return at(+m[3], +m[2], +m[1]);
    m = s.match(/(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})/);
    if (m) { const us = +m[1] <= 12 && (+m[2] > 12 || /pm|am/.test(s) || !/-(gb|ie|au|nz)/i.test(document.documentElement.lang || navigator.language)); return us ? at(+m[3], +m[1], +m[2]) : at(+m[3], +m[2], +m[1]); }
    const day = /gestern|yesterday/.test(s) ? -1 : /heute|today/.test(s) ? 0 : /morgen|tomorrow/.test(s) ? 1 : null;
    if (day !== null) { const d = new Date(now); d.setDate(d.getDate() + day); return at(d.getFullYear(), d.getMonth() + 1, d.getDate()); }
    let sum = 0, any = false;
    for (const x of s.matchAll(/(\d+(?:[.,]\d+)?)\s*(minuten?|minutes?|min|m|stunden?|hours?|std|h|tagen?|tage?|days?|d|wochen?|weeks?|w)(?![a-zäöü])/g)) { sum += parseFloat(x[1].replace(',', '.')) * unitMs(x[2]); any = true; }
    if (!any) { // reine Zahl: Einheit aus der Überschrift, z.B. „Alter (Stunden)"
      const u = header.match(/stunden|std|hours|\(h\)|tage|days|minuten|minutes/);
      if (!/^-?\d+([.,]\d+)?$/.test(s) || !u) return null;
      sum = parseFloat(s.replace(',', '.')) * unitMs(u[0].replace('(', ''));
    }
    const future = /^in /.test(s) || (due && !/vor |ago|überfällig|overdue/.test(s));
    return future ? now + sum : now - sum;
  }
  function timeCondition(m, cols) {
    const name = norm(m[1]).trim(), now = Date.now(), limit = parseFloat(m[3].replace(',', '.')) * unitMs(m[4]);
    const group = COL_DUE.test(name) ? COL_DUE : COL_AGE.test(name) ? COL_AGE : null, own = findCol(cols, name);
    for (const c of [own, ...(group ? (cols || []).filter(x => x !== own && group.test(x.name)) : [])]) {
      if (!c) continue;
      const due = COL_DUE.test(c.name) || group === COL_DUE, t = parseWhen(c.text, c.name, due, now);
      if (t === null) continue;
      const v = due ? t - now : now - t; // Frist: Restzeit (überfällig = negativ). Alter: vergangene Zeit
      return m[2] === '>' ? v > limit : v < limit;
    }
    return false;
  }
  function matchesSingleCondition(raw, low, cond, cols) {
    cond = cond.trim();
    if (!cond) return true;
    const isNot = cond.startsWith('!');
    if (isNot) cond = cond.slice(1).trim();
    if (!cond) return true;
    let result;
    const eq = cond.startsWith('/') ? -1 : cond.indexOf('='), time = cond.match(TIME_COND);
    if (time) result = timeCondition(time, cols);
    else if (eq > 0) { // „Spalte=Wert" sucht nur in dieser Spalte. Fehlt die Spalte, gilt die Bedingung als nicht erfüllt.
      const val = cond.slice(eq + 1).trim(), cell = val ? findCol(cols, norm(cond.slice(0, eq)).trim()) : null;
      result = cell ? _condHits(cell.text, norm(cell.text), val) : false;
    } else result = _condHits(raw, low, cond);
    return isNot ? !result : result;
  }
  // FIX v4.6.4 (Bug 1): "|" innerhalb einer /regex/ darf nicht als ODER-Trenner gedeutet
  // werden (z. B. /urgent|eilig/i). Nach dem naiven Split werden Teile wieder zusammen-
  // gefügt, solange die letzte Bedingung der Vorgruppe eine begonnene, aber noch nicht
  // geschlossene Regex ist (beginnt mit "/", endet noch nicht auf "/flags").
  function splitOrGroups(term) {
    const raw = String(term || '').split(/\s*\|\s*|\s+OR\s+/i);
    const groups = [];
    for (const part of raw) {
      if (groups.length) {
        const prev = groups[groups.length - 1];
        const lastCond = prev.split(/\s\+\s/).pop().trim().replace(/^!/, '').trim();
        // v4.7.0: auch "Spalte=/regex..." erkennen — der Regex-Teil steht hinter dem "="
        const rxPart = lastCond.startsWith('/') ? lastCond
          : (lastCond.indexOf('=') > 0 ? lastCond.slice(lastCond.indexOf('=') + 1).trim() : '');
        if (rxPart.startsWith('/') && !/^\/(.+)\/[gimsuy]*$/.test(rxPart)) {
          groups[groups.length - 1] = prev + '|' + part;
          continue;
        }
      }
      groups.push(part);
    }
    return groups;
  }
  // QF2: Ungültige /regex/ fällt in matchesSingleCondition still auf Textsuche zurück —
  // diese Funktion findet solche Teile, damit die UI beim Speichern warnen kann.
  function invalidRegexIn(term) {
    const bad = [];
    for (const group of splitOrGroups(term)) {
      for (let part of group.split(/\s\+\s/)) {
        part = part.trim();
        if (part.startsWith('!')) part = part.slice(1).trim();
        const m = part.match(/^\/(.+)\/([gimsuy]*)$/);
        if (m) { try { new RegExp(m[1], m[2]); } catch { bad.push(part); } }
      }
    }
    return bad;
  }
  function matchesRule(txt, term, cols) {
    if (!term) return false;
    const low = norm(txt);
    // „A + B | C + D" bedeutet „(A und B) oder (C und D)"
    return splitOrGroups(term).some(g => g.split(/\s\+\s/).every(part => matchesSingleCondition(txt, low, part, cols)));
  }
  // Liefert eine Lesefunktion Zeile → { txt, cols }. Spaltennamen werden jedes Mal frisch gelesen,
  // weil Salesforce die Spalten umsortieren kann.
  function rowReader(withCols = RULES.some(r => r.enabled && /[=<>]/.test(r.term)) || loadFlag('dupes')) {
    const heads = new Map(), textOf = c => c.innerText || c.textContent || '';
    return row => {
      const cells = Array.from(row.cells || row.querySelectorAll('td,th')), texts = cells.map(textOf);
      let cols = null;
      const table = withCols && row.closest('table');
      if (table) {
        if (!heads.has(table)) heads.set(table, [...table.querySelectorAll('thead th')].map(th => norm(th.getAttribute('aria-label') || th.getAttribute('title') || textOf(th)).trim()));
        cols = heads.get(table).map((name, i) => ({ name, text: texts[i] || '', cell: cells[i] })).filter(c => c.name && c.cell);
        if (!cols.length) cols = null;
      }
      return { txt: ' ' + texts.join(' '), cols };
    };
  }
  function setAttr(el, name, val) { if (!el) return; if (val) { if (el.getAttribute(name) !== val) el.setAttribute(name, val); } else if (el.hasAttribute(name)) el.removeAttribute(name); }
  function tagCell(row) { return row.querySelector('th[scope="row"],th') || row.querySelectorAll('td')[1] || null; }
  function markRow(row, m) {
    if (row.dataset.sfhlRule !== m.id || !row.classList.contains('tm-sfhl-mark')) { row.classList.add('tm-sfhl-mark'); row.dataset.sfhlRule = m.id; }
    if (row.style.getPropertyValue('--sfhl-bg') !== m.color) row.style.setProperty('--sfhl-bg', m.color, 'important');
    setAttr(tagCell(row), 'data-sfhl-tag', loadFlag('row_tag') ? (m.term.length > 22 ? m.term.slice(0, 21) + '…' : m.term) : '');
  }
  function unmarkRow(row) {
    if (row.dataset.sfhlRule === undefined && !row.classList.contains('tm-sfhl-mark')) return;
    row.classList.remove('tm-sfhl-mark', 'sfhl-new-match'); row.style.removeProperty('--sfhl-bg'); delete row.dataset.sfhlRule;
    row.querySelectorAll('[data-sfhl-tag]').forEach(c => c.removeAttribute('data-sfhl-tag'));
  }
  function updateHighlightCount() { const n = document.querySelectorAll('.tm-sfhl-mark').length, c = triggerBtn.querySelector('.sfhl-count'); if (c) c.textContent = n > 0 ? `${n} markiert` : ''; }

  // Prüft alle sichtbaren Zeilen: färben, Farbe entfernen, neue Treffer melden.
  function highlightRows() {
    if (!isCaseListPage()) return false;
    const rows = getRows();
    if (!loadRulesOn()) { document.querySelectorAll('.tm-sfhl-mark').forEach(unmarkRow); markDuplicates([]); updateHighlightCount(); removeLegend(); return rows.length > 0; }
    const read = rowReader(), active = RULES.filter(r => r.enabled && r.term && ruleInView(r)), data = [];
    for (const row of rows) {
      const x = read(row), best = active.find(r => matchesRule(x.txt, r.term, x.cols)) || null;
      if (best) markRow(row, best); else unmarkRow(row);
      // Der Alarm gilt auch, wenn eine höher stehende Regel die Farbe bestimmt
      data.push({ row, cols: x.cols, best, alarms: active.filter(r => r.alarm && (r === best || matchesRule(x.txt, r.term, x.cols))) });
    }
    markDuplicates(data);
    trackNew(data, active.filter(r => r.alarm));
    updateHighlightCount(); ensureLegend(rows);
    return rows.length > 0;
  }

  // Gleiche Firma oder Seriennummer mehrfach in der Liste: kleine Zahl in der Zelle
  function markDuplicates(data) {
    const on = loadFlag('dupes'), counts = new Map(), cells = [];
    if (on) for (const d of data) for (const c of d.cols || []) {
      const type = /account(?! ?(owner|number|nummer|-?inhaber))|firma|kunde(?!nn)/.test(c.name) ? 'f' : /serien|serial/.test(c.name) ? 's' : '';
      const v = norm(c.text).replace(/\s+/g, ' ').trim(); if (!type || v.length < 2) continue;
      counts.set(type + v, (counts.get(type + v) || 0) + 1); cells.push([c.cell, type + v]);
    }
    const keep = new Set();
    for (const [cell, k] of cells) if (counts.get(k) > 1) { keep.add(cell); setAttr(cell, 'data-sfhl-dup', counts.get(k) + '×'); }
    document.querySelectorAll('[data-sfhl-dup]').forEach(c => { if (!keep.has(c)) c.removeAttribute('data-sfhl-dup'); });
  }

  // ===== Neue Treffer erkennen (Blinken + Alarm) =====
  // Zeilen über die Datensatz-ID wiedererkennen. Text nur als Notlösung, weil sich z.B. „vor 5 Min." ändert.
  function rowKey(r) {
    const key = r.getAttribute('data-row-key-value'); if (key) return key;
    let other = '';
    for (const a of r.querySelectorAll('a[href*="/r/"]')) {
      const m = (a.getAttribute('href') || '').match(/\/r\/(?:(\w+)\/)?([a-zA-Z0-9]{15,18})(?:\/|$|\?)/); if (!m) continue;
      if (m[1] === 'Case' || m[2].startsWith('500')) return id15(m[2]);
      other = other || id15(m[2]);
    }
    return other || 'tx:' + [...r.querySelectorAll('td,th')].map(c => c.innerText || c.textContent || '').join('|');
  }
  const _views = new Map(); // je Listenansicht: welche Zeilen je Regel schon gemeldet sind
  let _lastWheel = 0, _settleTimer = 0;
  document.addEventListener('wheel', () => { _lastWheel = Date.now(); }, { passive: true, capture: true });
  function trackNew(data, alarmRules) {
    if (!isCaseListView()) return;
    const now = Date.now(), id = currentView();
    let v = _views.get(id);
    if (!v) _views.set(id, v = { since: now, last: now, settled: false, rows: 0, seen: new Map() });
    const gap = now - v.last > 90000; v.last = now; // Liste war zwischendurch nicht offen
    const mgr = document.querySelector('lst-list-view-manager'), spin = mgr && [...mgr.querySelectorAll('lightning-spinner,.slds-spinner')].some(s => s.getClientRects().length);
    if (!v.settled && (!mgr || spin)) v.since = now;
    const lazy = now - _lastWheel < 2000; // Nachladen beim Scrollen hängt alte Zeilen unten an
    const keys = data.map(d => rowKey(d.row)), fresh = [], alarmed = new Map();
    for (const rule of [null, ...alarmRules]) {
      const rk = rule ? rule.id + '|' + rule.term : '*'; let seen = v.seen.get(rk); const first = !seen;
      if (first) v.seen.set(rk, seen = new Map());
      if (gap) for (const k of seen.keys()) seen.set(k, now);
      data.forEach((d, i) => {
        const k = keys[i];
        if (!(rule ? d.alarms.includes(rule) : d.best)) { seen.delete(k); return; }
        const t = seen.get(k), isNew = t === undefined || now - t > 180000; // nach 3 Min. Abwesenheit wieder neu
        seen.set(k, now);
        if (!isNew || first || !v.settled || (lazy && i >= v.rows)) return;
        if (rule) alarmed.set(k, rule); else fresh.push(d.row);
      });
    }
    v.rows = data.length;
    if (!v.settled && mgr && !spin && now - v.since >= 3000) v.settled = true; // auch eine leere Liste ist fertig geladen
    else if (!v.settled) { clearTimeout(_settleTimer); _settleTimer = setTimeout(highlightRows, 1000); }
    for (const r of fresh) { r.classList.add('sfhl-new-match'); setTimeout(() => r.classList.remove('sfhl-new-match'), 3000); }
    if (alarmed.size) fireSlaAlarm(alarmed.size, [...new Set([...alarmed.values()].map(r => r.term))]);
    if (alarmRules.length && loadRefreshOn() && now - alarmAlive() > 20000) lsSet(LS_ALIVE, String(now));
  }
  function alarmAlive() { return Number(localStorage.getItem(LS_ALIVE)) || 0; }

  // ===== v4.5.0 #2: Farb-Legende über der Case-Liste =====
  function removeLegend(){ const l=document.querySelector('.sfhl-legend'); if(l)l.remove(); }
  function ensureLegend(rows){
    if(!isCaseListPage()||!loadLegendOn()){ removeLegend(); return; }
    rows = rows && rows.length ? rows : getRows();
    const table = rows.length ? rows[0].closest('table') : null;
    if(!table||!table.parentElement){ removeLegend(); return; }
    const hits = computeRuleHits();
    const items = hits ? RULES.filter(r=>r.enabled&&r.term&&hits.get(r.id)>0) : [];
    let leg = document.querySelector('.sfhl-legend');
    if(!items.length){ if(leg)leg.remove(); return; }
    if(!leg){ leg=document.createElement('div'); leg.className='sfhl-legend'; }
    if(table.previousElementSibling!==leg) table.parentElement.insertBefore(leg, table);
    leg.innerHTML = '<span class="sfhl-legend-ttl">Legende</span>' + items.map(r=>{
      const term = r.term.length>30 ? r.term.slice(0,29)+'…' : r.term;
      const bell = r.alarm ? '<span class="sfhl-legend-bell" title="Alarm aktiv">🔔</span>' : '';
      return `<span class="sfhl-legend-chip" title="${escH(r.term)}"><span class="sfhl-legend-sw" style="background:${safeColor(r.color)}"></span>${escH(term)}${bell}<b>${hits.get(r.id)}</b></span>`;
    }).join('');
  }

  // ===== v4.5.0 #3: Regel aus Auswahl  +  v4.6.0: Geräte-Doku-Lookup =====
  let _selBtn=null;
  function hideSelButton(){ if(_selBtn){_selBtn.remove();_selBtn=null;} }
  // v5.0.0: mehrere Buttons nebeneinander (z.B. GMaps + Route + Regel)
  function showSelButtons(x,y,btns){
    hideSelButton();
    const wrap=document.createElement('div');
    wrap.className='sfhl-sel-wrap';
    wrap.style.left=Math.round(x)+'px';
    wrap.style.top=Math.round(y)+'px';
    for(const b of btns){
      const el=document.createElement('button');
      el.type='button'; el.className='sfhl-sel-btn';
      el.textContent=b.label;
      el.title=b.title;
      // mousedown statt click: verhindert, dass die Textauswahl vorher kollabiert
      el.addEventListener('mousedown', ev=>{ ev.preventDefault(); ev.stopPropagation(); b.onAct(); hideSelButton(); });
      wrap.appendChild(el);
    }
    document.body.appendChild(wrap);
    _selBtn=wrap;
  }
  function createRuleFromSelection(term){
    if(RULES.some(r=>r.term===term)){ toast('Regel existiert bereits','info'); return; }
    RULES.unshift({ id:uid(), term, color:'#fff3a3', enabled:true, alarm:false });
    saveRules(); renderRules(); rescanSoon();
    const short = term.length>30 ? term.slice(0,29)+'…' : term;
    toast('Regel angelegt: „'+short+'“','success',6000,{label:'Rückgängig',fn:()=>{RULES=RULES.filter(r=>r.term!==term);saveRules();renderRules();rescanSoon();}});
  }

  // --- Geräte-Doku-Lookup: Code-Typ aus markiertem Text erkennen ---
  function detectCodeType(s) {
    const t = (s || '').trim();
    if (t.length < 4 || t.length > 40 || /\s/.test(t)) return null;
    if (/^\d{8,12}$/.test(t)) return t[0] === '0' ? null : 'auftrag';          // 3800345039, aber keine Case-Nummer
    if (t !== t.toUpperCase() && t !== t.toLowerCase()) return null;            // „On-Site" ist kein Code
    // Vor dem Bindestrich müssen Buchstaben und Ziffern stehen: RSG30-A1A3, nicht Follow-up
    if (/^(?=[a-z0-9]*[a-z])(?=[a-z0-9]*\d)[a-z0-9]{3,}-[a-z0-9.\/+]{2,}$/i.test(t)) return 'order';
    if (/^(?=(?:.*\d){4})(?=.*[a-z])[a-z0-9]{9,}$/i.test(t)) return 'serial';   // MC023616000
    if (/^[a-z]{2,5}\d{1,3}[a-z0-9]{0,3}$/i.test(t)) return 'root';             // FMR60B
    return null;
  }
  function hasDokuFor(type) {
    const ok = { order: ['order', 'root', 'free'], serial: ['serial', 'free'], auftrag: ['auftrag', 'free'], root: ['root', 'free'] }[type] || [];
    return loadDokuLinks().some(l => l.enabled !== false && ok.includes(l.type));
  }
  // Wert je Typ — Popup kann alle Typen anbieten, nicht nur den erkannten.
  function dokuCandidates(type, text){
    const root = (type==='order') ? text.split('-')[0] : text;
    return { root, serial:text, auftrag:text, order:text, free:text };
  }
  const _DOKU_GROUPS = [['root','Produkt-Root'],['order','Ordercode'],['serial','Seriennummer'],['auftrag','Auftragsnummer'],['free','Suche']];
  let _dokuPop=null;
  function hideDokuPopup(){ if(_dokuPop){_dokuPop.remove();_dokuPop=null;} }
  function showDokuPopup(x,y,text,type){
    hideDokuPopup();
    const cand = dokuCandidates(type, text);
    const all = loadDokuLinks().filter(l => l.enabled !== false);
    if(!all.length){ toast('Noch keine Doku-Links angelegt. Das geht im Tab „Doku“.','info',4500); return; }
    const label = gt => (_DOKU_GROUPS.find(g=>g[0]===gt)||[gt,gt])[1];
    const groupHtml = gt => {
      const ls = all.filter(l=>l.type===gt); if(!ls.length) return '';
      const sub = (gt==='root'&&type==='order') ? ' ('+escH(cand.root)+')' : '';
      let h='<div class="sfhl-doku-grp">'+escH(label(gt))+sub+'</div><div class="sfhl-doku-row">';
      for(const l of ls){
        const url=l.url.replace(/%s/g, encodeURIComponent(cand[l.type]));
        h+='<a class="sfhl-doku-lnk" href="'+escH(url)+'" target="_blank" rel="noopener noreferrer" title="'+escH(l.label||l.key)+'">'+escH(l.key||l.label)+'</a>';
      }
      return h+'</div>';
    };
    // erkannte Gruppe(n) zuerst, dann der Rest (über „Andere Typen" aufklappbar)
    const order=['root','order','serial','auftrag','free'];
    const prim = type==='order' ? ['order','root','free'] : (type ? [type,'free'] : ['free']);
    let primHtml='', secHtml='';
    for(const gt of order){ if(prim.includes(gt)) primHtml+=groupHtml(gt); }
    for(const gt of order){ if(!prim.includes(gt)) secHtml+=groupHtml(gt); }
    let html='<div class="sfhl-doku-hd">📄 '+escH(text)+'</div>'+primHtml;
    if(secHtml.trim()) html+='<div class="sfhl-doku-more">▸ Andere Typen</div><div class="sfhl-doku-sec" style="display:none">'+secHtml+'</div>';
    const pop=document.createElement('div'); pop.className='sfhl-doku-pop';
    pop.style.left=Math.round(x)+'px'; pop.style.top=Math.round(y)+'px';
    pop.innerHTML=html;
    document.body.appendChild(pop);
    _dokuPop=pop;
    const more=pop.querySelector('.sfhl-doku-more');
    if(more) more.addEventListener('mousedown', ev=>{ ev.preventDefault(); ev.stopPropagation(); const sec=pop.querySelector('.sfhl-doku-sec'); if(sec){sec.style.display='block'; more.style.display='none';} });
    const r=pop.getBoundingClientRect(); // grob im Viewport halten
    if(r.right>window.innerWidth-8) pop.style.left=Math.max(8, x-r.width)+'px';
    if(r.bottom>window.innerHeight-8) pop.style.top=Math.max(8, y-r.height-16)+'px';
  }

  // --- Adress-Shortcuts: Google-Maps-Suche und Route von der eigenen Adresse ---
  function looksLikeAddress(s) {
    if (!s || s.length < 8 || s.length > 80) return false;
    const street = /(straße|strasse|str\.|weg|platz|allee|gasse|ring|damm|ufer|chaussee)\s*\d+\s*[a-z]?\b/i.test(s);
    const city = /(^|[\s,-])\d{4,5}\s+[A-ZÄÖÜ][a-zäöüß]{2,}/.test(s); // PLZ und Ort
    return street || (city && (s.includes(',') || /^(?:[A-Z]{1,2}-)?\d{4,5}\s/.test(s)));
  }
  function mapsSearchUrl(q){ return 'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(q); }
  function mapsRouteUrl(from,to){ return 'https://www.google.com/maps/dir/?api=1&origin='+encodeURIComponent(from)+'&destination='+encodeURIComponent(to); }
  function openRoute(dest){
    const home=loadHomeAddr().trim();
    if(!home){ toast('Bitte zuerst deine Adresse in den Einstellungen (Karten / Route) hinterlegen','info',5000); return; }
    window.open(mapsRouteUrl(home,dest),'_blank','noopener');
  }

  function getSelectionText(target, win){
    // Auswahl in <input>/<textarea> liefert getSelection() NICHT — direkt aus dem Feld lesen.
    const ae = target;
    if(ae && (ae.tagName==='INPUT'||ae.tagName==='TEXTAREA') && typeof ae.selectionStart==='number' && ae.selectionEnd>ae.selectionStart){
      return String(ae.value||'').substring(ae.selectionStart, ae.selectionEnd);
    }
    const sel=(win||window).getSelection();
    return sel ? sel.toString() : '';
  }
  function selEventCoords(e){
    // v4.6.3: Koordinaten ins äußere Dokument umrechnen (Auswahl im E-Mail-iframe → Offset)
    const doc = (e.target && e.target.ownerDocument) || document;
    const win = doc.defaultView || window;
    if(win !== window && win.frameElement){
      const r = win.frameElement.getBoundingClientRect();
      return { x: r.left + window.scrollX + e.clientX, y: r.top + window.scrollY + e.clientY, win };
    }
    return { x: e.pageX, y: e.pageY, win };
  }
  function handleSelectionMouseup(e){
    if(e.target.closest && e.target.closest('.sfhl-panel,.sfhl-sel-wrap,.sfhl-doku-pop,.sfhl-trigger,.sfhl-modal-ov')) return;
    const { x, y, win } = selEventCoords(e);
    setTimeout(()=>{ // Selektion ist erst nach dem mouseup final
      // unsichtbare Zeichen entfernen (Zero-Width, NBSP) und Whitespace normalisieren
      const t=getSelectionText(e.target, win).replace(/[​-‏﻿ ]/g,' ').trim().replace(/\s+/g,' ');
      if(t.length<2||t.length>80){ hideSelButton(); return; }
      // für die Code-Erkennung Rand-Satzzeichen/Klammern abstreifen: „(FMR10B)" → „FMR10B"
      const code=t.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g,'');
      const btns = [], ct = loadDokuOn() ? detectCodeType(code) : null;
      if (ct && hasDokuFor(ct)) btns.push({ label: 'Doku-Links', title: 'Dokumentation zu „' + code + '“', onAct: () => showDokuPopup(x + 6, y + 10, code, ct) });
      else if (loadDokuOn() && looksLikeAddress(t)) btns.push(
        { label: 'Google Maps', title: '„' + t + '“ in Google Maps suchen', onAct: () => window.open(mapsSearchUrl(t), '_blank', 'noopener') },
        { label: 'Route', title: 'Route von deiner Adresse nach „' + t + '“', onAct: () => openRoute(t) });
      if (loadSelRuleOn() && isCaseListView()) btns.push({ label: 'Regel anlegen', title: 'Zeilen mit „' + t + '“ markieren', onAct: () => createRuleFromSelection(t) });
      if (btns.length) showSelButtons(x + 6, y + 10, btns); else hideSelButton();
    },10);
  }
  function handleSelectionMousedown(e){
    if(_selBtn && !(e.target.closest && e.target.closest('.sfhl-sel-wrap'))) hideSelButton();
    if(_dokuPop && !(e.target.closest && e.target.closest('.sfhl-doku-pop'))) hideDokuPopup();
  }
  document.addEventListener('mouseup', handleSelectionMouseup);
  document.addEventListener('mousedown', handleSelectionMousedown, true);
