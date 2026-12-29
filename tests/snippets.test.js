'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { start, list, casep, caseTab, snip, V, NW, LU, type, insert, tab, store, contactApi, cid } = require('./helpers.js');
const M = { n: 1, contact: 'Frau Anna Neumann' };
describe('Snippets', { concurrency: 3 }, () => {
const on = (name, html, opt, fn) => test(name, { timeout: 40000 }, async () => {
  const s = await start(html, opt);
  try { await fn(s.p, s); assert.deepEqual(s.p.errs, [], 'keine Skriptfehler'); } finally { await s.browser.close(); }
});
const text = p => p.innerText('#ce');
const clear = p => p.evaluate(() => { document.querySelector('#ce').innerHTML = ''; });
const ddOpen = p => p.evaluate(() => document.querySelector('.sfhl-dropdown').classList.contains('vis'));
const snips = (...a) => ({ ...NW, sfhl_snippets_v1: a });

on('K1 Kontakt aus dem sichtbaren Tab, nicht aus dem versteckten', casep(caseTab({ n: 1, contact: 'Herr Karl Altkunde' }, true) + caseTab({ n: 2, contact: 'Frau Anna Neumann' })),
  { ls: NW, api: contactApi({ [cid(1)]: ['Herr', 'Karl', 'Altkunde'], [cid(2)]: ['Frau', 'Anna', 'Neumann'] }) }, async p => {
    await p.waitForTimeout(1800); await insert(p, '#ce', ';;anrede');
    assert.equal((await text(p)).trim(), 'Guten Tag Frau Neumann,');
  });
on('K1 langsame Antwort des vorigen Cases wird nicht verwendet', casep(caseTab({ n: 1, contact: 'Herr Karl Altkunde' })),
  { ls: NW, api: contactApi({ [cid(1)]: ['Herr', 'Karl', 'Altkunde'], [cid(2)]: ['Frau', 'Anna', 'Neumann'] }, 1200) }, async p => {
    await p.waitForTimeout(1300);
    await p.evaluate(() => { const s = document.querySelector('section'); s.innerHTML = s.innerHTML.replace('Herr Karl Altkunde', 'Frau Anna Neumann').replace(/00300000000000\d/, '003000000000002'); history.pushState({}, '', '/lightning/r/Case/500000000000002/view'); });
    await p.waitForTimeout(600); await type(p, '#ce', ';;anrede'); await p.keyboard.press('Enter'); await p.waitForTimeout(2200);
    assert.equal((await text(p)).trim(), 'Guten Tag Frau Neumann,');
  });
on('K1 Kontakt nur über die Case-ID, Case gewechselt', casep(caseTab({})),
  { ls: NW, api: contactApi({ 'fields=Case.ContactId': { ContactId: cid(1) }, [cid(1)]: ['Herr', 'Karl', 'Altkunde'] }) }, async p => {
    await p.waitForTimeout(1900); await insert(p, '#ce', ';;anrede');
    assert.match(await text(p), /Herr Altkunde/); await clear(p);
    await p.unroute('**/*'); await p.route('**/*', r => r.fulfill({ status: 404, body: '[]' }));
    await p.evaluate(() => history.pushState({}, '', '/lightning/r/Case/500000000000009/view'));
    await insert(p, '#ce', ';;anrede'); await p.waitForTimeout(1500);
    assert.doesNotMatch(await text(p), /Altkunde/);
  });
on('K1 fremder Kontakt-Link auf der Case-Seite zählt nicht, der Case entscheidet', '<a href="/lightning/r/Contact/' + cid(1) + '/view">Karl Altkunde</a>' + casep(caseTab({})),
  { ls: NW, api: contactApi({ 'fields=Case.ContactId': { ContactId: cid(2) }, [cid(1)]: ['Herr', 'Karl', 'Altkunde'], [cid(2)]: ['Frau', 'Anna', 'Neumann'] }) }, async p => {
    await p.waitForTimeout(1900); await insert(p, '#ce', ';;anrede'); assert.equal((await text(p)).trim(), 'Guten Tag Frau Neumann,');
  });
on('K1 auf einer Kontakt-Seite gilt dieser Kontakt', '<a href="/lightning/r/Contact/' + cid(1) + '/view">Karl Altkunde</a>' + casep(caseTab({})),
  { url: '/lightning/r/Contact/' + cid(2) + '/view', ls: NW, api: contactApi({ [cid(1)]: ['Herr', 'Karl', 'Altkunde'], [cid(2)]: ['Frau', 'Anna', 'Neumann'] }) }, async p => {
    await p.waitForTimeout(1900); await insert(p, '#ce', ';;anrede'); assert.equal((await text(p)).trim(), 'Guten Tag Frau Neumann,');
  });
on('K1 ohne API: Anrede aus der Seite, nie aus der eigenen Oberfläche', casep(caseTab(M)), { ls: snips(snip('anrede', 'Guten Tag {anrede} {nachname},', { label: 'Anrede DE' }), snip('nachname', 'x', { label: 'Nachname' })) }, async p => {
  await insert(p, '#ce', ';;anrede'); assert.equal((await text(p)).trim(), 'Guten Tag Frau Neumann,');
});
on('K2 Umbrüche aus dem Editor bleiben in Feld, E-Mail und Klartext', casep(caseTab(M)), { ls: NW }, async p => {
  await tab(p, 'snippets'); await p.click('.sfhl-snip-add-toggle'); await p.waitForTimeout(100); await p.fill('.sfhl-ed-trigger', 'zz'); await p.click('.sfhl-rte-body');
  for (const k of ['Zeile1', null, 'Zeile2', null, null, 'Zeile3']) k ? await p.keyboard.type(k) : await p.keyboard.press('Enter');
  await p.click('.sfhl-ed-save'); await p.waitForTimeout(200); await p.click('.sfhl-close-btn'); await p.waitForTimeout(350);
  const want = 'Zeile1\nZeile2\n\nZeile3';
  await insert(p, '#ta', ';;zz'); assert.equal(await p.inputValue('#ta'), want);
  await insert(p, '#ce', ';;zz'); assert.equal((await text(p)).trimEnd(), want);
  const f = p.frameLocator('#fr').locator('body'); await f.click(); await p.keyboard.type(';;zz', { delay: 20 }); await p.waitForTimeout(300); await p.keyboard.press('Enter'); await p.waitForTimeout(300);
  assert.equal((await f.innerText()).trimEnd(), want);
});
on('K2 alte gespeicherte Snippets mit <div>, <p> und Listen', casep(caseTab(M)), { ls: snips(snip('a', 'Eins<div>Zwei</div><div><br></div><div>Vier</div>'), snip('b', '<p>Eins</p><p>Zwei</p>'), snip('c', 'Punkte:<ul><li>A</li><li>B</li></ul>Ende'), snip('d', '<h2>Titel</h2>Text')) }, async p => {
  for (const [t, w] of [['a', 'Eins\nZwei\n\nVier'], ['b', 'Eins\nZwei'], ['c', 'Punkte:\n• A\n• B\nEnde'], ['d', 'Titel\nText']]) {
    await p.fill('#ta', ''); await insert(p, '#ta', ';;' + t); assert.equal(await p.inputValue('#ta'), w, t);
    await clear(p); await insert(p, '#ce', ';;' + t); assert.equal((await text(p)).trimEnd(), w, 'ce ' + t);
  }
});
on('K3 kein HTML-Code in Klartextfeldern', casep(caseTab(M)), { ls: { ...NW, sfhl_snip_username: 'Max' } }, async p => {
  await insert(p, '#ta', ';;sig'); assert.equal(await p.inputValue('#ta'), 'Freundliche Grüße\n\nMax');
});
on('K5 Vorlage im Editor behält Platzhalter', casep(caseTab(M)), { ls: NW }, async p => {
  await tab(p, 'snippets'); await p.click('.sfhl-snip-add-toggle'); await p.waitForTimeout(100); await p.selectOption('.sfhl-rtb-snip-insert', { index: 1 });
  const h = await p.innerHTML('.sfhl-rte-body'); assert.match(h, /\{!Contact\.LastName\}/); assert.doesNotMatch(h, /Neumann/);
});
on('H1 ohne Kontakt neutrale Anrede und Hinweis', casep(caseTab({})), { ls: NW }, async p => {
  await insert(p, '#ce', ';;anrede'); await p.waitForTimeout(300);
  assert.equal((await text(p)).trim(), 'Guten Tag,'); assert.match(await p.innerText('.sfhl-toast'), /Kein Kontakt/); assert.equal(await ddOpen(p), false);
});
on('H5 Feldnamen werden nicht geraten', casep(caseTab({ f: [['Support Level', '24/7 Premium'], ['Account Name', 'Muster Pumpen GmbH']] })), { ls: snips(snip('o', 'Ort: {ort}'), snip('k', 'Guten Tag {anrede} {nachname},'), snip('f', '{firma}')) }, async p => {
  await insert(p, '#ce', ';;o'); assert.equal((await text(p)).trim(), 'Ort: [Ort]'); await clear(p);
  await insert(p, '#ce', ';;k'); assert.equal((await text(p)).trim(), 'Guten Tag,'); await clear(p);
  await insert(p, '#ce', ';;f'); assert.equal((await text(p)).trim(), 'Muster Pumpen GmbH');
});
on('H5 eigene Feldzuordnung', casep(caseTab({ f: [['Aufstellort', 'Halle 3']] })), { ls: snips(snip('o', 'Ort: {ort}')) }, async p => {
  await tab(p, '.sfhl-settings-btn'); await p.click('.sfhl-map summary'); await p.fill('[data-map=ort]', 'Aufstellort'); await p.keyboard.press('Tab'); await p.click('.sfhl-close-btn'); await p.waitForTimeout(350);
  await insert(p, '#ce', ';;o'); assert.equal((await text(p)).trim(), 'Ort: Halle 3');
});
on('H7 Cursor-Marke in formatierten Feldern und Klartext', casep(caseTab(M)), { ls: snips(snip('cu', 'Vorher {|} nachher')) }, async p => {
  await insert(p, '#ce', ';;cu'); await p.keyboard.type('X'); assert.equal((await text(p)).replace(/\u00a0/g, ' ').trim(), 'Vorher X nachher');
  await insert(p, '#ta', ';;cu'); await p.keyboard.type('X'); assert.equal(await p.inputValue('#ta'), 'Vorher X nachher');
  const f = p.frameLocator('#fr').locator('body'); await f.click(); await p.keyboard.type(';;cu', { delay: 20 }); await p.waitForTimeout(300); await p.keyboard.press('Enter'); await p.waitForTimeout(300); await p.keyboard.type('X');
  assert.equal((await f.innerText()).replace(/\u00a0/g, ' ').trim(), 'Vorher X nachher');
});
on('H8 und M7 Feldwerte vollständig, Account.Name', casep(caseTab({ ...M, f: [['Betreff', 'Fehler &lt;E105&gt; an Pumpe'], ['Account Name', 'Meier &amp; Co']] })), { ls: snips(snip('be', 'Betr: {betreff} / {!Account.Name}')) }, async p => {
  const w = 'Betr: Fehler <E105> an Pumpe / Meier & Co';
  await insert(p, '#ce', ';;be'); assert.equal((await text(p)).trim(), w); await insert(p, '#ta', ';;be'); assert.equal(await p.inputValue('#ta'), w);
});
on('H10 ungespeicherter Entwurf wird nicht verworfen', casep(caseTab(M)), { ls: NW }, async p => {
  await tab(p, 'snippets'); await p.click('.sfhl-snip-add-toggle'); await p.waitForTimeout(100); await p.fill('.sfhl-ed-trigger', 'neu'); await p.click('.sfhl-rte-body'); await p.keyboard.type('Langer Text');
  await p.locator('.sfhl-snip-label').first().click({ force: true }); await p.waitForTimeout(100);
  assert.equal(await p.inputValue('.sfhl-ed-trigger'), 'neu'); await p.click('.sfhl-m-cancel');
  await p.click('.sfhl-tab[data-tab=rules]'); await p.click('.sfhl-tab[data-tab=snippets]'); assert.equal(await p.innerText('.sfhl-rte-body'), 'Langer Text');
  await p.locator('.sfhl-snip-label').first().click({ force: true }); await p.click('.sfhl-modal [data-b="1"]'); await p.waitForTimeout(150);
  assert.ok((await store(p, 'sfhl_snippets_v1')).some(s => s.trigger === 'neu' && s.body === 'Langer Text')); assert.notEqual(await p.inputValue('.sfhl-ed-trigger'), 'neu');
});
on('H11 englischer Rahmen, übersetzte Anrede', casep(caseTab(M)), { ls: { ...V, sfhl_wrap_scope: 'all', sfhl_default_language: 'en', sfhl_snip_username: 'Max', sfhl_snippets_v1: [snip('anrede', 'Guten Tag {!Contact.Salutation} {!Contact.LastName},'), snip('anredeen', 'Dear {!Contact.Salutation} {!Contact.LastName},'), snip('sig', 'Freundliche Grüße<br><br>{name}'), snip('call', 'Bitte anrufen', { bodyEn: 'Please call' }), snip('nurde', 'Nur deutsch')] } }, async p => {
  await insert(p, '#ta', ';;call'); assert.equal(await p.inputValue('#ta'), 'Dear Ms. Neumann,\n\nPlease call\n\nKind regards\n\nMax');
  await p.fill('#ta', ''); await insert(p, '#ta', ';;anredeen'); assert.equal(await p.inputValue('#ta'), 'Dear Ms. Neumann,');
  await p.fill('#ta', ''); await insert(p, '#ta', ';;nurde'); assert.match(await p.inputValue('#ta'), /^Guten Tag Frau Neumann,/); assert.match(await p.innerText('.sfhl-toast'), /Keine englische Fassung/);
});
on('Sprache automatisch aus Kommunikationssprache', casep(caseTab({ ...M, f: [['Kommunikationssprache', 'Englisch']] })), { ls: snips(snip('call', 'Bitte anrufen', { bodyEn: 'Please call' })) }, async p => {
  await insert(p, '#ta', ';;call'); assert.equal(await p.inputValue('#ta'), 'Please call');
});
on('M1 Alt+Zahl und Tippfehlersuche', casep(caseTab(M)), { ls: snips(snip('foto', 'Foto bitte'), snip('termin', 'Termin?'), snip('zug', 'Zugang')) }, async p => {
  await insert(p, '#ta', ';;', 'Alt+2'); assert.equal(await p.inputValue('#ta'), 'Termin?');
  await p.fill('#ta', ''); await insert(p, '#ta', ';;temrin'); assert.equal(await p.inputValue('#ta'), 'Termin?');
  await p.fill('#ta', ''); await type(p, '#ta', ';;xyzxyz'); assert.equal(await ddOpen(p), false);
});
on('M2 M3 M4 Dropdown-Tasten', casep(caseTab(M)), { ls: snips(snip('gruss', 'DE', { bodyEn: 'EN' }), ...'abcdefghij'.split('').map(x => snip(x + x, 'text ' + x))) }, async p => {
  await insert(p, '#ce', ';;en gruss'); assert.equal((await text(p)).trim(), 'EN'); await clear(p);
  await type(p, '#ce', ';;'); await p.keyboard.press('Escape'); await p.waitForTimeout(500); assert.equal(await ddOpen(p), false);
  await p.keyboard.type('a'); await p.waitForTimeout(300); assert.equal(await ddOpen(p), false, 'bleibt beim Weitertippen zu');
  await p.keyboard.type(' ;;'); await p.waitForTimeout(300); assert.equal(await ddOpen(p), true, 'neuer Trigger öffnet wieder');
  for (let i = 0; i < 9; i++) await p.keyboard.press('ArrowDown'); await p.waitForTimeout(400);
  const s = await p.evaluate(() => { const d = document.querySelector('.sfhl-dropdown').getBoundingClientRect(), e = document.querySelector('.sfhl-dd-item.selected'), r = e.getBoundingClientRect(); return { i: [...document.querySelectorAll('.sfhl-dd-item')].indexOf(e), ok: r.bottom <= d.bottom + 1 && r.top >= d.top - 1 }; });
  assert.deepEqual(s, { i: 9, ok: true });
});
on('M8 gemeinsames Formular, Auswahl, Abbruch', casep(caseTab(M)), { ls: snips(snip('e', '{eingabe:Termin} und {eingabe:Termin} per {auswahl:Weg:Telefon|Teams}')) }, async p => {
  await insert(p, '#ta', ';;e'); assert.equal(await p.locator('.sfhl-f').count(), 2);
  await p.fill('#sfhl-f0', 'Mo <10> Uhr'); await p.selectOption('#sfhl-f1', 'Teams'); await p.focus('#sfhl-f0'); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
  assert.equal(await p.inputValue('#ta'), 'Mo <10> Uhr und Mo <10> Uhr per Teams');
  await p.fill('#ta', ''); await insert(p, '#ta', ';;e'); await p.keyboard.press('Escape'); await p.waitForTimeout(300); assert.equal(await p.inputValue('#ta'), ';;e'); assert.equal(await ddOpen(p), false);
});
on('M9 Rahmen nur im E-Mail-Editor, Umschalt+Enter ohne', casep(caseTab(M)) + '<div class="emailComposer"><div id="mail" contenteditable="true" style="min-height:80px;border:1px solid"></div></div>', { ls: { ...V, sfhl_snippets_v1: [snip('anrede', 'Guten Tag {anrede} {nachname},'), snip('sig', 'Freundliche Grüße'), snip('x', 'Text')] } }, async p => {
  await insert(p, '#ta', ';;x'); assert.equal(await p.inputValue('#ta'), 'Text');
  await insert(p, '#mail', ';;x'); assert.equal((await p.innerText('#mail')).trimEnd(), 'Guten Tag Frau Neumann,\n\nText\n\nFreundliche Grüße');
  await p.evaluate(() => { document.querySelector('#mail').innerHTML = ''; }); await insert(p, '#mail', ';;x', 'Shift+Enter'); assert.equal((await p.innerText('#mail')).trimEnd(), 'Text');
});
on('M12 Ziehen in anderen Ordner', casep(caseTab(M)), { ls: snips(snip('a1', 'x', { category: 'A' }), snip('b1', 'y', { category: 'B' }), snip('c1', 'z', { category: 'C' })) }, async p => {
  await tab(p, 'snippets'); const r = t => p.locator('.sfhl-snip-row', { hasText: ';;' + t }).first();
  await r('a1').dragTo(r('b1')); await p.waitForTimeout(200); await r('c1').dragTo(p.locator('.sfhl-cat-hdr[data-cat=B]')); await p.waitForTimeout(200);
  const c = Object.fromEntries((await store(p, 'sfhl_snippets_v1')).map(s => [s.trigger, s.category])); assert.equal(c.a1, 'B'); assert.equal(c.c1, 'B');
});
on('N1 Durchgestrichen, Fett und Links im Rich-Text', casep(caseTab(M)), { ls: snips(snip('st', '<s>alt</s> <b>neu</b> [Seite](https://example.com/a?b=1&amp;c=2) Ende')) }, async p => {
  await insert(p, '#ce', ';;st'); const h = await p.innerHTML('#ce');
  assert.match(h, /<(s|strike)>alt<\//); assert.match(h, /<b>neu<\/b>/); assert.match(h, /href="https:\/\/example\.com\/a\?b=1&amp;c=2"/); assert.doesNotMatch(h, /Ende<\/a>|<b>[^<]*Ende/);
  assert.equal(await p.evaluate(() => document.querySelector('#ce a').textContent), 'Seite');
});
on('N2 Prefix // stört nicht in Webadressen', casep(caseTab(M)), { ls: { ...snips(snip('x', 'Text')), sfhl_snip_prefix: '//' } }, async p => {
  await type(p, '#ta', 'https://'); assert.equal(await ddOpen(p), false); await type(p, '#ta', ' //x'); assert.equal(await ddOpen(p), true);
});
on('Trigger mitten im Text ersetzt nur den Trigger', casep(caseTab(M)), { ls: snips(snip('x', 'NEU')) }, async p => {
  await p.fill('#ta', 'davor  danach'); await p.evaluate(() => { const t = document.querySelector('#ta'); t.focus(); t.setSelectionRange(6, 6); });
  await p.keyboard.type(';;x', { delay: 20 }); await p.waitForTimeout(260); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
  assert.equal(await p.inputValue('#ta'), 'davor NEU danach'); assert.equal(await p.evaluate(() => document.querySelector('#ta').selectionStart), 9);
});
on('Sicherheit: gespeichertes und eingefügtes HTML führt nichts aus', casep(caseTab({ ...M, f: [['Betreff', '&lt;img src=x onerror=window.pwn=1&gt;']] })), { ls: snips(snip('b', '{betreff}'), snip('bad', '<img src=x onerror="window.pwn=1"><a href="javascript:window.pwn=1">k</a><b onclick="window.pwn=1">t</b>')) }, async p => {
  for (const t of ['b', 'bad']) { await clear(p); await insert(p, '#ce', ';;' + t); assert.doesNotMatch(await p.innerHTML('#ce'), /<img|onerror="|javascript:|onclick/); }
  await tab(p, 'snippets'); await p.locator('.sfhl-snip-label', { hasText: 'bad' }).click(); await p.waitForTimeout(300); await p.hover('.sfhl-snip-label');
  assert.equal(await p.evaluate(() => window.pwn), undefined);
});
on('Kopieren liefert Klartext', casep(caseTab(M)), { ls: snips(snip('x', 'Eins<br>Zwei {nachname}')) }, async p => {
  await tab(p, 'snippets'); await p.click('.sfhl-snip-copy'); await p.waitForTimeout(1900); assert.equal(await p.evaluate(() => navigator.clipboard.readText()), 'Eins\nZwei Neumann');
});
test('Migration: Daten aus 4.15 bleiben erhalten, neue Standard-Snippets überschreiben nichts', async () => {
  const { p, browser } = await start(list(), { url: LU, ls: { ...V, sfhl_snippets_v1: [snip('sig', 'MEINE SIG'), snip('x', 'a<div>b</div>')], sfhl_default_language: 'de' } });
  const s = await store(p, 'sfhl_snippets_v1'); assert.equal(s.find(x => x.trigger === 'sig').body, 'MEINE SIG'); assert.equal(s.find(x => x.trigger === 'x').body, 'a<div>b</div>'); assert.deepEqual(p.errs, []); await browser.close();
});
});
