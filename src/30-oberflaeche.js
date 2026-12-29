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
