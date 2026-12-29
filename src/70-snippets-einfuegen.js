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
