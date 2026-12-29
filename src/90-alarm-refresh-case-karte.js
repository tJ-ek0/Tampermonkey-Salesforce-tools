  // ===== Alarm: meldet neue Treffer von Regeln mit Glocke =====
  let _slaBlinkId=null, _slaOrigTitle=null;
  function fireSlaAlarm(n, terms = []){
    if(loadSla('blink'))startTitleBlink(n);
    if(loadSla('sound'))playBeep();
    if(loadSla('notify'))showSlaNotification(n, terms);
    if(document.hasFocus())toast(`${n} ${n>1?'neue Treffer':'neuer Treffer'}: ${terms.map(t=>t.length>40?t.slice(0,39)+'…':t).join(', ')}`,'warn',6000);
  }
  function startTitleBlink(n){
    if(document.hasFocus())return; // Tab ist im Blick → kein Blinken nötig
    if(_slaOrigTitle===null)_slaOrigTitle=document.title;
    clearInterval(_slaBlinkId);
    const alt=`🔴 (${n}) neue${n>1?'':'r'} Treffer`;
    let on=false;
    _slaBlinkId=setInterval(()=>{document.title=(on=!on)?alt:(_slaOrigTitle||document.title);},1000);
  }
  function stopTitleBlink(){
    if(_slaBlinkId){clearInterval(_slaBlinkId);_slaBlinkId=null;}
    if(_slaOrigTitle!==null){document.title=_slaOrigTitle;_slaOrigTitle=null;}
  }
  window.addEventListener('focus',stopTitleBlink);
  function playBeep(){
    try {
      const Ctx=window.AudioContext||window.webkitAudioContext; if(!Ctx)return;
      const ctx=new Ctx(); if(ctx.resume)ctx.resume();
      const o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime;
      o.type='sine';o.frequency.value=880;o.connect(g);g.connect(ctx.destination);
      g.gain.setValueAtTime(0.0001,t);
      g.gain.exponentialRampToValueAtTime(0.18,t+0.02);
      g.gain.exponentialRampToValueAtTime(0.0001,t+0.35);
      o.start(t);o.stop(t+0.36);
      // Browser spielen Ton erst nach dem ersten Klick auf der Seite
      setTimeout(()=>{ if(ctx.state==='suspended')logErr('Alarm-Ton','vom Browser blockiert, bitte einmal in die Seite klicken'); ctx.close().catch(()=>{}); },1000);
    } catch(e) { logErr('Alarm-Ton',e); }
  }
  function notify(title, body, onClick){
    if(!('Notification'in window)||Notification.permission!=='granted')return;
    try { const nt=new Notification(title,{body,tag:'sfhl-'+title}); nt.onclick=()=>{window.focus();nt.close();if(onClick)onClick();}; }
    catch(e) { logErr('Benachrichtigung',e); }
  }
  function showSlaNotification(n, terms){ notify('Neue Case-Treffer', `${n} ${n>1?'neue Treffer':'neuer Treffer'}: ${terms.join(', ').slice(0,120)}`); }

  // ===== Visibility =====
  function isCaseListPage() {
    const h = location.href;
    return h.includes('/lightning/o/Case/list') || h.includes('/lightning/r/WorkOrder');
  }
  // FIX (B3): Auto-Refresh nur auf echten Case-Listen — auf WorkOrder-Seiten gibt es keinen
  // Refresh-Button, waitBtn() würde dort endlos pollen.
  function isCaseListView() { return location.href.includes('/lightning/o/Case/list'); }

  // ===== v4.5.0 #4: Nativer Einstieg — SLDS-Icon in der Lightning-Kopfleiste =====
  // Strategie-Liste + Re-Injection (wie beim Refresh-Button), Floating-Button als Fallback.
  const HEADER_STRATEGIES = [
    'header.slds-global-header ul.slds-global-actions',
    'ul.slds-global-actions',
    '.slds-global-header__item_actions ul',
    'one-appnav ul.slds-global-actions',
  ];
  function getHeaderActions() {
    for (const s of HEADER_STRATEGIES) { try { const el = document.querySelector(s); if (el) return el; } catch {} }
    return null;
  }
  let _headerBtn = null, _hdrState = '';
  // Punkt am Knopf: grün = Liste wird überwacht, gelb = Alarm ruht oder Fehler, grau = aus
  function watchState() {
    if (!loadRefreshOn()) return ['off', 'Auto-Refresh ist aus'];
    if (isCaseListView()) return _noBtnTold ? ['warn', 'Der Aktualisieren-Knopf von Salesforce wurde nicht gefunden'] : ['on', 'Liste wird automatisch aktualisiert'];
    if (!RULES.some(r => r.enabled && r.alarm)) return ['off', 'Auto-Refresh läuft nur in der Case-Liste'];
    return Date.now() - alarmAlive() < 150000 ? ['on', 'Alarm läuft in einem anderen Browser-Tab'] : ['warn', 'Alarm ruht, weil keine Case-Liste offen ist'];
  }
  function updateHeaderDot() {
    if (!_ready) return;
    const [state, text] = watchState(), key = state + text + !!_headerBtn;
    if (key === _hdrState) return; _hdrState = key;
    for (const d of document.querySelectorAll('.sfhl-hdr-dot,.sfhl-trigger .sfhl-dot')) { d.classList.toggle('off', state === 'off'); d.classList.toggle('warn', state === 'warn'); }
    const b = _headerBtn && _headerBtn.querySelector('button');
    if (b) { b.title = 'SF Tools (Alt+R): ' + text; b.setAttribute('aria-label', b.title); }
    triggerBtn.title = text;
    const n = $('.sfhl-watch-note'); n.textContent = state === 'warn' ? text + (isCaseListView() ? '.' : '. Tipp: Lass die Liste in einem eigenen Browser-Tab offen.') : ''; n.hidden = state !== 'warn';
    updateRfStatus();
  }
  function buildHeaderBtn() {
    const li = document.createElement('li');
    li.className = 'slds-global-actions__item sfhl-hdr-item';
    li.innerHTML = '<button type="button" class="slds-button slds-button_icon slds-button_icon-container slds-global-actions__item-action sfhl-hdr-btn" title="SF Tools (Alt+R)" aria-label="SF Tools öffnen"><span class="sfhl-hdr-mark"><svg viewBox="0 0 24 24"><path d="M4 20h16"/><path d="M6 16l8.5-8.5a2.1 2.1 0 0 1 3 3L9 19l-4 1 1-4z"/></svg></span><span class="sfhl-hdr-dot"></span></button>';
    li.querySelector('button').addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); panel.classList.contains('open') ? closePanel() : openPanel(); });
    _hdrState = '';
    return li;
  }
  function ensureHeaderBtn() {
    if (loadBtnPos() !== 'header') { if (_headerBtn) { _headerBtn.remove(); _headerBtn = null; } return false; }
    const host = getHeaderActions();
    if (!host) { if (_headerBtn) { _headerBtn.remove(); _headerBtn = null; } return false; }
    if (_headerBtn && _headerBtn.isConnected && host.contains(_headerBtn)) return true;
    if (_headerBtn) _headerBtn.remove();
    _headerBtn = buildHeaderBtn();
    host.insertBefore(_headerBtn, host.firstChild);
    return true;
  }
  function updateVis() {
    const pos = loadBtnPos();
    const headerOk = ensureHeaderBtn();
    // Floating zeigen, wenn so gewählt — oder als Fallback, wenn Header gewollt, aber nicht gefunden.
    const showFloat = pos === 'floating' || (pos === 'header' && !headerOk);
    triggerBtn.style.display = showFloat ? 'inline-flex' : 'none';
    updateHeaderDot();
  }
  // Seitenwechsel innerhalb von Salesforce (ohne Neuladen)
  let _lastUrl = location.href;
  function onNavigate() {
    if (location.href === _lastUrl) return;
    _lastUrl = location.href;
    hideCountdown(); hideSelButton(); hideDokuPopup();
    setTimeout(() => { updateVis(); highlightRows(); }, 100);
    setTimeout(restartRefresh, 500);
    setTimeout(prefetchContactApi, 1500);
    setTimeout(() => { if (panel.classList.contains('open')) renderCaseCard(); }, 1200);
  }
  for (const fn of ['pushState', 'replaceState']) {
    const orig = history[fn];
    history[fn] = function () { const r = orig.apply(this, arguments); onNavigate(); return r; };
  }
  window.addEventListener('popstate', onNavigate);

  // ===== Auto-Refresh =====
  // Ein Takt pro Sekunde. Der Countdown ist ein eigenes Element über der Seite, am Salesforce-Knopf
  // selbst wird nichts verändert.
  let _rfTimer = null, _nextAt = 0, _noBtnSince = 0, _noBtnTold = false, _cdEl = null, _lastTyped = 0, _lastClick = 0;
  document.addEventListener('input', e => { if (!e.target.closest?.(TOOL_UI)) _lastTyped = Date.now(); }, { passive: true, capture: true });
  document.addEventListener('mousedown', e => { if (!e.target.closest?.(TOOL_UI)) _lastClick = Date.now(); }, { passive: true, capture: true });
  function busyReason() {
    if (Date.now() - _lastTyped < 5000) return 'Wartet, solange du tippst';
    return Date.now() - _lastClick < 1500 ? 'Wartet kurz, du klickst gerade' : '';
  }
  function hideCountdown() { if (_cdEl) { _cdEl.remove(); _cdEl = null; } }
  function placeCountdown(b) {
    const r = b.getBoundingClientRect(), rem = Math.max(0, Math.ceil((_nextAt - Date.now()) / 1000));
    if (!r.width || r.bottom < 0 || r.top > window.innerHeight) { hideCountdown(); return; }
    if (!_cdEl) { _cdEl = document.createElement('div'); _cdEl.className = 'sfhl-cd'; _cdEl.setAttribute('aria-hidden', 'true'); document.documentElement.appendChild(_cdEl); }
    _cdEl.textContent = rem ? rem + ' s' : '…';
    _cdEl.style.left = r.left + r.width / 2 + 'px'; _cdEl.style.top = r.bottom - 5 + 'px';
  }
  function updateRfStatus() {
    const el = $('.sfhl-rf-status'); if (!el) return;
    const left = Math.max(0, Math.ceil((_nextAt - Date.now()) / 1000));
    el.textContent = loadRefreshOn() && isCaseListView() && _nextAt && !_noBtnTold ? (left ? `Nächste Aktualisierung in ${left} s` : busyReason() || 'Aktualisiert…') : watchState()[1];
  }
  function refreshTick() {
    if (!loadRefreshOn() || !isCaseListView()) { stopRefresh(); return; }
    const now = Date.now(), b = getRefreshButton();
    if (!b) {
      hideCountdown(); _noBtnSince = _noBtnSince || now;
      if (now - _noBtnSince > 20000 && !_noBtnTold) { _noBtnTold = true; updateHeaderDot(); toast('Der Aktualisieren-Knopf von Salesforce wurde nicht gefunden. Auto-Refresh und Alarm ruhen.', 'warn', 8000); }
      return;
    }
    _noBtnSince = 0; if (_noBtnTold) { _noBtnTold = false; updateHeaderDot(); }
    if (!_nextAt) _nextAt = now + loadRefreshSecs() * 1000;
    if (now >= _nextAt && !b.disabled && !busyReason()) { b.click(); _nextAt = now + loadRefreshSecs() * 1000; setTimeout(highlightRows, 1500); }
    placeCountdown(b);
    if (panel.classList.contains('open')) updateRfStatus();
  }
  function stopRefresh() { clearInterval(_rfTimer); _rfTimer = null; _nextAt = 0; _noBtnSince = 0; _noBtnTold = false; hideCountdown(); updateHeaderDot(); updateRfStatus(); }
  function restartRefresh() {
    stopRefresh();
    if (!loadRefreshOn() || !isCaseListView()) return;
    _rfTimer = setInterval(refreshTick, 1000); refreshTick();
  }
  window.addEventListener('scroll', () => { if (_cdEl) { const b = getRefreshButton(); if (b) placeCountdown(b); else hideCountdown(); } }, { passive: true, capture: true });

  // ===== Case-Karte im Panel: Dieses Gerät, Kopfdaten, Rückfrage, Wiedervorlage =====
  const caseCard = $('.sfhl-case-card');
  const caseUrl = id => location.origin + '/lightning/r/Case/' + id + '/view';
  function deviceLinks(get) {
    const serial = get('seriennummer').trim(), product = get('produkt').trim(), out = [];
    const code = (product.match(/[A-Za-z0-9][A-Za-z0-9.\/+-]*/g) || []).find(x => ['order', 'root'].includes(detectCodeType(x))) || '';
    for (const l of loadDokuLinks()) {
      if (l.enabled === false) continue;
      const v = l.type === 'serial' ? serial : l.type === 'root' ? code.split('-')[0] : l.type === 'order' ? (code.includes('-') ? code : '') : '';
      if (v) out.push(`<a class="sfhl-doku-lnk" href="${escH(l.url.replace(/%s/g, encodeURIComponent(v)))}" target="_blank" rel="noopener noreferrer" title="${escH((l.label || l.key) + ': ' + v)}">${escH(l.key || l.label)}</a>`);
    }
    return { serial, product, links: loadDokuOn() ? out : [] };
  }
  const fmtAt = t => { const d = new Date(t), p2 = n => String(n).padStart(2, '0'); return `${d.toDateString() === new Date().toDateString() ? '' : p2(d.getDate()) + '.' + p2(d.getMonth() + 1) + '. '}${p2(d.getHours())}:${p2(d.getMinutes())}`; };
  function renderCaseCard() {
    const r = recordFromUrl(), id = r && r.type === 'Case' ? r.id : '', rem = loadReminders();
    let h = '';
    if (id) {
      const get = caseValues(), dev = deviceLinks(get), nr = get('case'), firma = get('firma');
      h += `<div class="sfhl-cc-h"><b>Case ${escH(nr)}</b><span>${escH(firma)}</span></div>`;
      if (dev.serial || dev.product) h += `<div class="sfhl-cc-dev"><span>Dieses Gerät: ${escH([dev.product, dev.serial].filter(Boolean).join(', '))}</span>${dev.links.join('')}</div>`;
      h += '<div class="sfhl-cc-acts"><button type="button" class="sfhl-btn-sm" data-cc="copy">Kopfdaten kopieren</button><button type="button" class="sfhl-btn-sm" data-cc="ask">Angaben erfragen</button><button type="button" class="sfhl-btn-sm" data-cc="remind">Wiedervorlage</button></div>';
    }
    h += rem.map(x => `<div class="sfhl-cc-rem${x.at <= Date.now() ? ' due' : ''}"><span>${x.at <= Date.now() ? 'Fällig seit' : 'Wiedervorlage'} ${fmtAt(x.at)}</span><a href="${escH(caseUrl(x.id))}" target="_blank" rel="noopener">${x.id === id ? 'Dieser Case' : 'Case öffnen'}</a><button type="button" class="sfhl-btn-sm" data-cc="done" data-id="${escH(x.id)}">Erledigt</button></div>`).join('');
    caseCard.innerHTML = h; caseCard.hidden = !h;
  }
  caseCard.addEventListener('click', e => {
    const b = e.target.closest('[data-cc]'); if (!b) return;
    if (b.dataset.cc === 'copy') copyCaseHead();
    else if (b.dataset.cc === 'ask') askMissing();
    else if (b.dataset.cc === 'remind') addReminder();
    else { saveReminders(loadReminders().filter(x => x.id !== b.dataset.id)); renderCaseCard(); }
  });
  function copyCaseHead() {
    const get = caseValues(), id = currentCaseId();
    const lines = [['Case', get('case')], ['Betreff', get('betreff')], ['Firma', get('firma')], ['Gerät', get('produkt')], ['Seriennummer', get('seriennummer')], ['Link', id && caseUrl(id)]];
    copyText(lines.filter(l => l[1]).map(l => l.join(': ')).join('\n'), 'Kopfdaten kopiert');
  }
  const MISSING_DEFAULT = 'Seriennummer | Serial number\nFoto des Typenschilds | Photo of the nameplate\nFehlercode oder Fehlermeldung | Error code or message\nProzessdaten (Medium, Temperatur, Druck) | Process data (medium, temperature, pressure)\nZeitpunkt des ersten Auftretens | When the problem first occurred';
  function missingItems() { return (localStorage.getItem('sfhl_missing_items') || MISSING_DEFAULT).split('\n').map(l => l.split('|').map(s => s.trim())).filter(x => x[0]).slice(0, 20); }
  async function askMissing() {
    const get = caseValues(), items = missingItems(), en = loadDefaultLang() === 'en';
    const known = it => { const k = Object.keys(FIELD_DEFAULTS).find(f => norm(it[0]) === norm(FIELD_DEFAULTS[f].name)); return k ? !!get(k) : false; };
    const res = await dlg({
      title: 'Welche Angaben fehlen?',
      fields: items.map((it, i) => { const has = known(it); return { key: String(i), type: 'checkbox', label: it[0], value: norm(it[0]) === 'seriennummer' && !has, hint: has ? 'steht schon im Case' : '' }; }),
      buttons: [{ label: 'Rückfrage kopieren', value: 'ok', primary: true }],
    });
    if (!res) return;
    const pick = items.filter((_, i) => res.values[i]); if (!pick.length) { toast('Nichts angekreuzt.', 'info'); return; }
    copyText((en ? 'To help you quickly, please send us the following details:' : 'Damit wir Ihnen schnell helfen können, benötigen wir noch folgende Angaben:') + '\n\n' + pick.map(it => '• ' + (en ? it[1] || it[0] : it[0])).join('\n'), 'Rückfrage kopiert, jetzt in die Antwort einfügen');
  }

  // ----- Wiedervorlage -----
  function loadReminders() {
    try { const a = JSON.parse(localStorage.getItem(LS_REMIND) || '[]'); return Array.isArray(a) ? a.filter(x => x && /^500\w{12,15}$/.test(x.id) && Number.isFinite(x.at)).sort((x, y) => x.at - y.at) : []; }
    catch (e) { logErr('Wiedervorlage', e); return []; }
  }
  function saveReminders(a) { lsSet(LS_REMIND, JSON.stringify(a)); }
  async function addReminder() {
    const id = currentCaseId(); if (!id) return;
    const local = d => new Date(d.getTime() - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16);
    const day = new Date(); do day.setDate(day.getDate() + 1); while (day.getDay() % 6 === 0); day.setHours(8, 0, 0, 0);
    const res = await dlg({ title: 'Wiedervorlage', html: '<p>Erinnert dich in diesem Browser. Gespeichert werden nur die Case-ID und die Uhrzeit.</p>', fields: [{ key: 'at', type: 'datetime-local', label: 'Eigene Zeit', value: local(new Date(Date.now() + 4 * 36e5)) }], buttons: [{ label: 'In 1 Stunde', value: 'h' }, { label: 'Nächster Werktag 8:00', value: 'd' }, { label: 'Zur eigenen Zeit', value: 'c', primary: true }] });
    if (!res) return;
    const at = res.btn === 'h' ? Date.now() + 36e5 : res.btn === 'd' ? day.getTime() : new Date(res.values.at).getTime();
    if (!(at > Date.now())) { toast('Die Zeit liegt in der Vergangenheit.', 'warn'); return; }
    saveReminders([...loadReminders().filter(x => x.id !== id), { id, at }]); renderCaseCard();
    toast('Wiedervorlage ' + fmtAt(at), 'success');
  }
  function checkReminders() {
    const all = loadReminders(), due = all.filter(x => x.at <= Date.now() && !x.told); if (!due.length) return;
    due.forEach(x => { x.told = 1; }); saveReminders(all); // andere Browser-Tabs melden dann nicht noch einmal
    const open = () => window.open(caseUrl(due[0].id), '_blank', 'noopener');
    toast(due.length > 1 ? due.length + ' Wiedervorlagen sind fällig' : 'Wiedervorlage ist fällig', 'warn', 60000, due.length > 1 ? { label: 'Anzeigen', fn: openPanel } : { label: 'Case öffnen', fn: open });
    notify('Wiedervorlage fällig', due.length > 1 ? due.length + ' Cases' : 'Klicken, um den Case zu öffnen', open);
    if (panel.classList.contains('open')) renderCaseCard();
  }
  setInterval(checkReminders, 20000);

  // ===== Diagnose: was findet das Skript auf dieser Seite? Ohne Kundendaten. =====
  function diagnose() {
    const rows = isCaseListPage() ? getRows() : [], yes = b => (b ? 'gefunden' : 'nicht gefunden');
    const get = caseValues(), rec = recordFromUrl(), out = [
      ['Version', VERSION],
      ['Seite', isCaseListView() ? 'Case-Liste' : rec ? 'Datensatz ' + rec.type : 'andere'],
      ['Knopf in der Kopfleiste', yes(getHeaderActions())],
    ];
    if (isCaseListPage()) {
      const x = rows[0] && rowReader(true)(rows[0]);
      out.push(['Zeilen', String(rows.length)], ['Spalten', x && x.cols ? x.cols.map(c => c.name).join(', ') : 'nicht gefunden'], ['Aktualisieren-Knopf', yes(getRefreshButton())], ['Case-ID in den Zeilen', rows.length ? yes(!rowKey(rows[0]).startsWith('tx:')) : 'keine Zeilen']);
    }
    if (rec) {
      const c = contactContext();
      out.push(['Kontakt-Link', yes(c.contactId)], ['Kontaktabruf', _contactApiDisabled ? 'von Salesforce abgelehnt, es zählt die sichtbare Seite' : currentContact(c) ? 'ok' : 'noch keine Daten']);
      for (const k of ['kontakt', ...Object.keys(FIELD_DEFAULTS)]) out.push(['Feld ' + (k === 'kontakt' ? 'Kontakt' : FIELD_DEFAULTS[k].name), yes(get(k))]);
    }
    out.push(['E-Mail-Editoren verbunden', String(_attachedDocs)], ['Speicher belegt', Math.round(Object.keys(localStorage).filter(k => k.startsWith('sfhl_')).reduce((n, k) => n + localStorage.getItem(k).length, 0) / 1024) + ' KB'], ['Fehler', _errLog.length ? _errLog.slice(-10).join('\n') : 'keine']);
    return out;
  }
  $('.sfhl-act-diag').onclick = async () => {
    const d = diagnose();
    const r = await dlg({ title: 'Diagnose', html: `<p>Enthält keine Kundendaten und kann bei Problemen weitergegeben werden.</p><table class="sfhl-diag">${d.map(x => `<tr><th>${escH(x[0])}</th><td>${escH(x[1])}</td></tr>`).join('')}</table>`, buttons: [{ label: 'Kopieren', value: 'c', primary: true }], cancel: 'Schließen' });
    if (r) copyText(d.map(x => x.join(': ')).join('\n'), 'Diagnose kopiert');
  };

  // ===== Kurze Einrichtung beim ersten Start =====
  async function showSetup() {
    const res = await dlg({
      title: 'Willkommen bei Salesforce Tools', cancel: 'Später',
      fields: [
        { key: 'name', label: 'Dein Name für die Signatur', value: loadUname() },
        { key: 'lang', type: 'select', label: 'Sprache der Textbausteine', value: loadLangSetting(), options: [['auto', 'Automatisch aus dem Case'], ['de', 'Deutsch'], ['en', 'Englisch']] },
        { key: 'rules', type: 'checkbox', value: true, label: 'Beispielregeln für die Case-Liste behalten' },
        { key: 'tag', type: 'checkbox', value: false, label: 'Regelname in der Zeile anzeigen', hint: 'hilft, wenn Farben schwer zu unterscheiden sind' },
        { key: 'dupes', type: 'checkbox', value: false, label: 'Mehrfache Firma oder Seriennummer kennzeichnen' },
      ],
      buttons: [{ label: 'Mit Team-Datei', value: 'team' }, { label: 'Fertig', value: 'ok', primary: true }],
    });
    saveFlag('setup_done', true); if (!res) return;
    saveUname(res.values.name); saveDefaultLang(res.values.lang); saveFlag('row_tag', res.values.tag); saveFlag('dupes', res.values.dupes);
    if (!res.values.rules) { RULES = []; saveRules(); }
    reloadState();
    if (res.btn === 'team') { fileInput.value = ''; fileInput.click(); }
  }

  // ===== Start =====
  const rescanSoon = debounce(highlightRows, 80);
  _ready = true;
  syncSettingsUi(); updatePill(); renderCaseCard();
  a11y(panel); a11y(paletteEl); renderBackups(); updateVis();
  setInterval(updateVis, 2500); // Salesforce baut die Kopfleiste beim Navigieren neu auf
  const _initAfterLoad = () => { highlightRows(); setTimeout(restartRefresh, 800); setTimeout(prefetchContactApi, 1500); setTimeout(checkReminders, 3000); };
  if (document.readyState === 'complete') _initAfterLoad();
  else window.addEventListener('load', _initAfterLoad);
  new MutationObserver(muts => {
    if (!isCaseListPage()) return;
    for (const mu of muts) {
      if (mu.type === 'characterData' ? mu.target.parentElement?.closest('td,th') : [...mu.addedNodes, ...mu.removedNodes].some(n => (n instanceof Element && (n.matches('tr,td,table') || n.querySelector('tr,table'))) || mu.target.closest?.('td'))) { rescanSoon(); return; }
    }
  }).observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  setInterval(highlightRows, 5000);  // Änderungen im Shadow DOM sieht der Observer nicht, Fristen laufen ab
  setInterval(periodicScan, 30000);

  console.log('[SFHL] Init complete');
})();