// ==UserScript==
// @name         Salesforce List Markierung + Snippets
// @namespace    https://github.com/tJ-ek0/Tampermonkey-Salesforce-tools
// @version      5.0.0
// @description  Markiert Case-Listen farblich + Textbausteine mit Trigger, Platzhaltern, Rich-Text. Drag&Drop, Farbpalette, Auto-Refresh. UND/NICHT/Regex-Regeln, Clipboard-Kopie. DOM-basierte Platzhalter.
// @author       Tobias Jurgan
// @license      MIT
// @match        https://*.lightning.force.com/lightning/*
// @grant        none
// @run-at       document-end
// @noframes
// @homepageURL  https://github.com/tJ-ek0/Tampermonkey-Salesforce-tools
// @supportURL   https://github.com/tJ-ek0/Tampermonkey-Salesforce-tools/issues
// @downloadURL  https://raw.githubusercontent.com/tJ-ek0/Tampermonkey-Salesforce-tools/main/sfautorefreshhighlights.user.js
// @updateURL    https://raw.githubusercontent.com/tJ-ek0/Tampermonkey-Salesforce-tools/main/sfautorefreshhighlights.user.js
// ==/UserScript==

(function () {
  'use strict';
  // Nicht in iframes ausführen (Hauptseite handhabt iframes via doAttachToDoc)
  if (window !== window.top) return;
  const VERSION = '5.0.0';
  let _ready = false; // erst nach vollständigem Laden aktiv werden
  console.log('[SFHL] v' + VERSION + ' gestartet');


  // ===== Storage Keys =====
  const LS_CFG      = 'sfhl_config_v4';
  const LS_CFG_OLD  = 'sfhl_config_v3';
  const LS_REFRESH  = 'sfhl_refresh_secs_v1';
  const LS_REF_ON   = 'sfhl_refresh_enabled';
  const LS_PANEL_W  = 'sfhl_panel_width';
  const LS_SNIP     = 'sfhl_snippets_v1';
  const LS_PREFIX   = 'sfhl_snip_prefix';
  const LS_UNAME    = 'sfhl_snip_username';
  const LS_FOLDERS  = 'sfhl_rule_folders_v1';
  const LS_SNIP_VER  = 'sfhl_snip_defaults_ver';
  const LS_DATA_VER  = 'sfhl_data_version';    // Migrations-Version
  const LS_WRAP_ON   = 'sfhl_wrap_enabled';    // Auto-Wrap an/aus
  const LS_WRAP_ANR  = 'sfhl_wrap_anrede';     // Trigger des Anrede-Snippets
  const LS_WRAP_SIG  = 'sfhl_wrap_signatur';   // Trigger des Signatur-Snippets
  const LS_DEF_LANG  = 'sfhl_default_language'; // 'de', 'en' oder 'auto' (aus dem Case)
  const LS_ALIVE     = 'sfhl_alarm_alive';     // Lebenszeichen: in einem Tab läuft die Überwachung
  const LS_REMIND    = 'sfhl_reminders_v1';    // Wiedervorlagen, nur Case-ID und Uhrzeit
  const LS_BACKUPS   = 'sfhl_backups_v1'; // automatische Sicherungen (max. 3)

  // ===== Helpers =====
  function uid() { return 'k' + Math.random().toString(36).slice(2, 10); }
  // Fehler nicht still verschlucken: die letzten 30 stehen in der Diagnose (Einstellungen).
  const _errLog = [];
  function logErr(where, e) {
    _errLog.push(new Date().toLocaleTimeString('de-DE') + ' ' + where + ': ' + String((e && e.message) || e).slice(0, 160));
    if (_errLog.length > 30) _errLog.shift();
  }
  // localStorage-Schreibfehler (Quota) sichtbar machen. toast() existiert erst später.
  function lsSet(key, val) {
    try { localStorage.setItem(key, val); return true; }
    catch (e) {
      logErr('Speichern ' + key, e);
      try { toast('Speichern fehlgeschlagen. Ist der Browserspeicher voll? Bitte ein Backup exportieren.', 'warn', 8000); } catch { /* UI noch nicht bereit */ }
      return false;
    }
  }
  function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
  function norm(s) { return (s || '').toString().toLowerCase(); }
  function escH(s) { return String(s).replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m])); }
  // SECURITY: Farbwerte aus localStorage/Import landen unescaped in innerHTML-Templates —
  // nur valide Hex-Farben durchlassen, sonst Default.
  function safeColor(c, fallback = '#ffffcc') { return /^#[0-9a-fA-F]{3,8}$/.test(String(c || '')) ? c : fallback; }

  // FIX #1: Semantischer Versionsvergleich statt String-Vergleich
  function semverLt(a, b) {
    const pa = String(a).split('.').map(Number), pb = String(b).split('.').map(Number);
    for (let i = 0; i < 3; i++) { if ((pa[i]||0) !== (pb[i]||0)) return (pa[i]||0) < (pb[i]||0); }
    return false;
  }

  // Daten-Version für Migrationen + Default-Snippet-Merge (sfhl_data_version, sfhl_snip_defaults_ver).
  // ACHTUNG: Bewusst von VERSION entkoppelt — historisch steht sie auf 4.9.0 und läuft der
  // Skript-Version voraus. Bei neuen Migrationen oder neuen Default-Snippets HIER erhöhen
  // (muss semver-größer als der gespeicherte Wert sein), NICHT an @version koppeln.
  const DATA_VERSION = '4.9.0';

  // v4.14.0: Backup-Reminder entfernt — verwaiste Keys aus Alt-Installationen löschen
  try { localStorage.removeItem('sfhl_last_export'); localStorage.removeItem('sfhl_backup_hint_at'); } catch {}

  const PREFIXES = [';;', '//', '::', '!!', '@@'];

  // HTML Sanitizer (whitelist-based)
  const SAFE_TAGS = new Set(['b','i','u','s','strike','a','br','p','div','ul','ol','li','strong','em','span']);
  const DROP_TAGS = new Set(['script','style','template','noscript','title','iframe','object']);
  // Unbekannte Block-Elemente (z.B. aus Word) werden zu <div>, damit Zeilen getrennt bleiben.
  const BLOCK_TAGS = new Set(['h1','h2','h3','h4','h5','h6','tr','section','article','blockquote','pre','header','footer']);
  const SAFE_ATTRS = { a: new Set(['href','target','title']), span: new Set(['style']) };
  // FIX #14 (Security): Allowlist für href-Protokolle statt nur javascript:-Blocklist
  const SAFE_PROTOCOLS = new Set(['https:', 'http:', 'mailto:', 'tel:']);
  // SECURITY: style-Attribut auf harmlose Text-Properties beschränken —
  // verhindert url()-Exfiltration, position:fixed-Overlays etc.
  const SAFE_STYLE_PROPS = new Set(['color','background-color','font-weight','font-style','font-size','font-family','text-decoration']);
  function sanitizeStyle(value) {
    return String(value).split(';').map(decl => {
      const i = decl.indexOf(':');
      if (i < 0) return '';
      const prop = decl.slice(0, i).trim().toLowerCase();
      const val  = decl.slice(i + 1).trim();
      if (!SAFE_STYLE_PROPS.has(prop)) return '';
      if (/url\s*\(|expression|javascript|@import/i.test(val)) return '';
      return prop + ':' + val;
    }).filter(Boolean).join(';');
  }
  function sanitizeHtml(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    function clean(node) {
      const children = Array.from(node.childNodes);
      for (const ch of children) {
        if (ch.nodeType === 3) continue; // text node OK
        if (ch.nodeType !== 1) { ch.remove(); continue; }
        const tag = ch.tagName.toLowerCase();
        if (DROP_TAGS.has(tag)) { ch.remove(); continue; }
        if (!SAFE_TAGS.has(tag)) {
          clean(ch);
          if (BLOCK_TAGS.has(tag)) { const d = doc.createElement('div'); d.append(...ch.childNodes); ch.replaceWith(d); }
          else ch.replaceWith(...ch.childNodes);
          continue;
        }
        const allowed = SAFE_ATTRS[tag] || new Set();
        for (const attr of Array.from(ch.attributes)) {
          if (!allowed.has(attr.name)) { ch.removeAttribute(attr.name); continue; }
          if (attr.name === 'href') {
            try {
              const proto = new URL(attr.value, location.href).protocol;
              if (!SAFE_PROTOCOLS.has(proto)) { ch.removeAttribute(attr.name); continue; }
            } catch { ch.removeAttribute(attr.name); continue; }
          }
          if (attr.name === 'style') {
            const cleaned = sanitizeStyle(attr.value);
            if (cleaned) ch.setAttribute('style', cleaned);
            else { ch.removeAttribute(attr.name); continue; }
          }
        }
        clean(ch);
      }
    }
    clean(doc.body);
    return doc.body.innerHTML;
  }

  // Der Editor erzeugt bei Enter <div>-Absätze. Beim Einfügen zählen aber nur <br>, sonst kleben
  // Zeilen zusammen. Diese Funktion wandelt Absätze so in <br>, wie sie der Browser anzeigt.
  // lists:false macht aus Listen Textzeilen ("• Punkt"), für Felder ohne Listen-Unterstützung.
  function flattenBlocks(html, { lists = true } = {}) {
    const src = new DOMParser().parseFromString(html, 'text/html').body;
    const out = document.implementation.createHTMLDocument('').createElement('div');
    const mk = tag => out.ownerDocument.createElement(tag);
    const isBlock = n => !!n && n.nodeType === 1 && /^(DIV|P|UL|OL|LI)$/.test(n.tagName);
    const run = (root, target0) => {
      let need = false, needIsBr = false, open = false; // offener Umbruch / Text in der aktuellen Zeile
      const flush = t => { if (need) { t.appendChild(mk('br')); need = needIsBr = false; } };
      const br = t => { flush(t); need = needIsBr = true; open = false; };
      const blockEdge = () => { if (open) { need = true; open = false; } };
      const text = (t, s) => { if (s) { flush(t); t.appendChild(out.ownerDocument.createTextNode(s)); open = true; } };
      const walk = (n, t) => {
        if (n.nodeType === 3) {
          const s = n.nodeValue;
          if (/^\s*$/.test(s) && s.includes('\n') && (isBlock(n.previousSibling) || isBlock(n.nextSibling))) return;
          s.split('\n').forEach((line, i) => { if (i) br(t); text(t, line); });
          return;
        }
        if (n.nodeType !== 1) return;
        const tag = n.tagName;
        if (tag === 'BR') { br(t); return; }
        if (tag === 'DIV' || tag === 'P') { blockEdge(); n.childNodes.forEach(c => walk(c, t)); blockEdge(); return; }
        if (tag === 'UL' || tag === 'OL') {
          if (lists) {
            if (needIsBr) flush(t);
            need = needIsBr = open = false;
            const l = mk(tag.toLowerCase());
            for (const li of n.children) { const x = mk('li'); run(li, x); l.appendChild(x); }
            t.appendChild(l);
          } else {
            [...n.children].forEach((li, i) => { blockEdge(); text(t, tag === 'OL' ? (i + 1) + '. ' : '\u2022 '); li.childNodes.forEach(c => walk(c, t)); });
            blockEdge();
          }
          return;
        }
        if (tag === 'LI') { blockEdge(); n.childNodes.forEach(c => walk(c, t)); blockEdge(); return; }
        const el = n.cloneNode(false); const keep = out.ownerDocument.importNode(el, false);
        flush(t); t.appendChild(keep); n.childNodes.forEach(c => walk(c, keep));
      };
      root.childNodes.forEach(c => walk(c, target0));
      if (needIsBr) flush(target0); // bewusst gesetzter Umbruch am Ende bleibt
    };
    run(src, out);
    return out.innerHTML;
  }

  // Markdown-Links [text](url) → <a>. Eingabe ist bereits HTML, daher nur Anführungszeichen maskieren.
  function resolveLinks(html) {
    return html.replace(/\[([^\]<>]+)\]\(((?:https?:|mailto:|tel:)[^)\s<>]+)\)/gi, (_, label, url) => `<a href="${url.replace(/"/g, '&quot;')}" target="_blank" rel="noopener">${label}</a>`);
  }

  // ===== Color Presets =====
  const COLOR_PRESETS = [
    { hex:'#E6FFE6', name:'Gr\u00fcn' },    { hex:'#FFCCCC', name:'Rot' },     { hex:'#FFFFCC', name:'Gelb' },    { hex:'#FFE5CC', name:'Orange' },  { hex:'#E6F0FF', name:'Blau' },
    { hex:'#D6F5D6', name:'Gr\u00fcn+' },   { hex:'#FFB3B3', name:'Rot+' },    { hex:'#FFF0A0', name:'Gelb+' },   { hex:'#FFD0A0', name:'Orange+' }, { hex:'#CCE0FF', name:'Blau+' },
    { hex:'#F0E6FF', name:'Lila' },    { hex:'#E6FFFA', name:'T\u00fcrkis' },  { hex:'#FFE6F0', name:'Pink' },    { hex:'#FFF5E6', name:'Pfirsich' },{ hex:'#F0F0F0', name:'Grau' },
    { hex:'#E0CCFF', name:'Lila+' },   { hex:'#CCF5EE', name:'Mint' },    { hex:'#F5CCDF', name:'Rose' },    { hex:'#E8F5D0', name:'Limette' }, { hex:'#D8D8D8', name:'Grau+' },
  ];

  // ===== Config: Rules =====
  const RULE_DEFAULTS = [
    { id:uid(), term:'24/7, 2h, Visual Support, Smart Support', color:'#ffcccc', enabled:true },
    { id:uid(), term:'8/5, 4h, Visual Support, Smart Support',  color:'#ffe5b4', enabled:true },
    { id:uid(), term:'Support Case - SLA SOS',                  color:'#ffffcc', enabled:true },
    { id:uid(), term:'Complaint - Prio',                        color:'#ffd8b1', enabled:true },
    { id:uid(), term:'ET:',                                     color:'#f8d7da', enabled:true },
  ];
  function normRule(e) {
    const r = { id: String(e.id || uid()), term: String(e.term || ''), color: safeColor(e.color), enabled: e.enabled !== false, folder: e.folder || null, alarm: e.alarm === true };
    if (e.view) { r.view = String(e.view).slice(0, 120); r.viewLabel = String(e.viewLabel || e.view).slice(0, 80); }
    if (e.team && e.team.n) r.team = { n: String(e.team.n), tid: String(e.team.tid), h: String(e.team.h) };
    return r;
  }
  function normSnip(e) {
    const s = { id: String(e.id || uid()), trigger: String(e.trigger || ''), label: String(e.label || ''), body: String(e.body || ''), bodyEn: String(e.bodyEn || ''), richText: true, category: String(e.category || ''), favorite: !!e.favorite };
    if (e.team && e.team.n) s.team = { n: String(e.team.n), tid: String(e.team.tid), h: String(e.team.h) };
    return s;
  }
  function normFolder(e) { return { id: String(e.id || uid()), name: String(e.name || '') }; }
  function parseList(raw, normFn) {
    try { const a = JSON.parse(raw); return Array.isArray(a) ? a.filter(x => x && typeof x === 'object').map(normFn) : null; }
    catch (e) { if (raw) logErr('Daten lesen', e); return null; }
  }
  // Drei-Wege-Abgleich: zwei Browser-Tabs dürfen sich nicht gegenseitig überschreiben.
  // base = zuletzt gemeinsamer Stand, cur = jetzt im Speicher, mine = dieser Tab.
  function merge3(base, cur, mine) {
    const by = a => new Map(a.map(x => [x.id, x])), B = by(base), C = by(cur), M = by(mine), js = JSON.stringify;
    const pick = id => {
      const b = B.get(id), c = C.get(id), m = M.get(id);
      if (!m) return b ? null : c;                       // hier gelöscht / dort neu
      if (!c) return b && js(b) === js(m) ? null : m;    // dort gelöscht / hier neu oder geändert
      return b && js(b) === js(m) ? c : m;               // Änderung des anderen Tabs, sonst eigene
    };
    const ids = a => a.map(x => x.id);
    const moved = js(ids(mine).filter(i => B.has(i))) !== js(ids(base).filter(i => M.has(i)));
    const first = ids(moved ? mine : cur), second = ids(moved ? cur : mine);
    second.forEach((id, i) => { if (!first.includes(id)) first.splice(i ? first.indexOf(second[i - 1]) + 1 : 0, 0, id); });
    return first.map(pick).filter(Boolean);
  }
  const _base = {}; // letzter bekannter Speicherstand je Key (normalisiert)
  function loadList(key, normFn, fallback) {
    const raw = localStorage.getItem(key);
    let list = parseList(raw, normFn);
    if (!list) { if (raw) lsSet(key + '_defekt', raw); list = fallback(); } // unlesbare Daten aufheben statt löschen
    const json = JSON.stringify(list);
    if (raw !== json) lsSet(key, json); // IDs sofort festschreiben, sonst hätte jeder Browser-Tab andere
    _base[key] = json;
    return list;
  }
  function saveList(key, normFn, mine) {
    mine = mine.map(normFn);
    const cur = parseList(localStorage.getItem(key), normFn);
    const base = JSON.parse(_base[key] || '[]');
    const res = cur && JSON.stringify(cur) !== _base[key] ? merge3(base, cur, mine) : mine;
    const json = JSON.stringify(res);
    if (lsSet(key, json)) _base[key] = json;
    return res;
  }
  const FRESH_INSTALL = !localStorage.getItem(LS_CFG) && !localStorage.getItem(LS_CFG_OLD) && !localStorage.getItem(LS_SNIP);
  function loadRules() {
    return loadList(LS_CFG, normRule, () => {
      const old = parseList(localStorage.getItem(LS_CFG_OLD), e => ({ ...normRule({ ...e, enabled: true }), _p: e.priority || 0 }));
      if (old) return old.sort((a, b) => b._p - a._p).map(normRule);
      return RULE_DEFAULTS.map(e => normRule({ ...e, id: uid() }));
    });
  }
  function saveRules() { RULES = saveList(LS_CFG, normRule, RULES); }

  // ===== Config: Snippets =====
  const GREET_EN = 'Dear {!Contact.Salutation} {!Contact.LastName},';
  const SNIP_DEFAULTS = [
    { trigger: 'anrede', label: 'Anrede', body: 'Guten Tag {!Contact.Salutation} {!Contact.LastName},', bodyEn: GREET_EN, category: 'Standard' },
    { trigger: 'anredeen', label: 'Anrede EN', body: GREET_EN, category: 'Standard' },
    { trigger: 'sig', label: 'Signatur', body: 'Freundliche Grüße<br><br>{name}', bodyEn: 'Kind regards<br><br>{name}', category: 'Standard' },
  ];
  function loadSnippets() { return loadList(LS_SNIP, normSnip, () => SNIP_DEFAULTS.map(e => normSnip({ ...e, id: uid() }))); }
  function saveSnippets() { SNIPPETS = saveList(LS_SNIP, normSnip, SNIPPETS); }
  // FIX #16: loadPrefix/loadDefaultLang cachen — vermeidet localStorage-Lesen bei jedem Tastendruck
  let _cachedPrefix = null;
  function loadPrefix() { if (_cachedPrefix === null) _cachedPrefix = localStorage.getItem(LS_PREFIX) || ';;'; return _cachedPrefix; }
  function savePrefix(p) { _cachedPrefix = p; lsSet(LS_PREFIX, p); }
  function loadUname() { return localStorage.getItem(LS_UNAME) || ''; }
  function saveUname(n) { lsSet(LS_UNAME, String(n || '').slice(0, 100)); }

  // Refresh helpers
  function loadRefreshSecs() { const n = parseInt(localStorage.getItem(LS_REFRESH),10); return Number.isFinite(n)&&n>0?n:60; }
  function saveRefreshSecs(n) { const v = Math.max(5,Math.min(86400,Math.round(n))); localStorage.setItem(LS_REFRESH,String(v)); return v; }
  function loadRefreshOn() { const r = localStorage.getItem(LS_REF_ON); return r===null?true:r==='1'; }
  function saveRefreshOn(on) { localStorage.setItem(LS_REF_ON, on?'1':'0'); }

  // Wrap helpers (Anrede + Signatur)
  function loadWrapOn() { const r = localStorage.getItem(LS_WRAP_ON); return r===null?true:r==='1'; }
  function saveWrapOn(on) { localStorage.setItem(LS_WRAP_ON, on?'1':'0'); }
  function loadWrapAnrede() { return localStorage.getItem(LS_WRAP_ANR) || 'anrede'; }
  function saveWrapAnrede(t) { localStorage.setItem(LS_WRAP_ANR, t); }
  function loadWrapSignatur() { return localStorage.getItem(LS_WRAP_SIG) || 'sig'; }
  function saveWrapSignatur(t) { localStorage.setItem(LS_WRAP_SIG, t); }
  // Wo der Rahmen gilt: 'mail' = nur E-Mail-Editor (Standard), 'all' = alle mehrzeiligen Felder
  function loadWrapScope() { return localStorage.getItem('sfhl_wrap_scope') === 'all' ? 'all' : 'mail'; }
  function saveWrapScope(v) { lsSet('sfhl_wrap_scope', v); }
  // v4.5.0: SLA-Alarm-Kanäle (sfhl_sla_blink/sound/notify). Blink default an, Rest aus.
  function loadSla(k) { const v = localStorage.getItem('sfhl_sla_' + k); return k === 'blink' ? v !== '0' : v === '1'; }
  function saveSla(k, on) { localStorage.setItem('sfhl_sla_' + k, on ? '1' : '0'); }
  // Farb-Legende ist ab Werk aus (war in 4.13 auf Wunsch entfernt), per Einstellung zuschaltbar.
  function loadLegendOn() { return localStorage.getItem('sfhl_legend') === '1'; }
  function saveLegendOn(on) { localStorage.setItem('sfhl_legend', on ? '1' : '0'); }
  function loadFlag(k) { return localStorage.getItem('sfhl_' + k) === '1'; }
  function saveFlag(k, on) { lsSet('sfhl_' + k, on ? '1' : '0'); }
  function loadSelRuleOn() { return localStorage.getItem('sfhl_selrule') !== '0'; }
  function saveSelRuleOn(on) { localStorage.setItem('sfhl_selrule', on ? '1' : '0'); }
  // v4.5.0 #4: Button-Position (header | floating | hidden). Default floating = bisheriges Verhalten.
  function loadBtnPos() { return localStorage.getItem('sfhl_btn_pos') === 'floating' ? 'floating' : 'header'; }
  function saveBtnPos(v) { localStorage.setItem('sfhl_btn_pos', v); }
  // v4.6.0 Geräte-Doku-Lookup: KEINE URLs als Default (öffentliches Repo) — alle Link-
  // Vorlagen werden lokal per Config-Import geladen. Eintrag: {id,key,label,type,url}.
  // type ∈ root|serial|auftrag|order|free. url nutzt %s als Platzhalter (alle Vorkommen).
  function loadDokuOn() { return localStorage.getItem('sfhl_doku_enabled') !== '0'; }
  function saveDokuOn(on) { localStorage.setItem('sfhl_doku_enabled', on ? '1' : '0'); }
  // v5.0.0: eigene Adresse als Startpunkt für den "Route"-Auswahl-Shortcut
  function loadHomeAddr() { return localStorage.getItem('sfhl_home_address') || ''; }
  function saveHomeAddr(a) { localStorage.setItem('sfhl_home_address', String(a || '').slice(0, 200)); }
  function loadRulesOn() { return localStorage.getItem('sfhl_rules_enabled') !== '0'; }
  function saveRulesOn(on) { localStorage.setItem('sfhl_rules_enabled', on ? '1' : '0'); }
  function loadSnipOn() { return localStorage.getItem('sfhl_snip_enabled') !== '0'; }
  function saveSnipOn(on) { localStorage.setItem('sfhl_snip_enabled', on ? '1' : '0'); }
  // FIX v4.6.4 (Security): nur http(s)-URLs mit %s-Platzhalter zulassen —
  // "javascript:…%s" hätte sonst einen klickbaren JS-Link im Doku-Popup erzeugt.
  function isSafeDokuUrl(u) { return /^https?:\/\//i.test(u) && /%s/.test(u); }
  function loadDokuLinks() {
    try { const raw = localStorage.getItem('sfhl_doku_links'); if (raw) { const p = JSON.parse(raw); if (Array.isArray(p)) return p.map(e => ({ id:e.id||uid(), key:String(e.key||''), label:String(e.label||''), type:String(e.type||'root'), url:String(e.url||''), category:String(e.category||''), enabled:e.enabled !== false, ...(e.team && e.team.n ? { team: { n:String(e.team.n), tid:String(e.team.tid), h:String(e.team.h) } } : {}) })).filter(e => isSafeDokuUrl(e.url)); } } catch {}
    return [];
  }
  function saveDokuLinks(arr) { lsSet('sfhl_doku_links', JSON.stringify(arr || [])); }
  { const raw = localStorage.getItem('sfhl_doku_links'); if (raw && /\{(?![^{}]*"id")/.test(raw)) saveDokuLinks(loadDokuLinks()); } // fehlende IDs einmalig festschreiben
  function loadDokuCatOrder() { try { const r = localStorage.getItem('sfhl_doku_cat_order_v1'); const p = r ? JSON.parse(r) : []; return Array.isArray(p) ? p.map(String) : []; } catch { return []; } }
  function saveDokuCatOrder(a) { lsSet('sfhl_doku_cat_order_v1', JSON.stringify(a || [])); }
  // v4.6.5: Reihenfolge der Snippet-Kategorien (Array von Namen). Kategorien, die nicht
  // in der Liste stehen, werden alphabetisch dahinter einsortiert.
  function loadCatOrder() { try { const r = localStorage.getItem('sfhl_cat_order_v1'); const p = r ? JSON.parse(r) : []; return Array.isArray(p) ? p.map(String) : []; } catch { return []; } }
  function saveCatOrder(a) { lsSet('sfhl_cat_order_v1', JSON.stringify(a || [])); }
  // Snippet-Sprache: 'auto' liest das Feld „Kommunikationssprache" des Cases, sonst fest de/en.
  function loadLangSetting() { const v = localStorage.getItem(LS_DEF_LANG); return v === 'de' || v === 'en' ? v : 'auto'; }
  function saveDefaultLang(lang) { lsSet(LS_DEF_LANG, lang); }
  let _caseLang = { url: '', at: 0, lang: '' };
  function loadDefaultLang() {
    const s = loadLangSetting();
    if (s !== 'auto') return s;
    if (_caseLang.url !== location.href || Date.now() - _caseLang.at > 3000) {
      const v = readField('sprache').toLowerCase();
      _caseLang = { url: location.href, at: Date.now(), lang: /engl|^en\b/.test(v) ? 'en' : 'de' };
    }
    return _caseLang.lang;
  }

  // Feldzuordnung: unter welchen Bezeichnungen ein Platzhalter im Case gesucht wird.
  // Eigene Zuordnungen (Einstellungen → Feldzuordnung) ersetzen die Vorgabe.
  const FIELD_DEFAULTS = {
    seriennummer:   { l: ['seriennummer', 'serial number', 'serial no'], name: 'Seriennummer' },
    produkt:        { l: ['produkt', 'product', 'device type', 'gerätetyp'], name: 'Gerätetyp' },
    firma:          { l: ['account name', 'accountname', 'account-name', 'account', 'firma'], x: ['account owner', 'account-inhaber', 'accountinhaber', 'account number', 'accountnummer'], name: 'Firma' },
    arbeitsauftrag: { l: ['arbeitsauftrag', 'work order'], name: 'Arbeitsauftrag' },
    techniker:      { l: ['kommunikation', 'techniker', 'communication owner'], x: ['kommunikationssprache'], name: 'Techniker' },
    vertrieb:       { l: ['vertrieb', 'innendienst', 'internal sales'], name: 'Vertrieb' },
    kundennr:       { l: ['kundennr', 'kundennummer', 'sap', 'customer number'], name: 'Kundennummer' },
    strasse:        { l: ['straße', 'strasse', 'street', 'anschrift'], name: 'Straße' },
    ort:            { l: ['ort', 'city', 'stadt'], name: 'Ort' },
    telefon:        { l: ['telefon', 'phone'], name: 'Telefon' },
    mobil:          { l: ['mobil', 'mobile'], name: 'Mobil' },
    sprache:        { l: ['kommunikationssprache', 'communication language', 'sprache', 'language'], name: 'Sprache des Kunden' },
  };
  function loadFieldMap() { try { const m = JSON.parse(localStorage.getItem('sfhl_field_map_v1') || '{}'); return m && typeof m === 'object' ? m : {}; } catch (e) { logErr('Feldzuordnung', e); return {}; } }
  function readField(key) {
    const own = String(loadFieldMap()[key] || '').split(',').map(s => s.trim()).filter(Boolean);
    return own.length ? readSFField(own) : readSFField(FIELD_DEFAULTS[key].l, FIELD_DEFAULTS[key].x);
  }

  // ===== Datenmigration (#18) =====
  function runMigrations() {
    const ver = localStorage.getItem(LS_DATA_VER) || '0';
    if (semverLt(ver, DATA_VERSION)) { // FIX #1: semantischer Versionsvergleich
      // Sicherstellen dass alle Snippets bodyEn haben
      try {
        const raw = localStorage.getItem(LS_SNIP);
        if (raw) {
          const p = JSON.parse(raw);
          if (Array.isArray(p)) {
            const migrated = p.map(e => ({
              ...e,
              bodyEn: String(e.bodyEn || '')
            }));
            lsSet(LS_SNIP, JSON.stringify(migrated));
          }
        }
      } catch {}
      localStorage.setItem(LS_DATA_VER, DATA_VERSION);
    }
  }
  runMigrations();

  let RULES = loadRules();
  let SNIPPETS = loadSnippets();

  // Neue Standard-Snippets ergänzen, deren Trigger noch nicht existiert. Eigene bleiben unberührt.
  if (localStorage.getItem(LS_SNIP_VER) !== DATA_VERSION) {
    const have = new Set(SNIPPETS.map(s => s.trigger.toLowerCase()));
    for (const def of SNIP_DEFAULTS) if (!have.has(def.trigger)) SNIPPETS.push(normSnip({ ...def, id: uid() }));
    lsSet(LS_SNIP_VER, DATA_VERSION);
  }
  saveSnippets();

  function loadFolders() { return loadList(LS_FOLDERS, normFolder, () => []); }
  function saveFolders() { FOLDERS = saveList(LS_FOLDERS, normFolder, FOLDERS); }
  let FOLDERS = loadFolders();

  // QF5: nur ein Toast gleichzeitig — schnelle Folge-Toasts ersetzen den alten statt zu stapeln.
  // Optionales action={label,fn} rendert einen Button (z.B. "Rückgängig" nach Löschen).
  let _toastEl = null;
  function toast(msg, type='info', dur=2500, action=null) {
    if (_toastEl) { _toastEl.remove(); _toastEl = null; }
    const el = document.createElement('div'); el.className = `sfhl-toast sfhl-toast--${type}`; el.setAttribute('role', 'status');
    const tx = document.createElement('span'); tx.textContent = msg; el.appendChild(tx);
    if (action && typeof action.fn === 'function') {
      el.classList.add('has-action');
      const btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'sfhl-toast-act'; btn.textContent = action.label || 'OK';
      btn.onclick = () => { el.remove(); if (_toastEl === el) _toastEl = null; try { action.fn(); } catch (e) { logErr('Toast-Aktion', e); } };
      el.appendChild(btn);
      dur = Math.max(dur, 6000);
    } else dur = Math.max(dur, 1500 + msg.length * 45); // lange Hinweise länger zeigen
    document.documentElement.appendChild(el);
    _toastEl = el;
    requestAnimationFrame(()=>requestAnimationFrame(()=>el.classList.add('vis')));
    setTimeout(()=>{el.classList.remove('vis');setTimeout(()=>{el.remove();if(_toastEl===el)_toastEl=null;},350);},dur);
  }

  // ===== Einheitlicher Dialog (ersetzt prompt/confirm) =====
  // fields: [{key,label,type:text|textarea|select|checkbox|datetime-local,value,options,hint,required,disabled}]
  // buttons: [{label,value,primary,danger}]. Ergebnis: { btn, values } oder null bei Abbruch.
  function dlg({ title, html = '', fields = [], buttons = [{ label: 'OK', value: 'ok', primary: true }], cancel = 'Abbrechen' }) {
    return new Promise(resolve => {
      document.querySelector('.sfhl-modal-ov')?._close(null);
      const back = document.activeElement;
      const ov = document.createElement('div'); ov.className = 'sfhl-modal-ov';
      const fh = fields.map((f, i) => {
        const id = 'sfhl-f' + i, dis = f.disabled ? ' disabled' : '';
        if (f.type === 'checkbox') return `<label class="sfhl-f-check"><input type="checkbox" id="${id}"${f.value ? ' checked' : ''}${dis}><span>${escH(f.label)}${f.hint ? `<small>${escH(f.hint)}</small>` : ''}</span></label>`;
        const inp = f.type === 'textarea' ? `<textarea id="${id}" rows="6">${escH(f.value || '')}</textarea>`
          : f.type === 'select' ? `<select id="${id}">${f.options.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${escH(v)}"${v === f.value ? ' selected' : ''}>${escH(l)}</option>`; }).join('')}</select>`
          : `<input type="${f.type || 'text'}" id="${id}" value="${escH(f.value || '')}" autocomplete="off">`;
        return `<div class="sfhl-f"><label for="${id}">${escH(f.label)}</label>${inp}${f.hint ? `<small>${escH(f.hint)}</small>` : ''}</div>`;
      }).join('');
      ov.innerHTML = `<div class="sfhl-modal" role="dialog" aria-modal="true" aria-label="${escH(title)}"><h3>${escH(title)}</h3><div class="sfhl-modal-body">${html}${fh}</div><div class="sfhl-modal-acts">${cancel ? `<button type="button" class="sfhl-btn-sm sfhl-m-cancel">${escH(cancel)}</button>` : ''}${buttons.map((b, i) => `<button type="button" class="sfhl-btn-sm ${b.danger ? 'sfhl-btn-danger' : b.primary ? 'sfhl-btn-primary' : ''}" data-b="${i}">${escH(b.label)}</button>`).join('')}</div></div>`;
      const close = res => { if (!ov.isConnected) return; ov.remove(); try { back?.focus?.({ preventScroll: true }); } catch { /* Element weg */ } resolve(res); };
      const submit = b => {
        const values = {};
        for (let i = 0; i < fields.length; i++) {
          const el = ov.querySelector('#sfhl-f' + i), f = fields[i];
          values[f.key] = f.type === 'checkbox' ? el.checked : el.value.trim();
          if (f.required && !values[f.key]) { el.focus(); el.classList.add('sfhl-invalid'); return; }
        }
        close({ btn: b.value, values });
      };
      ov._close = close;
      ov._enter = () => submit(buttons.find(b => b.primary) || buttons[0]);
      ov.addEventListener('click', e => {
        if (e.target === ov || e.target.closest('.sfhl-m-cancel')) { close(null); return; }
        const b = e.target.closest('[data-b]'); if (b) submit(buttons[+b.dataset.b]);
      });
      document.documentElement.appendChild(ov);
      const first = ov.querySelector('.sfhl-modal-body input:not([type=checkbox]),.sfhl-modal-body textarea,.sfhl-modal-body select') || ov.querySelector('.sfhl-btn-primary') || ov.querySelector('.sfhl-m-cancel');
      first.focus(); if (first.select) first.select();
    });
  }
  const askText = async (title, label, value = '', extra = {}) => (await dlg({ title, fields: [{ key: 'v', label, value, required: true, ...extra }] }))?.values.v || '';
  const askConfirm = async (title, text, label = 'OK', danger = false) => !!(await dlg({ title, html: `<p>${escH(text)}</p>`, buttons: [{ label, value: 1, primary: !danger, danger }] }));

  // ===== HTML → Klartext (für Felder ohne Formatierung, Kopieren, Vorschauzeilen) =====
  function htmlToText(html) {
    const root = new DOMParser().parseFromString(flattenBlocks(html, { lists: false }), 'text/html').body;
    let out = '';
    (function walk(n) {
      if (n.nodeType === 3) { out += n.nodeValue; return; }
      if (n.nodeType !== 1) return;
      if (n.tagName === 'BR') { out += '\n'; return; }
      const from = out.length;
      n.childNodes.forEach(walk);
      if (n.tagName === 'A') {
        const href = n.getAttribute('href') || '', label = out.slice(from);
        if (/^https?:/i.test(href) && !label.includes(href)) out += ': ' + href;
      }
    })(root);
    return out.replace(/\u00a0/g, ' ');
  }
  function htmlToPlain(html) { return htmlToText(html).trim(); }

  // ===== Placeholder resolution =====
  // FIX #2: Shadow-DOM-Traversal per iterativer Queue statt O(n²) querySelectorAll('*')
  // SF Lightning rendert ALLES in Shadow Roots → normales querySelector findet nichts.
  // Während eines Lesevorgangs (withRootCache) wird die teure Suche nur einmal gemacht.
  let _rootsCache = null;
  function withRootCache(fn) {
    if (_rootsCache) return fn();
    _rootsCache = new Map();
    try { return fn(); } finally { _rootsCache = null; }
  }
  function _collectShadowRoots(root) {
    if (!_rootsCache) return _scanShadowRoots(root);
    if (!_rootsCache.has(root)) _rootsCache.set(root, _scanShadowRoots(root));
    return _rootsCache.get(root);
  }
  function _scanShadowRoots(root) {
    const roots = [root];
    try {
      const withShadow = root.querySelectorAll ? Array.from(root.querySelectorAll('*')).filter(e => e.shadowRoot) : [];
      for (const el of withShadow) roots.push(..._scanShadowRoots(el.shadowRoot));
    } catch {}
    return roots;
  }

  function deepQueryAll(root, selector) {
    const results = [];
    for (const r of _collectShadowRoots(root)) {
      try { if (r.querySelectorAll) results.push(...r.querySelectorAll(selector)); } catch {}
    }
    return results;
  }

  function deepQuery(root, selector) {
    for (const r of _collectShadowRoots(root)) {
      try { const found = r.querySelector ? r.querySelector(selector) : null; if (found) return found; } catch {}
    }
    return null;
  }


  // Liest ALL Text aus einem Element inkl. aller verschachtelten Shadow Roots.
  // Nötig für SF Lightning Picklist/Lookup-Felder (lightning-formatted-picklist etc.)
  function getDeepText(el) {
    if (!el) return '';
    let out = '';
    (function walk(n) {
      if (!n) return;
      if (n.nodeType === 3) { out += n.textContent; return; }
      if (n.nodeType !== 1) return;
      // v4.5.0: Assistive-Text überspringen. SF rendert in Inline-Edit-Felder den
      // versteckten Bleistift-Text "<Label> bearbeiten" (class slds-assistive-text).
      // Der ist kein sichtbarer Feldwert und führte sonst zu "Guten Tag Name bearbeiten,".
      if (n.classList && n.classList.contains('slds-assistive-text')) return;
      // v4.5.0: <slot> auflösen. SF-LWC (z.B. records-record-layout-output-field)
      // projizieren den Feldwert per <slot name="outputField"> aus dem Light-DOM des
      // Hosts in den Shadow-Tree. Ohne assignedNodes() sieht getDeepText nur das Label
      // und verfehlt den Wert komplett ("Name" statt "Frau Ronja Isert").
      if (n.tagName === 'SLOT' && typeof n.assignedNodes === 'function') {
        const assigned = n.assignedNodes();
        (assigned && assigned.length ? assigned : Array.from(n.childNodes || [])).forEach(walk);
        return;
      }
      // Flattened-Tree-Semantik: hat das Element einen Shadow-Root, NUR den Shadow-Tree
      // laufen — die Light-DOM-Kinder werden über <slot> an ihrer projizierten Position
      // eingezogen. Sonst würde slotted Content doppelt gezählt.
      if (n.shadowRoot) {
        Array.from(n.shadowRoot.childNodes || []).forEach(walk);
      } else {
        Array.from(n.childNodes || []).forEach(walk);
      }
    })(el);
    return out.replace(/\s+/g, ' ').trim();
  }

  // Nur genaue oder am Anfang passende Bezeichnungen zählen. Kurze Wörter wie „Ort" müssen als
  // ganzes Wort stehen („Support Level" enthält „ort"!). Mitten im Text nur bei eindeutigen Begriffen.
  const LOOSE_LABELS = new Set(['seriennummer', 'arbeitsauftrag', 'telefon', 'serial number', 'work order', 'customer number']);
  function labelRank(text, labels) {
    let best = 0;
    for (const l of labels) {
      if (text === l) return 3;
      if (text.startsWith(l) && (l.length > 4 || !/[a-zäöüß0-9]/.test(text.charAt(l.length)))) best = Math.max(best, 2);
      else if (LOOSE_LABELS.has(l) && (' ' + text + ' ').includes(' ' + l + ' ')) best = Math.max(best, 1);
    }
    return best;
  }
  function labelText(el) { return (el.textContent || '').replace(/\s+/g, ' ').replace(/^[*\s]+|[:*\s]+$/g, '').toLowerCase(); }
  function readSFField(labelTexts, excludeLabels) {
    try {
      const lowLabels = labelTexts.map(l => l.toLowerCase());
      // v4.5.1: Labels, die NICHT matchen dürfen (z.B. "kommunikationssprache" beim
      // Techniker-Lookup 'kommunikation' — sonst landet "Deutsch" im Snippet).
      const lowExclude = (excludeLabels || []).map(l => l.toLowerCase());
      const isExcluded = t => lowExclude.some(x => t === x || t.startsWith(x));
      // Erweiterte Container-Suche: auch Highlights-Panel und lightning-output-field
      const CTR_SEL  = '.slds-form-element,force-record-layout-item,records-record-layout-item,lightning-output-field,force-highlights-details-item';
      // Erweiterte Value-Suche: Picklist + Lookup explizit
      const VAL_SEL  = 'lightning-formatted-text,lightning-formatted-name,lightning-formatted-picklist,lightning-formatted-lookup,.slds-form-element__static,dd,p,a.textUnderline,a[data-recordid],a[href*="/r/"]';
      const LBL_SEL  = '.slds-form-element__label,dt,label,span.label,abbr,.slds-text-title';

      const containers = deepQueryAll(document, CTR_SEL);
      const candidates = [];

      for (const ctr of containers) {
        if (!isVisibleEl(ctr)) continue; // v4.5.3: inaktive Konsolen-Tabs überspringen
        const lbl = ctr.shadowRoot
          ? deepQuery(ctr.shadowRoot, LBL_SEL)
          : ctr.querySelector(LBL_SEL);
        if (!lbl) continue;
        const t = labelText(lbl);
        if (!t || isExcluded(t)) continue;
        const rank = labelRank(t, lowLabels);
        if (!rank) continue;

        // 1. Versuch: spezifisches Value-Element finden
        const val = ctr.shadowRoot
          ? deepQuery(ctr.shadowRoot, VAL_SEL)
          : ctr.querySelector(VAL_SEL);
        if (val) {
          // getDeepText traversiert auch shadow roots von lightning-formatted-picklist etc.
          const v = getDeepText(val) || (val.textContent || '').trim();
          if (v && v !== t && v.length < 200) { candidates.push({ rank, v }); continue; }
        }

        // 2. Fallback: kompletten Container-Text holen, Label-Text abziehen
        const full = getDeepText(ctr);
        const escaped = t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const stripped = full.replace(new RegExp('^\\s*' + escaped + '\\s*', 'i'), '').trim();
        if (stripped && stripped.length < 200) candidates.push({ rank: rank - 0.5, v: stripped });
      }

      if (candidates.length) {
        candidates.sort((a, b) => b.rank - a.rank);
        return candidates[0].v;
      }

      // Letzter Fallback: flache Label-Suche im gesamten DOM
      const allLabels = deepQueryAll(document, 'span,dt,label,.slds-form-element__label,.slds-text-title');
      for (const lbl of allLabels) {
        if (!isVisibleEl(lbl)) continue; // v4.5.3: inaktive Konsolen-Tabs überspringen
        const t = labelText(lbl);
        if (!t || t.length > 50 || isExcluded(t)) continue;
        if (labelRank(t, lowLabels) < 2) continue;
        const parent = lbl.parentElement;
        if (!parent) continue;
        let sib = lbl.nextElementSibling;
        while (sib) {
          const vt = getDeepText(sib);
          if (vt && vt !== t && vt.length < 200) return vt;
          sib = sib.nextElementSibling;
        }
        const valEl = parent.querySelector('lightning-formatted-text,lightning-formatted-name,lightning-formatted-picklist,.slds-form-element__static,dd,a.textUnderline');
        if (valEl) {
          const v = getDeepText(valEl);
          if (v && v !== t && v.length < 200) return v;
        }
      }
    } catch (e) { logErr('Feld lesen', e); }
    return '';
  }

  // Betreff/Subject: SF rendert ihn nicht als normales Formularfeld
  function readSubject() {
    try {
      // 1. Email-Betreff: ".emailMessageSubject .uiOutputText"
      const emailSubjects = document.querySelectorAll('.emailMessageSubject .uiOutputText, .emailMessageSubject span');
      for (const el of emailSubjects) {
        if (!isVisibleEl(el)) continue; // v4.5.3: nur aktiver Konsolen-Tab
        const t = (el.textContent || '').trim();
        if (!t || t.length < 3) continue;
        const cleaned = t.replace(/^(?:RE:\s*|AW:\s*|FW:\s*|WG:\s*)*(?:Case#?\s*\d+\s*:\s*)?/i, '').trim();
        if (cleaned && cleaned.length > 2) return cleaned;
      }
      // 2. Lookup-Link (nur sichtbarer/aktiver Tab)
      for (const lookupLink of document.querySelectorAll('.outputLookupContainer a.textUnderline')) {
        if (!isVisibleEl(lookupLink)) continue;
        const v = lookupLink.textContent.trim();
        if (v && v.length > 2 && v.length < 300) return v;
      }
    } catch {}
    // 3. Label-basiert (Fallback)
    return readSFField(['betreff','subject']);
  }

  // Kontaktname: sucht in Highlight-Feldern und im Detail-Layout
  // Validiert, ob ein String wirklich ein Personenname sein kann.
  // Filtert SF-UI-Texte wie "36× bearbeiten", "Neu", Zahlen-Counter etc. aus.
  function isLikelyPersonName(s) {
    if (!s) return false;
    const v = s.trim();
    if (v.length < 2 || v.length > 100) return false;
    if (/\b(GmbH|gGmbH|AG|KG|KGaA|OHG|SE|UG|LLC|Ltd|Inc|Corp|SARL|BV|NV)\b|\be\.\s?V\./.test(v)) return false; // Firma, keine Person
    if (!/^[A-Za-zÄÖÜäöüßéèàâêîôûÉÈÀÂÊÎÔÛñÑçÇ]/.test(v)) return false;
    if (!/[A-Za-zÄÖÜäöüß]{2,}/.test(v)) return false;
    const lower = v.toLowerCase();
    const UI_BLACKLIST = [
      'bearbeiten','edit','löschen','delete','speichern','save','abbrechen','cancel',
      'erstellen','create','neu','new','mehr','more','weniger','less','zeigen anzeigen',
      'klicken','click','auswählen','select','aktion','action','folgen','follow',
      'teilen','share','verknüpfen','link','suchen','search','filter','sortieren','sort',
      'aktualisieren','refresh','laden','load','×','records','datensätze','elemente','items',
      'entfernen','remove','hinzufügen','add','schließen','close','öffnen','open',
      'siehe alle','view all','show all','alle anzeigen','no value','keine'
    ];
    // FIX v4.6.4 (Bug 2): wortweise prüfen statt Substring — "Neumann" enthält "neu",
    // "Newton" enthält "new", "Mehringer" enthält "mehr" → echte Nachnamen wurden verworfen.
    // Mehrwort-/Sonderzeichen-Einträge (z. B. "siehe alle", "×") weiter per Substring.
    const nameWords = new Set(lower.split(/[^a-zäöüß]+/).filter(Boolean));
    for (const bad of UI_BLACKLIST) {
      if (/[^a-zäöüß]/.test(bad)) { if (lower.includes(bad)) return false; }
      else if (nameWords.has(bad)) return false;
    }
    const letters = (v.match(/[A-Za-zÄÖÜäöüß]/g) || []).length;
    if (letters / v.length < 0.5) return false;
    // Einzelwort-Namen müssen typische Nicht-Personen-Begriffe ausschließen
    const SINGLE_WORD_BLACKLIST = new Set([
      'portal','account','owner','user','system','admin','administrator','support',
      'service','customer','kunde','firma','company','contact','kontakt','vertrieb',
      'sales','help','hilfe','team','gruppe','group','public','intern','extern',
      'standard','default','test','demo','muster','beispiel','sample','dummy',
      'anonym','anonymous','unbekannt','unknown','sonstige','other','keine','none'
    ]);
    const words = v.split(/\s+/);
    if (words.length === 1 && SINGLE_WORD_BLACKLIST.has(lower)) return false;
    return true;
  }

  // Prüft, ob ein Element in einem Navigations-/Sidebar-Bereich liegt
  // (Recently Viewed, Tab-Bar, Utility-Bar etc. — NICHT der Hauptdatensatz)
  function isInsideNavigation(el) {
    const NAV_TAGS = new Set([
      'one-app-nav-bar','one-utility-bar','one-app-launcher-menu','one-base-app-launcher',
      'force-tabs-tabset','navex-laf-tabset','one-app-nav-bar-item-root',
      'global-search','one-global-navigation','force-relatedlist-related-list-item',
      'navex-console-navigation-menu','navex-recent-items','one-recent-items'
    ]);
    let n = el;
    let hops = 0;
    while (n && hops < 50) {
      const tag = (n.tagName || '').toLowerCase();
      if (NAV_TAGS.has(tag)) return true;
      if (tag.startsWith('navex-') && tag.includes('tab')) return true;
      n = n.parentElement || (n.getRootNode && n.getRootNode().host) || null;
      hops++;
    }
    return false;
  }

  // v4.5.3: In der Lightning-Konsole bleiben mehrere Workspace-Tabs gleichzeitig im DOM —
  // der inaktive ist nur per CSS/aria versteckt, nicht entfernt. Ohne diesen Filter greift
  // die Feldsuche den ERSTEN DOM-Treffer, evtl. aus einem inaktiven Tab → falscher Kontakt
  // (z.B. Anrede aus dem vorherigen Tab). Nur sichtbare Elemente des aktiven Tabs zählen.
  const OWN_UI = '.sfhl-panel,.sfhl-dropdown,.sfhl-modal-ov,.sfhl-toast,.sfhl-snip-prev,.sfhl-doku-pop,.sfhl-ph-picker,.sfhl-legend';
  function isVisibleEl(el) {
    if (el.closest && el.closest(OWN_UI)) return false; // nie die eigene Oberfläche als Case-Daten lesen
    try {
      if (!el) return false;
      // aria-hidden-Vorfahr (inaktiver Konsolen-Tab) — shadow-übergreifend hochlaufen
      let n = el, hops = 0;
      while (n && hops < 80) {
        if (n.nodeType === 1 && n.getAttribute && n.getAttribute('aria-hidden') === 'true') return false;
        n = n.parentElement || (n.getRootNode && n.getRootNode().host) || null;
        hops++;
      }
      // tatsächlich gerendert? display:none / 0-Größe → keine ClientRects
      if (el.getClientRects && el.getClientRects().length === 0) return false;
      return true;
    } catch { return true; }
  }

  // Sucht eine Section/Karte mit Titel wie "Contact-Details" / "Kontakt-Details"
  // und liefert das Container-Element. Dort sind Salutation/LastName direkt
  // als output-fields sichtbar (page-layout-spezifisch).
  function findContactDetailsSection() {
    try {
      const TITLE_PATTERNS = [/^contact[\s\-_]*details?$/i, /^kontakt[\s\-_]*details?$/i, /^contact\s*info/i];
      // Salesforce rendert Section-Titles in verschiedenen Elementen:
      const titleSelectors = 'h1,h2,h3,h4,h5,header,.slds-card__header-title,.slds-section__title,span.title,lightning-formatted-text';
      const titles = deepQueryAll(document, titleSelectors);
      for (const t of titles) {
        if (isInsideNavigation(t)) continue;
        if (!isVisibleEl(t)) continue; // v4.5.3: nur aktiver Konsolen-Tab
        const txt = (t.textContent || '').trim();
        if (!txt || txt.length > 60) continue;
        if (!TITLE_PATTERNS.some(rx => rx.test(txt))) continue;
        // Container hochlaufen: Section/Card/Flexipage-Tab
        let n = t;
        let hops = 0;
        while (n && hops < 12) {
          const tag = (n.tagName || '').toLowerCase();
          if (tag === 'lightning-card' || tag === 'flexipage-component2' ||
              tag === 'flexipage-component' || tag === 'records-record-layout-section' ||
              tag.startsWith('flexipage-') || (n.classList && n.classList.contains('slds-card'))) {
            return n;
          }
          n = n.parentElement || (n.getRootNode && n.getRootNode().host) || null;
          hops++;
        }
        // Fallback: nimm direkten Eltern-Container
        if (t.parentElement) return t.parentElement.parentElement || t.parentElement;
      }
    } catch {}
    return null;
  }

  const _VAL_SEL = 'lightning-formatted-name,lightning-formatted-picklist,' +
    'lightning-formatted-text,lightning-formatted-phone,' +
    'lightning-formatted-email,lightning-formatted-url,' +
    'a[href*="/r/Contact"],a[href*="/r/"],.slds-form-element__static,dd';
  const _LBL_SEL = '.slds-form-element__label,dt,label,span.label,abbr';

  // Liest den Wert eines lightning-output-field anhand seines field-name-Attributs.
  // WICHTIG: shadow-root des Elements explizit als Suchroot übergeben, weil
  // deepQuery(el, ...) nur das Light-DOM von el durchsucht, nicht el.shadowRoot.
  function readOutputFieldValue(container, ...fieldNames) {
    for (const fieldName of fieldNames) {
      try {
        const els = deepQueryAll(container,
          `lightning-output-field[field-name="${fieldName}"],` +
          `records-record-layout-output-field[field-name="${fieldName}"]`);
        for (const el of els) {
          const root = el.shadowRoot || el;
          const valEl = deepQuery(root, _VAL_SEL);
          if (valEl) {
            const v = getDeepText(valEl) || (valEl.textContent || '').trim();
            if (v && v.toLowerCase() !== fieldName.toLowerCase()) return v.trim();
          }
        }
      } catch {}
    }
    return '';
  }

  // Liest ein Feld nach Label-Text aus einem bestimmten Container (Shadow-DOM-fähig)
  function readFieldFromContainer(container, labels) {
    if (!container) return '';
    const lows = labels.map(l => l.toLowerCase());
    try {
      const ctrs = deepQueryAll(container,
        '.slds-form-element,lightning-output-field,records-record-layout-item,force-record-layout-item');
      for (const ctr of ctrs) {
        const root = ctr.shadowRoot || ctr;
        const lbl = deepQuery(root, _LBL_SEL);
        if (!lbl) continue;
        const lt = (lbl.textContent || '').trim().toLowerCase();
        if (!lows.some(l => lt === l || lt.startsWith(l))) continue;

        // Strategie 1: .slds-form-element__control ist der SF-Standard-Value-Container
        // Er enthält NUR den Wert — kein Label, kein Edit-Button.
        const ctrl = root.querySelector('.slds-form-element__control,.slds-form-element__static');
        if (ctrl) {
          const v = getDeepText(ctrl);
          if (v && v.toLowerCase() !== lt && v.length > 0 && v.length < 200) return v.trim();
        }

        // Strategie 2: formatted-Element suchen, explizit nicht im Label
        const allVals = deepQueryAll(root, _VAL_SEL);
        for (const ve of allVals) {
          if (ve === lbl || lbl.contains(ve)) continue;
          const v = getDeepText(ve) || (ve.textContent || '').trim();
          if (v && v.toLowerCase() !== lt && v.length < 200) return v.trim();
        }
      }
    } catch {}
    return '';
  }

  // Liest komplette Contact-Daten direkt aus der "Contact-Details"-Section.
  // Nutzt field-name-Attribute (präzise) mit Label-Fallback.
  function readContactFromDetailsSection() {
    const section = findContactDetailsSection();
    // FIX #4: Diagnose-console.log/warn aus Produktionscode entfernt
    if (!section) return null;

    // Methode 1: field-name Attribut (API-Feldname, zuverlässig)
    const nameRaw = readOutputFieldValue(section, 'Name');
    const sal     = readOutputFieldValue(section, 'Salutation');
    const fn      = readOutputFieldValue(section, 'FirstName');
    const ln      = readOutputFieldValue(section, 'LastName');
    const phone   = readOutputFieldValue(section, 'Phone');
    const mob     = readOutputFieldValue(section, 'MobilePhone');

    // Methode 2: Label-Fallback wenn field-name nicht gefunden
    // v4.5.0: Jeden gescrapten Namens-/Anrede-Wert gegen UI-Müll absichern. isLikelyPersonName
    // wirft "Name bearbeiten", "50× bearbeiten" etc. raus (›bearbeiten‹/›×‹ stehen auf der
    // Blacklist) und lässt echte Namen + Anreden (Herr/Frau) durch. Lieber leer als Müll.
    const clean   = v => isLikelyPersonName(v) ? v : '';
    const salFb   = clean(sal   || readFieldFromContainer(section, ['anrede','salutation']));
    const fnFb    = clean(fn    || readFieldFromContainer(section, ['vorname','first name']));
    const lnFb    = clean(ln    || readFieldFromContainer(section, ['nachname','last name']));
    const nameFb  = clean(nameRaw || readFieldFromContainer(section, ['name','kontaktname','contact name']));

    if (!nameFb && !lnFb && !salFb) {
      console.warn('[SFHL] Section gefunden aber kein valider Name/Anrede lesbar (nur leer/UI-Text)');
      return null;
    }

    // Wenn Name "Frau Ronja Isert" enthält: parseContactName zur Zerlegung nutzen
    const parsed  = (!salFb || !lnFb) && nameFb ? parseContactName(nameFb) : null;

    return {
      Salutation:  salFb  || parsed?.salutation || '',
      FirstName:   fnFb   || parsed?.firstName  || '',
      LastName:    lnFb   || parsed?.lastName   || '',
      Name:        nameFb || [salFb, fnFb, lnFb].filter(Boolean).join(' '),
      Phone:       phone  || readFieldFromContainer(section, ['telefon','phone']) || '',
      MobilePhone: mob    || readFieldFromContainer(section, ['mobil','mobile'])  || ''
    };
  }

  function readContactName() {
    try {
      // 1a. Bevorzugt: lightning-output-field mit field-name="ContactId"
      //     (das ist garantiert die Contact-Lookup im Hauptdatensatz)
      const outputFields = deepQueryAll(document, 'lightning-output-field[field-name="ContactId"], records-record-layout-output-field[field-name="ContactId"]');
      for (const of_ of outputFields) {
        if (!isVisibleEl(of_)) continue; // v4.5.3: nur aktiver Konsolen-Tab
        const link = deepQuery(of_, 'a[href*="/r/Contact/"], a[href*="/Contact/"]');
        if (link) {
          const v = (link.textContent || '').trim();
          if (isLikelyPersonName(v)) return v;
        }
        const txt = getDeepText(of_);
        if (isLikelyPersonName(txt)) return txt;
      }

      // 1b. Contact-Link, aber NUR im Hauptdatensatz (nicht in Sidebar/Tabs/Recent Items)
      const contactLinks = deepQueryAll(document, 'a[href*="/lightning/r/Contact/"], a[href*="/r/Contact/"]');
      for (const a of contactLinks) {
        if (isInsideNavigation(a) || !isVisibleEl(a)) continue;
        const v = (a.textContent || '').trim();
        if (isLikelyPersonName(v)) return v;
      }

      // 2. Highlights-Panel mit Kontakt-Label (Label muss exakt matchen)
      const highlights = deepQueryAll(document, 'force-highlights-details-item');
      for (const item of highlights) {
        if (!isVisibleEl(item)) continue; // v4.5.3: nur aktiver Konsolen-Tab
        const labelEl = deepQuery(item.shadowRoot || item, '.slds-text-title, .slds-form-element__label, dt, label, p');
        if (!labelEl) continue;
        const lt = (labelEl.textContent || '').trim().toLowerCase();
        if (!['kontaktname','kontakt','contact name','contact'].includes(lt)) continue;
        const v = getDeepText(item).replace(new RegExp('^' + lt, 'i'), '').trim();
        if (isLikelyPersonName(v)) return v;
      }

      // 3. Form-Felder mit exaktem Kontakt-Label
      const containers = deepQueryAll(document, '.slds-form-element,force-record-layout-item,records-record-layout-item,lightning-output-field');
      for (const ctr of containers) {
        if (!isVisibleEl(ctr)) continue; // v4.5.3: nur aktiver Konsolen-Tab
        const lbl = ctr.shadowRoot
          ? deepQuery(ctr.shadowRoot, '.slds-form-element__label,dt,label,span.label')
          : ctr.querySelector('.slds-form-element__label,dt,label,span.label');
        if (!lbl) continue;
        const lt = (lbl.textContent || '').trim().toLowerCase();
        if (!['kontaktname','kontakt','contact name','contact'].includes(lt)) continue;
        const link = ctr.shadowRoot
          ? deepQuery(ctr.shadowRoot, 'a[href*="/r/Contact/"], a[href*="/Contact/"], force-lookup a, lightning-formatted-lookup a')
          : ctr.querySelector('a[href*="/r/Contact/"], a[href*="/Contact/"], force-lookup a, lightning-formatted-lookup a');
        if (link) {
          const v = (link.textContent || '').trim();
          if (isLikelyPersonName(v)) return v;
        }
        const full = getDeepText(ctr);
        const stripped = full.replace(new RegExp('^\\s*' + lt + '\\s*', 'i'), '').trim();
        if (isLikelyPersonName(stripped)) return stripped;
      }

      // 4. readSFField als letzter Fallback (mit Validierung)
      const fallback = readSFField(['kontaktname','kontakt','contact name']);
      if (isLikelyPersonName(fallback)) return fallback;
    } catch {}
    return '';
  }

  // ===== Salesforce UI API: Contact-Daten vorab laden =====
  // DOM-Scraping liefert Salutation/LastName nicht zuverlässig, da diese Felder
  // nicht im Case-Page-Layout sind. Die UI API funktioniert mit Lightning-Session-Cookies
  // (same-origin) ohne extra Bearer-Token.
  let _contactCache = null;       // { contactId, caseId, data }
  let _contactFetch = null;       // laufender Abruf (Promise)
  let _contactApiDisabled = false; // Circuit-Breaker: nach 3 Fehlern abschalten
  let _contactApiFailCount = 0;
  const id15 = id => String(id || '').slice(0, 15);

  // Nur Links im sichtbaren Konsolen-Tab zählen, sonst landet ein anderer Kunde in der Anrede.
  function findRecordId(type) {
    const pre = type === 'Contact' ? '003' : '500', sel = `a[href*="/${type}/"],a[href*="/r/${pre}"]`;
    const rx = new RegExp('/(?:' + type + '/([a-zA-Z0-9]{15,18})|r/(' + pre + '[a-zA-Z0-9]{12,15}))(?:/|$|\\?)');
    try {
      if (type === 'Contact') {
        for (const f of deepQueryAll(document, 'lightning-output-field[field-name="ContactId"],records-record-layout-output-field[field-name="ContactId"]')) {
          if (!isVisibleEl(f)) continue;
          const a = deepQuery(f.shadowRoot || f, sel);
          const m = a && (a.getAttribute('href') || '').match(rx);
          if (m) return m[1] || m[2];
        }
      }
      for (const a of deepQueryAll(document, sel)) {
        const m = (a.getAttribute('href') || '').match(rx);
        if (m && isVisibleEl(a) && !isInsideNavigation(a)) return m[1] || m[2];
      }
    } catch (e) { logErr('Datensatz-ID', e); }
    return null;
  }
  function recordFromUrl() {
    const m = location.href.match(/\/lightning\/r\/(\w+)\/([a-zA-Z0-9]{15,18})(?:\/|$|\?)/);
    if (m) return { type: m[1], id: m[2] };
    const s = location.href.match(/\/lightning\/r\/([a-zA-Z0-9]{15,18})(?:\/|$|\?)/);
    return s ? { type: s[1].startsWith('500') ? 'Case' : 'Record', id: s[1] } : null;
  }
  function currentCaseId() {
    const r = recordFromUrl();
    if (r && r.type === 'Case') return r.id;
    return r ? findRecordId('Case') : null; // auf Listen gibt es keinen „aktuellen" Case
  }
  function contactContext() {
    const r = recordFromUrl();
    if (r && (r.type === 'Contact' || r.id.startsWith('003'))) return { contactId: r.id, caseId: null };
    return withRootCache(() => ({ contactId: findRecordId('Contact'), caseId: currentCaseId() }));
  }
  // Gemerkte Kontaktdaten nur verwenden, wenn sie noch zum offenen Datensatz gehören.
  function currentContact(ctx = contactContext()) {
    const c = _contactCache; if (!c) return null;
    // Der Case selbst nennt seinen Kontakt. Andere Kontakt-Links auf der Seite zählen dann nicht.
    if (c.viaCase && ctx.caseId && id15(ctx.caseId) === id15(c.caseId) && (Date.now() - c.at < 120000 || !ctx.contactId || id15(ctx.contactId) === id15(c.contactId))) return c.data;
    if (ctx.contactId) return id15(ctx.contactId) === id15(c.contactId) ? c.data : null;
    return ctx.caseId && id15(ctx.caseId) === id15(c.caseId) ? c.data : null;
  }

  async function fetchUiApiRecord(recordId, fieldList) {
    const fields = fieldList.join(',');
    const url = `/services/data/v59.0/ui-api/records/${recordId}?fields=${encodeURIComponent(fields)}`;
    // Lightning-spezifische Header: ohne diese verweigert SF die Auth (401)
    const resp = await fetch(url, {
      credentials: 'same-origin',
      headers: {
        'Accept': 'application/json',
        'X-Requested-With': 'XMLHttpRequest',
        'X-Salesforce-Lightning-Request-Source': 'aura',
        'X-SFDC-Page-Cache': 'true'
      }
    });
    if (!resp.ok) {
      _contactApiFailCount++;
      if (_contactApiFailCount >= 3) {
        _contactApiDisabled = true;
        console.warn('[SFHL] UI API deaktiviert nach 3 Fehlern (Status ' + resp.status + '). DOM-Fallback aktiv.');
      } else {
        console.warn('[SFHL] UI API Fehler', resp.status, url);
      }
      return null;
    }
    _contactApiFailCount = 0;
    return await resp.json();
  }

  function prefetchContactApi() {
    if (_contactApiDisabled) return Promise.resolve();
    if (_contactFetch) return _contactFetch;
    const ctx = contactContext();
    if ((!ctx.contactId && !ctx.caseId) || currentContact(ctx)) return Promise.resolve();
    _contactFetch = loadContact(ctx)
      .catch(e => logErr('Kontakt laden', e))
      .then(() => {
        _contactFetch = null;
        // Wurde inzwischen gewechselt? Dann gleich den richtigen Kontakt holen.
        const now = contactContext();
        if (id15(now.contactId) !== id15(ctx.contactId) || id15(now.caseId) !== id15(ctx.caseId)) return prefetchContactApi();
      });
    return _contactFetch;
  }
  async function loadContact({ contactId, caseId }) {
    const FIELDS = ['Salutation', 'FirstName', 'LastName', 'Name', 'Phone', 'MobilePhone'];
    const fetchContact = id => fetchUiApiRecord(id, FIELDS.map(f => 'Contact.' + f)).catch(() => null);
    let viaCase = false, early = null;
    if (caseId) {
      early = contactId && fetchContact(contactId); // gleichzeitig abfragen, meist ist es derselbe Kontakt
      const c = await fetchUiApiRecord(caseId, ['Case.ContactId']).catch(() => null);
      if (c?.fields?.ContactId) { // Wert null = Case ohne Kontakt
        if (id15(c.fields.ContactId.value) !== id15(contactId)) early = null;
        contactId = c.fields.ContactId.value; viaCase = true;
      }
    }
    if (!contactId) { _contactCache = null; return; }
    const f = (await (early || fetchContact(contactId)))?.fields;
    if (!f) return;
    const data = {};
    for (const k of FIELDS) data[k] = f[k]?.value || '';
    _contactCache = { contactId, caseId, viaCase, at: Date.now(), data }; // nur im Arbeitsspeicher, nie protokollieren
  }

  const _prefetchContactDebounced = debounce(prefetchContactApi, 600);

  // ===== Fallback: Anrede/Nachname aus Contact-Anzeigename parsen =====
  // Wenn die API nicht verfügbar ist (z.B. 401), versuchen wir aus dem
  // sichtbaren Contact-Namen "Herr Dr. Max Mustermann" zu zerlegen.
  const KNOWN_SALUTATIONS = ['herr','frau','mr.','mrs.','ms.','mx.','sehr geehrte','sehr geehrter'];
  const KNOWN_TITLES = ['dr.','dr','prof.','prof','dipl.','ing.','dipl.-ing.','prof.dr.','dr.med.','dr.-ing.'];
  const NAME_PARTICLES = ['von','van','de','der','del','di','da','zu','vom','zum','mc','mac','o\''];

  function parseContactName(fullName) {
    if (!fullName) return { salutation:'', firstName:'', lastName:'' };
    const tokens = fullName.trim().split(/\s+/);
    let salutation = '';
    let i = 0;
    // Erste(s) Token als Anrede prüfen
    while (i < tokens.length) {
      const t = tokens[i].toLowerCase();
      if (KNOWN_SALUTATIONS.includes(t)) { salutation = (salutation ? salutation + ' ' : '') + tokens[i]; i++; continue; }
      if (KNOWN_TITLES.includes(t)) { salutation = (salutation ? salutation + ' ' : '') + tokens[i]; i++; continue; }
      break;
    }
    const rest = tokens.slice(i);
    if (rest.length === 0) return { salutation, firstName:'', lastName:'' };
    if (rest.length === 1) return { salutation, firstName:'', lastName: rest[0] };
    // Nachnamen-Partikel zusammenfügen: "von Stein", "van der Berg"
    let lastIdx = rest.length - 1;
    while (lastIdx > 1 && NAME_PARTICLES.includes(rest[lastIdx - 1].toLowerCase())) lastIdx--;
    const lastName = rest.slice(lastIdx).join(' ');
    const firstName = rest.slice(0, lastIdx).join(' ');
    return { salutation: salutation.trim(), firstName, lastName };
  }

  // Liest die Werte des offenen Cases, jedes Feld erst bei Bedarf (spart Suchläufe über die Seite).
  function caseValues() {
    const memo = {}, now = new Date(), pad = n => String(n).padStart(2, '0');
    const lazy = {
      datum: () => `${pad(now.getDate())}.${pad(now.getMonth() + 1)}.${now.getFullYear()}`,
      uhrzeit: () => `${pad(now.getHours())}:${pad(now.getMinutes())}`,
      name: () => loadUname(),
      case: () => {
        const tm = document.title.match(/\b(\d{5,9})\b/); if (tm) return tm[1];
        for (const n of deepQueryAll(document, 'lightning-formatted-text')) {
          const v = n.textContent.trim(); if (/^\d{5,9}$/.test(v) && isVisibleEl(n)) return v;
        }
        return '';
      },
      betreff: () => readSubject(),
      _src: () => currentContact() || readContactFromDetailsSection(),
      kontakt: () => {
        const s = get('_src'); if (s && s.Name) return s.Name;
        const n = readContactName(); if (n) return n;
        const nm = readSFField(['kontaktname', 'contact name']); if (isLikelyPersonName(nm)) return nm;
        const any = readSFField(['name']); // „Name" kann auch die Firma sein, daher nur mit Anrede davor
        return isLikelyPersonName(any) && parseContactName(any).salutation ? any : '';
      },
      _parsed: () => parseContactName(get('kontakt')),
      anrede: () => (get('_src') || {}).Salutation || get('_parsed').salutation || (v => /^(herrn?|frau|mr|mrs|ms|mx|dr|prof)\b/i.test(v) ? v : '')(readSFField(['anrede', 'salutation'])),
      nachname: () => (get('_src') || {}).LastName || get('_parsed').lastName || person(['nachname', 'last name']),
      telefon: () => (get('_src') || {}).Phone || readField('telefon'),
      mobil: () => (get('_src') || {}).MobilePhone || readField('mobil'),
    };
    const person = labels => { const v = readSFField(labels); return isLikelyPersonName(v) ? v : ''; };
    const get = k => {
      if (!(k in memo)) memo[k] = withRootCache(() => (lazy[k] ? lazy[k]() : FIELD_DEFAULTS[k] ? readField(k) : ''));
      return memo[k];
    };
    return get;
  }
  const PH_EMPTY = { name: '[Name]', case: '[Case-Nr.]', betreff: '[Betreff]', nachname: '[Name]', kontakt: '[Kontakt]', kunde: '[Kunde]', produkt: '[Produkt]', seriennummer: '[Seriennr.]', telefon: '[Telefon]', mobil: '[Mobil]', arbeitsauftrag: '[Arbeitsauftrag]', vertrieb: '[Vertrieb ASP]', techniker: '[Techniker]', kundennr: '[Kundennr.]', firma: '[Firma]', strasse: '[Straße]', ort: '[Ort]', loesung: '[Lösungstext]' };
  const PH_MERGE = {
    'case.casenumber': 'case', 'case.subject': 'betreff', 'case.serial_number__c': 'seriennummer', 'case.work_order__c': 'arbeitsauftrag',
    'case.communication_owner__c': 'techniker', 'case.solution_steps__c': 'loesung', 'contact.salutation': 'anrede', 'contact.lastname': 'nachname',
    'contact.name': 'kontakt', 'contact.phoneformula__c': 'telefon', 'contact.phone': 'telefon', 'contact.mobilephone': 'mobil', 'user.name': 'name', 'today': 'datum',
    'account.name': 'firma', 'account.internal_sales_engineer__c': 'vertrieb', 'account.sapaccountid__c': 'kundennr', 'account.ftxtaccountname__c': 'firma',
    'account.street__c': 'strasse', 'account.city__c': 'ort',
  };
  const PH_SAL = '(?:\\{anrede\\}|\\{!Contact\\.Salutation\\})', PH_LAST = '(?:\\{nachname\\}|\\{!Contact\\.LastName\\})';
  function salutationFor(sal, lang) {
    if (lang === 'en') {
      if (/\b(dr|prof)\b/i.test(sal)) return sal.replace(/\b(herr|frau|mr|mrs|ms)\b\.?\s*/gi, '').trim();
      return sal.replace(/\bherr\b/i, 'Mr.').replace(/\bfrau\b/i, 'Ms.');
    }
    return sal.replace(/\bmr\b\.?/i, 'Herr').replace(/\b(mrs|ms)\b\.?/i, 'Frau');
  }

  // Ersetzt Platzhalter in HTML-Text. Feldwerte werden als reiner Text maskiert, damit z.B. ein
  // Betreff mit „<E105>" vollständig ankommt. meta: { lang, inputs (Map), empty (Set) }.
  function resolvePlaceholders(html, meta = {}) {
    const get = caseValues(), lang = meta.lang || 'de', empty = meta.empty || new Set();
    _prefetchContactDebounced();
    // Anrede + Nachname als Paar: fehlt der Kontakt, entsteht eine neutrale Anrede statt „Guten Tag ,"
    const ws = '(?:\\s|&nbsp;)';
    html = html.replace(new RegExp(`(Sehr geehrter?(?:\\(r\\)|/r)?|Dear)?(${ws}*)${PH_SAL}${ws}+${PH_LAST}`, 'gi'), (_, lead, sp) => {
      const sal = salutationFor(get('anrede'), lang), last = get('nachname');
      if (last) return (lead || '') + sp + escH(sal ? sal + ' ' + last : get('kontakt') || last);
      empty.add('Kontakt');
      if (/^sehr/i.test(lead || '')) return 'Sehr geehrte Damen und Herren';
      if (/^dear/i.test(lead || '')) return 'Dear Sir or Madam';
      return lead || '';
    });
    const val = (key, merge) => {
      let v = get(key === 'kunde' ? 'firma' : key);
      if (key === 'anrede') v = salutationFor(v, lang);
      if (v) return escH(v);
      if (key === 'anrede' || key === 'nachname' || key === 'kontakt') {
        empty.add('Kontakt');
        if (merge || key === 'anrede') return '';
      }
      return PH_EMPTY[key] || '';
    };
    return html
      .replace(/\{(?:eingabe|auswahl):[^{}]+\}/gi, m => { const k = inputKey(m); return meta.inputs && meta.inputs.has(k) ? escH(meta.inputs.get(k)) : m; })
      .replace(/\{!([\w.]+)\}/g, (m, f) => { const k = PH_MERGE[f.toLowerCase()]; return k ? val(k, true) : m; })
      .replace(/\{(\w+)\}/g, (m, k) => { k = k.toLowerCase(); return k in PH_EMPTY || k === 'datum' || k === 'uhrzeit' || k === 'anrede' ? val(k, false) : m; });
  }

  // {eingabe:Termin} und {auswahl:Telefon|Teams} bzw. {auswahl:Weg:Telefon|Teams}
  function htmlDecode(s) { return new DOMParser().parseFromString(s, 'text/html').body.textContent || ''; }
  function inputKey(m) { return htmlDecode(m).replace(/\s+/g, ' ').trim().toLowerCase(); }
  function collectInputs(html) {
    const seen = new Map();
    for (const m of html.matchAll(/\{(eingabe|auswahl):([^{}]+)\}/gi)) {
      const key = inputKey(m[0]); if (seen.has(key)) continue;
      const raw = htmlDecode(m[2]).trim();
      if (m[1].toLowerCase() === 'eingabe') { seen.set(key, { key, label: raw }); continue; }
      const c = raw.indexOf(':');
      seen.set(key, { key, label: c > 0 ? raw.slice(0, c).trim() : 'Auswahl', options: raw.slice(c + 1).split('|').map(s => s.trim()).filter(Boolean) });
    }
    return [...seen.values()];
  }

  // ===== Count matches for a term =====
  function countMatches(term) {
    if (!term) return 0;
    const read = rowReader(true);
    return getRows().filter(row => { const x = read(row); return matchesRule(x.txt, term, x.cols); }).length;
  }

  // ===== Styles =====
  const styleEl = document.createElement('style');
  styleEl.id = 'sfhl-style-v4';
  styleEl.textContent = `
    /* Row highlighting */
    .tm-sfhl-mark,.tm-sfhl-mark>td,.tm-sfhl-mark [role="gridcell"],.tm-sfhl-mark .slds-hint-parent,.tm-sfhl-mark .slds-cell-wrap{background-color:var(--sfhl-bg)!important}
    @keyframes sfhl-blink{0%,100%{opacity:1}50%{opacity:.3}}
    .sfhl-new-match td,.sfhl-new-match [role="gridcell"]{animation:sfhl-blink .5s ease 3}

    /* v4.7.0: Import-Dialog (Vorschau + Ersetzen/Hinzufügen) */
    .sfhl-modal-ov{position:fixed;inset:0;background:rgba(0,0,0,.35);z-index:2147483647;display:flex;align-items:center;justify-content:center;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif}
    .sfhl-modal{background:#fff;border-radius:10px;box-shadow:0 12px 40px rgba(0,0,0,.3);width:360px;max-width:92vw;padding:16px}
    .sfhl-modal h3{margin:0 0 8px;font-size:14px;font-weight:700;color:#1a1a1a}
    .sfhl-modal-body{font-size:12.5px;color:#374151;margin:0 0 14px;line-height:1.6}
    .sfhl-modal-acts{display:flex;gap:6px;justify-content:flex-end;flex-wrap:wrap}

    /* Toast */
    /* #6 Toasts im SLDS-Look (Theme-Farben, 0.25rem, Icon je Typ). Unten-mittig → keine Kollision mit SF-Toasts (oben-mittig). */
    .sfhl-toast{position:fixed;bottom:24px;left:50%;transform:translateX(-50%) translateY(8px);display:flex;align-items:center;gap:10px;padding:10px 16px;border-radius:.25rem;z-index:2147483647;font:400 13px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#fff;pointer-events:none;opacity:0;box-shadow:0 2px 12px rgba(0,0,0,.25);transition:opacity .2s,transform .2s}
    .sfhl-toast.vis{opacity:1;transform:translateX(-50%) translateY(0)}
    .sfhl-toast::before{font-size:14px;font-weight:700;line-height:1;flex-shrink:0}
    .sfhl-toast--info{background:#16325c} .sfhl-toast--info::before{content:'\\2139'}
    .sfhl-toast--success{background:#2e844a} .sfhl-toast--success::before{content:'\\2713'}
    .sfhl-toast.has-action{pointer-events:auto;gap:12px}
    .sfhl-toast-act{border:1px solid rgba(255,255,255,.5);background:transparent;color:inherit;border-radius:.25rem;padding:3px 12px;font:600 12px/1.5 inherit;cursor:pointer;white-space:nowrap}

    /* Insert-Vorschau-Dialog (Feature 2, v4.4.0) */
    .sfhl-toast-act:hover{background:rgba(255,255,255,.18)}

    /* Trigger pill */
    .sfhl-trigger{position:fixed;right:16px;bottom:16px;z-index:2147483646;display:none;align-items:center;gap:7px;padding:0 14px;height:36px;border-radius:99px;background:#fff;border:1px solid #e5e7eb;color:#374151;font:500 12px/1 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;cursor:pointer;user-select:none;box-shadow:0 1px 3px rgba(0,0,0,.08),0 8px 24px rgba(0,0,0,.06);transition:box-shadow .15s,transform .15s,border-color .15s}
    .sfhl-trigger:hover{box-shadow:0 2px 8px rgba(0,0,0,.1),0 12px 32px rgba(0,0,0,.1);border-color:#d1d5db;transform:translateY(-1px)} .sfhl-trigger:active{transform:translateY(0) scale(.98)}
    .sfhl-trigger .sfhl-dot{width:7px;height:7px;border-radius:50%;background:#10b981;box-shadow:0 0 0 2px rgba(16,185,129,.18)} .sfhl-trigger .sfhl-dot.off{background:#94a3b8;box-shadow:none}

    /* Backdrop + Panel */
    .sfhl-backdrop{position:fixed;inset:0;z-index:2147483646;background:rgba(0,0,0,.08);opacity:0;pointer-events:none;transition:opacity .25s} .sfhl-backdrop.vis{opacity:1;pointer-events:auto}
    .sfhl-panel{position:fixed;top:0;right:0;bottom:0;width:460px;min-width:340px;max-width:700px;background:#fff;z-index:2147483647;transform:translateX(100%);visibility:hidden;transition:transform .28s cubic-bezier(.22,.68,0,1),visibility 0s .28s;display:flex;flex-direction:column;font:13px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;color:#1a1a1a}
    .sfhl-panel.open{transform:translateX(0);visibility:visible;transition-delay:0s;box-shadow:-8px 0 40px rgba(0,0,0,.12)} .sfhl-panel.resizing{transition:none;user-select:none}
    .sfhl-resize{position:absolute;left:-4px;top:0;bottom:0;width:8px;cursor:ew-resize;z-index:5}
    .sfhl-resize::after{content:'';position:absolute;left:3px;top:50%;transform:translateY(-50%);width:2px;height:40px;background:#d1d5db;border-radius:2px;opacity:.25;transition:opacity .15s,background .15s}
    .sfhl-resize:hover::after,.sfhl-panel.resizing .sfhl-resize::after{opacity:1;background:#0176d3}

    /* Header + Tabs */
    .sfhl-hdr{padding:10px 16px 0;border-bottom:1px solid #e5e7eb;background:#f9fafb;flex-shrink:0}
    .sfhl-hdr-top{display:flex;align-items:center;justify-content:space-between;margin-bottom:8px}
    .sfhl-hdr-top h2{font-size:14px;font-weight:600;margin:0;color:#111}
    .sfhl-hdr-acts{display:flex;align-items:center;gap:2px}
    .sfhl-ib{width:30px;height:30px;border-radius:6px;background:transparent;cursor:pointer;color:#4b5563;display:inline-flex;align-items:center;justify-content:center;transition:background .12s,color .12s;position:relative}
    .sfhl-ib:hover{background:#f3f4f6;color:#111} .sfhl-ib svg{width:16px;height:16px;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
    .sfhl-ib.sfhl-help-btn.active{background:#eef4ff;color:#0b5cab}
    .sfhl-ib.sfhl-settings-btn.active{background:#eef4ff;color:#0b5cab}
    .sfhl-tabs{display:flex;gap:0;margin:0 -16px;padding:0 16px}
    .sfhl-tab{padding:8px 10px;font-size:12.5px;font-weight:500;color:#5b6472;cursor:pointer;border-bottom:2px solid transparent;transition:color .12s,border-color .12s;white-space:nowrap;display:flex;align-items:center;gap:4px}
    .sfhl-tab svg{flex-shrink:0;opacity:.7;transition:opacity .12s} .sfhl-tab.active svg,.sfhl-tab:hover svg{opacity:1}
    .sfhl-tab:hover{color:#374151} .sfhl-tab.active{color:#0b5cab;border-bottom-color:#0176d3}
    .sfhl-tab-badge{font-size:12px;font-weight:600;background:#e5e7eb;color:#4b5563;padding:0 5px;border-radius:99px;margin-left:4px}
    .sfhl-tab.active .sfhl-tab-badge{background:#eef4ff;color:#0b5cab}

    /* Tab content */
    .sfhl-tab-content{display:none;flex:1;flex-direction:column;min-height:0;overflow:hidden}
    .sfhl-tab-content.active{display:flex}

    /* Overflow menu */

    /* Search bar (shared) */
    .sfhl-search{padding:8px 16px;border-bottom:1px solid #f3f4f6;flex-shrink:0;position:relative}
    .sfhl-search input{width:100%;padding:6px 28px 6px 30px;border:1px solid #e5e7eb;border-radius:6px;font-size:12px;background:#fff url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='14' viewBox='0 0 24 24' fill='none' stroke='%239ca3af' stroke-width='2' stroke-linecap='round'%3E%3Ccircle cx='11' cy='11' r='8'/%3E%3Cline x1='21' y1='21' x2='16.65' y2='16.65'/%3E%3C/svg%3E") 10px center no-repeat;transition:border-color .12s}
    .sfhl-search input:focus{outline:none;border-color:#0176d3;box-shadow:0 0 0 2px rgba(1,118,211,.1)}
    .sfhl-search-clear{position:absolute;right:20px;top:50%;transform:translateY(-50%);cursor:pointer;color:#5b6472;font-size:13px;width:24px;height:24px;display:none;align-items:center;justify-content:center;border-radius:50%;transition:background .12s,color .12s}
    .sfhl-search-clear:hover{background:#f3f4f6;color:#374151} .sfhl-search-clear.vis{display:flex}

    /* Rules tab styles */
    .sfhl-colhdr{display:grid;grid-template-columns:20px 36px minmax(0,1fr) 28px 124px;gap:4px;padding:6px 16px;font-size:12px;font-weight:600;color:#5b6472;text-transform:uppercase;letter-spacing:.5px;border-bottom:1px solid #f3f4f6;flex-shrink:0}
    .sfhl-list{flex:1;overflow-y:auto;overflow-x:hidden;padding:2px 0;min-height:0}
    .sfhl-list::-webkit-scrollbar{width:4px} .sfhl-list::-webkit-scrollbar-thumb{background:#d1d5db;border-radius:4px}
    .sfhl-row{display:grid;grid-template-columns:20px 36px minmax(0,1fr) 28px 124px;gap:4px;padding:5px 16px;align-items:center;transition:background .12s;cursor:grab;border-left:3px solid transparent}
    .sfhl-row:hover{background:#f9fafb} .sfhl-row.disabled{opacity:.7} .sfhl-row.disabled .sfhl-r-term{text-decoration:line-through;color:#5b6472}
    .sfhl-row.dragging{opacity:.3;background:#eef4ff} .sfhl-row.drag-over-top{border-top:2px solid #0176d3} .sfhl-row.drag-over-bot{border-bottom:2px solid #0176d3}
    .sfhl-grip{color:#6b7280;cursor:grab;display:flex;align-items:center;justify-content:center}
    .sfhl-grip svg{width:14px;height:14px;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round}
    .sfhl-row:hover .sfhl-grip{color:#5b6472}
    .sfhl-r-term{width:100%;padding:4px 8px;border:1px solid transparent;border-radius:5px;font-size:12.5px;background:transparent;color:#1a1a1a;transition:border-color .12s,background .12s;text-overflow:ellipsis}
    .sfhl-r-term:hover{border-color:#e5e7eb;background:#fff} .sfhl-r-term:focus{outline:none;border-color:#0176d3;background:#fff;box-shadow:0 0 0 2px rgba(1,118,211,.1)}
    .sfhl-sw{position:relative;width:24px;height:24px;border-radius:5px;cursor:pointer;overflow:visible;border:2px solid #fff;box-shadow:0 0 0 1px #e5e7eb;transition:box-shadow .12s,transform .1s;margin:0 auto}
    .sfhl-sw:hover{box-shadow:0 0 0 1px #90d0fe;transform:scale(1.1)}
    .sfhl-sw .sfhl-sw-fill{position:absolute;inset:0;border-radius:3px} .sfhl-sw input[type="color"]{position:absolute;opacity:0;width:0;height:0;pointer-events:none}
    .sfhl-palette{position:fixed;background:#fff;border:1px solid #e5e7eb;border-radius:10px;box-shadow:0 8px 28px rgba(0,0,0,.14);padding:8px;z-index:2147483647;opacity:0;visibility:hidden;pointer-events:none;transition:opacity .12s;min-width:200px}
    .sfhl-palette.vis{opacity:1;visibility:visible;pointer-events:auto}
    .sfhl-palette-label{font-size:12px;font-weight:600;color:#5b6472;text-transform:uppercase;letter-spacing:.3px;margin-bottom:6px}
    .sfhl-palette-grid{display:grid;grid-template-columns:repeat(5,1fr);gap:4px;margin-bottom:8px;max-width:180px}
    .sfhl-preset{width:30px;height:30px;border-radius:6px;border:2px solid transparent;cursor:pointer;transition:border-color .1s,transform .1s;position:relative}
    .sfhl-preset:hover{transform:scale(1.12);border-color:#90d0fe} .sfhl-preset.active{border-color:#0176d3;box-shadow:0 0 0 1px #0176d3}
    .sfhl-preset-name{position:absolute;bottom:-1px;left:50%;transform:translateX(-50%);font-size:12px;color:#5b6472;white-space:nowrap;opacity:0;transition:opacity .1s;pointer-events:none}
    .sfhl-preset:hover .sfhl-preset-name{opacity:1}
    .sfhl-palette-custom{display:flex;align-items:center;gap:6px;padding:6px 8px 2px;border-top:1px solid #f3f4f6;margin:0 -8px;cursor:pointer;font-size:12px;color:#4b5563;transition:color .1s}
    .sfhl-palette-custom:hover{color:#0b5cab} .sfhl-palette-custom svg{width:12px;height:12px;stroke:currentColor;fill:none;stroke-width:2}
    .sfhl-row-acts{display:flex;gap:2px;align-items:center;justify-content:flex-end;min-width:0}
    .sfhl-ra{height:24px;min-width:24px;border:none;border-radius:4px;background:transparent;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:3px;transition:color .1s,background .1s;padding:0 5px;font-size:12px;font-weight:500;white-space:nowrap}
    .sfhl-ra svg{width:12px;height:12px;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;flex-shrink:0}
    .sfhl-ra.toggle-on{color:#15803d} .sfhl-ra.toggle-on svg{fill:#16a34a;stroke:none}
    .sfhl-ra.toggle-off{color:#5b6472} .sfhl-ra.toggle-off svg{stroke:#9ca3af}
    .sfhl-ra.alarm-on{color:#b91c1c} .sfhl-ra.alarm-on svg{stroke:#dc2626;fill:#fee2e2}
    .sfhl-ra.alarm-off svg{stroke:#cbd5e1;fill:none} .sfhl-ra.alarm-off:hover svg{stroke:#dc2626}
    /* #2 Farb-Legende über der Case-Liste */
    .sfhl-legend{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:6px 10px;margin:0 0 4px;background:#f8f9fb;border:1px solid #e5e7eb;border-radius:6px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif}
    .sfhl-legend-ttl{font-size:12px;font-weight:700;color:#5b6472;text-transform:uppercase;letter-spacing:.4px;margin-right:2px}
    .sfhl-legend-chip{display:inline-flex;align-items:center;gap:5px;font-size:12px;color:#374151;background:#fff;border:1px solid #e5e7eb;border-radius:99px;padding:2px 8px}
    .sfhl-legend-chip b{color:#0b5cab;font-size:12px}
    .sfhl-legend-sw{width:10px;height:10px;border-radius:3px;flex-shrink:0;box-shadow:inset 0 0 0 1px rgba(0,0,0,.08)}
    .sfhl-legend-bell{font-size:12px}
    /* #3 „Regel aus Auswahl"-Button */
    .sfhl-sel-wrap{position:absolute;z-index:2147483646;display:flex;gap:4px}
    .sfhl-sel-btn{background:#0176d3;color:#fff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;font-size:12px;font-weight:600;padding:5px 10px;border-radius:6px;box-shadow:0 4px 14px rgba(0,0,0,.25);cursor:pointer;user-select:none;white-space:nowrap}
    .sfhl-sel-btn:hover{background:#014486}
    /* v4.6.0 Geräte-Doku-Lookup Popup */
    .sfhl-doku-pop{position:absolute;z-index:2147483646;min-width:200px;max-width:340px;background:#fff;border:1px solid #e5e7eb;border-radius:8px;box-shadow:0 8px 28px rgba(0,0,0,.18);padding:8px 10px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif}
    .sfhl-doku-hd{font-size:12px;font-weight:700;color:#0b5cab;margin:0 0 6px;word-break:break-all}
    .sfhl-doku-grp{font-size:12px;font-weight:700;color:#5b6472;text-transform:uppercase;letter-spacing:.4px;margin:6px 0 3px}
    .sfhl-doku-row{display:flex;flex-wrap:wrap;gap:5px}
    .sfhl-doku-lnk{display:inline-block;font-size:12px;font-weight:600;color:#0b5cab;background:#eef4ff;border:1px solid #cfe3fb;border-radius:5px;padding:3px 9px;text-decoration:none;cursor:pointer}
    .sfhl-doku-lnk:hover{background:#0176d3;color:#fff;border-color:#0176d3}
    .sfhl-doku-more{margin-top:8px;font-size:12px;font-weight:600;color:#0b5cab;cursor:pointer;user-select:none}
    .sfhl-doku-more:hover{text-decoration:underline}
    /* Doku Tab */
    .sfhl-doku-tab-bar,.sfhl-feat-bar{display:flex;align-items:center;gap:8px;padding:8px 12px;border-bottom:1px solid #f3f4f6;flex-shrink:0}
    .sfhl-feat-bar-label{font-size:12px;color:#4b5563}
    .sfhl-feat-bar.off .sfhl-feat-bar-label{color:#5b6472;text-decoration:line-through}
    .sfhl-doku-form{display:flex;flex-direction:column;gap:6px;padding:10px 12px;border-top:1px solid #eef4ff;background:#f8faff;flex-shrink:0}
    .sfhl-doku-form-row{display:flex;gap:6px}
    .sfhl-doku-f-key{flex:0 0 100px;padding:5px 8px;border:1px solid #e5e7eb;border-radius:5px;font-size:12px}
    .sfhl-doku-f-type{flex:1;padding:5px 6px;border:1px solid #e5e7eb;border-radius:5px;font-size:12px;background:#fff}
    .sfhl-doku-f-label,.sfhl-doku-f-url,.sfhl-doku-f-cat{width:100%;box-sizing:border-box;padding:5px 8px;border:1px solid #e5e7eb;border-radius:5px;font-size:12px}
    .sfhl-doku-f-url:invalid{border-color:#f87171}
    .sfhl-doku-form-acts{display:flex;gap:6px;justify-content:flex-end}
    .sfhl-doku-link-list{flex:1;overflow-y:auto;padding:6px 0}
    .sfhl-doku-entry{display:flex;flex-direction:column;gap:3px;padding:7px 12px;border-bottom:1px solid #f9fafb;cursor:default}
    .sfhl-doku-entry:hover{background:#f9fafb}
    .sfhl-doku-entry-top{display:flex;align-items:center;gap:6px}
    .sfhl-doku-entry-key{font-size:12px;font-weight:700;background:#eef4ff;color:#0b5cab;border-radius:4px;padding:1px 6px;flex-shrink:0}
    .sfhl-doku-entry-type{font-size:12px;color:#5b6472;background:#f3f4f6;border-radius:3px;padding:1px 5px;flex-shrink:0}
    .sfhl-doku-entry-label{font-size:12px;font-weight:500;color:#1a1a1a;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .sfhl-doku-entry-url{font-size:12px;color:#5b6472;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .sfhl-doku-entry-acts{display:flex;gap:4px;flex-shrink:0}
    .sfhl-doku-entry-edit,.sfhl-doku-entry-del{display:flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:4px;cursor:pointer;color:#5b6472;transition:background .1s,color .1s}
    .sfhl-doku-entry-edit:hover{background:#eef4ff;color:#0b5cab}
    .sfhl-doku-entry-del:hover{background:#fee2e2;color:#b91c1c}
    .sfhl-doku-entry.disabled .sfhl-doku-entry-key,.sfhl-doku-entry.disabled .sfhl-doku-entry-label,.sfhl-doku-entry.disabled .sfhl-doku-entry-url{opacity:.4;text-decoration:line-through}
    .sfhl-doku-empty{padding:24px 16px;text-align:center;color:#5b6472;font-size:12px}
    /* #4 Header-Icon in der SLDS-Kopfleiste */
    .sfhl-hdr-item .sfhl-hdr-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;width:2rem;height:2rem;min-width:2rem;background:transparent;border:none;cursor:pointer;color:inherit;padding:0}
    .sfhl-hdr-mark{display:inline-flex;width:20px;height:20px}
    .sfhl-hdr-mark svg{width:20px;height:20px;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
    .sfhl-hdr-btn .sfhl-hdr-dot{position:absolute;top:4px;right:4px;width:7px;height:7px;border-radius:50%;background:#10b981;box-shadow:0 0 0 1.5px rgba(255,255,255,.6)}
    .sfhl-hdr-btn:hover{opacity:.75}
    .sfhl-ra:hover{background:#f3f4f6} .sfhl-ra.del{color:#5b6472;padding:0 3px} .sfhl-ra.del:hover{color:#b91c1c;background:#fef2f2}
    .sfhl-add-bar{display:flex;gap:6px;padding:8px 16px;border-top:1px solid #f3f4f6;flex-shrink:0}
    .sfhl-add-toggle{display:flex;align-items:center;gap:6px;padding:5px 10px;border:1px dashed #d1d5db;border-radius:6px;background:none;cursor:pointer;color:#5b6472;font-size:12px;transition:all .15s;width:100%;justify-content:center}
    .sfhl-add-toggle:hover{border-color:#0176d3;color:#0b5cab;background:#eef4ff}
    .sfhl-add-toggle svg{width:14px;height:14px;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round}
    .sfhl-add-form{display:none;padding:10px 16px;border-top:1px solid #f3f4f6;background:#fafafa;flex-shrink:0} .sfhl-add-form.vis{display:block}
    .sfhl-add-row{display:grid;grid-template-columns:minmax(0,1fr) 32px;gap:6px;align-items:center}
    .sfhl-add-form input[type="text"]{padding:7px 10px;border:1px solid #e5e7eb;border-radius:6px;font-size:12.5px;width:100%}
    .sfhl-add-form input[type="text"]:focus{outline:none;border-color:#0176d3;box-shadow:0 0 0 2px rgba(1,118,211,.1)}
    .sfhl-add-acts{display:flex;gap:6px;margin-top:8px;justify-content:space-between;align-items:center}
    .sfhl-match-badge{font-size:12px;color:#4b5563;display:flex;align-items:center;gap:4px} .sfhl-match-badge .num{font-weight:600;color:#0b5cab}
    .sfhl-btn-sm{padding:5px 12px;border-radius:6px;font-size:12px;font-weight:500;cursor:pointer;border:1px solid #e5e7eb;background:#fff;color:#374151;transition:all .12s} .sfhl-btn-sm:hover{background:#f9fafb}
    .sfhl-btn-primary{background:#0176d3!important;border-color:#0176d3!important;color:#fff!important} .sfhl-btn-primary:hover{background:#014486!important}
    .sfhl-sp{font-size:12px;font-weight:600;padding:1px 6px;border-radius:99px;margin-left:8px} .sfhl-sp-on{background:#d1fae5;color:#065f46} .sfhl-sp-off{background:#f1f5f9;color:#475569}
    .sfhl-tgl{position:relative;width:40px;height:24px;display:inline-block;flex-shrink:0} .sfhl-tgl input{opacity:0;position:absolute;inset:0;width:100%;height:100%;margin:0;cursor:pointer;z-index:1}
    .sfhl-tgl .sl{position:absolute;inset:0;background:#d1d5db;border-radius:99px;cursor:pointer;transition:background .2s}
    .sfhl-tgl .sl::before{content:'';position:absolute;width:20px;height:20px;left:2px;top:2px;background:#fff;border-radius:50%;transition:transform .2s;box-shadow:0 1px 2px rgba(0,0,0,.15)}
    .sfhl-tgl input:checked+.sl{background:#0176d3} .sfhl-tgl input:checked+.sl::before{transform:translateX(16px)}

    /* ===== Snippets Tab ===== */
    .sfhl-snip-list{flex:1;overflow-y:auto;padding:4px 0;min-height:0}
    .sfhl-snip-list::-webkit-scrollbar{width:4px} .sfhl-snip-list::-webkit-scrollbar-thumb{background:#d1d5db;border-radius:4px}
    .sfhl-snip-row{padding:8px 16px;border-bottom:1px solid #f8f8f8;cursor:pointer;transition:background .1s}
    .sfhl-snip-row:hover{background:#f9fafb}
    .sfhl-snip-row-top{display:flex;align-items:center;gap:8px}
    .sfhl-snip-trigger{font-family:monospace;font-size:12px;font-weight:600;color:#0b5cab;background:#eef4ff;padding:1px 6px;border-radius:4px;flex-shrink:0}
    .sfhl-snip-label{font-size:12.5px;font-weight:500;color:#1a1a1a;flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .sfhl-snip-preview{font-size:12px;color:#5b6472;margin-top:3px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%}
    .sfhl-snip-copy{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:5px;background:transparent;cursor:pointer;color:#5b6472;flex-shrink:0;transition:color .12s,background .12s;padding:0;border:none}
    .sfhl-snip-copy:hover{color:#0b5cab;background:#eef4ff}
    .sfhl-snip-copy svg{width:13px;height:13px;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}

    /* Snippet editor (inline) */
    .sfhl-snip-editor{display:none;padding:12px 16px;border-top:1px solid #f3f4f6;background:#fafafa;flex-shrink:0;overflow-y:auto;max-height:75vh}
    .sfhl-snip-editor.vis{display:block}
    .sfhl-snip-editor .sfhl-field{margin-bottom:8px}
    .sfhl-snip-editor .sfhl-field label{display:block;font-size:12px;font-weight:600;color:#5b6472;text-transform:uppercase;letter-spacing:.3px;margin-bottom:3px}
    .sfhl-snip-editor input,.sfhl-snip-editor select{width:100%;padding:6px 10px;border:1px solid #e5e7eb;border-radius:6px;font-size:12.5px}
    .sfhl-snip-editor input:focus,.sfhl-snip-editor select:focus,.sfhl-snip-editor textarea:focus{outline:none;border-color:#0176d3;box-shadow:0 0 0 2px rgba(1,118,211,.1)}
    .sfhl-snip-editor textarea{width:100%;padding:8px 10px;border:1px solid #e5e7eb;border-radius:6px;font-size:12px;font-family:monospace;min-height:160px;resize:vertical;line-height:1.5;white-space:pre;overflow-x:auto}
    .sfhl-snip-editor .sfhl-ed-row{display:grid;grid-template-columns:1fr 1fr;gap:8px}
    .sfhl-snip-editor .sfhl-ed-foot{display:flex;justify-content:space-between;align-items:center;margin-top:8px;padding-top:8px;border-top:1px solid #e5e7eb}

    /* Snippet settings area */

    /* ===== Snippet Dropdown (trigger autocomplete) ===== */
    .sfhl-dropdown{position:fixed;background:#fff;border:1px solid #e5e7eb;border-radius:10px;box-shadow:0 8px 32px rgba(0,0,0,.16);padding:4px;z-index:2147483647;min-width:260px;max-width:400px;max-height:min(300px,45vh);overflow-y:auto;visibility:hidden;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif}
    .sfhl-dropdown.vis{visibility:visible}
    .sfhl-dropdown::-webkit-scrollbar{width:4px} .sfhl-dropdown::-webkit-scrollbar-thumb{background:#d1d5db;border-radius:4px}
    .sfhl-dd-item{display:flex;flex-direction:column;padding:8px 10px;border-radius:6px;cursor:pointer;transition:background .1s}
    .sfhl-dd-item.selected{background:#dbeafe;box-shadow:inset 3px 0 0 #0176d3}
    .sfhl-dd-item-top{display:flex;align-items:center;gap:6px}
    .sfhl-dd-trigger{font-family:monospace;font-size:12px;font-weight:600;color:#0b5cab;background:#eef4ff;padding:1px 5px;border-radius:3px}
    .sfhl-dd-label{font-size:12px;font-weight:500;color:#1a1a1a}
    .sfhl-dd-cat{font-size:12px;color:#5b6472;margin-left:auto}
    .sfhl-dd-preview{font-size:12px;color:#5b6472;margin-top:2px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .sfhl-dd-hint{padding:6px 10px;font-size:12px;color:#5b6472;border-top:1px solid #f3f4f6;margin-top:2px}

    /* Category headers (snippets) */
    .sfhl-cat-hdr{display:flex;align-items:center;gap:6px;padding:6px 16px;cursor:pointer;user-select:none;background:#f9fafb;border-bottom:1px solid #f3f4f6;border-top:1px solid #f3f4f6;font-size:12px;font-weight:600;color:#4b5563;transition:background .12s}
    .sfhl-cat-hdr:hover{background:#f3f4f6}
    .sfhl-cat-hdr svg{width:12px;height:12px;stroke:currentColor;fill:none;stroke-width:2.5;stroke-linecap:round;stroke-linejoin:round;transition:transform .2s;flex-shrink:0}
    .sfhl-cat-hdr.collapsed svg{transform:rotate(-90deg)}
    .sfhl-cat-count{margin-left:auto;font-size:12px;font-weight:500;color:#5b6472}
    .sfhl-cat-body.collapsed{display:none}
    .sfhl-cat-del{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:3px;cursor:pointer;color:#6b7280;font-size:12px;flex-shrink:0;line-height:1;transition:background .1s,color .1s}
    .sfhl-cat-del:hover{background:#fee2e2;color:#b91c1c}

    /* Folder headers (rules) */
    .sfhl-folder-hdr{display:flex;align-items:center;gap:6px;padding:5px 12px 5px 16px;cursor:pointer;user-select:none;background:#eef4ff;border-bottom:1px solid #eef4ff;border-top:1px solid #eef4ff;font-size:12px;font-weight:600;color:#014486;transition:background .12s}
    .sfhl-folder-hdr:hover{background:#eef4ff}
    .sfhl-folder-hdr .sfhl-chev{width:12px;height:12px;stroke:currentColor;fill:none;stroke-width:2.5;stroke-linecap:round;stroke-linejoin:round;transition:transform .2s;flex-shrink:0}
    .sfhl-folder-hdr.collapsed .sfhl-chev{transform:rotate(-90deg)}
    .sfhl-folder-name{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .sfhl-folder-count{font-size:12px;font-weight:500;color:#0b5cab;opacity:.7;padding:0 4px}
    .sfhl-folder-del{padding:2px 4px;border-radius:4px;color:#5b6472;transition:color .1s,background .1s;margin-left:4px;display:flex;align-items:center}
    .sfhl-folder-del:hover{color:#b91c1c;background:#fef2f2}
    .sfhl-folder-del svg{width:11px;height:11px;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round}
    .sfhl-folder-body.collapsed{display:none}
    .sfhl-folder-body .sfhl-row{padding-left:28px}
    .sfhl-folder-hdr.drag-over-folder{background:#ddd6fe!important;outline:2px dashed #0176d3}
    /* v4.6.5: Sortier-Pfeile für Ordner + Snippet-Kategorien */
    .sfhl-mv{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:4px;cursor:pointer;color:#5b6472;font-size:12px;flex-shrink:0;user-select:none;transition:background .1s,color .1s}
    .sfhl-mv:hover{background:#dbeafe;color:#0b5cab}
    .sfhl-ungrouped-body.drag-over-folder{outline:2px dashed #9ca3af;background:#f9fafb}
    .sfhl-ungrouped-hdr{display:flex;align-items:center;gap:6px;padding:4px 16px;font-size:12px;font-weight:600;color:#5b6472;text-transform:uppercase;letter-spacing:.5px;border-bottom:1px solid #f3f4f6;background:#fafafa;flex-shrink:0}
    .sfhl-folder-add-btn{display:flex;align-items:center;gap:4px;padding:5px 10px;border:1px dashed #c4b5fd;border-radius:6px;background:none;cursor:pointer;color:#0b5cab;font-size:12px;font-weight:500;transition:all .15s;white-space:nowrap;flex-shrink:0}
    .sfhl-folder-add-btn:hover{border-color:#0176d3;background:#eef4ff}

    /* Rich-Text Toolbar */
    .sfhl-rte-toolbar{display:flex;gap:2px;padding:4px 6px;background:#f9fafb;border-bottom:1px solid #e5e7eb;flex-wrap:wrap}
    .sfhl-rtb{width:26px;height:26px;border:none;border-radius:4px;background:transparent;cursor:pointer;color:#374151;display:inline-flex;align-items:center;justify-content:center;font-size:13px;font-weight:600;transition:background .1s}
    .sfhl-rtb:hover{background:#e5e7eb} .sfhl-rtb.active{background:#ddd6fe;color:#0b5cab}
    .sfhl-rtb svg{width:14px;height:14px;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
    .sfhl-rte-divider{width:1px;background:#e5e7eb;margin:3px 2px;flex-shrink:0}
    .sfhl-rte-body{min-height:160px;max-height:420px;overflow-y:auto;overflow-x:auto;padding:8px 10px;font-size:12.5px;line-height:1.6;outline:none;white-space:pre-wrap}
    .sfhl-rte-body:focus{box-shadow:inset 0 0 0 2px rgba(1,118,211,.15)}
    .sfhl-rte-body ul,.sfhl-rte-body ol{padding-left:18px;margin:2px 0}
    .sfhl-rte-body a{color:#0b5cab;text-decoration:underline}
    /* Usage badge */
    /* Settings tab */
    .sfhl-settings-body{flex:1;overflow-y:auto;padding:12px 16px;min-height:0}
    .sfhl-settings-body::-webkit-scrollbar{width:4px} .sfhl-settings-body::-webkit-scrollbar-thumb{background:#d1d5db;border-radius:4px}
    .sfhl-set-section{margin-bottom:16px;padding-bottom:16px;border-bottom:1px solid #f3f4f6}
    .sfhl-set-section:last-child{border-bottom:none;margin-bottom:0}
    .sfhl-set-section h3{font-size:12px;font-weight:700;color:#5b6472;text-transform:uppercase;letter-spacing:.5px;margin:0 0 10px}
    /* Help accordion */
    .sfhl-help-acc{display:flex;flex-direction:column;gap:5px;padding:10px 14px 14px}
    .sfhl-help-sec{border:1px solid #e5e7eb;border-radius:8px;overflow:hidden}
    .sfhl-help-hdr{display:flex;align-items:center;gap:9px;padding:10px 12px;cursor:pointer;user-select:none;background:#f9fafb;transition:background .15s}
    .sfhl-help-hdr:hover{background:#f3f4f6}
    .sfhl-help-sec.sfhl-open>.sfhl-help-hdr{background:#eef4ff}
    .sfhl-help-dot{width:8px;height:8px;border-radius:50%;flex-shrink:0}
    .sfhl-help-lbl{font-size:12.5px;font-weight:600;color:#374151;flex:1}
    .sfhl-help-chv{width:12px;height:12px;stroke:#9ca3af;fill:none;stroke-width:2;stroke-linecap:round;flex-shrink:0;transition:transform .2s}
    .sfhl-help-sec.sfhl-open>.sfhl-help-hdr>.sfhl-help-chv{transform:rotate(180deg)}
    .sfhl-help-bdy{max-height:0;overflow:hidden;transition:max-height .28s ease}
    .sfhl-help-sec.sfhl-open>.sfhl-help-bdy{max-height:1200px}
    .sfhl-help-inn{padding:10px 14px 12px;font-size:12px;line-height:1.6;color:#374151;border-top:1px solid #f3f4f6}
    .sfhl-help-inn p{margin:0 0 7px}.sfhl-help-inn p:last-child{margin-bottom:0}
    .sfhl-help-inn ul{margin:3px 0 7px 16px;padding:0}.sfhl-help-inn li{margin-bottom:2px}
    .sfhl-help-inn code{background:#f3f4f6;border-radius:3px;padding:1px 4px;font-size:12px;font-family:monospace;color:#0b5cab}
    .sfhl-help-tbl{width:100%;border-collapse:collapse;font-size:12px;margin:5px 0 6px}
    .sfhl-help-tbl th{text-align:left;padding:4px 7px;font-weight:600;color:#4b5563;background:#f9fafb;border-bottom:1px solid #e5e7eb;font-size:12px}
    .sfhl-help-tbl td{padding:4px 7px;border-bottom:1px solid #f9fafb;vertical-align:top}
    .sfhl-help-tbl tr:last-child td{border-bottom:none}
    .sfhl-help-tbl td:first-child{white-space:nowrap;color:#4b5563}
    /* Snippet-Vorschau Popup */
    .sfhl-snip-prev{position:fixed;background:#fff;border:1px solid #e5e7eb;border-radius:10px;box-shadow:0 8px 32px rgba(0,0,0,.18);padding:12px 14px;z-index:2147483648;width:280px;max-height:220px;overflow:hidden;pointer-events:none;opacity:0;transition:opacity .12s}
    .sfhl-snip-prev.vis{opacity:1}
    .sfhl-snip-prev-lbl{font-size:12px;font-weight:700;color:#5b6472;text-transform:uppercase;letter-spacing:.4px;margin-bottom:7px}
    .sfhl-snip-prev-body{font-size:12px;line-height:1.55;color:#374151;overflow:hidden;max-height:170px}
    .sfhl-snip-prev-body b,.sfhl-snip-prev-body strong{font-weight:600}
    .sfhl-snip-prev-body i,.sfhl-snip-prev-body em{font-style:italic}
    .sfhl-snip-prev-body ul,.sfhl-snip-prev-body ol{padding-left:16px;margin:2px 0}
    .sfhl-snip-prev-body a{color:#0b5cab;text-decoration:underline}
    /* Empty states */
    .sfhl-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;padding:28px 16px;gap:7px;color:#5b6472}
    .sfhl-empty svg{width:38px;height:38px;stroke:#d1d5db;fill:none;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}
    .sfhl-empty-title{font-size:13px;font-weight:600;color:#4b5563;margin:0}
    .sfhl-empty-sub{font-size:12px;text-align:center;line-height:1.5;max-width:210px;margin:0}
    /* Hit count badge (Trefferstatistik) */
    .sfhl-hits{font-size:12px;font-weight:700;color:#0b5cab;background:#eef4ff;border-radius:99px;padding:1px 5px;flex-shrink:0;cursor:default}
    /* Priority badge */
    .sfhl-rule-prio{min-width:34px;height:26px;border-radius:6px;background:#f3f4f6;color:#5b6472;font-size:13px;font-weight:700;display:flex;align-items:center;justify-content:center;flex-shrink:0;font-family:monospace}
    /* v4.6.5: Prio direkt eintippbar — löst das Priorisieren über Ordnergrenzen hinweg */
    .sfhl-rule-prio-inp{width:34px;height:26px;box-sizing:border-box;border:1px solid #cfe3fb;border-radius:6px;background:#eef4ff;color:#0b5cab;font-size:13px;font-weight:700;text-align:center;font-family:monospace;padding:0;flex-shrink:0;cursor:text}
    .sfhl-rule-prio-inp:hover{border-color:#0176d3}
    .sfhl-rule-prio-inp:focus{outline:none;border-color:#0176d3;background:#fff;box-shadow:0 0 0 2px rgba(1,118,211,.15)}
    .sfhl-row:not(.disabled) .sfhl-rule-prio.has-prio{background:#eef4ff;color:#0b5cab}
    /* Category chips */
    /* RF countdown ring */
    .sfhl-set-row2{display:flex;align-items:center;gap:8px;margin-bottom:8px;font-size:12.5px;color:#374151}
    .sfhl-set-row2 label{min-width:128px;font-size:12px;color:#4b5563;flex-shrink:0}
    .sfhl-set-row2 input[type="text"],.sfhl-set-row2 select{flex:1;padding:6px 10px;border:1px solid #e5e7eb;border-radius:6px;font-size:12.5px}
    .sfhl-set-row2 input:focus,.sfhl-set-row2 select:focus{outline:none;border-color:#0176d3;box-shadow:0 0 0 2px rgba(1,118,211,.1)}
    .sfhl-set-actions{display:flex;flex-wrap:wrap;gap:6px;margin-top:4px}
    .sfhl-btn-danger{padding:6px 12px;border-radius:6px;font-size:12px;font-weight:500;cursor:pointer;border:1px solid #fca5a5;background:#fef2f2;color:#b91c1c;transition:all .12s}
    .sfhl-btn-danger:hover{background:#fee2e2;border-color:#f87171}
    /* Refresh tab */
    .sfhl-rf-presets{display:flex;gap:6px;margin-top:4px;flex-wrap:wrap}
    .sfhl-rf-preset{padding:3px 10px;border-radius:99px;border:1px solid #e5e7eb;background:#fff;font-size:12px;font-weight:500;color:#374151;cursor:pointer;transition:all .12s}
    .sfhl-rf-preset:hover{background:#eef4ff;border-color:#0176d3;color:#0b5cab}
    .sfhl-rf-preset.active{background:#0176d3;border-color:#0176d3;color:#fff}
    /* Editor always-on toolbar (plain mode too) */
    .sfhl-editor-wrap{border:1px solid #e5e7eb;border-radius:6px;overflow:hidden}
    .sfhl-editor-content{min-height:110px;max-height:200px;overflow-y:auto;padding:8px 10px;font-size:12.5px;line-height:1.6;outline:none;word-break:break-word;font-family:inherit}
    .sfhl-editor-content:focus{box-shadow:inset 0 0 0 2px rgba(1,118,211,.15)}
    .sfhl-editor-content ul,.sfhl-editor-content ol{padding-left:18px;margin:2px 0}
    .sfhl-editor-content a{color:#0b5cab;text-decoration:underline;cursor:pointer}

    /* Snippet Drag&Drop (#9) */
    .sfhl-snip-row{cursor:default}
    .sfhl-snip-row[draggable="true"]{cursor:grab}
    .sfhl-snip-row.sfhl-sn-dragging{opacity:.3;background:#eef4ff}
    .sfhl-snip-row.sfhl-sn-over-top{border-top:2px solid #0176d3}
    .sfhl-snip-row.sfhl-sn-over-bot{border-bottom:2px solid #0176d3}
    .sfhl-snip-grip{color:#6b7280;cursor:grab;flex-shrink:0;padding:0 2px;display:flex;align-items:center}
    .sfhl-snip-grip svg{width:12px;height:12px;stroke:currentColor;fill:none;stroke-width:2;stroke-linecap:round}
    .sfhl-snip-row:hover .sfhl-snip-grip{color:#5b6472}
    /* Kategorie-Umbenennung (#7) */
    .sfhl-cat-hdr span.sfhl-cat-name{cursor:text}
    /* Lang-Tabs (#34) */
    .sfhl-lang-tab{padding:3px 10px;border-radius:4px;font-size:12px;font-weight:600;cursor:pointer;border:1px solid #e5e7eb;background:#fff;color:#5b6472;transition:all .12s}
    .sfhl-lang-tab.active{background:#eef4ff;border-color:#0176d3;color:#0b5cab}
    /* Favoriten-Stern */
    .sfhl-fav{font-size:14px;cursor:pointer;flex-shrink:0;opacity:.35;transition:opacity .15s,color .15s;padding:0 2px;user-select:none;line-height:1}
    .sfhl-fav:hover{opacity:.7}
    .sfhl-fav.on{opacity:1;color:#a16207}

    /* Platzhalter-Picker (#43) */
    .sfhl-ph-picker{position:fixed;background:#fff;border:1px solid #e5e7eb;border-radius:10px;box-shadow:0 8px 28px rgba(0,0,0,.14);z-index:2147483647;width:300px;max-height:320px;overflow-y:auto;opacity:0;visibility:hidden;pointer-events:none;transition:opacity .12s}
    .sfhl-ph-picker.vis{opacity:1;visibility:visible;pointer-events:auto}
    .sfhl-ph-picker::-webkit-scrollbar{width:4px} .sfhl-ph-picker::-webkit-scrollbar-thumb{background:#d1d5db;border-radius:4px}
    .sfhl-ph-hdr{padding:8px 12px;font-size:12px;font-weight:700;color:#5b6472;text-transform:uppercase;letter-spacing:.5px;border-bottom:1px solid #f3f4f6;background:#f9fafb;position:sticky;top:0}
    .sfhl-ph-item{display:flex;align-items:center;justify-content:space-between;padding:6px 12px;cursor:pointer;transition:background .1s;border-bottom:1px solid #f8f8f8}
    .sfhl-ph-item:hover{background:#f3f4f6}
    .sfhl-ph-code{font-family:monospace;font-size:12px;font-weight:600;color:#0b5cab;background:#eef4ff;padding:1px 5px;border-radius:3px}
    .sfhl-ph-val{font-size:12px;color:#4b5563;max-width:140px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    /* Markdown-Import (#44) */
    .sfhl-rtb-md{font-size:12px;font-weight:700;letter-spacing:-.3px}

    /* Eingabe-Variable (#45) */
    .sfhl-var-hint{font-size:12px;color:#0b5cab;margin-top:2px}
    /* Zeichen-/Wortzähler */
    .sfhl-counter{font-size:12px;color:#5b6472;margin-top:3px;text-align:right;height:14px}
    .sfhl-counter .warn{color:#a16207;font-weight:600}
    /* Spellcheck-Sprachumschalter */
    .sfhl-spell-lang{font-size:12px;color:#5b6472;cursor:pointer;text-decoration:underline;text-underline-offset:2px}
    .sfhl-spell-lang:hover{color:#0b5cab}
    /* Footer */
    .sfhl-footer{padding:6px 16px;text-align:right;font-size:12px;color:#5b6472;border-top:1px solid #f3f4f6;flex-shrink:0;letter-spacing:.2px}
    .sfhl-footer a{color:#5b6472;text-decoration:none;transition:color .12s}
    .sfhl-footer a:hover{color:#0b5cab}

    /* v5: Dialoge, Case-Karte, Countdown, Kennzeichen in der Liste */
    .sfhl-panel [hidden]{display:none!important}
    .sfhl-panel *,.sfhl-modal *,.sfhl-dropdown *{box-sizing:border-box}
    .sfhl-panel button,.sfhl-modal button{font-family:inherit;line-height:1.3}
    :is(.sfhl-panel,.sfhl-modal,.sfhl-palette,.sfhl-ph-picker,.sfhl-toast,.sfhl-sel-wrap) :focus-visible{outline:2px solid #0b5cab;outline-offset:1px}
    .sfhl-btn-sm{min-height:28px} .sfhl-tab{min-height:32px} .sfhl-lang-tab,.sfhl-rf-preset{min-height:24px;display:inline-flex;align-items:center}
    .sfhl-search-clear.vis{display:flex} .sfhl-spell-lang{min-height:24px;display:inline-flex;align-items:center}
    .sfhl-fav{opacity:1;color:#6b7280;min-width:24px;height:24px;display:inline-flex;align-items:center;justify-content:center} .sfhl-fav.on{color:#a16207}
    .sfhl-folder-del{width:24px;height:24px;justify-content:center;color:#5b6472}
    .sfhl-ra.alarm-off,.sfhl-rule-more{color:#5b6472} .sfhl-ra.alarm-off svg{stroke:currentColor}
    .sfhl-counter{height:auto;min-height:16px}
    .sfhl-colhdr>:last-child{text-align:right}
    .sfhl-snip-label{min-height:24px;line-height:24px}
    .sfhl-tag{font-size:12px;color:#374151;background:#eef0f3;border-radius:4px;padding:1px 5px;max-width:56px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .sfhl-row:has(.sfhl-tag){grid-template-columns:20px 36px minmax(0,1fr) 28px auto}
    .sfhl-modal{width:420px;padding:18px 20px} .sfhl-modal h3{font-size:16px;margin-bottom:10px} .sfhl-modal-body{font-size:13px;max-height:60vh;overflow:auto;line-height:1.5} .sfhl-modal-body p{margin:0 0 10px} .sfhl-modal-body ul{margin:0 0 10px 18px;padding:0;list-style:disc}
    .sfhl-f{margin:0 0 12px} .sfhl-f label{display:block;font-weight:600;margin-bottom:4px} .sfhl-f small,.sfhl-f-check small{display:block;color:#4b5563;font-size:12px}
    .sfhl-f input,.sfhl-f select,.sfhl-f textarea,.sfhl-set-missing{width:100%;padding:7px 10px;border:1px solid #8a94a3;border-radius:6px;font:13px/1.4 inherit;font-family:inherit;color:#1a1a1a;background:#fff}
    .sfhl-f .sfhl-invalid{border-color:#b91c1c;box-shadow:0 0 0 2px rgba(185,28,28,.15)}
    .sfhl-f-check{display:flex;gap:8px;align-items:flex-start;padding:4px 0;cursor:pointer} .sfhl-f-check input{width:16px;height:16px;margin:2px 0 0;flex-shrink:0;position:static;opacity:1}
    .sfhl-modal .sfhl-btn-danger{margin-right:auto} .sfhl-modal-acts .sfhl-btn-danger{order:-1}
    .sfhl-diag{width:100%;font-size:12px;border-collapse:collapse} .sfhl-diag th{text-align:left;font-weight:600;padding:3px 8px 3px 0;vertical-align:top;white-space:nowrap} .sfhl-diag td{padding:3px 0;white-space:pre-wrap;overflow-wrap:anywhere}
    .sfhl-toast{max-width:min(560px,92vw)} .sfhl-toast--warn{background:#7a4a00} .sfhl-toast--warn::before{content:'!'}
    .sfhl-case-card{padding:10px 16px;border-bottom:1px solid #e5e7eb;background:#f4f8fd;flex-shrink:0;max-height:38vh;overflow:auto}
    .sfhl-cc-h{display:flex;gap:8px;align-items:baseline;font-size:13px} .sfhl-cc-h span{color:#4b5563;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .sfhl-cc-dev{display:flex;flex-wrap:wrap;gap:6px;align-items:center;font-size:12px;margin-top:6px}
    .sfhl-cc-acts{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
    .sfhl-cc-rem{display:flex;align-items:center;gap:10px;font-size:12px;margin-top:6px} .sfhl-cc-rem a{color:#0b5cab;margin-right:auto} .sfhl-cc-rem.due span{color:#b91c1c;font-weight:600}
    .sfhl-watch-note{padding:7px 16px;font-size:12px;background:#fff4d6;color:#5f3d00;border-bottom:1px solid #f0dca4;flex-shrink:0}
    .sfhl-note{font-size:12px;color:#4b5563;margin:6px 0;line-height:1.5} .sfhl-set-hint{font-size:12px;color:#4b5563}
    .sfhl-set-row2 input[type="number"]{width:90px;padding:6px 10px;border:1px solid #e5e7eb;border-radius:6px;font-size:13px}
    .sfhl-map summary{cursor:pointer;font-size:12.5px;color:#0b5cab;padding:4px 0} .sfhl-set-actions{margin:8px 0}
    .sfhl-bk-row{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:12px;padding:6px 0;border-bottom:1px solid #f3f4f6} .sfhl-bk-row small{display:block;font-size:12px;color:#4b5563}
    .sfhl-dd-num{font-size:12px;font-weight:600;color:#374151;background:#eef0f3;border-radius:4px;min-width:18px;text-align:center;flex-shrink:0} .sfhl-dd-label{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap} .sfhl-dd-fav{color:#a16207} .sfhl-dd-lang{font-size:12px;color:#0b5cab;font-weight:600}
    .sfhl-dd-item.selected .sfhl-dd-preview,.sfhl-dd-item.selected .sfhl-dd-cat{color:#374151}
    .sfhl-cd{position:fixed;z-index:5;transform:translateX(-50%);background:#fff;border:1px solid #c9d1dc;border-radius:9px;padding:0 5px;font:600 12px/15px -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#374151;pointer-events:none;white-space:nowrap}
    .sfhl-hdr-btn .sfhl-hdr-dot.off,.sfhl-trigger .sfhl-dot.off{background:#94a3b8} .sfhl-hdr-btn .sfhl-hdr-dot.warn,.sfhl-trigger .sfhl-dot.warn{background:#f59e0b;box-shadow:0 0 0 2px rgba(245,158,11,.35)}
    .sfhl-count:not(:empty){font-size:12px;font-weight:600;color:#4b5563;padding-left:6px;border-left:1px solid #d1d5db}
    .sfhl-sel-btn{border:none}
    [data-sfhl-tag]::after,[data-sfhl-dup]::after{display:inline-block;margin-left:6px;padding:0 5px;border-radius:4px;font:600 12px/16px -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;white-space:nowrap}
    [data-sfhl-tag]::after{content:attr(data-sfhl-tag);background:rgba(255,255,255,.75);color:#1f2937;border:1px solid rgba(0,0,0,.25)}
    [data-sfhl-dup]::after{content:attr(data-sfhl-dup);background:#374151;color:#fff}
    @media (prefers-reduced-motion:reduce){.sfhl-panel,.sfhl-toast,.sfhl-new-match td{transition:none;animation:none}}
  `;
  (document.head || document.documentElement).appendChild(styleEl);

  // ===== Build DOM =====
  const backdrop = document.createElement('div');
  backdrop.className = 'sfhl-backdrop';
  document.documentElement.appendChild(backdrop);

  const panel = document.createElement('div');
  panel.className = 'sfhl-panel';
  panel.innerHTML = `
    <div class="sfhl-resize"></div>
    <div class="sfhl-hdr">
      <div class="sfhl-hdr-top">
        <h2>Salesforce Tools</h2>
        <div class="sfhl-hdr-acts">
          <div class="sfhl-ib sfhl-settings-btn" role="button" tabindex="0" title="Einstellungen">
            <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
          </div>
          <div class="sfhl-ib sfhl-help-btn" role="button" tabindex="0" title="Hilfe">
            <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
          </div>
          <div class="sfhl-ib sfhl-close-btn" role="button" tabindex="0" title="Schlie\u00dfen">
            <svg viewBox="0 0 24 24"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </div>
        </div>
      </div>
      <div class="sfhl-tabs" role="tablist">
        <div class="sfhl-tab active" role="tab" data-tab="rules"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/></svg><span>Markierung</span><span class="sfhl-tab-badge sfhl-rules-count">0</span></div>
        <div class="sfhl-tab" role="tab" data-tab="snippets"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/></svg><span>Snippets</span><span class="sfhl-tab-badge sfhl-snip-count">0</span></div>
        <div class="sfhl-tab" role="tab" data-tab="doku"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/></svg><span>Doku</span><span class="sfhl-tab-badge sfhl-doku-count-badge">0</span></div>
      </div>
    </div>

    <div class="sfhl-case-card" hidden></div>
    <div class="sfhl-watch-note" role="status" hidden></div>

    <!-- ===== Markierung Tab ===== -->
    <div class="sfhl-tab-content active" data-tab="rules">
      <div class="sfhl-feat-bar sfhl-rules-feat-bar"><label class="sfhl-tgl" style="flex-shrink:0"><input type="checkbox" class="sfhl-rules-enabled"><span class="sl"></span></label><span class="sfhl-feat-bar-label">Markierung aktiv</span><span style="flex:1"></span><button type="button" class="sfhl-btn-sm sfhl-rule-view" title="Nach Ordnern sortiert oder in der Reihenfolge, in der die Regeln geprüft werden"></button></div>
      <div class="sfhl-search"><input type="text" placeholder="Regeln durchsuchen\u2026" class="sfhl-search-input"><span class="sfhl-search-clear" role="button" title="L\u00f6schen">\u2715</span></div>
      <div class="sfhl-colhdr"><div></div><div title="Priorität: 1 = wird zuerst geprüft. Zahl anklicken und ändern zum Umsortieren.">Prio</div><div>Stichwort</div><div>Farbe</div><div>Aktionen</div></div>
      <div class="sfhl-list"></div>
      <div class="sfhl-add-bar"><div class="sfhl-add-toggle" role="button"><svg viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>Neue Regel</div><div class="sfhl-folder-add-btn" role="button"><svg viewBox="0 0 24 24" style="width:13px;height:13px;stroke:currentColor;fill:none;stroke-width:2;flex-shrink:0"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>Ordner</div></div>
      <div class="sfhl-add-form">
        <div class="sfhl-add-row">
          <input type="text" placeholder="z.B. dringend oder Status=Neu" class="sfhl-new-term" title="Operatoren:&#10;  A + B  = AND (beide müssen vorkommen)&#10;  A | B  = OR (mindestens eins)&#10;  !text  = NICHT (darf nicht vorkommen)&#10;  /regex/i = Regulärer Ausdruck&#10;  Status=Neu  = nur in dieser Spalte&#10;  Alter > 4h, Frist < 1h = Zeit&#10;&#10;Beispiel: SLA + dringend | urgent">
          <div class="sfhl-sw sfhl-add-sw" title="Farbe wählen" style="margin:0 auto" data-color="#e6ffe6"><div class="sfhl-sw-fill" style="background:#e6ffe6"></div><input type="color" value="#e6ffe6" class="sfhl-new-color"></div>
        </div>
        <div class="sfhl-add-acts">
          <div class="sfhl-match-badge">Treffer: <span class="num">0</span></div>
          <div style="display:flex;gap:6px"><button type="button" class="sfhl-btn-sm sfhl-add-cancel">Abbrechen</button><button type="button" class="sfhl-btn-sm sfhl-btn-primary sfhl-add-save">Hinzuf\u00fcgen</button></div>
        </div>
      </div>
    </div>

    <!-- ===== Snippets Tab ===== -->
    <div class="sfhl-tab-content" data-tab="snippets">
      <div class="sfhl-feat-bar sfhl-snip-feat-bar"><label class="sfhl-tgl" style="flex-shrink:0"><input type="checkbox" class="sfhl-snip-enabled"><span class="sl"></span></label><span class="sfhl-feat-bar-label">Snippets aktiv</span><span style="flex:1"></span></div>
      <div class="sfhl-search"><input type="text" placeholder="Snippets durchsuchen\u2026" class="sfhl-snip-search-input"><span class="sfhl-search-clear" role="button" title="L\u00f6schen">\u2715</span></div>
      <div class="sfhl-snip-list"></div>
      <div class="sfhl-add-bar"><div class="sfhl-add-toggle sfhl-snip-add-toggle" role="button"><svg viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>Neues Snippet</div><div class="sfhl-folder-add-btn sfhl-snip-folder-add-btn" role="button"><svg viewBox="0 0 24 24" style="width:13px;height:13px;stroke:currentColor;fill:none;stroke-width:2;flex-shrink:0"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>Ordner</div></div>
      <div class="sfhl-snip-editor" data-mode="add">
        <div class="sfhl-ed-row"><div class="sfhl-field"><label>Trigger</label><input type="text" class="sfhl-ed-trigger" placeholder="gruss"></div><div class="sfhl-field"><label>Bezeichnung</label><input type="text" class="sfhl-ed-label" placeholder="Standardgru\u00df DE"></div></div>
        <div class="sfhl-field"><label>Ordner</label><input type="text" class="sfhl-ed-category" list="sfhl-cat-list" placeholder="z.B. Begr\u00fc\u00dfung"><datalist id="sfhl-cat-list"></datalist></div>
        <div class="sfhl-field">
          <label style="display:flex;align-items:center;justify-content:space-between">
            <span>Text</span>
            <span style="display:flex;gap:3px">
              <span class="sfhl-lang-tab active" data-lang="de" role="button">DE</span>
              <span class="sfhl-lang-tab" data-lang="en" role="button">EN</span>
            </span>
          </label>
          <div class="sfhl-editor-wrap">
            <div class="sfhl-rte-toolbar">
                            <button class="sfhl-rtb" data-cmd="bold" title="Fett"><b>B</b></button>
              <button class="sfhl-rtb" data-cmd="italic" title="Kursiv"><i style="font-style:italic">I</i></button>
              <button class="sfhl-rtb" data-cmd="underline" title="Unterstrichen"><u>U</u></button>
              <button class="sfhl-rtb" data-cmd="strikeThrough" title="Durchgestrichen"><s>S</s></button>
              <div class="sfhl-rte-divider"></div>
              <button class="sfhl-rtb" data-cmd="insertUnorderedList" title="Aufz\u00e4hlung"><svg viewBox="0 0 24 24"><line x1="9" y1="6" x2="20" y2="6"/><line x1="9" y1="12" x2="20" y2="12"/><line x1="9" y1="18" x2="20" y2="18"/><circle cx="4" cy="6" r="2" fill="currentColor" stroke="none"/><circle cx="4" cy="12" r="2" fill="currentColor" stroke="none"/><circle cx="4" cy="18" r="2" fill="currentColor" stroke="none"/></svg></button>
              <button class="sfhl-rtb" data-cmd="insertOrderedList" title="Nummeriert"><svg viewBox="0 0 24 24"><line x1="10" y1="6" x2="21" y2="6"/><line x1="10" y1="12" x2="21" y2="12"/><line x1="10" y1="18" x2="21" y2="18"/><text x="1" y="9" font-size="9" fill="currentColor" stroke="none">1.</text><text x="1" y="15" font-size="9" fill="currentColor" stroke="none">2.</text><text x="1" y="21" font-size="9" fill="currentColor" stroke="none">3.</text></svg></button>
              <div class="sfhl-rte-divider"></div>
              <button class="sfhl-rtb sfhl-rtb-link" title="Link einf\u00fcgen"><svg viewBox="0 0 24 24"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg></button>
              <button class="sfhl-rtb sfhl-rtb-clear" title="Formatierung entfernen"><svg viewBox="0 0 24 24"><path d="M6 13.87A4 4 0 0 1 7.41 6h8.18M18 12v6M6 18h8"/><line x1="2" y1="2" x2="22" y2="22"/></svg></button>
              <div class="sfhl-rte-divider"></div>
              <button class="sfhl-rtb sfhl-rtb-placeholder" title="Platzhalter einf\u00fcgen" style="font-size:12px;font-weight:700;letter-spacing:-.3px">{x}</button>
              <button class="sfhl-rtb sfhl-rtb-markdown sfhl-rtb-md" title="Markdown importieren (wird in HTML konvertiert)">MD</button>
              <div class="sfhl-rte-divider"></div>
              <select class="sfhl-rtb-snip-insert" title="Vorlage einf\u00fcgen" style="height:26px;font-size:12px;border:1px solid #e5e7eb;border-radius:4px;padding:0 4px;cursor:pointer;max-width:110px"><option value="">+ Vorlage</option></select>
            </div>
            <div class="sfhl-editor-content sfhl-rte-body" contenteditable="true" spellcheck="true" lang="de"></div>
          </div>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:3px"><span class="sfhl-spell-lang" data-lang="de">Rechtschreibung: DE</span><span class="sfhl-counter"></span></div>
        <div style="font-size:12px;color:#5b6472;margin-top:4px">Platzhalter mit <b>{x}</b> einfügen. <code>{|}</code> setzt den Cursor an diese Stelle.</div>
        <div class="sfhl-var-hint">Nachfragen beim Einfügen: <code>{eingabe:Termin}</code> oder <code>{auswahl:Weg:Telefon|Teams}</code></div>
        <div class="sfhl-ed-foot">
          <button type="button" class="sfhl-btn-sm sfhl-ed-cancel">Abbrechen</button>
          <div style="display:flex;gap:6px"><button type="button" class="sfhl-btn-sm sfhl-ed-delete danger" style="display:none;color:#b91c1c">L\u00f6schen</button><button type="button" class="sfhl-btn-sm sfhl-ed-duplicate" style="display:none">Duplizieren</button><button type="button" class="sfhl-btn-sm sfhl-btn-primary sfhl-ed-save">Speichern</button></div>
        </div>
      </div>
    </div>

    <!-- ===== Doku Tab ===== -->
    <div class="sfhl-tab-content" data-tab="doku">
      <div class="sfhl-feat-bar sfhl-doku-tab-bar">
        <label class="sfhl-tgl" style="flex-shrink:0"><input type="checkbox" class="sfhl-doku-enabled"><span class="sl"></span></label>
        <span class="sfhl-feat-bar-label">Lookup aktiv</span>
        <span style="flex:1"></span>
      </div>
      <div class="sfhl-search"><input type="text" placeholder="Doku durchsuchen\u2026" class="sfhl-doku-search-input"><span class="sfhl-search-clear" role="button" title="L\u00f6schen">\u2715</span></div>
      <div class="sfhl-doku-link-list"></div>
      <div class="sfhl-add-bar"><div class="sfhl-add-toggle sfhl-doku-new-btn" role="button"><svg viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>Neuer Eintrag</div><div class="sfhl-folder-add-btn sfhl-doku-folder-add-btn" role="button"><svg viewBox="0 0 24 24" style="width:13px;height:13px;stroke:currentColor;fill:none;stroke-width:2;flex-shrink:0"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>Ordner</div></div>
      <div class="sfhl-doku-form" style="display:none">
        <div class="sfhl-doku-form-row">
          <input type="text" class="sfhl-doku-f-key" placeholder="Code-Präfix (z.B. FMR)" maxlength="24">
          <select class="sfhl-doku-f-type">
            <option value="root">Produkt-Root</option>
            <option value="order">Ordercode</option>
            <option value="serial">Seriennummer</option>
            <option value="auftrag">Auftrag</option>
            <option value="free">Suche (immer)</option>
          </select>
        </div>
        <input type="text" class="sfhl-doku-f-label" placeholder="Bezeichnung (max. 100 Zeichen)" maxlength="100">
        <input type="text" class="sfhl-doku-f-url" placeholder="URL mit %s (z.B. https://example.com/?q=%s)" maxlength="500">
        <input type="text" class="sfhl-doku-f-cat" list="sfhl-doku-cat-list" placeholder="Ordner (optional)" maxlength="60"><datalist id="sfhl-doku-cat-list"></datalist>
        <div class="sfhl-doku-form-acts">
          <button type="button" class="sfhl-btn-sm sfhl-doku-f-cancel">Abbrechen</button>
          <button type="button" class="sfhl-btn-sm sfhl-btn-primary sfhl-doku-f-save">Speichern</button>
        </div>
      </div>
    </div>

    <!-- ===== Einstellungen Tab ===== -->
    <div class="sfhl-tab-content" data-tab="settings">
      <div class="sfhl-settings-body">
        <div class="sfhl-set-section">
          <h3>Allgemein</h3>
          <div class="sfhl-set-row2"><label>Dein Name</label><input type="text" class="sfhl-set-uname" placeholder="Max Mustermann"></div>
          <div class="sfhl-set-row2"><label>Kürzel beginnt mit</label><select class="sfhl-set-prefix">${PREFIXES.map(p=>`<option value="${p}">${p}</option>`).join('')}</select></div>
          <div class="sfhl-set-row2"><label>Snippet-Sprache</label><select class="sfhl-set-lang"><option value="auto">Automatisch aus dem Case</option><option value="de">Deutsch</option><option value="en">Englisch</option></select></div>
          <div class="sfhl-set-row2"><label>SF-Tools-Knopf</label><select class="sfhl-set-btnpos"><option value="header">Salesforce-Kopfleiste</option><option value="floating">Schwebend unten rechts</option></select></div>
          <p class="sfhl-note">Automatisch nutzt das Feld „Kommunikationssprache“. Für ein einzelnes Snippet geht auch <code>;;en gruss</code> oder <code>;;de gruss</code>.</p>
        </div>
        <div class="sfhl-set-section">
          <h3>Auto-Refresh der Case-Liste</h3>
          <div class="sfhl-set-row2"><label>Auto-Refresh</label><span class="sfhl-tgl"><input type="checkbox" class="sfhl-rf-enabled"><span class="sl"></span></span><span class="sfhl-set-hint"><span class="sfhl-sp"></span></span></div>
          <div class="sfhl-set-row2 rfr"><label>Intervall in Sekunden</label><input type="number" min="5" step="5" class="sfhl-rf-secs" placeholder="60"></div>
          <div class="sfhl-rf-presets">
            <button type="button" class="sfhl-rf-preset" data-secs="30">30 s</button>
            <button type="button" class="sfhl-rf-preset" data-secs="60">1 min</button>
            <button type="button" class="sfhl-rf-preset" data-secs="120">2 min</button>
            <button type="button" class="sfhl-rf-preset" data-secs="300">5 min</button>
          </div>
          <p class="sfhl-note sfhl-rf-status"></p>
        </div>
        <div class="sfhl-set-section">
          <h3>Alarm</h3>
          <div class="sfhl-set-row2"><label>Tab-Titel blinkt</label><span class="sfhl-tgl"><input type="checkbox" class="sfhl-sla-blink"><span class="sl"></span></span><span class="sfhl-set-hint"></span></div>
          <div class="sfhl-set-row2"><label>Ton</label><span class="sfhl-tgl"><input type="checkbox" class="sfhl-sla-sound"><span class="sl"></span></span><span class="sfhl-set-hint"></span></div>
          <div class="sfhl-set-row2"><label>Benachrichtigung</label><span class="sfhl-tgl"><input type="checkbox" class="sfhl-sla-notify"><span class="sl"></span></span><span class="sfhl-set-hint">auf dem Desktop</span></div>
          <p class="sfhl-note">Meldet neue Treffer von Regeln mit eingeschalteter Glocke. Der Alarm läuft nur, solange die Case-Liste mit Auto-Refresh in einem Browser-Tab offen ist. Lass sie am besten in einem eigenen Tab. Für verbindliche SLA-Fristen reicht ein Browser-Skript nicht aus.</p>
        </div>
        <div class="sfhl-set-section">
          <h3>Case-Liste</h3>
          <div class="sfhl-set-row2"><label>Regelname in der Zeile</label><span class="sfhl-tgl"><input type="checkbox" class="sfhl-tag-enabled"><span class="sl"></span></span><span class="sfhl-set-hint">hilft, wenn Farben schwer zu unterscheiden sind</span></div>
          <div class="sfhl-set-row2"><label>Mehrfachfälle zeigen</label><span class="sfhl-tgl"><input type="checkbox" class="sfhl-dupes-enabled"><span class="sl"></span></span><span class="sfhl-set-hint">Zahl neben gleicher Firma oder Seriennummer</span></div>
          <div class="sfhl-set-row2"><label>Farb-Legende</label><span class="sfhl-tgl"><input type="checkbox" class="sfhl-legend-enabled"><span class="sl"></span></span><span class="sfhl-set-hint">über der Liste</span></div>
          <div class="sfhl-set-row2"><label>Regel aus Auswahl</label><span class="sfhl-tgl"><input type="checkbox" class="sfhl-selrule-enabled"><span class="sl"></span></span><span class="sfhl-set-hint">Text in der Liste markieren und Regel anlegen</span></div>
        </div>
        <div class="sfhl-set-section">
          <h3>Anrede und Signatur</h3>
          <div class="sfhl-set-row2"><label>Automatisch ergänzen</label><span class="sfhl-tgl"><input type="checkbox" class="sfhl-wrap-enabled"><span class="sl"></span></span><span class="sfhl-set-hint"></span></div>
          <div class="sfhl-set-row2"><label>Wo</label><select class="sfhl-wrap-scope"><option value="mail">Nur im E-Mail-Editor</option><option value="all">In allen mehrzeiligen Feldern</option></select></div>
          <div class="sfhl-set-row2"><label>Anrede</label><select class="sfhl-wrap-anrede"></select></div>
          <div class="sfhl-set-row2"><label>Signatur</label><select class="sfhl-wrap-sig"></select></div>
          <p class="sfhl-note">Umschalt+Enter fügt ein Snippet ohne Anrede und Signatur ein.</p>
        </div>
        <div class="sfhl-set-section">
          <h3>Angaben erfragen</h3>
          <p class="sfhl-note">Eine Angabe pro Zeile, Englisch nach einem senkrechten Strich.</p>
          <textarea class="sfhl-set-missing" rows="6" aria-label="Angaben erfragen"></textarea>
        </div>
        <div class="sfhl-set-section">
          <h3>Karten und Route</h3>
          <div class="sfhl-set-row2"><label>Meine Adresse</label><input type="text" class="sfhl-set-homeaddr" placeholder="Musterstraße 1, 12345 Musterstadt" maxlength="200"></div>
          <p class="sfhl-note">Startpunkt für „Route“, wenn du eine Adresse markierst. Sie bleibt in diesem Browser und geht erst beim Klick auf „Route“ an Google.</p>
        </div>
        <div class="sfhl-set-section">
          <h3>Feldzuordnung</h3>
          <p class="sfhl-note">Nur nötig, wenn ein Platzhalter leer bleibt oder den falschen Wert nimmt. Trage ein, wie das Feld bei euch im Case heißt. Mehrere Namen mit Komma trennen.</p>
          <details class="sfhl-map"><summary>Felder anpassen</summary>
${Object.entries(FIELD_DEFAULTS).map(([k, f]) => `<div class="sfhl-set-row2"><label>${f.name}</label><input type="text" data-map="${k}" placeholder="${f.l.slice(0, 3).join(', ')}"></div>`).join('')}
          </details>
        </div>
        <div class="sfhl-set-section">
          <h3>Sichern und teilen</h3>
          <div class="sfhl-set-actions">
            <button type="button" class="sfhl-btn-sm sfhl-act-export">Mein Backup</button>
            <button type="button" class="sfhl-btn-sm sfhl-act-export-team">Für Kollegen</button>
            <button type="button" class="sfhl-btn-sm sfhl-act-import">Datei importieren</button>
          </div>
          <p class="sfhl-note">„Mein Backup“ enthält auch Name, Adresse und Einstellungen. „Für Kollegen“ enthält nur Regeln, Snippets und Doku-Links und zählt den Stand hoch. Beim Übernehmen bleiben eigene Einträge unverändert.</p>
          <div class="sfhl-set-actions">
            <button type="button" class="sfhl-btn-sm sfhl-act-export-rules">Nur Regeln</button>
            <button type="button" class="sfhl-btn-sm sfhl-act-export-snips">Nur Snippets</button>
            <button type="button" class="sfhl-btn-sm sfhl-act-export-doku">Nur Doku-Links</button>
          </div>
        </div>
        <div class="sfhl-set-section">
          <h3>Automatische Sicherungen</h3>
          <div class="sfhl-backup-list"></div>
        </div>
        <div class="sfhl-set-section">
          <h3>Hilfe bei Problemen</h3>
          <div class="sfhl-set-actions">
            <button type="button" class="sfhl-btn-sm sfhl-act-diag">Diagnose anzeigen</button>
          </div>
        </div>
        <div class="sfhl-set-section">
          <h3>Zurücksetzen</h3>
          <div class="sfhl-set-actions">
            <button type="button" class="sfhl-btn-sm sfhl-btn-danger sfhl-act-reset-rules">Regeln</button>
            <button type="button" class="sfhl-btn-sm sfhl-btn-danger sfhl-act-reset-snips">Snippets</button>
            <button type="button" class="sfhl-btn-sm sfhl-btn-danger sfhl-act-reset">Alles</button>
          </div>
        </div>
      </div>
    </div>

    <!-- ===== Hilfe Tab ===== -->
    <div class="sfhl-tab-content" data-tab="help">
      <div class="sfhl-settings-body" style="padding:0">
        <div class="sfhl-help-acc">
          <div class="sfhl-help-sec sfhl-open">
            <div class="sfhl-help-hdr"><div class="sfhl-help-dot" style="background:#0176d3"></div><span class="sfhl-help-lbl">Überblick</span><svg class="sfhl-help-chv" viewBox="0 0 12 12"><polyline points="2,4 6,8 10,4"/></svg></div>
            <div class="sfhl-help-bdy"><div class="sfhl-help-inn"><p>Das Panel öffnest du mit dem Stift-Symbol in der Salesforce-Kopfleiste oder mit <code>Alt+R</code>. Am linken Rand lässt sich die Breite ziehen.</p><p>Der Punkt am Symbol zeigt die Überwachung der Liste: grün läuft, gelb ruht oder braucht Hilfe, grau ist aus.</p><p>Ist ein Case offen, steht oben im Panel die Case-Karte: Doku-Links zu diesem Gerät, Kopfdaten kopieren, fehlende Angaben erfragen und Wiedervorlage.</p></div></div>
          </div>
          <div class="sfhl-help-sec">
            <div class="sfhl-help-hdr"><div class="sfhl-help-dot" style="background:#b45309"></div><span class="sfhl-help-lbl">Markierung (Regeln)</span><svg class="sfhl-help-chv" viewBox="0 0 12 12"><polyline points="2,4 6,8 10,4"/></svg></div>
            <div class="sfhl-help-bdy"><div class="sfhl-help-inn"><p>Die Regeln werden von Position 1 an geprüft. Die <b>erste passende Regel</b> bestimmt die Farbe. „Ansicht: Priorität“ zeigt diese Reihenfolge ohne Ordner. Zum Umsortieren ziehen oder die Zahl ändern.</p><table class="sfhl-help-tbl"><tr><td><code>dringend</code></td><td>Text kommt vor, Groß- und Kleinschreibung egal</td></tr><tr><td><code>SLA + dringend</code></td><td>beides kommt vor</td></tr><tr><td><code>urgent | eilig</code></td><td>eines davon kommt vor</td></tr><tr><td><code>SLA + !closed</code></td><td>„closed“ kommt nicht vor</td></tr><tr><td><code>Status=Neu</code></td><td>nur in dieser Spalte</td></tr><tr><td><code>Alter > 4h</code></td><td>älter als 4 Stunden, auch <code>30min</code> oder <code>2t</code></td></tr><tr><td><code>Frist < 1h</code></td><td>weniger als 1 Stunde übrig oder überfällig</td></tr><tr><td><code>/Fehler\\s*\\d+/i</code></td><td>regulärer Ausdruck</td></tr></table><p>Für Alter und Frist muss die Liste eine passende Spalte zeigen, zum Beispiel „Eröffnet am“ oder „Fällig am“. Du kannst auch den genauen Spaltennamen verwenden.</p><p><b>Glocke:</b> meldet neue Treffer, auch wenn eine höhere Regel die Farbe bestimmt. <b>Drei Punkte:</b> Ordner wechseln, auf eine Listenansicht begrenzen, löschen.</p></div></div>
          </div>
          <div class="sfhl-help-sec">
            <div class="sfhl-help-hdr"><div class="sfhl-help-dot" style="background:#047857"></div><span class="sfhl-help-lbl">Snippets</span><svg class="sfhl-help-chv" viewBox="0 0 12 12"><polyline points="2,4 6,8 10,4"/></svg></div>
            <div class="sfhl-help-bdy"><div class="sfhl-help-inn"><p>Tippe <code>;;</code> in ein Textfeld und danach Kürzel oder Name. Tippfehler sind erlaubt.</p><table class="sfhl-help-tbl"><tr><td><code>↑ ↓</code></td><td>auswählen</td></tr><tr><td><code>Enter</code> / <code>Tab</code></td><td>einfügen</td></tr><tr><td><code>Umschalt+Enter</code></td><td>ohne Anrede und Signatur einfügen</td></tr><tr><td><code>Alt+1</code> bis <code>Alt+9</code></td><td>direkt einfügen</td></tr><tr><td><code>Esc</code></td><td>schließen</td></tr><tr><td><code>;;en gruss</code></td><td>englische Fassung</td></tr></table><p><b>Platzhalter</b></p><table class="sfhl-help-tbl"><tr><td><code>{anrede} {nachname}</code></td><td>Kontakt. Ohne Kontakt entsteht eine neutrale Anrede mit Hinweis.</td></tr><tr><td><code>{kontakt}</code> <code>{telefon}</code> <code>{mobil}</code></td><td>Kontaktdaten</td></tr><tr><td><code>{case}</code> <code>{betreff}</code></td><td>Case-Nummer und Betreff</td></tr><tr><td><code>{firma}</code> <code>{produkt}</code> <code>{seriennummer}</code></td><td>aus dem Case</td></tr><tr><td><code>{name}</code> <code>{datum}</code> <code>{uhrzeit}</code></td><td>dein Name, heute, jetzt</td></tr><tr><td><code>{eingabe:Termin}</code></td><td>fragt beim Einfügen nach</td></tr><tr><td><code>{auswahl:Weg:Telefon|Teams}</code></td><td>Auswahlliste beim Einfügen</td></tr><tr><td><code>{|}</code></td><td>hier steht danach der Cursor</td></tr></table><p>Bitte prüfe Namen und Text immer, bevor du eine E-Mail sendest.</p></div></div>
          </div>
          <div class="sfhl-help-sec">
            <div class="sfhl-help-hdr"><div class="sfhl-help-dot" style="background:#1d4ed8"></div><span class="sfhl-help-lbl">Auto-Refresh und Alarm</span><svg class="sfhl-help-chv" viewBox="0 0 12 12"><polyline points="2,4 6,8 10,4"/></svg></div>
            <div class="sfhl-help-bdy"><div class="sfhl-help-inn"><p>Klickt in Case-Listen den Aktualisieren-Knopf von Salesforce. Der Countdown steht unter dem Knopf. Beim Tippen wartet das Tool, neue Treffer blinken kurz.</p><p>Der Alarm braucht eine offene Case-Liste. Öffnest du im selben Browser-Tab einen Case, ruht er und der Punkt wird gelb.</p></div></div>
          </div>
          <div class="sfhl-help-sec">
            <div class="sfhl-help-hdr"><div class="sfhl-help-dot" style="background:#0f766e"></div><span class="sfhl-help-lbl">Doku und Adressen</span><svg class="sfhl-help-chv" viewBox="0 0 12 12"><polyline points="2,4 6,8 10,4"/></svg></div>
            <div class="sfhl-help-bdy"><div class="sfhl-help-inn"><p>Markiere einen Ordercode, eine Seriennummer oder einen Gerätetyp, dann erscheint „Doku-Links“. Das klappt nur, wenn im Tab Doku ein passender Link angelegt ist. <code>%s</code> in der Adresse steht für den markierten Text.</p><p>Bei einer markierten Adresse erscheinen „Google Maps“ und „Route“. Erst dein Klick sendet die Adresse an Google.</p></div></div>
          </div>
          <div class="sfhl-help-sec">
            <div class="sfhl-help-hdr"><div class="sfhl-help-dot" style="background:#6d28d9"></div><span class="sfhl-help-lbl">Sichern und mit Kollegen teilen</span><svg class="sfhl-help-chv" viewBox="0 0 12 12"><polyline points="2,4 6,8 10,4"/></svg></div>
            <div class="sfhl-help-bdy"><div class="sfhl-help-inn"><ul><li><b>Mein Backup:</b> alles, auch Name und Adresse. Nur für dich.</li><li><b>Für Kollegen:</b> Regeln, Snippets und Doku-Links mit Standnummer. Beim Import siehst du vorher, was neu, geändert oder entfernt ist. Eigene und selbst angepasste Einträge bleiben unverändert.</li><li><b>Import:</b> Bereiche einzeln ankreuzen, danach mit „Rückgängig“ zurücknehmen.</li><li><b>Automatische Sicherungen:</b> entstehen vor jedem Import und Zurücksetzen.</li></ul></div></div>
          </div>
          <div class="sfhl-help-sec">
            <div class="sfhl-help-hdr"><div class="sfhl-help-dot" style="background:#b91c1c"></div><span class="sfhl-help-lbl">Wenn etwas nicht klappt</span><svg class="sfhl-help-chv" viewBox="0 0 12 12"><polyline points="2,4 6,8 10,4"/></svg></div>
            <div class="sfhl-help-bdy"><div class="sfhl-help-inn"><table class="sfhl-help-tbl"><tr><td>Keine Farben</td><td>Ist „Markierung aktiv“ an? Hat die Regel ein Filterschild einer anderen Ansicht?</td></tr><tr><td>Kein Dropdown</td><td>Steht vor <code>;;</code> ein Leerzeichen, falls du <code>::</code>, <code>//</code> oder <code>!!</code> nutzt? Dann Einstellungen prüfen.</td></tr><tr><td>Platzhalter leer oder falsch</td><td>Einstellungen, Feldzuordnung: Feldnamen aus eurem Case eintragen.</td></tr><tr><td>Alarm bleibt still</td><td>Punkt gelb? Case-Liste in eigenem Tab öffnen. Ton spielt der Browser erst nach dem ersten Klick auf der Seite.</td></tr><tr><td>Sonstiges</td><td>Einstellungen, Diagnose anzeigen und kopieren.</td></tr></table></div></div>
          </div>
        </div>
      </div>
    </div>

    <div class="sfhl-footer">v${VERSION} &nbsp;·&nbsp; Tobias Jurgan &nbsp;·&nbsp; <a href="https://github.com/tJ-ek0/Tampermonkey-Salesforce-tools" target="_blank" rel="noopener">GitHub ↗</a> &nbsp;·&nbsp; <a href="https://opentoolkit.de" target="_blank" rel="noopener">opentoolkit.de ↗</a></div>
  `;
  document.documentElement.appendChild(panel);

  const triggerBtn = document.createElement('div');
  triggerBtn.className = 'sfhl-trigger'; triggerBtn.setAttribute('role','button');
  triggerBtn.innerHTML = '<span class="sfhl-dot"></span><span>SF Tools</span><span class="sfhl-count"></span>';
  document.documentElement.appendChild(triggerBtn);

  const fileInput = document.createElement('input'); fileInput.type='file'; fileInput.accept='.txt,.json'; fileInput.style.display='none';
  document.documentElement.appendChild(fileInput);

  // Shared palette
  const paletteEl = document.createElement('div'); paletteEl.className = 'sfhl-palette';
  paletteEl.innerHTML = `<div class="sfhl-palette-label">Farbe w\u00e4hlen</div><div class="sfhl-palette-grid">${COLOR_PRESETS.map(p=>`<div class="sfhl-preset" data-color="${p.hex}" style="background:${p.hex}" title="${p.name}"><span class="sfhl-preset-name">${p.name}</span></div>`).join('')}</div><div class="sfhl-palette-custom" role="button"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10"/><path d="M12 8v8m-4-4h8"/></svg>Eigene Farbe\u2026</div>`;
  document.documentElement.appendChild(paletteEl);

  // Platzhalter-Picker (#43)
  const phPicker = document.createElement('div'); phPicker.className = 'sfhl-ph-picker';
  document.documentElement.appendChild(phPicker);

  // Dropdown for snippet trigger
  const dropdown = document.createElement('div'); dropdown.className = 'sfhl-dropdown';
  document.documentElement.appendChild(dropdown);
  const snipPrev = document.createElement('div'); snipPrev.className = 'sfhl-snip-prev';
  document.documentElement.appendChild(snipPrev);
  let _snipPrevTimer = null;

  // ===== Refs =====
  const $ = s => panel.querySelector(s);
  const listEl      = $('.sfhl-list');
  const snipListEl  = $('.sfhl-snip-list');
  const searchInput = $('.sfhl-search-input');
  const snipSearch  = $('.sfhl-snip-search-input');
  const addForm     = $('.sfhl-add-form');
  const addTermEl   = $('.sfhl-new-term');
  const addSw       = $('.sfhl-add-sw');
  const addColorEl  = $('.sfhl-new-color');
  const matchBadge  = $('.sfhl-match-badge .num');
  const rfInput     = $('.sfhl-rf-secs');
  const rfCb        = $('.sfhl-rf-enabled');
  const snipEditor  = $('.sfhl-snip-editor');
  const setPrefix   = $('.sfhl-set-prefix');
  const setUname    = $('.sfhl-set-uname');
  const setLang     = $('.sfhl-set-lang');
  const wrapCb      = $('.sfhl-wrap-enabled');
  const wrapAnrSel  = $('.sfhl-wrap-anrede');
  const wrapSigSel  = $('.sfhl-wrap-sig');
  const slaBlinkCb  = $('.sfhl-sla-blink');
  const slaSoundCb  = $('.sfhl-sla-sound');
  const slaNotifyCb = $('.sfhl-sla-notify');
  const legendCb    = $('.sfhl-legend-enabled');
  const selRuleCb   = $('.sfhl-selrule-enabled');
  const btnPosSel   = $('.sfhl-set-btnpos');
  const setHomeAddr = $('.sfhl-set-homeaddr');
  const wrapScopeSel = $('.sfhl-wrap-scope');
  const missingEl   = $('.sfhl-set-missing');
  const FLAG_CBS    = [[$('.sfhl-tag-enabled'), 'row_tag'], [$('.sfhl-dupes-enabled'), 'dupes']];
  // Alle Einstellungen aus dem Speicher in die Oberfläche übernehmen
  function syncSettingsUi() {
    rfInput.value = String(loadRefreshSecs()); rfCb.checked = loadRefreshOn();
    setPrefix.value = loadPrefix(); setUname.value = loadUname(); setLang.value = loadLangSetting();
    wrapCb.checked = loadWrapOn(); wrapScopeSel.value = loadWrapScope();
    slaBlinkCb.checked = loadSla('blink'); slaSoundCb.checked = loadSla('sound'); slaNotifyCb.checked = loadSla('notify');
    legendCb.checked = loadLegendOn(); selRuleCb.checked = loadSelRuleOn(); btnPosSel.value = loadBtnPos(); setHomeAddr.value = loadHomeAddr();
    for (const [cb, key] of FLAG_CBS) cb.checked = loadFlag(key);
    missingEl.value = missingItems().map(x => x.join(' | ')).join('\n');
    const map = loadFieldMap(); panel.querySelectorAll('[data-map]').forEach(el => { el.value = map[el.dataset.map] || ''; });
    for (const [sel, on] of [['rules', loadRulesOn()], ['snip', loadSnipOn()], ['doku', loadDokuOn()]]) { const cb = $('.sfhl-' + sel + '-enabled'); cb.checked = on; cb.closest('.sfhl-feat-bar').classList.toggle('off', !on); }
    if (_ready) { updateRfPresets(); ruleFlat = loadFlag('rules_flat'); showRuleView(); }
  }

  // Wrap-Dropdowns befüllen — FIX v4.6.4: wird jetzt bei jedem renderSnippets()
  // aufgerufen (vorher nur bei Init/Prefix-Wechsel → neue/umbenannte Snippets fehlten
  // bis F5). Fehlt das gespeicherte Trigger-Snippet, wird das sichtbar markiert.
  function updateWrapDropdowns() {
    const prefix = loadPrefix();
    const opts = SNIPPETS.map(s => `<option value="${escH(s.trigger)}">${escH(prefix+s.trigger)} \u2014 ${escH(s.label)}</option>`).join('');
    for (const [sel, val] of [[wrapAnrSel, loadWrapAnrede()], [wrapSigSel, loadWrapSignatur()]]) {
      const exists = SNIPPETS.some(s => s.trigger === val);
      sel.innerHTML = (exists ? '' : `<option value="${escH(val)}">⚠ ${escH(prefix+val)} — Snippet fehlt</option>`) + opts;
      sel.value = val;
    }
  }

  // ===== Tab switching =====
  function switchTab(tabName) {
    panel.querySelectorAll('.sfhl-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tabName));
    panel.querySelectorAll('.sfhl-tab-content').forEach(c => c.classList.toggle('active', c.dataset.tab === tabName));
    $('.sfhl-help-btn').classList.toggle('active', tabName === 'help');
    $('.sfhl-settings-btn').classList.toggle('active', tabName === 'settings');
    // Offene Formulare bleiben stehen, damit beim Tab-Wechsel kein Entwurf verloren geht.
    panel.querySelectorAll('[data-tab]').forEach(t => { if (t.classList.contains('sfhl-tab')) t.setAttribute('aria-selected', String(t.dataset.tab === tabName)); });
    if (tabName === 'rules') renderRules();
  }
  panel.querySelectorAll('.sfhl-tab').forEach(tab => { tab.onclick = () => switchTab(tab.dataset.tab); });
  $('.sfhl-settings-btn').onclick = () => {
    const isSettings = $('.sfhl-tab-content[data-tab="settings"]').classList.contains('active');
    switchTab(isSettings ? 'rules' : 'settings');
  };
  $('.sfhl-help-btn').onclick = () => {
    const isHelp = $('.sfhl-tab-content[data-tab="help"]').classList.contains('active');
    switchTab(isHelp ? 'rules' : 'help');
  };

  function updatePill() {
    const on = loadRefreshOn();
    const pill = $('.sfhl-sp');
    if (pill) { pill.textContent = on ? loadRefreshSecs()+'s' : 'Aus'; pill.className = 'sfhl-sp ' + (on ? 'sfhl-sp-on' : 'sfhl-sp-off'); }
    const dot = triggerBtn.querySelector('.sfhl-dot');
    if (dot) dot.className = 'sfhl-dot' + (on ? '' : ' off');
    updateHeaderDot();
  }

  function updateBadges() {
    $('.sfhl-rules-count').textContent = String(RULES.length);
    $('.sfhl-snip-count').textContent = String(SNIPPETS.length);
  }
  updateBadges();

  // ===== Panel open/close =====
  let activeSwatch = null;
  function openPanel() {
    panel.classList.add('open'); backdrop.classList.add('vis'); applyPanelMinW();
    renderRules(); renderCaseCard();
    if (FRESH_INSTALL && !loadFlag('setup_done')) showSetup();
  }
  function closePanel() {
    if (!panel.classList.contains('open')) return;
    panel.classList.remove('open'); backdrop.classList.remove('vis'); closePalette(); phPicker.classList.remove('vis');
    if (panel.contains(document.activeElement)) document.activeElement.blur();
  }
  function closePalette() { paletteEl.classList.remove('vis'); activeSwatch = null; }

  updatePill();

  triggerBtn.onclick = openPanel;
  backdrop.onclick = closePanel;
  $('.sfhl-close-btn').onclick = closePanel;
  // Panel schließen bei Klick außerhalb
  document.addEventListener('mousedown', e => {
    if (!panel.classList.contains('open')) return;
    if (panel.contains(e.target) || triggerBtn.contains(e.target)) return;
    if (dropdown.contains(e.target)) return; // Dropdown nicht stören
    if (paletteEl.contains(e.target)) return;
    if (phPicker.contains(e.target)) return;
    if (e.target.closest?.('.sfhl-modal-ov,.sfhl-toast,.sfhl-hdr-item')) return; // eigene Dialoge gehören zum Panel
    closePanel();
  });
  const isAltR = e => e.altKey && !e.ctrlKey && (String(e.key).toLowerCase() === 'r' || e.code === 'KeyR'); // e.code: macOS liefert '®'
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') closePanel();
    if (isAltR(e)) { e.preventDefault(); panel.classList.contains('open') ? closePanel() : openPanel(); }
  });
  // Tasten in Panel und Dialogen: erst selbst auswerten, dann vor Salesforce verbergen (dessen
  // Kürzel wie 'e' oder 'o' würden sonst beim Tippen auslösen). window+Capture kommt als Erstes dran.
  const ENTER_ACTIONS = [
    ['.sfhl-new-term', () => $('.sfhl-add-save').click()],
    ['.sfhl-rf-secs,.sfhl-rule-prio-inp,.sfhl-r-term,.sfhl-set-uname,.sfhl-set-homeaddr', el => el.blur()],
    ['.sfhl-doku-form input', () => $('.sfhl-doku-f-save').click()],
    ['.sfhl-ed-trigger,.sfhl-ed-label,.sfhl-ed-category', () => $('.sfhl-ed-save').click()],
  ];
  function onToolKeydown(e) {
    const t = e.target, ov = t.closest('.sfhl-modal-ov');
    if (ov) {
      if (e.key === 'Escape') { e.preventDefault(); ov._close(null); }
      else if (e.key === 'Enter' && !e.isComposing && t.matches('input,select')) { e.preventDefault(); ov._enter(); }
      else if (e.key === 'Tab') { // Fokus im Dialog halten
        const f = [...ov.querySelectorAll('input,select,textarea,button')].filter(x => !x.disabled), a = document.activeElement;
        if (e.shiftKey && a === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
        else if (!e.shiftKey && a === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
      }
      return;
    }
    if (isAltR(e)) { e.preventDefault(); closePanel(); return; }
    if (e.key === 'Escape') {
      e.preventDefault();
      if (paletteEl.classList.contains('vis')) { const sw = activeSwatch; closePalette(); if (sw && sw.isConnected) sw.focus(); }
      else if (phPicker.classList.contains('vis')) phPicker.classList.remove('vis');
      else closePanel();
      return;
    }
    if (e.key === 'Enter' && !e.isComposing) for (const [sel, fn] of ENTER_ACTIONS) if (t.matches(sel)) { e.preventDefault(); fn(t); return; }
    if ((e.key === 'Enter' || e.key === ' ') && t.matches('[role="button"],[role="tab"]') && t.tagName !== 'BUTTON') { e.preventDefault(); t.click(); }
  }
  const TOOL_UI = '.sfhl-panel,.sfhl-modal-ov,.sfhl-toast,.sfhl-palette,.sfhl-ph-picker';
  window.addEventListener('keydown', e => {
    if (!e.target?.closest?.(TOOL_UI)) return;
    onToolKeydown(e);
    e.stopImmediatePropagation();
  }, true);
  // Klickbare Elemente per Tabulator erreichbar machen und für Vorleseprogramme benennen
  const CLICKABLE = '[role="button"],.sfhl-ra,.sfhl-mv,.sfhl-fav,.sfhl-snip-copy,.sfhl-sw,.sfhl-rf-preset,.sfhl-doku-entry-edit,.sfhl-doku-entry-del,.sfhl-lang-tab,.sfhl-cat-hdr,.sfhl-folder-hdr,.sfhl-snip-label,.sfhl-help-hdr,.sfhl-cat-del,.sfhl-folder-del,.sfhl-search-clear,.sfhl-preset,.sfhl-ph-item,.sfhl-tab,.sfhl-palette-custom,.sfhl-spell-lang';
  function a11y(root) {
    for (const el of root.querySelectorAll(CLICKABLE)) {
      if (el.tagName === 'BUTTON') continue;
      if (!el.hasAttribute('tabindex')) el.tabIndex = 0;
      if (!el.hasAttribute('role')) el.setAttribute('role', 'button');
      if (el.title && !el.hasAttribute('aria-label') && !el.textContent.trim()) el.setAttribute('aria-label', el.title);
    }
    for (const el of root.querySelectorAll('input:not([aria-label]),select:not([aria-label])')) {
      const l = el.placeholder || el.title || el.closest('.sfhl-set-row2,.rfr,.sfhl-field,.sfhl-feat-bar')?.querySelector('label:not(.sfhl-tgl),.sfhl-feat-bar-label')?.textContent;
      if (l) el.setAttribute('aria-label', l.trim());
    }
  }

  // Resize — Mindestbreite dynamisch: alle Tabs müssen sichtbar bleiben
  const tabsRowEl = panel.querySelector('.sfhl-tabs');
  function minPanelW() {
    let w = 34;
    tabsRowEl.querySelectorAll('.sfhl-tab').forEach(t => { w += t.offsetWidth; });
    return Math.max(340, Math.min(700, w));
  }
  function applyPanelMinW() {
    const m = minPanelW();
    panel.style.minWidth = m + 'px';
    if (panel.offsetWidth < m) panel.style.width = m + 'px';
  }
  const savedW = parseInt(localStorage.getItem(LS_PANEL_W), 10);
  if (savedW >= 340 && savedW <= 700) panel.style.width = savedW + 'px';
  const resizeHandle = panel.querySelector('.sfhl-resize');
  resizeHandle.addEventListener('mousedown', e => {
    e.preventDefault(); panel.classList.add('resizing');
    const minW = minPanelW();
    const onMove = ev => { panel.style.width = Math.max(minW, Math.min(700, window.innerWidth - ev.clientX)) + 'px'; };
    const onUp = () => { panel.classList.remove('resizing'); localStorage.setItem(LS_PANEL_W, String(parseInt(panel.style.width,10))); document.removeEventListener('mousemove',onMove); document.removeEventListener('mouseup',onUp); };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  });

  // Settings tab actions
  $('.sfhl-act-export').onclick       = () => doExport('all');
  $('.sfhl-act-export-rules').onclick  = () => doExport('rules');
  $('.sfhl-act-export-snips').onclick  = () => doExport('snips');
  $('.sfhl-act-import').onclick = () => { fileInput.value = ''; fileInput.click(); };
  $('.sfhl-act-export-doku').onclick = () => doExport('doku');
  $('.sfhl-act-export-team').onclick = () => exportTeam();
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

  // ===== Snippet Trigger Engine =====
  let ddSelectedIdx = -1;
  let _dismissed = null; // nach Esc bleibt das Dropdown für diese Trigger-Stelle geschlossen

  function closeDropdown() { dropdown.classList.remove('vis'); snipPrev.classList.remove('vis'); clearTimeout(_snipPrevTimer); ddSelectedIdx = -1; }
  function dismissDropdown() {
    const ti = dropdown._triggerInfo;
    _dismissed = ti ? { el: dropdown._el, node: ti.node || null, start: ti.start } : null;
    closeDropdown();
  }
  function selectDdItem(i) {
    ddSelectedIdx = i;
    dropdown.querySelectorAll('.sfhl-dd-item').forEach((it, k) => { it.classList.toggle('selected', k === i); it.setAttribute('aria-selected', String(k === i)); if (k === i) it.scrollIntoView({ block: 'nearest' }); });
  }

  // Cursor-Position in <textarea>/<input> über eine unsichtbare Kopie des Feldes bestimmen
  function fieldCaretRect(el) {
    const cs = getComputedStyle(el), r = el.getBoundingClientRect(), m = document.createElement('div');
    for (const k of ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing', 'lineHeight', 'textTransform', 'textIndent', 'wordSpacing', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'tabSize']) m.style[k] = cs[k];
    Object.assign(m.style, { position: 'fixed', visibility: 'hidden', left: '0', top: '0', boxSizing: 'border-box', borderStyle: 'solid', width: el.tagName === 'INPUT' ? 'auto' : (el.clientWidth + parseFloat(cs.borderLeftWidth) + parseFloat(cs.borderRightWidth)) + 'px', whiteSpace: el.tagName === 'INPUT' ? 'pre' : 'pre-wrap', overflowWrap: 'break-word' });
    m.textContent = el.value.slice(0, el.selectionStart);
    const mark = document.createElement('span'); mark.textContent = '\u200b'; m.appendChild(mark);
    document.documentElement.appendChild(m);
    const a = mark.getBoundingClientRect(), b = m.getBoundingClientRect(); m.remove();
    const top = r.top + a.top - b.top - el.scrollTop, left = r.left + a.left - b.left - el.scrollLeft;
    return { top: Math.max(r.top, Math.min(top, r.bottom - 8)), bottom: Math.max(r.top + 8, Math.min(top + a.height, r.bottom)), left: Math.max(r.left, Math.min(left, r.right)) };
  }
  function getCaretCoords(el) {
    try {
      if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') return fieldCaretRect(el);
      let ox = 0, oy = 0;
      const win = el.ownerDocument.defaultView || window;
      if (win !== window && win.frameElement) { const fr = win.frameElement.getBoundingClientRect(); ox = fr.left; oy = fr.top; }
      const sel = win.getSelection();
      const r = (sel && sel.rangeCount && sel.getRangeAt(0).getClientRects()[0]) || el.getBoundingClientRect();
      return { top: r.top + oy, bottom: r.bottom + oy, left: r.left + ox };
    } catch (e) { logErr('Cursor-Position', e); return { top: 180, bottom: 200, left: 200 }; }
  }

  // Sucht den Trigger im Text vor dem Cursor. Liefert null, wenn dort keiner beginnt.
  function parseTrigger(before) {
    const prefix = loadPrefix(), idx = before.lastIndexOf(prefix);
    if (idx < 0) return null;
    // "//" steht auch in https://, "::" und "!!" in normalem Text: nur am Wortanfang zählen
    if (prefix !== ';;' && idx > 0 && !/[\s\u200b\ufeff([{"'„>]/.test(before[idx - 1])) return null;
    const text = before.slice(idx + prefix.length).replace(/\u00a0/g, ' ');
    if (/\s/.test(text) && !/^(en|de) \S*$/i.test(text)) return null; // Leerzeichen nur nach en/de
    return { text, start: idx, end: before.length };
  }
  function getTriggerText(el) {
    if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
      if (typeof el.selectionStart !== 'number') return null;
      const t = parseTrigger(el.value.slice(0, el.selectionStart));
      return t && { ...t, type: 'plain' };
    }
    const win = el.ownerDocument?.defaultView || window, sel = win.getSelection();
    if (!sel || !sel.rangeCount) return null;
    let { startContainer: node, startOffset: pos } = sel.getRangeAt(0);
    if (node.nodeType !== 3) { // Cursor zwischen Elementen: Text direkt davor nehmen
      let n = node.childNodes[pos - 1];
      while (n && n.nodeType !== 3) n = n.lastChild;
      if (!n) return null;
      node = n; pos = n.nodeValue.length;
    }
    const t = parseTrigger(node.nodeValue.slice(0, pos));
    return t && { ...t, type: 'rich', node };
  }

  // ===== Rahmen: Anrede + Signatur =====
  function isEmailEditor(el) {
    if (el.tagName === 'INPUT') return false;
    if (el.ownerDocument !== document) return true; // TinyMCE/CKEditor laufen im iframe
    let n = el, hops = 0;
    while (n && n !== document.body && hops++ < 60) {
      if (n.nodeType === 1) {
        const s = n.tagName + ' ' + (n.getAttribute('class') || '') + ' ' + (n.id || '') + ' ' + (n.getAttribute('aria-label') || '');
        if (/e-?mail/i.test(s)) return true;
      }
      n = n.parentElement || n.getRootNode?.().host || null;
    }
    return false;
  }
  function wrapAllowed(el) {
    if (!loadWrapOn() || el.tagName === 'INPUT') return false;
    return loadWrapScope() === 'all' || isEmailEditor(el);
  }
  // Anrede/Signatur in der Sprache des Textes. Fehlt die englische Fassung, wird sie abgeleitet.
  function frameBody(trigger, lang, isGreeting) {
    const s = SNIPPETS.find(x => x.trigger === trigger); if (!s) return '';
    if (lang !== 'en') return s.body;
    if (s.bodyEn) return s.bodyEn;
    const en = SNIPPETS.find(x => x.trigger.toLowerCase() === trigger.toLowerCase() + 'en');
    if (en) return en.bodyEn || en.body;
    if (isGreeting) return GREET_EN;
    return s.body.replace(/(mit )?(freundlichen?|vielen?|besten?|herzlichen?) gr(ü|&uuml;)(ß|&szlig;|ss)en?/i, 'Kind regards');
  }
  function buildBody(snippet, activeLang, wrap) {
    let lang = activeLang === 'en' && snippet.bodyEn ? 'en' : 'de';
    let html = flattenBlocks(sanitizeHtml(lang === 'en' ? snippet.bodyEn : snippet.body));
    if (/^(dear|hello)\b/i.test(htmlToPlain(html))) lang = 'en'; // z.B. „anredeen“: englischer Text im deutschen Feld
    if (wrap) {
      const anr = loadWrapAnrede(), sig = loadWrapSignatur(), tr = snippet.trigger.toLowerCase();
      const own = [anr, anr + 'en', sig, sig + 'en'].some(t => t.toLowerCase() === tr);
      const plain = htmlToPlain(html);
      const hasGreet = /^(guten (tag|morgen|abend)|hallo|sehr geehrte|liebe[r]? |dear |hello|hi )/i.test(plain);
      const hasSig = /(freundliche[n]? grüße|beste[n]? grüße|viele[n]? grüße|(kind|best) regards)/i.test(plain);
      const f = (t, g) => flattenBlocks(sanitizeHtml(frameBody(t, lang, g)));
      if (!own && !hasGreet) { const a = f(anr, true); if (a) html = a + '<br><br>' + html; }
      if (!own && !hasSig) { const s = f(sig, false); if (s) html = html + '<br><br>' + s; }
    }
    return { html, lang };
  }

  // ===== Einfügen =====
  // Steht der Trigger-Text noch unverändert da? (nach Dialog oder Wartezeit)
  function triggerStillThere(el, ti) {
    const typed = loadPrefix() + ti.text;
    const cur = ti.type === 'plain' ? el.value : (ti.node.isConnected ? ti.node.nodeValue : '');
    return el.isConnected && cur.slice(ti.start, ti.end).replace(/\u00a0/g, ' ') === typed;
  }
  const NEEDS_CONTACT = /\{(anrede|nachname|kontakt|telefon|mobil)\}|\{!Contact\./i;
  async function insertSnippet(el, ti, snippet, noWrap = false) {
    const activeLang = dropdown._activeLang || loadDefaultLang();
    const { html, lang } = buildBody(snippet, activeLang, !noWrap && wrapAllowed(el));
    closeDropdown();
    const inputs = new Map(), asked = collectInputs(html);
    if (asked.length) {
      const res = await dlg({
        title: snippet.label || snippet.trigger,
        fields: asked.map(a => a.options ? { key: a.key, label: a.label, type: 'select', options: a.options, value: a.options[0] } : { key: a.key, label: a.label }),
        buttons: [{ label: 'Einfügen', value: 'ok', primary: true }],
      });
      if (!res) { _dismissed = { el, node: ti.node || null, start: ti.start }; el.focus(); return; } // Abbruch: nichts einfügen
      for (const a of asked) inputs.set(a.key, res.values[a.key]);
    }
    // Kontakt gerade erst geöffnet? Kurz auf die richtigen Daten warten statt alte zu nehmen.
    if (NEEDS_CONTACT.test(html) && !_contactApiDisabled && !currentContact()) {
      await Promise.race([prefetchContactApi(), new Promise(r => setTimeout(r, 2500))]);
    }
    if (!triggerStillThere(el, ti)) { toast('Text hat sich geändert, nichts eingefügt. Bitte Kürzel neu tippen.', 'info'); return; }
    const meta = { lang, inputs, empty: new Set() };
    const resolved = resolvePlaceholders(resolveLinks(html), meta);
    if (ti.type === 'plain') insertPlain(el, ti, resolved); else insertRich(el, ti, resolved);
    if (meta.empty.size) toast('Kein Kontakt gefunden. Bitte die Anrede prüfen.', 'warn', 5000);
    else if (activeLang === 'en' && !snippet.bodyEn && lang === 'de' && !/en$/i.test(snippet.trigger)) toast('Keine englische Fassung hinterlegt, deutscher Text eingefügt.', 'info', 4000);
  }

  function insertPlain(el, ti, html) {
    let text = htmlToText(html);
    if (el.tagName === 'INPUT') text = text.replace(/\s*\n\s*/g, ' ');
    const cur = text.indexOf('{|}');
    text = text.replaceAll('{|}', '');
    el.focus();
    const value = el.value.slice(0, ti.start) + text + el.value.slice(ti.end);
    // setRangeText + input-Event: LWC/Aura übernehmen den Wert, ohne dass der Setter umgangen wird
    el.setRangeText(text, ti.start, ti.end, 'end');
    if (el.value !== value) el.value = value;
    const pos = Math.min(ti.start + (cur >= 0 ? cur : text.length), el.value.length);
    el.setSelectionRange(pos, pos);
    el.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, inputType: 'insertText' }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  const CURSOR = '\uE000'; // privates Zeichen als Cursor-Marke, wird nach dem Einfügen entfernt
  function insertRich(el, ti, html) {
    const doc = el.ownerDocument, win = doc.defaultView || window, inIframe = doc !== document;
    const exec = (cmd, v = null) => { try { return doc.execCommand(cmd, false, v); } catch (e) { logErr('execCommand ' + cmd, e); return false; } };
    html = sanitizeHtml(html);
    html = flattenBlocks(html, { lists: inIframe }).replace('{|}', CURSOR).replaceAll('{|}', '');
    el.focus();
    const sel = win.getSelection(), range = doc.createRange();
    range.setStart(ti.node, ti.start); range.setEnd(ti.node, ti.end);
    sel.removeAllRanges(); sel.addRange(range);
    if (inIframe) exec('insertHTML', html);
    else {
      // Aura/LWC übernehmen nur Einzelbefehle zuverlässig: Trigger löschen, dann Stück für Stück einfügen
      exec('delete');
      for (const c of ['bold', 'italic', 'underline', 'strikeThrough']) if (doc.queryCommandState(c)) exec(c);
      const FMT = { B: 'bold', STRONG: 'bold', I: 'italic', EM: 'italic', U: 'underline', S: 'strikeThrough', STRIKE: 'strikeThrough' };
      const walk = n => {
        if (n.nodeType === 3) { if (n.nodeValue) exec('insertText', n.nodeValue); return; }
        if (n.nodeType !== 1) return;
        if (n.tagName === 'BR') { if (!exec('insertLineBreak')) exec('insertParagraph'); return; }
        if (n.tagName === 'A') {
          const txt = n.textContent, href = n.getAttribute('href'); if (!txt) return;
          exec('insertText', txt);
          const r = sel.rangeCount && sel.getRangeAt(0);
          if (href && r && r.endContainer.nodeType === 3 && r.endOffset >= txt.length) {
            const a = doc.createRange(); a.setStart(r.endContainer, r.endOffset - txt.length); a.setEnd(r.endContainer, r.endOffset);
            sel.removeAllRanges(); sel.addRange(a); exec('createLink', href); if (sel.rangeCount) sel.collapseToEnd();
          }
          return;
        }
        const cmd = FMT[n.tagName], was = cmd && doc.queryCommandState(cmd);
        if (cmd && !was) exec(cmd);
        n.childNodes.forEach(walk);
        if (cmd && !was) exec(cmd);
      };
      const tmp = doc.createElement('div'); tmp.innerHTML = html;
      [...tmp.childNodes].forEach(walk);
    }
    if (html.includes(CURSOR)) {
      const tw = doc.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let n; while ((n = tw.nextNode())) {
        const i = n.nodeValue.indexOf(CURSOR); if (i < 0) continue;
        const r = doc.createRange(); r.setStart(n, i); r.setEnd(n, i + 1);
        sel.removeAllRanges(); sel.addRange(r); exec('delete');
        break;
      }
    }
  }

  // Tippfehler-Suche: greift nur, wenn die genaue Suche nichts findet (Levenshtein mit Schranke).
  function boundedLev(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i]; let min = i;
      for (let j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (cur[j] < min) min = cur[j];
      }
      if (min > max) return max + 1;
      prev = cur;
    }
    return prev[b.length];
  }
  function fuzzyScore(q, s) {
    const max = q.length <= 3 ? 1 : 2;
    let best = 0;
    for (const [raw, weight] of [[s.trigger, 1], [s.label, .7], [s.category, .5]]) {
      for (const tok of norm(raw).split(/[\s\-_/]+/)) for (const len of [q.length, q.length + 1]) {
        const piece = tok.slice(0, len); if (piece.length < 2) continue;
        const d = boundedLev(q, piece, max);
        if (d <= max && d < q.length - 1) best = Math.max(best, (1 - d / (q.length + 1)) * weight);
      }
    }
    return best;
  }

  function findSnippets(query, forceLang) {
    const pool = SNIPPETS.filter(s => !(forceLang === 'en' && !s.bodyEn));
    const rank = s => { const t = s.trigger.toLowerCase(); return t === query ? 0 : t.startsWith(query) ? 1 : t.includes(query) ? 2 : 3; };
    const hits = pool.filter(s => rank(s) < 3 || norm(s.label).includes(query) || norm(s.category).includes(query))
      .sort((a, b) => (query && (rank(a) === 0) !== (rank(b) === 0) ? rank(a) - rank(b) : 0) || b.favorite - a.favorite || (query ? rank(a) - rank(b) : 0) || a.trigger.localeCompare(b.trigger, 'de'));
    if (hits.length || query.length < 2) return { matches: hits, fuzzy: false };
    const f = pool.map(s => ({ s, n: fuzzyScore(query, s) })).filter(x => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 8).map(x => x.s);
    return { matches: f, fuzzy: true };
  }

  function showDropdown(el, triggerInfo) {
    let query = triggerInfo.text.toLowerCase(), forceLang = null;
    const lm = query.match(/^(en|de)(?:[ :]\s*|$)/); // ";;en gruss" oder ";;en:gruss"
    if (lm) { forceLang = lm[1]; query = query.slice(lm[0].length); }
    const activeLang = forceLang || loadDefaultLang();
    const { matches, fuzzy } = findSnippets(query, forceLang);
    if (matches.length === 0) { closeDropdown(); return; }

    const prefix = loadPrefix(), wrap = wrapAllowed(el);
    dropdown.innerHTML = matches.map((s, i) => {
      const en = activeLang === 'en' && s.bodyEn;
      const preview = htmlToPlain(en ? s.bodyEn : s.body).replace(/\n/g,' ').slice(0,70);
      const lang = s.bodyEn ? `<span class="sfhl-dd-lang">${en ? 'EN' : 'DE'}</span>` : '';
      return `<div class="sfhl-dd-item" role="option" data-snip-id="${escH(s.id)}"><div class="sfhl-dd-item-top">${i < 9 ? `<span class="sfhl-dd-num" title="Alt+${i + 1}">${i + 1}</span>` : ''}<span class="sfhl-dd-trigger">${escH(prefix+s.trigger)}</span><span class="sfhl-dd-label">${escH(s.label)}${s.favorite ? ' <span class="sfhl-dd-fav">★</span>' : ''}</span>${lang}<span class="sfhl-dd-cat">${escH(s.category)}</span></div><div class="sfhl-dd-preview">${escH(preview)}${preview.length>=70?'…':''}</div></div>`;
    }).join('') + `<div class="sfhl-dd-hint">${fuzzy ? '<b>Ähnliche Treffer</b> · ' : ''}Enter einfügen · Alt+1–9 direkt · Esc schließen${wrap ? '<br>✓ Mit Anrede und Signatur, Umschalt+Enter ohne' : ''}</div>`;

    dropdown.classList.add('vis');
    const pos = getCaretCoords(el), h = dropdown.offsetHeight, w = dropdown.offsetWidth;
    const top = pos.bottom + 4 + h > window.innerHeight && pos.top - h - 4 >= 0 ? pos.top - h - 4 : Math.min(pos.bottom + 4, Math.max(4, window.innerHeight - h - 4));
    dropdown.style.top = top + 'px';
    dropdown.style.left = Math.max(4, Math.min(pos.left, window.innerWidth - w - 8)) + 'px';
    dropdown.scrollTop = 0;

    dropdown._matches = matches;
    dropdown._el = el;
    dropdown._triggerInfo = triggerInfo;
    dropdown._activeLang = activeLang;
    dropdown._mouse = null;
    selectDdItem(0);
  }

  // Dropdown darf Editor-Fokus NICHT stehlen (sonst schlägt insertSnippet fehl)
  dropdown.addEventListener('mousedown', e => { e.preventDefault(); });

  // Click on dropdown item
  dropdown.addEventListener('click', e => {
    const item = e.target.closest('.sfhl-dd-item'); if (!item) return;
    const snip = SNIPPETS.find(s => s.id === item.dataset.snipId);
    if (snip && dropdown._el && dropdown._triggerInfo) insertSnippet(dropdown._el, dropdown._triggerInfo, snip, e.shiftKey);
  });
  // Maus und Tastatur teilen sich eine Auswahl. Nur echte Bewegung zählt, nicht das Aufklappen unter dem Zeiger.
  dropdown.addEventListener('mousemove', e => {
    const at = e.clientX + ',' + e.clientY, moved = dropdown._mouse !== null && dropdown._mouse !== at;
    dropdown._mouse = at; if (!moved) return;
    const i = [...dropdown.querySelectorAll('.sfhl-dd-item')].indexOf(e.target.closest('.sfhl-dd-item'));
    if (i >= 0 && i !== ddSelectedIdx) selectDdItem(i);
  });

  // Snippet-Vorschau beim Hover
  dropdown.addEventListener('mouseover', e => {
    const item = e.target.closest('.sfhl-dd-item'); if (!item) return;
    clearTimeout(_snipPrevTimer);
    const snip = (dropdown._matches || []).find(s => s.id === item.dataset.snipId);
    if (!snip) return;
    const lang = dropdown._activeLang || 'de';
    const body = (lang === 'en' && snip.bodyEn) ? snip.bodyEn : snip.body;
    snipPrev.innerHTML = `<div class="sfhl-snip-prev-lbl">${escH(snip.label)}</div><div class="sfhl-snip-prev-body">${flattenBlocks(sanitizeHtml(body))}</div>`;
    const ddRect = dropdown.getBoundingClientRect();
    const prevW = 280;
    let left = ddRect.left - prevW - 8;
    if (left < 8) left = ddRect.right + 8;
    const top = Math.max(8, Math.min(item.getBoundingClientRect().top, window.innerHeight - 230));
    snipPrev.style.left = left + 'px';
    snipPrev.style.top = top + 'px';
    snipPrev.classList.add('vis');
  });
  dropdown.addEventListener('mouseleave', () => {
    _snipPrevTimer = setTimeout(() => snipPrev.classList.remove('vis'), 80);
  });

  // Dropdown schließen bei Klick irgendwo anders
  document.addEventListener('mousedown', e => {
    if (!dropdown.classList.contains('vis')) return;
    if (dropdown.contains(e.target)) return;
    closeDropdown();
  }, true);

  // Global input listener for trigger detection
  // WICHTIG: composedPath() muss SYNCHRON im Event-Handler aufgerufen werden —
  // nach debounce() ist der Event bereits fertig und composedPath() gibt [] zurück.
  // Daher: Element sofort ermitteln, dann debounced weiterverarbeiten.
  function findEditableEl(e) {
    // composedPath() synchron aufrufen (nur während Event-Dispatch gültig)
    const path = (e.composedPath ? e.composedPath() : null) || [e.target];
    for (const node of path) {
      if (!node || typeof node.tagName !== 'string') continue;
      if (panel.contains(node)) return null;
      if (node.tagName === 'TEXTAREA' || node.tagName === 'INPUT') return node;
      if (node.isContentEditable) return node;
      if (node.getAttribute?.('role') === 'textbox' || node.getAttribute?.('contenteditable') === 'true') return node;
    }
    return null;
  }

  // checkTrigger erhält das ELEMENT (nicht das Event) — composedPath ist da schon ausgewertet
  const checkTrigger = debounce((el) => {
    if (!el || el.closest?.(TOOL_UI)) return;
    if (!loadSnipOn()) { closeDropdown(); return; }
    const info = getTriggerText(el);
    if (!info) { _dismissed = null; closeDropdown(); return; }
    if (_dismissed && _dismissed.el === el && _dismissed.node === (info.node || null) && _dismissed.start === info.start) return;
    _dismissed = null;
    showDropdown(el, info);
  }, 150);

  // Hilfsfunktion: editable Element aus InputEvent (synchron, ohne composedPath-Problem)
  function findEditableElFromTarget(target) {
    if (!target || typeof target.tagName !== 'string') return null;
    // Panel-Editor selbst ausschließen — dort soll kein Trigger laufen
    if (panel.contains(target)) return null;
    if (target.tagName === 'TEXTAREA' || target.tagName === 'INPUT') return target;
    if (target.isContentEditable) return target;
    if (target.getAttribute?.('role') === 'textbox' || target.getAttribute?.('contenteditable') === 'true') return target;
    return null;
  }

  // Handler für input-Events (outer document + iframes)
  function onInputEvent(e) {
    // composedPath() synchron aufrufen — nach debounce wäre es leer
    const el = findEditableEl(e) || findEditableElFromTarget(e.target);
    if (el) {
      checkTrigger(el);
    } else if (dropdown.classList.contains('vis')) closeDropdown();
  }

  // Keyboard-Handler — muss auch in iframe-Dokumenten registriert werden
  function onKeydownEvent(e) {
    if (!dropdown.classList.contains('vis') || !dropdown._matches || e.isComposing) return;
    const stop = () => { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); };
    const n = dropdown._matches.length;
    // Alt+1…9 fügt direkt ein. e.code, weil Alt je nach Tastatur Sonderzeichen als e.key liefert.
    const num = e.altKey && !e.ctrlKey && !e.metaKey && /^(?:Digit|Numpad)([1-9])$/.exec(e.code || '');
    if (num) {
      if (+num[1] <= n) { stop(); insertSnippet(dropdown._el, dropdown._triggerInfo, dropdown._matches[num[1] - 1], e.shiftKey); }
      return;
    }
    if (e.key === 'ArrowDown') { stop(); selectDdItem((ddSelectedIdx + 1) % n); }
    else if (e.key === 'ArrowUp') { stop(); selectDdItem((ddSelectedIdx - 1 + n) % n); }
    else if (e.key === 'Enter' || (e.key === 'Tab' && !e.shiftKey)) {
      const snip = dropdown._matches[ddSelectedIdx];
      if (snip) { stop(); insertSnippet(dropdown._el, dropdown._triggerInfo, snip, e.shiftKey); }
    }
    else if (e.key === 'Escape') { stop(); dismissDropdown(); }
  }

  document.addEventListener('input',   onInputEvent,   true);
  document.addEventListener('keydown', onKeydownEvent, true);
  // Auch keyup abfangen für Fälle wo input-Event nicht feuert (manche SF-Editoren)
  document.addEventListener('keyup', e => {
    if (dropdown.classList.contains('vis')) return; // Schon offen, nicht nochmal triggern
    const el = findEditableElFromTarget(e.target);
    if (el && !panel.contains(el)) checkTrigger(el);
  }, true);

  // ===== iframe-Support für SF Email-Composer (TinyMCE) =====
  // TinyMCE wird innerhalb eines Shadow DOM erstellt → querySelectorAll + MutationObserver
  // durchdringen Shadow Roots NICHT. Lösung: rekursives Scanning + TinyMCE-API-Zugriff.
  const attachedIframeDocs = new WeakSet(); let _attachedDocs = 0;

  function doAttachToDoc(doc, label) {
    if (!doc || attachedIframeDocs.has(doc) || doc === document) return false;
    try {
      if (!doc.body) return false; // noch nicht bereit
      attachedIframeDocs.add(doc); _attachedDocs++;
      // input Event
      doc.addEventListener('input', (e) => {
        const path = (e.composedPath ? e.composedPath() : null) || [e.target];
        let el = null;
        for (const node of path) {
          if (!node || typeof node.tagName !== 'string') continue;
          if (node.tagName === 'TEXTAREA' || node.tagName === 'INPUT') { el = node; break; }
          if (node.isContentEditable) { el = node; break; }
          if (node.getAttribute?.('role') === 'textbox' || node.getAttribute?.('contenteditable') === 'true') { el = node; break; }
        }
        if (!el) el = findEditableElFromTarget(e.target);
        // Fallback: CKEditor rendert contenteditable direkt auf body
        if (!el && doc.body?.isContentEditable) el = doc.body;
        if (el) checkTrigger(el);
        else if (dropdown.classList.contains('vis')) closeDropdown();
      }, true);
      doc.addEventListener('keydown', onKeydownEvent, true);
      // CKEditor: body ist contenteditable → keyup-Fallback
      doc.addEventListener('keyup', (e) => {
        if (dropdown.classList.contains('vis')) return;
        let el = findEditableElFromTarget(e.target);
        if (!el && doc.body?.isContentEditable) el = doc.body;
        if (el) checkTrigger(el);
      }, true);
      // v4.6.3: Doku-Lookup/Regel-aus-Auswahl auch für Markierungen IM iframe (E-Mail-Editor)
      doc.addEventListener('mouseup', handleSelectionMouseup);
      doc.addEventListener('mousedown', handleSelectionMousedown, true);
      return true;
    } catch { return false; }
  }

  // FIX v4.6.4: pro iframe nur EIN Poller/Listener — deepScanIframes läuft periodisch
  // und hätte sonst für dasselbe (noch nicht bereite) iframe immer neue Intervalle gestartet.
  const _pendingIframes = new WeakSet();
  function tryAttachIframe(iframe) {
    try {
      const doc = iframe.contentDocument || iframe.contentWindow?.document;
      // Bessere Label-Erkennung: auch Shadow-DOM-Host identifizieren
      let label = iframe.id || iframe.name || iframe.src?.slice(0,40);
      if (!label) {
        const host = iframe.getRootNode?.()?.host;
        label = host ? `iframe-in-${host.tagName.toLowerCase()}` : 'anon-iframe';
      }
      // Ohne src kann contentDocument noch nicht bereit sein → retry
      if (!doc || !doc.body) {
        if (_pendingIframes.has(iframe)) return;
        _pendingIframes.add(iframe);
        // load-Event abwarten
        iframe.addEventListener('load', () => {
          setTimeout(() => {
            const d = iframe.contentDocument || iframe.contentWindow?.document;
            if (d) doAttachToDoc(d, label);
          }, 100);
        }, { once: true });
        // Zusätzlich: polling für iframes ohne src die per JS befüllt werden
        let tries = 0;
        const pollId = setInterval(() => {
          tries++;
          const d = iframe.contentDocument || iframe.contentWindow?.document;
          if (d?.body) {
            clearInterval(pollId);
            doAttachToDoc(d, label);
          } else if (tries > 30) {
            clearInterval(pollId); // Aufgeben nach 15s
          }
        }, 500);
        return;
      }
      doAttachToDoc(doc, label);
    } catch(e) {}
  }

  // Rekursives Scanning inkl. Shadow Roots (durchdringt LWC/Aura Shadow DOM)
  function deepScanIframes(root) {
    try {
      if (!root) return;
      // Iframes in diesem Root
      (root.querySelectorAll ? Array.from(root.querySelectorAll('iframe')) : []).forEach(tryAttachIframe);
      // Shadow Roots rekursiv
      const all = root.querySelectorAll ? Array.from(root.querySelectorAll('*')) : [];
      for (const el of all) {
        if (el.shadowRoot) deepScanIframes(el.shadowRoot);
      }
    } catch {}
  }

  // TinyMCE-API: direkter Zugriff auf Editor-Dokumente (zuverlässigste Methode)
  function tryAttachTinyMCE() {
    try {
      const tmc = window.tinymce;
      if (!tmc) return;
      const editors = tmc.editors || (tmc.activeEditor ? [tmc.activeEditor] : []);
      editors.forEach(ed => {
        try {
          const doc = ed.getDoc?.() || ed.contentDocument;
          if (doc) doAttachToDoc(doc, 'TinyMCE:' + (ed.id || 'editor'));
        } catch {}
      });
      // TinyMCE event: neuer Editor wird initialisiert
      if (!tmc._sfhlHooked) {
        tmc._sfhlHooked = true;
        tmc.on?.('AddEditor', (ev) => {
          setTimeout(() => {
            try {
              const doc = ev.editor?.getDoc?.();
              if (doc) doAttachToDoc(doc, 'TinyMCE-new:' + (ev.editor?.id || ''));
            } catch {}
          }, 200);
        });
      }
    } catch {}
  }

  // MutationObserver statt setInterval für iframe-Erkennung (#23)
  // Nur neue Elemente auslösen den Scan — kein permanentes Polling
  function periodicScan() {
    deepScanIframes(document);
    tryAttachTinyMCE();
    tryAttachCKEditor();
  }

  // CKEditor 4 (Aloha Page in Work Order Email) hooken
  function tryAttachCKEditor() {
    try {
      const CKE = window.CKEDITOR;
      if (!CKE || !CKE.instances) return;
      for (const key of Object.keys(CKE.instances)) {
        const editor = CKE.instances[key];
        if (!editor || editor._sfhlHooked) continue;
        editor._sfhlHooked = true;
        try {
          // Nach Editor-Ready: iframe-doc attachen
          const attach = () => {
            try {
              const editable = editor.editable?.();
              const doc = editable?.$?.ownerDocument || editor.document?.$;
              if (doc) doAttachToDoc(doc, 'CKEditor:' + editor.name);
            } catch {}
          };
          if (editor.status === 'ready') attach();
          else editor.on?.('instanceReady', attach);
        } catch {}
      }
      // Neue Editor-Instanzen hooken
      if (!CKE._sfhlGlobalHooked) {
        CKE._sfhlGlobalHooked = true;
        CKE.on?.('instanceReady', (ev) => {
          setTimeout(() => {
            try {
              const ed = ev.editor;
              const doc = ed.editable?.()?.$?.ownerDocument || ed.document?.$;
              if (doc) doAttachToDoc(doc, 'CKEditor-new:' + ed.name);
            } catch {}
          }, 100);
        });
      }
    } catch {}
  }
  periodicScan();
  // MutationObserver: neue Iframes/Shadow-Elemente/Editoren erkennen
  const _iframeObserver = new MutationObserver(muts => {
    let needsScan = false;
    for (const mu of muts) {
      for (const n of mu.addedNodes) {
        if (n instanceof Element && (
          n.tagName === 'IFRAME' || n.querySelector?.('iframe') || n.shadowRoot ||
          n.isContentEditable || n.querySelector?.('[contenteditable="true"]') ||
          n.classList?.contains('richtexteditor') || n.classList?.contains('cuf-richTextArea') ||
          n.querySelector?.('.richtexteditor, .cuf-richTextArea, [role="textbox"]')
        )) {
          needsScan = true; break;
        }
      }
      if (needsScan) break;
    }
    if (needsScan) periodicScan();
  });
  _iframeObserver.observe(document.documentElement, { childList: true, subtree: true });
  // TinyMCE + generelle Editor-Erkennung (Polling als Fallback)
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