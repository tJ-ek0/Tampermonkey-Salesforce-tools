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

