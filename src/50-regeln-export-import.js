  // ===== Rules Tab: Add/Search/Render/Drag =====
  let ruleSearch = '', dragSrcId = null, collapsedFolders = new Set(), collapsedSnipCats = new Set();
  searchInput.addEventListener('input', () => { ruleSearch = searchInput.value.toLowerCase().trim(); renderRules(); searchInput.nextElementSibling?.classList.toggle('vis', searchInput.value.length > 0); });
  searchInput.nextElementSibling?.addEventListener('click', () => { searchInput.value = ''; searchInput.dispatchEvent(new Event('input')); searchInput.focus(); });
  $('.sfhl-add-toggle').onclick = () => { addForm.classList.add('vis'); $('.sfhl-add-bar').style.display = 'none'; setTimeout(() => addTermEl.focus(), 50); };
  $('.sfhl-add-cancel').onclick = () => { addForm.classList.remove('vis'); panel.querySelector('[data-tab="rules"] .sfhl-add-bar').style.display = 'flex'; };
  const updateMatchCount = debounce(() => { matchBadge.textContent = String(countMatches(addTermEl.value.trim())); }, 150);
  addTermEl.addEventListener('input', updateMatchCount);
  $('.sfhl-add-save').onclick = () => {
    const term = (addTermEl.value||'').trim(); if (!term) { addTermEl.focus(); return; }
    RULES.unshift({ id:uid(), term, color:addSw?.dataset.color||addColorEl.value||'#ffffcc', enabled:true, alarm:false });
    saveRules(); renderRules(); rescanSoon(); addTermEl.value = '';
    if (addSw) { addSw.dataset.color='#e6ffe6'; const f=addSw.querySelector('.sfhl-sw-fill'); if(f) f.style.background='#e6ffe6'; } if(addColorEl) addColorEl.value='#e6ffe6';
    addForm.classList.remove('vis'); panel.querySelector('[data-tab="rules"] .sfhl-add-bar').style.display='flex';
    // QF2: bei stillem Regex-Fehler warnen statt Erfolg zu melden (Einzeltoast-Policy)
    if (invalidRegexIn(term).length) toast('Der Ausdruck zwischen den / / ist fehlerhaft. Die Regel sucht jetzt nach dem reinen Text.','warn',4500);
    else toast('Regel hinzugef\u00fcgt','success');
  };
  // Refresh tab
  function applyRfInterval(val) { const v=parseInt(val,10); const s=saveRefreshSecs(Number.isFinite(v)?v:60); rfInput.value=String(s); restartRefresh(); updatePill(); updateRfPresets(); }
  rfInput.addEventListener('blur', () => applyRfInterval(rfInput.value));
  function updateRfPresets() { const cur=loadRefreshSecs(); panel.querySelectorAll('.sfhl-rf-preset').forEach(p=>p.classList.toggle('active', Number(p.dataset.secs)===cur)); }
  panel.querySelectorAll('.sfhl-rf-preset').forEach(p => p.addEventListener('click', () => applyRfInterval(p.dataset.secs)));
  updateRfPresets();
  rfCb.onchange = () => { saveRefreshOn(rfCb.checked); restartRefresh(); updatePill(); toast(rfCb.checked?'Auto-Refresh an':'Auto-Refresh aus','info'); };

  // Markierung-Toggle
  const rulesFeatBar = panel.querySelector('.sfhl-rules-feat-bar');
  const rulesEnabledCb = rulesFeatBar.querySelector('.sfhl-rules-enabled');
  rulesEnabledCb.checked = loadRulesOn();
  rulesFeatBar.classList.toggle('off', !loadRulesOn());
  rulesEnabledCb.onchange = () => {
    saveRulesOn(rulesEnabledCb.checked); rulesFeatBar.classList.toggle('off', !rulesEnabledCb.checked); highlightRows();
    toast(rulesEnabledCb.checked ? 'Markierung an' : 'Markierung aus. Deine Regeln bleiben gespeichert.', 'info');
  };
  const ruleViewBtn = $('.sfhl-rule-view');
  let ruleFlat = loadFlag('rules_flat');
  const showRuleView = () => { ruleViewBtn.textContent = ruleFlat ? 'Ansicht: Priorität' : 'Ansicht: Ordner'; };
  ruleViewBtn.onclick = () => { ruleFlat = !ruleFlat; saveFlag('rules_flat', ruleFlat); showRuleView(); renderRules(); };
  showRuleView();

  // Snippets-Toggle
  const snipFeatBar = panel.querySelector('.sfhl-snip-feat-bar');
  const snipEnabledCb = snipFeatBar.querySelector('.sfhl-snip-enabled');
  snipEnabledCb.checked = loadSnipOn();
  snipFeatBar.classList.toggle('off', !loadSnipOn());
  snipEnabledCb.onchange = () => {
    saveSnipOn(snipEnabledCb.checked); snipFeatBar.classList.toggle('off', !snipEnabledCb.checked);
    toast(snipEnabledCb.checked ? 'Snippets an' : 'Snippets aus. Deine Texte bleiben gespeichert.', 'info');
  };

  // ===== Export / Import / Sicherungen =====
  const NOT_IN_SNAPSHOT = new Set([LS_BACKUPS, LS_PANEL_W, LS_ALIVE, LS_REMIND]);
  function toolKeys() { return Object.keys(localStorage).filter(k => k.startsWith('sfhl_') && !NOT_IN_SNAPSHOT.has(k) && !k.endsWith('_defekt')); }
  function snapshotAll() { const o = {}; for (const k of toolKeys()) o[k] = localStorage.getItem(k); return o; }
  function restoreAll(snap) {
    for (const k of toolKeys()) if (!(k in snap)) localStorage.removeItem(k);
    for (const k of Object.keys(snap)) if (k.startsWith('sfhl_') && !NOT_IN_SNAPSHOT.has(k)) lsSet(k, String(snap[k]));
    reloadState();
  }
  // Führt eine große Änderung aus: vorher sichern, danach komplett rückgängig machbar.
  function undoable(reason, msg, change) {
    const snap = snapshotAll(); pushBackup(reason, snap);
    change(); reloadState();
    toast(msg, 'success', 9000, { label: 'Rückgängig', fn: () => { restoreAll(snap); toast('Rückgängig gemacht', 'success'); } });
  }
  // Alles neu aus dem Speicher lesen und anzeigen (nach Import, Reset, Änderung in anderem Tab)
  function reloadState() {
    _cachedPrefix = null; _caseLang = { url: '', at: 0, lang: '' };
    RULES = loadRules(); FOLDERS = loadFolders(); SNIPPETS = loadSnippets();
    syncSettingsUi(); renderRules(); renderSnippets(); renderDokuLinks(); renderBackups(); renderCaseCard();
    updateBadges(); updatePill(); updateVis(); restartRefresh(); rescanSoon();
  }

  const BACKUP_MAX = 3;
  const BACKUP_REASONS = { import: 'vor Import', team: 'vor Team-Stand', 'reset-all': 'vor „Alles zurücksetzen“', 'reset-rules': 'vor „Markierungen zurücksetzen“', 'reset-snips': 'vor „Snippets zurücksetzen“', restore: 'vor Wiederherstellung' };
  function loadBackups() { // auch Sicherungen aus 4.10–4.13 (Feld data fehlt dort) bleiben nutzbar
    try { const a = JSON.parse(localStorage.getItem(LS_BACKUPS) || '[]'); return Array.isArray(a) ? a.filter(x => x && typeof x === 'object') : []; }
    catch (e) { logErr('Sicherungen', e); return []; }
  }
  function backupData(b) {
    if (b.data) return b.data;
    const d = snapshotAll();
    if (Array.isArray(b.rules)) d[LS_CFG] = JSON.stringify(b.rules);
    if (Array.isArray(b.folders)) d[LS_FOLDERS] = JSON.stringify(b.folders);
    if (Array.isArray(b.snippets)) d[LS_SNIP] = JSON.stringify(b.snippets);
    if (b.prefix) d[LS_PREFIX] = b.prefix;
    if (b.username) d[LS_UNAME] = b.username;
    return d;
  }
  function pushBackup(reason, data = snapshotAll()) {
    const arr = [{ at: Date.now(), reason, data }, ...loadBackups()].slice(0, BACKUP_MAX);
    while (arr.length) { // bei vollem Speicher die älteste Sicherung verwerfen
      try { localStorage.setItem(LS_BACKUPS, JSON.stringify(arr)); break; } catch (e) { arr.pop(); if (!arr.length) logErr('Sicherung zu groß', e); }
    }
    renderBackups();
  }
  function listCount(raw) { return (parseList(raw || '[]', x => x) || []).length; }
  function renderBackups() {
    const box = $('.sfhl-backup-list'), arr = loadBackups(), pad = n => String(n).padStart(2, '0');
    box.innerHTML = arr.map((b, i) => {
      const d = new Date(b.at || 0), c = backupData(b);
      return `<div class="sfhl-bk-row"><span>${pad(d.getDate())}.${pad(d.getMonth() + 1)}. ${pad(d.getHours())}:${pad(d.getMinutes())} ${escH(BACKUP_REASONS[b.reason] || '')}<small>${listCount(c[LS_CFG])} Regeln, ${listCount(c[LS_SNIP])} Snippets</small></span><button type="button" class="sfhl-btn-sm" data-bk="${i}">Wiederherstellen</button></div>`;
    }).join('') || '<p class="sfhl-note">Noch keine. Vor jedem Import und Zurücksetzen wird automatisch gesichert, die letzten drei bleiben erhalten.</p>';
  }
  $('.sfhl-backup-list').addEventListener('click', async e => {
    const btn = e.target.closest('[data-bk]'); if (!btn) return;
    const b = loadBackups()[+btn.dataset.bk]; if (!b) return;
    if (await askConfirm('Sicherung wiederherstellen', 'Der jetzige Stand wird vorher gesichert.', 'Wiederherstellen')) {
      const data = backupData(b);
      undoable('restore', 'Sicherung wiederhergestellt', () => { for (const k of toolKeys()) localStorage.removeItem(k); for (const k in data) if (k.startsWith('sfhl_')) lsSet(k, String(data[k])); });
    }
  });

  function download(data, name) {
    const dt = new Date(), pad = n => String(n).padStart(2, '0');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    a.download = `${name}_${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}.txt`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  const noTeam = list => list.map(({ team, ...x }) => x);
  function doExport(mode = 'all') {
    if (mode === 'rules') download({ rules: noTeam(RULES), folders: FOLDERS }, 'sfhl_markierungen');
    else if (mode === 'snips') download({ snippets: noTeam(SNIPPETS), catOrder: loadCatOrder() }, 'sfhl_snippets');
    else if (mode === 'doku') download({ dokuLinks: noTeam(loadDokuLinks()), dokuCatOrder: loadDokuCatOrder() }, 'sfhl_doku_links');
    else {
      download({
        rules: RULES, snippets: SNIPPETS, folders: FOLDERS, dokuLinks: loadDokuLinks(), catOrder: loadCatOrder(), dokuCatOrder: loadDokuCatOrder(), prefix: loadPrefix(),
        settings: {
          defaultLang: loadLangSetting(), wrapOn: loadWrapOn(), wrapScope: loadWrapScope(), wrapAnrede: loadWrapAnrede(), wrapSignatur: loadWrapSignatur(),
          refreshSecs: loadRefreshSecs(), refreshOn: loadRefreshOn(), slaBlink: loadSla('blink'), slaSound: loadSla('sound'), slaNotify: loadSla('notify'),
          legend: loadLegendOn(), rowTag: loadFlag('row_tag'), dupes: loadFlag('dupes'), selRule: loadSelRuleOn(), btnPos: loadBtnPos(), dokuOn: loadDokuOn(), rulesOn: loadRulesOn(), snipOn: loadSnipOn(),
          fieldMap: loadFieldMap(), missingItems: localStorage.getItem('sfhl_missing_items') || '',
        },
        personal: { username: loadUname(), homeAddr: loadHomeAddr() },
      }, 'sfhl_mein_backup');
    }
    toast(mode === 'all' ? 'Backup gespeichert. Es enthält deinen Namen und deine Adresse, bitte nicht weitergeben.' : 'Exportiert', 'success');
  }

  // ----- Team-Datei: gemeinsamer Stand mit Version, eigene Einträge werden nie überschrieben -----
  const TEAM_KEYS = { rules: ['term', 'color', 'enabled', 'alarm', 'folder'], snippets: ['trigger', 'label', 'body', 'bodyEn', 'category'], dokuLinks: ['key', 'label', 'type', 'url', 'category'] };
  function contentHash(kind, e) {
    let h = 5381; const s = JSON.stringify(TEAM_KEYS[kind].map(k => (k === 'folder' ? folderName(e.folder) : e[k]) ?? ''));
    for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
    return h.toString(36);
  }
  function folderName(id) { return (FOLDERS.find(f => f.id === id) || {}).name || ''; }
  function loadTeams() { try { return JSON.parse(localStorage.getItem('sfhl_team') || '{}') || {}; } catch (e) { logErr('Team-Stand', e); return {}; } }
  async function exportTeam() {
    const teams = loadTeams(), last = teams._out || { name: '', version: 0 };
    const r = await dlg({ title: 'Datei für Kollegen', html: '<p>Enthält Regeln, Snippets und Doku-Links. Dein Name, deine Adresse und deine Einstellungen sind nicht dabei.</p>', fields: [{ key: 'name', label: 'Name des Teams', value: last.name, required: true, hint: 'Gleich lassen, damit Kollegen später nur die Änderungen bekommen.' }], buttons: [{ label: `Stand ${last.version + 1} speichern`, value: 'ok', primary: true }] });
    if (!r) return;
    const version = last.version + 1, name = r.values.name.slice(0, 60);
    // Kennung bleibt über Versionen und Weitergabe gleich
    const strip = list => list.map(({ team, favorite, view, viewLabel, ...e }) => ({ ...e, id: team && team.n === name ? team.tid : e.id }));
    download({ team: { name, version }, rules: strip(RULES), folders: FOLDERS, snippets: strip(SNIPPETS), dokuLinks: strip(loadDokuLinks()), catOrder: loadCatOrder(), dokuCatOrder: loadDokuCatOrder() }, 'sfhl_team_' + name.replace(/[^\wäöüß-]+/gi, '_'));
    teams._out = { name, version }; lsSet('sfhl_team', JSON.stringify(teams));
    toast('Team-Datei gespeichert', 'success');
  }
  // Rechnet aus, was der Team-Stand ändern würde, ohne etwas zu speichern.
  function planTeam(raw) {
    const n = raw.team.name, plan = { add: 0, upd: 0, del: 0, keep: 0, own: 0 };
    const folders = FOLDERS.slice(), fileFolders = new Map((raw.folders || []).map(f => [f.id, String(f.name || '')]));
    const localFolder = id => { const nm = fileFolders.get(id); if (!nm) return null; let f = folders.find(x => x.name === nm); if (!f) folders.push(f = { id: uid(), name: nm }); return f.id; };
    const hashIn = (kind, e) => { const keep = FOLDERS; FOLDERS = folders; try { return contentHash(kind, e); } finally { FOLDERS = keep; } };
    const merge = (kind, local, file, clean, same) => {
      const out = local.slice(), seen = new Set();
      for (const e of file) {
        const c = clean(e); if (!c) continue;
        const tid = String(e.id || ''); if (!tid) continue;
        seen.add(tid);
        c.team = { n, tid, h: hashIn(kind, c) };
        const i = out.findIndex(x => (x.team && x.team.n === n && x.team.tid === tid));
        if (i >= 0) {
          if (hashIn(kind, out[i]) !== out[i].team.h) plan.keep++;      // selbst angepasst
          else if (out[i].team.h !== c.team.h) { out[i] = { ...out[i], ...c, id: out[i].id, favorite: out[i].favorite }; plan.upd++; }
        } else if (out.some(x => same(x, c))) plan.own++;                 // eigener Eintrag bleibt
        else { out.push({ ...c, id: uid() }); plan.add++; }
      }
      return out.filter(x => { const gone = x.team && x.team.n === n && !seen.has(x.team.tid) && hashIn(kind, x) === x.team.h; if (gone) plan.del++; return !gone; });
    };
    if (Array.isArray(raw.rules)) plan.rules = merge('rules', RULES, raw.rules, e => e.term ? normRule({ term: e.term, color: e.color, enabled: e.enabled, alarm: e.alarm, folder: localFolder(e.folder) }) : null, (a, b) => norm(a.term).trim() === norm(b.term).trim());
    if (Array.isArray(raw.snippets)) plan.snippets = merge('snippets', SNIPPETS, raw.snippets, e => { const s = cleanSnippet(e); return s && normSnip(s); }, (a, b) => a.trigger.toLowerCase() === b.trigger.toLowerCase());
    if (Array.isArray(raw.dokuLinks)) plan.dokuLinks = merge('dokuLinks', loadDokuLinks(), raw.dokuLinks, cleanDoku, (a, b) => a.key.toLowerCase() === b.key.toLowerCase() && a.url === b.url);
    plan.folders = folders;
    return plan;
  }
  function addOrder(load, save, extra) { const o = load(); for (const c of (Array.isArray(extra) ? extra : []).map(String)) if (c && !o.includes(c)) o.push(c); save(o); }
  function applyTeam(raw, plan) {
    undoable('team', `Team-Stand ${raw.team.version} übernommen`, () => {
      FOLDERS = plan.folders; saveFolders();
      if (plan.rules) { RULES = plan.rules; saveRules(); }
      if (plan.snippets) { SNIPPETS = plan.snippets; saveSnippets(); addOrder(loadCatOrder, saveCatOrder, raw.catOrder); }
      if (plan.dokuLinks) { saveDokuLinks(plan.dokuLinks); addOrder(loadDokuCatOrder, saveDokuCatOrder, raw.dokuCatOrder); }
      const t = loadTeams(); t[raw.team.name] = Number(raw.team.version) || 0; lsSet('sfhl_team', JSON.stringify(t));
    });
  }

  function cleanSnippet(e) {
    const trigger = String(e.trigger || '').replace(/\s+/g, '').slice(0, 40);
    if (!trigger) return null;
    return { trigger, label: String(e.label || trigger).slice(0, 120), body: sanitizeHtml(String(e.body || '').slice(0, 50000)), bodyEn: sanitizeHtml(String(e.bodyEn || '').slice(0, 50000)), category: String(e.category || '').slice(0, 60), favorite: !!e.favorite, team: e.team };
  }
  function cleanDoku(e) {
    const d = { id: uid(), key: String(e.key || '').slice(0, 24), label: String(e.label || '').slice(0, 100), type: DOKU_TYPES.includes(e.type) ? e.type : 'root', url: String(e.url || '').slice(0, 500), category: String(e.category || '').slice(0, 60), enabled: e.enabled !== false, team: e.team };
    return isSafeDokuUrl(d.url) ? d : null;
  }
  const objs = a => (Array.isArray(a) ? a.filter(x => x && typeof x === 'object') : []);

  fileInput.onchange = async ev => {
    const file = ev.target.files?.[0]; if (!file) return;
    let raw;
    try { raw = JSON.parse(await file.text()); } catch (e) { logErr('Import', e); }
    if (!raw || typeof raw !== 'object') { toast('Die Datei ist kein gültiger Export.', 'warn'); return; }
    if (Array.isArray(raw)) raw = { rules: raw };
    for (const k of ['rules', 'folders', 'snippets', 'dokuLinks']) raw[k] = raw[k] ? objs(raw[k]) : undefined;
    const pl = (n, one, many) => `${n} ${n === 1 ? one : many}`;
    if (raw.team && raw.team.name) {
      raw.team = { name: String(raw.team.name).slice(0, 60), version: Number(raw.team.version) || 0 };
      const plan = planTeam(raw), have = loadTeams()[raw.team.name];
      const rows = [[plan.add, 'neu'], [plan.upd, 'geändert'], [plan.del, 'im Team entfernt'], [plan.keep, 'von dir angepasst, bleibt so'], [plan.own, 'hast du schon selbst, bleibt so']].filter(r => r[0]);
      const change = plan.add + plan.upd + plan.del;
      const older = have !== undefined && raw.team.version < have ? '<p><b>Achtung:</b> Diese Datei ist älter als dein Stand.</p>' : '';
      const r = await dlg({ title: `Team „${raw.team.name}“, Stand ${raw.team.version}`, html: `<p>${have === undefined ? 'Noch nicht übernommen.' : 'Du hast Stand ' + escH(have) + '.'}</p>${older}<ul>${rows.map(x => `<li>${x[0]} ${x[1]}</li>`).join('') || '<li>Keine Änderungen</li>'}</ul>`, buttons: change ? [{ label: 'Übernehmen', value: 'ok', primary: true }] : [], cancel: change ? 'Abbrechen' : 'Schließen' });
      if (r) applyTeam(raw, planTeam(raw));
      return;
    }
    const personal = raw.personal || { username: raw.username, homeAddr: raw.settings?.homeAddr }; // Dateien bis 4.15
    const nR = raw.rules?.length || 0, nS = raw.snippets?.length || 0, nD = raw.dokuLinks?.length || 0;
    const fields = [];
    if (nR) fields.push({ key: 'rules', type: 'checkbox', value: true, label: pl(nR, 'Regel', 'Regeln') });
    if (nS) fields.push({ key: 'snippets', type: 'checkbox', value: true, label: pl(nS, 'Snippet', 'Snippets') });
    if (nD) fields.push({ key: 'doku', type: 'checkbox', value: true, label: pl(nD, 'Doku-Link', 'Doku-Links') });
    if (raw.settings || raw.prefix) fields.push({ key: 'settings', type: 'checkbox', value: !!raw.settings, label: 'Einstellungen', hint: 'nur bei „Ersetzen“' });
    if (personal.username || personal.homeAddr) fields.push({ key: 'personal', type: 'checkbox', value: false, label: 'Name und Adresse', hint: 'nur bei „Ersetzen“ und nur aus deinem eigenen Backup' });
    if (!fields.length) { toast('Die Datei enthält nichts, was sich importieren lässt.', 'warn'); return; }
    const res = await dlg({ title: 'Datei importieren', fields, html: '<p><b>Hinzufügen</b> ergänzt nur, was dir fehlt. <b>Ersetzen</b> überschreibt die angekreuzten Bereiche.</p>', buttons: [{ label: 'Ersetzen', value: 'replace' }, { label: 'Hinzufügen', value: 'merge', primary: true }] });
    if (!res) return;
    if (!Object.values(res.values).some(Boolean)) { toast('Nichts angekreuzt.', 'info'); return; }
    try { res.btn === 'replace' ? importReplace(raw, res.values, personal) : importMerge(raw, res.values); }
    catch (e) { logErr('Import', e); toast('Import fehlgeschlagen. Unter „Automatische Sicherungen“ liegt der alte Stand.', 'warn', 6000); }
  };
  function importReplace(raw, sel, personal) {
    undoable('import', 'Import fertig', () => {
      if (sel.rules) { lsSet(LS_CFG, JSON.stringify(raw.rules.map(normRule))); lsSet(LS_FOLDERS, JSON.stringify((raw.folders || []).map(normFolder))); }
      if (sel.snippets) { lsSet(LS_SNIP, JSON.stringify(raw.snippets.map(cleanSnippet).filter(Boolean).map(normSnip))); if (Array.isArray(raw.catOrder)) saveCatOrder(raw.catOrder.map(String)); }
      if (sel.doku) { saveDokuLinks(raw.dokuLinks.map(cleanDoku).filter(Boolean)); if (Array.isArray(raw.dokuCatOrder)) saveDokuCatOrder(raw.dokuCatOrder.map(String)); }
      if (sel.settings) {
        const s = raw.settings || {}, bool = (v, f) => { if (typeof v === 'boolean') f(v); }, str = (v, f) => { if (typeof v === 'string' && v.length < 5000) f(v); };
        if (PREFIXES.includes(raw.prefix)) savePrefix(raw.prefix);
        if (['de', 'en', 'auto'].includes(s.defaultLang)) saveDefaultLang(s.defaultLang);
        bool(s.wrapOn, saveWrapOn); if (s.wrapScope) saveWrapScope(s.wrapScope === 'all' ? 'all' : 'mail');
        str(s.wrapAnrede, saveWrapAnrede); str(s.wrapSignatur, saveWrapSignatur);
        if (Number.isFinite(s.refreshSecs)) saveRefreshSecs(s.refreshSecs);
        bool(s.refreshOn, saveRefreshOn); bool(s.slaBlink, v => saveSla('blink', v)); bool(s.slaSound, v => saveSla('sound', v)); bool(s.slaNotify, v => saveSla('notify', v));
        bool(s.legend, saveLegendOn); bool(s.rowTag, v => saveFlag('row_tag', v)); bool(s.dupes, v => saveFlag('dupes', v)); bool(s.selRule, saveSelRuleOn);
        bool(s.dokuOn, saveDokuOn); bool(s.rulesOn, saveRulesOn); bool(s.snipOn, saveSnipOn);
        if (s.btnPos === 'header' || s.btnPos === 'floating') saveBtnPos(s.btnPos);
        if (s.fieldMap && typeof s.fieldMap === 'object') { const m = {}; for (const k in FIELD_DEFAULTS) if (s.fieldMap[k]) m[k] = String(s.fieldMap[k]).slice(0, 200); lsSet('sfhl_field_map_v1', JSON.stringify(m)); }
        str(s.missingItems, v => lsSet('sfhl_missing_items', v));
      }
      if (sel.personal) { if (personal.username) saveUname(personal.username); if (personal.homeAddr) saveHomeAddr(personal.homeAddr); }
    });
  }
  function importMerge(raw, sel) {
    let n = 0;
    const rules = RULES.slice(), folders = FOLDERS.slice(), snips = SNIPPETS.slice(), doku = loadDokuLinks();
    if (sel.rules) {
      const names = new Map((raw.folders || []).map(f => [f.id, String(f.name || '')])), have = new Set(rules.map(r => norm(r.term).trim()));
      for (const e of raw.rules) {
        const key = norm(e.term).trim(); if (!key || have.has(key)) continue;
        const nm = names.get(e.folder); let f = nm && folders.find(x => x.name === nm);
        if (nm && !f) folders.push(f = { id: uid(), name: nm });
        rules.push(normRule({ ...e, id: uid(), folder: f ? f.id : null, team: null })); have.add(key); n++;
      }
    }
    if (sel.snippets) {
      const have = new Set(snips.map(s => s.trigger.toLowerCase()));
      for (const e of raw.snippets) { const s = cleanSnippet(e); if (!s || have.has(s.trigger.toLowerCase())) continue; snips.push(normSnip({ ...s, id: uid() })); have.add(s.trigger.toLowerCase()); n++; }
    }
    if (sel.doku) {
      const key = d => d.key.toLowerCase() + '|' + d.url, have = new Set(doku.map(key));
      for (const e of raw.dokuLinks) { const d = cleanDoku(e); if (!d || have.has(key(d))) continue; doku.push(d); have.add(key(d)); n++; }
    }
    if (!n) { toast('Nichts Neues, alle Einträge sind schon vorhanden.', 'info'); return; }
    undoable('import', n === 1 ? '1 Eintrag hinzugefügt' : n + ' Einträge hinzugefügt', () => {
      if (sel.rules) { FOLDERS = folders; saveFolders(); RULES = rules; saveRules(); }
      if (sel.snippets) { SNIPPETS = snips; saveSnippets(); addOrder(loadCatOrder, saveCatOrder, raw.catOrder); }
      if (sel.doku) { saveDokuLinks(doku); addOrder(loadDokuCatOrder, saveDokuCatOrder, raw.dokuCatOrder); }
    });
  }

  // Änderungen aus anderen Browser-Tabs übernehmen
  let _syncTimer = null, _renderPending = false;
  const editingInPanel = () => panel.contains(document.activeElement) && document.activeElement.matches('input:not([type=checkbox]),textarea,select,[contenteditable]');
  window.addEventListener('storage', e => {
    if (e.key !== null && !String(e.key).startsWith('sfhl_')) return;
    if (/^sfhl_(panel_width|alarm|reminders)/.test(e.key || '')) { if (/reminders/.test(e.key)) renderCaseCard(); return; }
    clearTimeout(_syncTimer);
    _syncTimer = setTimeout(() => { if (editingInPanel()) _renderPending = true; else reloadState(); }, 150);
  });
  panel.addEventListener('focusout', () => setTimeout(() => { if (_renderPending && !editingInPanel()) { _renderPending = false; reloadState(); } }, 250));

  // Trefferstatistik: wie viele Zeilen der aktuellen Liste trifft jede Regel
  // (unabhängig von Priorität/first-wins). 3s-Cache, damit die Regel-Suche beim Tippen
  // nicht pro Tastendruck O(Regeln × Zeilen) rechnet.
  let _hitCache = null, _hitCacheAt = 0;
  function computeRuleHits(force) {
    if (!force && Date.now() - _hitCacheAt < 3000) return _hitCache;
    _hitCacheAt = Date.now(); _hitCache = null;
    if (!_ready || !isCaseListPage()) return null;
    const rows = getRows(); if (!rows.length) return null;
    const read = rowReader(), texts = rows.map(read), map = new Map();
    for (const r of RULES) if (r.enabled && r.term && ruleInView(r)) map.set(r.id, texts.filter(x => matchesRule(x.txt, r.term, x.cols)).length);
    return (_hitCache = map);
  }

  // Build a single rule row DOM element
  // FIX #12: enabledWithTerm als Parameter — kein O(n) RULES.filter mehr pro Zeile
  function makeRuleRow(item, enabledWithTerm, hitMap) {
    const row = document.createElement('div');
    row.className = 'sfhl-row' + (item.enabled ? '' : ' disabled');
    row.dataset.ruleId = item.id; row.dataset.folderId = item.folder || ''; row.draggable = true; row.style.borderLeftColor = item.color;
    const eye = item.enabled
      ? '<svg viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>'
      : '<svg viewBox="0 0 24 24"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';
    const prio = (item.enabled && item.term) ? enabledWithTerm.indexOf(item) + 1 : 0;
    // v4.6.5: Prio als Eingabefeld \u2014 Zahl eintippen sortiert die Regel global um.
    // L\u00f6st das Priorisieren, wenn Regeln in Ordnern stecken (Drag \u00fcber Ordnergrenzen
    // hinweg \u00e4ndert sonst die Ordnerzugeh\u00f6rigkeit statt nur die Reihenfolge).
    const prioBadge = prio > 0
      ? `<input type="text" inputmode="numeric" class="sfhl-rule-prio-inp" value="${prio}" title="Priorit\u00e4t ${prio} von ${enabledWithTerm.length} \u2014 Zahl \u00e4ndern + Enter sortiert um (1 = wird zuerst gepr\u00fcft)">`
      : `<div class="sfhl-rule-prio" title="Inaktiv \u2014 Regel ist deaktiviert oder leer">\u2013</div>`;
    const col = safeColor(item.color);
    const hits = (hitMap && item.enabled && item.term) ? hitMap.get(item.id) : null;
    const hitBadge = (typeof hits === 'number' && hits > 0) ? `<span class="sfhl-hits" title="${hits} Zeile(n) in der aktuellen Liste treffen (unabh\u00e4ngig von Priorit\u00e4t)">${hits}</span>` : '';
    const bell = '<svg viewBox="0 0 24 24"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>';
    const alarmBtn = `<div aria-pressed="${!!item.alarm}" class="sfhl-ra ${item.alarm?'alarm-on':'alarm-off'} sfhl-alarm-rule" role="button" title="${item.alarm?'Alarm an: meldet neue Treffer dieser Regel':'Alarm aus, klicken zum Einschalten'}">${bell}</div>`;
    const fName = ruleFlat && item.folder ? folderName(item.folder) : '';
    const folderTag = fName ? `<span class="sfhl-tag" title="Ordner">${escH(fName)}</span>` : '';
    const viewTag = item.view ? `<span class="sfhl-tag" title="Gilt nur in dieser Listenansicht">${escH(item.viewLabel)}</span>` : '';
    row.innerHTML = `<div class="sfhl-grip"><svg viewBox="0 0 24 24"><line x1="8" y1="6" x2="16" y2="6"/><line x1="8" y1="12" x2="16" y2="12"/><line x1="8" y1="18" x2="16" y2="18"/></svg></div>${prioBadge}<input type="text" value="${escH(item.term)}" title="${escH(item.term)}" class="sfhl-r-term"><div class="sfhl-sw" title="Farbe ändern" data-color="${col}"><div class="sfhl-sw-fill" style="background:${col}"></div><input type="color" value="${col}" class="sfhl-r-color"></div><div class="sfhl-row-acts">${hitBadge}${folderTag}${viewTag}${alarmBtn}<div class="sfhl-ra ${item.enabled?'toggle-on':'toggle-off'} sfhl-toggle-rule" role="button" aria-pressed="${item.enabled}" title="${item.enabled?'Regel ist an, klicken zum Ausschalten':'Regel ist aus, klicken zum Einschalten'}">${eye}</div><div class="sfhl-ra sfhl-rule-more" role="button" title="Mehr: Ordner, Ansicht, Löschen"><svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg></div></div>`;
    return row;
  }

  // Render rules list with folder grouping
  function renderRules() {
    listEl.innerHTML = '';
    const filtered = ruleSearch ? RULES.filter(r => norm(r.term).includes(ruleSearch)) : RULES;
    if (RULES.length === 0) {
      listEl.innerHTML = `<div class="sfhl-empty"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg><p class="sfhl-empty-title">Noch keine Regeln</p><p class="sfhl-empty-sub">Erstelle eine Regel um Zeilen in Case-Listen farbig hervorzuheben.</p></div>`;
      updateBadges(); return;
    }
    if (ruleSearch && filtered.length === 0) {
      listEl.innerHTML = `<div class="sfhl-empty"><svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg><p class="sfhl-empty-title">Keine Treffer</p><p class="sfhl-empty-sub">Kein Begriff passt zu „${escH(ruleSearch)}".</p></div>`;
      updateBadges(); return;
    }
    // FIX #12: einmalig berechnen, nicht O(n) pro Zeile
    const enabledWithTerm = RULES.filter(r => r.enabled && r.term);
    const hitMap = computeRuleHits(); // Trefferstatistik (null außerhalb von Case-Listen)
    // Regeln mit unbekanntem Ordner (z.B. nach Import) erscheinen unter „Ohne Ordner“ statt zu verschwinden
    const known = new Set(FOLDERS.map(f => f.id));
    const ungrouped = ruleFlat ? filtered : filtered.filter(r => !known.has(r.folder));

    // Ungrouped section header (only when folders exist)
    if (FOLDERS.length > 0 && !ruleFlat) {
      const uh = document.createElement('div');
      uh.className = 'sfhl-ungrouped-hdr';
      uh.innerHTML = '<svg viewBox="0 0 24 24" style="width:12px;height:12px;stroke:currentColor;fill:none;stroke-width:2"><path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><polyline points="13 2 13 9 20 9"/></svg> Ohne Ordner';
      listEl.appendChild(uh);
    }
    const ub = document.createElement('div'); ub.className = 'sfhl-ungrouped-body'; ub.dataset.folderId = '';
    for (const item of ungrouped) ub.appendChild(makeRuleRow(item, enabledWithTerm, hitMap));
    listEl.appendChild(ub);

    // Folders
    for (const folder of ruleFlat ? [] : FOLDERS) {
      const fRules = filtered.filter(r => r.folder === folder.id);
      // FIX v4.6.4: Bei aktiver Suche Ordner immer aufklappen — sonst sind Treffer
      // in zugeklappten Ordnern unsichtbar und die Suche wirkt kaputt.
      const isCollapsed = !ruleSearch && collapsedFolders.has(folder.id);
      const fh = document.createElement('div');
      fh.className = 'sfhl-folder-hdr' + (isCollapsed ? ' collapsed' : '');
      fh.dataset.folderId = folder.id;
      fh.innerHTML = `<svg class="sfhl-chev" viewBox="0 0 24 24"><polyline points="6 9 12 15 18 9"/></svg><svg viewBox="0 0 24 24" style="width:13px;height:13px;stroke:currentColor;fill:none;stroke-width:2;flex-shrink:0"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg><span class="sfhl-folder-name">${escH(folder.name)}</span><span class="sfhl-folder-count">${fRules.length}</span><span class="sfhl-mv sfhl-folder-up" role="button" title="Ordner nach oben">\u25b2</span><span class="sfhl-mv sfhl-folder-down" role="button" title="Ordner nach unten">\u25bc</span><span class="sfhl-folder-del" role="button" title="Ordner l\u00f6schen"><svg viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg></span>`;
      listEl.appendChild(fh);
      const fb = document.createElement('div');
      fb.className = 'sfhl-folder-body' + (isCollapsed ? ' collapsed' : '');
      fb.dataset.folderId = folder.id;
      for (const item of fRules) fb.appendChild(makeRuleRow(item, enabledWithTerm, hitMap));
      listEl.appendChild(fb);
    }
    a11y(listEl);
    updateBadges();
  }

  // v4.6.5: Regel per eingetippter Prio-Zahl global umsortieren. target = gewünschte
  // Position unter den aktiven Regeln (1-basiert); die Regel wird im RULES-Array direkt
  // vor die Regel geschoben, die aktuell an dieser Position steht. Ordnerzugehörigkeit
  // bleibt unverändert — nur die Prüf-Reihenfolge ändert sich.
  function setRulePriority(ruleId, target) {
    const rule = RULES.find(r => r.id === ruleId); if (!rule) return;
    const others = RULES.filter(r => r.enabled && r.term && r.id !== ruleId);
    const pos = Math.max(1, Math.min(Math.round(target) || 1, others.length + 1));
    RULES = RULES.filter(r => r.id !== ruleId);
    if (pos > others.length) {
      const last = others[others.length - 1];
      RULES.splice(last ? RULES.indexOf(last) + 1 : RULES.length, 0, rule);
    } else {
      RULES.splice(RULES.indexOf(others[pos - 1]), 0, rule);
    }
    saveRules(); renderRules(); rescanSoon();
    toast('Priorität: #' + pos, 'info', 1500);
  }
  // Rules event delegation
  listEl.addEventListener('change', e => {
    const item = RULES.find(x=>x.id===e.target.closest('.sfhl-row')?.dataset.ruleId); if(!item) return;
    if(e.target.matches('.sfhl-r-term')){item.term=e.target.value;e.target.title=e.target.value;saveRules();rescanSoon();if(invalidRegexIn(item.term).length)toast('Der Ausdruck zwischen den / / ist fehlerhaft. Die Regel sucht jetzt nach dem reinen Text.','warn',4500);}
    if(e.target.matches('.sfhl-rule-prio-inp')){const n=parseInt(e.target.value,10);if(Number.isFinite(n))setRulePriority(item.id,n);else renderRules();}
  });
  // Enter im Prio-Feld bestätigt sofort (change feuert sonst erst beim Verlassen)
  listEl.addEventListener('keydown', e => {
    if (e.target.matches('.sfhl-rule-prio-inp') && e.key === 'Enter') { e.preventDefault(); e.target.blur(); }
  });
  listEl.addEventListener('click', e => {
    // v4.6.5: Ordner per Pfeil nach oben/unten sortieren
    const mvF = e.target.closest('.sfhl-folder-up,.sfhl-folder-down');
    if (mvF) {
      const fid = mvF.closest('.sfhl-folder-hdr')?.dataset.folderId;
      const i = FOLDERS.findIndex(f => f.id === fid);
      const j = mvF.classList.contains('sfhl-folder-up') ? i - 1 : i + 1;
      if (i >= 0 && j >= 0 && j < FOLDERS.length) {
        [FOLDERS[i], FOLDERS[j]] = [FOLDERS[j], FOLDERS[i]];
        saveFolders(); renderRules();
      }
      return;
    }
    // Folder header toggle (not del button)
    const fhdr = e.target.closest('.sfhl-folder-hdr');
    if (fhdr && !e.target.closest('.sfhl-folder-del')) {
      const fid = fhdr.dataset.folderId;
      if (collapsedFolders.has(fid)) collapsedFolders.delete(fid); else collapsedFolders.add(fid);
      fhdr.classList.toggle('collapsed', collapsedFolders.has(fid));
      const fb = fhdr.nextElementSibling; if (fb) fb.classList.toggle('collapsed', collapsedFolders.has(fid));
      return;
    }
    // Folder delete
    const fdel = e.target.closest('.sfhl-folder-del');
    if (fdel) {
      const fid = fdel.closest('.sfhl-folder-hdr')?.dataset.folderId; if (!fid) return;
      const oldF = FOLDERS.slice(), inside = RULES.filter(r => r.folder === fid).map(r => r.id);
      RULES.forEach(r => { if (r.folder === fid) r.folder = null; });
      FOLDERS = FOLDERS.filter(f => f.id !== fid);
      saveFolders(); saveRules(); renderRules();
      toast(inside.length ? 'Ordner gelöscht, die Regeln bleiben erhalten' : 'Ordner gelöscht', 'info', 6000, { label: 'Rückgängig', fn: () => {
        FOLDERS = oldF.filter(f => f.id === fid || FOLDERS.some(x => x.id === f.id)); saveFolders();
        RULES.forEach(r => { if (inside.includes(r.id)) r.folder = fid; }); saveRules(); renderRules();
      } });
      return;
    }
    const more = e.target.closest('.sfhl-rule-more');
    if (more) { ruleMenu(more.closest('.sfhl-row')?.dataset.ruleId); return; }
    const alm = e.target.closest('.sfhl-alarm-rule'); if(alm){const item=RULES.find(x=>x.id===alm.closest('.sfhl-row')?.dataset.ruleId);if(item){const on=item.alarm=!item.alarm;saveRules();renderRules();rescanSoon();toast(on?'Alarm für diese Regel an':'Alarm für diese Regel aus','info');}return;}
    const tgl = e.target.closest('.sfhl-toggle-rule'); if(tgl){const item=RULES.find(x=>x.id===tgl.closest('.sfhl-row')?.dataset.ruleId);if(item){item.enabled=!item.enabled;saveRules();renderRules();rescanSoon();}return;}
  });

  function deleteRule(id) {
    const idx = RULES.findIndex(x => x.id === id); if (idx < 0) return;
    const [removed] = RULES.splice(idx, 1);
    saveRules(); renderRules(); rescanSoon();
    toast('Regel gelöscht', 'info', 6000, { label: 'Rückgängig', fn: () => { RULES.splice(Math.min(idx, RULES.length), 0, removed); saveRules(); renderRules(); rescanSoon(); } });
  }
  // Seltene Aktionen einer Regel. Ordner wechseln geht damit auch ohne Maus.
  async function ruleMenu(id) {
    const item = RULES.find(x => x.id === id); if (!item) return;
    const onList = isCaseListView(), view = item.view || (onList ? currentView() : ''), label = item.view ? item.viewLabel : onList ? currentViewLabel() : '';
    const res = await dlg({
      title: item.term.slice(0, 60) || 'Regel',
      fields: [
        { key: 'folder', type: 'select', label: 'Ordner', value: item.folder || '', options: [['', 'Ohne Ordner'], ...FOLDERS.map(f => [f.id, f.name])] },
        { key: 'view', type: 'checkbox', value: !!item.view, disabled: !view, label: view ? `Nur in der Ansicht „${label}“` : 'Nur in einer Listenansicht', hint: view ? '' : 'Dafür zuerst die gewünschte Case-Liste öffnen' },
      ],
      buttons: [{ label: 'Löschen', value: 'del', danger: true }, { label: 'Übernehmen', value: 'ok', primary: true }],
    });
    if (!res) return;
    if (res.btn === 'del') { deleteRule(id); return; }
    const now = RULES.find(x => x.id === id); if (!now) return;
    now.folder = res.values.folder || null;
    if (res.values.view) { now.view = view; now.viewLabel = label; } else { delete now.view; delete now.viewLabel; }
    saveRules(); renderRules(); rescanSoon();
  }

  // Drag & Drop (mit Ordner-Drop-Support)
  listEl.addEventListener('dragstart', e => {
    const r = e.target.closest('.sfhl-row'); if (!r) return;
    dragSrcId = r.dataset.ruleId;
    r.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', dragSrcId);
  });
  listEl.addEventListener('dragend', e => {
    const r = e.target.closest('.sfhl-row'); if (r) r.classList.remove('dragging');
    listEl.querySelectorAll('.drag-over-top,.drag-over-bot,.drag-over-folder').forEach(el => el.classList.remove('drag-over-top','drag-over-bot','drag-over-folder'));
    dragSrcId = null;
  });
  listEl.addEventListener('dragover', e => {
    e.preventDefault(); e.dataTransfer.dropEffect = 'move';
    listEl.querySelectorAll('.drag-over-top,.drag-over-bot,.drag-over-folder').forEach(el => el.classList.remove('drag-over-top','drag-over-bot','drag-over-folder'));
    const fhdr = e.target.closest('.sfhl-folder-hdr');
    if (fhdr) { fhdr.classList.add('drag-over-folder'); return; }
    const ub = e.target.closest('.sfhl-ungrouped-body,.sfhl-ungrouped-hdr');
    if (ub && !e.target.closest('.sfhl-row')) { listEl.querySelector('.sfhl-ungrouped-body')?.classList.add('drag-over-folder'); return; }
    const r = e.target.closest('.sfhl-row'); if (!r || r.dataset.ruleId === dragSrcId) return;
    const rect = r.getBoundingClientRect(); r.classList.add(e.clientY < rect.top + rect.height / 2 ? 'drag-over-top' : 'drag-over-bot');
  });
  listEl.addEventListener('drop', e => {
    e.preventDefault();
    listEl.querySelectorAll('.drag-over-top,.drag-over-bot,.drag-over-folder').forEach(el => el.classList.remove('drag-over-top','drag-over-bot','drag-over-folder'));
    if (!dragSrcId) return;
    const srcItem = RULES.find(x => x.id === dragSrcId); if (!srcItem) return;
    // Drop on folder header → in diesen Ordner verschieben
    const fhdr = e.target.closest('.sfhl-folder-hdr');
    if (fhdr && !e.target.closest('.sfhl-folder-del')) {
      srcItem.folder = fhdr.dataset.folderId || null; saveRules(); renderRules(); rescanSoon(); toast('In Ordner verschoben', 'info'); return;
    }
    // Drop on ungrouped area → aus Ordner entfernen
    const ub = !ruleFlat && e.target.closest('.sfhl-ungrouped-body,.sfhl-ungrouped-hdr');
    if (ub && !e.target.closest('.sfhl-row')) {
      srcItem.folder = null; saveRules(); renderRules(); rescanSoon(); toast('Aus Ordner entfernt', 'info'); return;
    }
    // Drop on rule row → reorder + ggf. Ordner wechseln
    const r = e.target.closest('.sfhl-row'); if (!r) return;
    const tid = r.dataset.ruleId; if (dragSrcId === tid) return;
    const si = RULES.findIndex(x => x.id === dragSrcId), ti = RULES.findIndex(x => x.id === tid);
    if (si < 0 || ti < 0) return;
    if (!ruleFlat) srcItem.folder = RULES[ti].folder || null; // Ordner des Ziels übernehmen, außer in der Ansicht nach Priorität
    const [m] = RULES.splice(si, 1);
    const newTi = RULES.findIndex(x => x.id === tid);
    const rect = r.getBoundingClientRect();
    RULES.splice(e.clientY < rect.top + rect.height / 2 ? newTi : newTi + 1, 0, m);
    saveRules(); renderRules(); rescanSoon(); toast('Reihenfolge ge\u00e4ndert', 'info');
  });
  renderRules();

  // Ordner-Erstellen Button
  $('.sfhl-folder-add-btn').onclick = async () => {
    const name = (await askText('Neuer Ordner', 'Name')).slice(0, 60);
    if (!name) return;
    FOLDERS.push({ id: uid(), name });
    saveFolders(); renderRules(); toast('Ordner erstellt', 'success');
  };

