'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { start, list, casep, caseTab, snip, V, LU, rule, tab, store, row, R } = require('./helpers.js');
describe('Liste', { concurrency: 3 }, () => {
const on = (name, html, opt, fn) => test(name, { timeout: 60000 }, async () => {
  const s = await start(html, { url: LU, ...opt });
  try { await fn(s.p, s); assert.deepEqual(s.p.errs, [], 'keine Skriptfehler'); } finally { await s.browser.close(); }
});
const marked = p => p.evaluate(() => [...document.querySelectorAll('.tm-sfhl-mark')].map(r => r.querySelector('a').textContent));
const fakeNotify = p => p.evaluate(() => { window.n = []; window.Notification = class { constructor(t, o) { window.n.push(o.body); } static permission = 'granted'; }; });
const alarmLs = rules => ({ ...V, sfhl_refresh_secs_v1: '5', sfhl_sla_notify: '1', sfhl_config_v4: rules });
const NEW = row(['00012099', 'Support Case - SLA SOS', 'NEU', 'Neu'], 50);

for (const d of [300, 2500, 4500]) on(`K4 Alarm bei ${d} ms Ladezeit genau einmal`, list(), { ls: alarmLs([rule('SLA SOS', '#ffcccc', { alarm: true })]) }, async p => {
  await fakeNotify(p);
  await p.evaluate(({ d, h }) => document.querySelector('#ref').addEventListener('click', () => setTimeout(() => { if (!window.x) { window.x = 1; document.querySelector('tbody').insertAdjacentHTML('beforeend', h); } }, d)), { d, h: NEW });
  await p.waitForTimeout(8000 + d); assert.equal(await p.evaluate(() => window.n.length), 1);
});
on('K4 Wechsel auf Alarm-Regel, auch hinter anderer Farbregel', list(), { ls: alarmLs([rule('Neu', '#ffffcc'), rule('Eskaliert', '#ff0000', { alarm: true })]) }, async p => {
  await fakeNotify(p); await p.waitForTimeout(4500); await p.evaluate(() => { document.querySelector('tbody tr td:nth-child(5)').textContent = 'Neu Eskaliert'; }); await p.waitForTimeout(800);
  assert.equal(await p.evaluate(() => window.n.length), 1);
});
on('K4 erster Case in leerer Liste meldet, vorhandene beim Öffnen nicht', list([]), { ls: alarmLs([rule('SLA SOS', '#ffcccc', { alarm: true })]) }, async p => {
  await fakeNotify(p); await p.waitForTimeout(9000); await p.evaluate(h => document.querySelector('tbody').insertAdjacentHTML('beforeend', h), NEW); await p.waitForTimeout(600);
  assert.equal(await p.evaluate(() => window.n.length), 1);
});
on('K4 kein Alarm beim Laden und beim Nachladen durch Refresh (Tabelle neu aufgebaut)', list(), { ls: alarmLs([rule('SLA SOS', '#ffcccc', { alarm: true })]) }, async p => {
  await fakeNotify(p); await p.evaluate(() => document.querySelector('#ref').addEventListener('click', () => { const b = document.querySelector('tbody'), h = b.innerHTML.replace(/vor (\d+) Min/g, (_, n) => `vor ${+n + 1} Min`); b.innerHTML = ''; setTimeout(() => { b.innerHTML = h; }, 700); }));
  await p.waitForTimeout(13000); assert.equal(await p.evaluate(() => window.n.length), 0); assert.equal((await marked(p)).length, 1);
});
test('K6 zwei Browser-Tabs verlieren nichts und sehen Änderungen', { timeout: 60000 }, async () => {
  const a = await start(list(), { url: LU, ls: { ...V, sfhl_config_v4: [rule('start')], sfhl_snippets_v1: [snip('s1', 'x')] } }), b = await start(list(), { url: LU, ctx: a.ctx, browser: a.browser });
  const add = async (p, t) => { await p.bringToFront(); await tab(p); await p.click('.sfhl-add-toggle'); await p.fill('.sfhl-new-term', t); await p.click('.sfhl-add-save'); await p.waitForTimeout(400); };
  await add(a.p, 'aus Tab A'); await add(b.p, 'aus Tab B');
  assert.deepEqual((await store(b.p, 'sfhl_config_v4')).map(r => r.term).sort(), ['aus Tab A', 'aus Tab B', 'start']);
  await a.p.waitForTimeout(400); assert.equal(await a.p.locator('.sfhl-row').count(), 3);
  // Tab A bearbeitet ein Feld, während Tab B löscht
  await a.p.bringToFront(); await a.p.locator('.sfhl-r-term').first().focus(); await a.p.keyboard.type('Z');
  await b.p.evaluate(() => { const r = JSON.parse(localStorage.sfhl_config_v4).filter(x => x.term !== 'start'); localStorage.sfhl_config_v4 = JSON.stringify(r); });
  await a.p.waitForTimeout(300); await a.p.keyboard.press('Enter'); await a.p.waitForTimeout(500);
  const t = (await store(a.p, 'sfhl_config_v4')).map(r => r.term); assert.equal(t.length, 2); assert.ok(t.some(x => x.includes('Z'))); await a.browser.close();
});
on('H2 Salesforce-Knopf bleibt unverändert, an und aus', list(), { ls: { ...V, sfhl_refresh_secs_v1: '60' } }, async p => {
  const html = () => p.evaluate(() => document.querySelector('#ref').outerHTML); await p.waitForTimeout(1500);
  assert.match(await html(), /title="Aktualisieren"><svg.*<circle.*<\/svg><\/button>/); assert.match(await p.innerText('.sfhl-cd'), /\d+ s/);
  await tab(p, '.sfhl-settings-btn'); await p.locator('.sfhl-rf-enabled').click(); await p.waitForTimeout(300); assert.match(await html(), /title="Aktualisieren"><svg/); assert.equal(await p.locator('.sfhl-cd').count(), 0);
});
on('H3 unbekannter Knopf wird nie geklickt, sondern gemeldet', list().replace('title="Aktualisieren"', 'title="Actualiser"'), { ls: { ...V, sfhl_refresh_secs_v1: '5' } }, async p => {
  await p.evaluate(() => { window.c = []; document.querySelectorAll('button').forEach(b => b.addEventListener('click', () => window.c.push(b.id))); }); await p.waitForTimeout(22500);
  assert.deepEqual(await p.evaluate(() => window.c.filter(Boolean)), []); assert.match(await p.innerText('.sfhl-toast'), /nicht gefunden/);
});
on('H4 Hinweis, wenn der Alarm ruht', casep(caseTab({})), { url: '/lightning/r/Case/500000000000001/view', ls: alarmLs([rule('x', '#ffcccc', { alarm: true })]) }, async p => {
  assert.match(await p.getAttribute('.sfhl-hdr-btn', 'title'), /Alarm ruht/); assert.ok(await p.evaluate(() => document.querySelector('.sfhl-hdr-dot').classList.contains('warn')));
  await tab(p); assert.match(await p.innerText('.sfhl-watch-note'), /eigenen Browser-Tab/);
});
on('H6 Farbe folgt Status und Spaltenreihenfolge', list(), { ls: { ...V, sfhl_config_v4: [rule('Status=Neu')] } }, async p => {
  await p.waitForTimeout(400); assert.equal((await marked(p)).length, 4);
  await p.evaluate(() => { document.querySelector('tbody tr td:nth-child(5)').textContent = 'Geschlossen'; }); await p.waitForTimeout(500); assert.equal((await marked(p)).length, 3);
  await p.evaluate(() => document.querySelectorAll('lst-list-view-manager tr').forEach(r => r.insertBefore(r.children[4], r.children[1]))); await p.waitForTimeout(700); assert.equal((await marked(p)).length, 3);
});
on('M5 Enter in eigenen Feldern', list(), { ls: { ...V, sfhl_config_v4: [rule('aaa'), rule('bbb'), rule('ccc')] } }, async p => {
  await tab(p); await p.click('.sfhl-add-toggle'); await p.fill('.sfhl-new-term', 'test'); await p.keyboard.press('Enter'); await p.waitForTimeout(200); assert.equal(await p.locator('.sfhl-r-term').count(), 4);
  await p.locator('.sfhl-rule-prio-inp').nth(3).fill('1'); await p.keyboard.press('Enter'); await p.waitForTimeout(200); assert.equal(await p.locator('.sfhl-r-term').first().inputValue(), 'ccc');
  await p.click('.sfhl-settings-btn'); await p.fill('.sfhl-rf-secs', '45'); await p.keyboard.press('Enter'); assert.equal(await p.evaluate(() => localStorage.sfhl_refresh_secs_v1), '45');
});
on('M6 Ausschalten lässt das Panel offen und entfärbt', list(), { ls: V }, async p => {
  await tab(p); await p.locator('.sfhl-rules-enabled').click(); await p.waitForTimeout(400); assert.ok(await p.evaluate(() => document.querySelector('.sfhl-panel').classList.contains('open'))); assert.equal((await marked(p)).length, 0);
});
on('M11 Regex gegen Originaltext, alte Kleinschreibung trifft weiter', list(), { ls: { ...V, sfhl_config_v4: [rule('/^.*Standard/'), rule('/reklamation/', '#cccccc'), rule('/visual|kalib/gi', '#dddddd')] } }, async p => {
  await p.waitForTimeout(300); for (let i = 0; i < 3; i++) await p.evaluate(() => document.querySelector('tbody').append(document.createElement('tr')));
  await p.waitForTimeout(300); assert.deepEqual((await marked(p)).sort(), ['00012001', '00012002', '00012004', '00012005', '00012006']);
});
on('M10 Auswahl-Knöpfe', list([['00012001', 'Follow-up On-Site', 'FMR60B', 'Fehler 12345 an Pumpe']]), { ls: { ...V, sfhl_doku_links: [{ id: '1', key: 'FMR', label: 'P', type: 'root', url: 'https://example.com/?q=%s' }] } }, async p => {
  const sel = async (cell, txt) => { await p.evaluate(([cell, txt]) => { const n = document.querySelector(`tbody td:nth-child(${cell})`).firstChild, i = n.data.indexOf(txt), r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + txt.length); getSelection().removeAllRanges(); getSelection().addRange(r); n.parentNode.dispatchEvent(new MouseEvent('mouseup', { bubbles: true })); }, [cell, txt]); await p.waitForTimeout(60); return p.locator('.sfhl-sel-btn').allTextContents(); };
  assert.deepEqual(await sel(3, 'Follow-up'), ['Regel anlegen']); assert.deepEqual(await sel(4, 'FMR60B'), ['Doku-Links', 'Regel anlegen']); assert.deepEqual(await sel(5, 'Fehler 12345 an Pumpe'), ['Regel anlegen']);
  await p.evaluate(() => { document.querySelector('tbody td:nth-child(5)').textContent = 'Hauptstr. 5, 12345 Berlin'; }); assert.deepEqual(await sel(5, 'Hauptstr. 5, 12345 Berlin'), ['Google Maps', 'Route', 'Regel anlegen']);
});
on('N3 Tippen verschiebt den Refresh, ein Klick kaum', list() + '<input id=suche>', { ls: { ...V, sfhl_refresh_secs_v1: '5' } }, async p => {
  await p.evaluate(() => { window.c = 0; document.querySelector('#ref').addEventListener('click', () => window.c++); });
  for (let i = 0; i < 7; i++) { await p.click('#suche'); await p.keyboard.type('a'); await p.waitForTimeout(900); } assert.equal(await p.evaluate(() => window.c), 0);
  await p.waitForTimeout(6000); assert.equal(await p.evaluate(() => window.c), 1);
});
{ const de = ms => { const d = new Date(Date.now() + ms), z = n => String(n).padStart(2, '0'); return `${z(d.getDate())}.${z(d.getMonth() + 1)}.${d.getFullYear()}, ${z(d.getHours())}:${z(d.getMinutes())}`; }, H = 36e5;
  const rows = [de(-5 * H), de(-1 * H), 'vor 6 Std.', 'vor 10 Min.', '', '2 Tage'].map((a, i) => ['0001200' + i, 'x', 'y', 'Neu', a]);
  const html = list(rows.map(r => r.slice(0, 4))).replace(/vor (\d+) Min\.<\/td>/g, (_, n) => rows[n - 3][4] + '</td>');
  on('Zeitregeln Alter', html, { ls: { ...V, sfhl_config_v4: [rule('Alter > 4h')] } }, async p => { await p.waitForTimeout(300); assert.deepEqual(await marked(p), ['00012000', '00012002', '00012005']); });
  on('Zeitregeln Frist', list([de(0.5 * H), de(3 * H), de(-1 * H), 'in 20 Min.', 'n/a'].map((a, i) => ['0001200' + i, a, 'y', 'Neu'])).replaceAll('Entitlement', 'Fällig am'), { ls: { ...V, sfhl_config_v4: [rule('Frist < 1h + Status=Neu')] } }, async p => { await p.waitForTimeout(300); assert.deepEqual(await marked(p), ['00012000', '00012002', '00012003']); }); }
on('Regel je Listenansicht, Menü, Löschen mit Rückgängig', list(), { ls: { ...V, sfhl_config_v4: [rule('Neu')] } }, async p => {
  await tab(p); await p.click('.sfhl-rule-more'); await p.click('.sfhl-f-check'); await p.click('.sfhl-modal .sfhl-btn-primary'); await p.waitForTimeout(300); assert.equal((await store(p, 'sfhl_config_v4'))[0].view, 'x'); assert.equal((await marked(p)).length, 4);
  await p.evaluate(() => history.pushState({}, '', '/lightning/o/Case/list?filterName=y')); await p.waitForTimeout(500); assert.equal((await marked(p)).length, 0);
  await p.click('.sfhl-rule-more'); await p.click('.sfhl-modal .sfhl-btn-danger'); assert.equal((await store(p, 'sfhl_config_v4')).length, 0); await p.click('.sfhl-toast-act'); assert.equal((await store(p, 'sfhl_config_v4')).length, 1);
});
on('Mehrfachfälle, Regel-Etikett, Ansicht nach Priorität', list(R.map((r, i) => [r[0], i < 3 ? 'Meier AG' : 'Firma ' + i, r[2], r[3]])).replaceAll('Entitlement', 'Account Name'), { ls: { ...V, sfhl_dupes: '1', sfhl_row_tag: '1', sfhl_rule_folders_v1: [{ id: 'f', name: 'SLA' }], sfhl_config_v4: [rule('aa', '#eeeeee', { folder: 'f' }), rule('Status=Neu')] } }, async p => {
  await p.waitForTimeout(300); assert.equal(await p.locator('[data-sfhl-dup="3×"]').count(), 3); assert.equal(await p.locator('[data-sfhl-tag="Status=Neu"]').count(), 4);
  await tab(p); assert.equal(await p.locator('.sfhl-r-term').first().inputValue(), 'Status=Neu'); await p.click('.sfhl-rule-view'); assert.equal(await p.locator('.sfhl-r-term').first().inputValue(), 'aa');
});
on('Versteckte Liste in anderem Konsolen-Tab zählt nicht', list().replace('<lst-list-view-manager>', '<div style="display:none"><lst-list-view-manager><table><tbody><tr><td>x</td><td>Neu</td></tr></tbody></table></lst-list-view-manager></div><lst-list-view-manager>'), { ls: { ...V, sfhl_config_v4: [rule('Neu')] } }, async p => { await p.waitForTimeout(300); assert.equal((await marked(p)).length, 4); });
on('Last: 200 Zeilen, 30 Regeln', list(Array.from({ length: 200 }, (_, i) => ['0001' + (2000 + i), 'E' + i, 'Betreff ' + i, i % 2 ? 'Neu' : 'Alt'])), { ls: { ...V, sfhl_config_v4: Array.from({ length: 30 }, (_, i) => rule(i % 3 ? 'Status=Q' + i : 'Alter > ' + (900 + i) + 'h', '#ffcccc', { alarm: i < 5 })) } }, async p => {
  const c = await p.context().newCDPSession(p); await c.send('Performance.enable'); const g = async () => (await c.send('Performance.getMetrics')).metrics.find(m => m.name === 'TaskDuration').value;
  await p.waitForTimeout(3000); const a = await g(); await p.waitForTimeout(10000); const used = await g() - a; console.log('  Rechenzeit in 10 s:', used.toFixed(2), 's'); assert.ok(used < 1, 'zu langsam: ' + used);
});
});
