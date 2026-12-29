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

