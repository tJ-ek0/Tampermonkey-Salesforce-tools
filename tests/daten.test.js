'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { start, list, casep, caseTab, snip, V, LU, rule, tab, store } = require('./helpers.js');
describe('Daten, Panel, Case-Karte', { concurrency: 3 }, () => {
const on = (name, html, opt, fn) => test(name, { timeout: 60000 }, async () => {
  const s = await start(html, { url: LU, ...opt });
  try { await fn(s.p, s); assert.deepEqual(s.p.errs, [], 'keine Skriptfehler'); } finally { await s.browser.close(); }
});
const settings = async p => { await tab(p, '.sfhl-settings-btn'); };
const imp = async (p, obj) => { await p.setInputFiles('input[type=file]', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(typeof obj === 'string' ? obj : JSON.stringify(obj)) }); await p.waitForTimeout(250); };
const btn = (p, t) => p.locator('.sfhl-modal button', { hasText: t }).click();
const saveFile = async (p, sel) => { const [d] = await Promise.all([p.waitForEvent('download'), p.click(sel)]); return JSON.parse(fs.readFileSync(await d.path(), 'utf8')); };
const all = p => p.evaluate(() => { const o = {}; for (const k of Object.keys(localStorage)) if (!/backups|alarm_alive|panel_w/.test(k)) o[k] = localStorage[k]; return o; });
const MINE = { ...V, sfhl_snip_username: 'Ich', sfhl_home_address: 'Meinweg 1', sfhl_config_v4: [rule('meins')], sfhl_snippets_v1: [snip('sig', 'MEINE')], sfhl_doku_links: [{ id: 'd1', key: 'K', label: 'L', type: 'root', url: 'https://example.com/%s', enabled: false, category: '' }] };
const OLD = { rules: [{ id: 'a', term: 'neu1', color: '#ff0000', enabled: true, folder: 'f' }, { id: 'b', term: 'meins', color: '#00ff00', enabled: true, folder: null }], folders: [{ id: 'f', name: 'SLA' }], snippets: [{ id: 'z', trigger: 'sig', label: 'S', body: 'FREMD' }, { id: 'y', trigger: 'neu', label: 'N', body: '<img src=x onerror=window.pwn=1>ok' }], dokuLinks: [{ id: 'q', key: 'X', label: 'X', type: 'root', url: 'https://example.com/x%s', enabled: false }, { id: 'j', key: 'J', label: 'J', type: 'root', url: 'javascript:alert(1)//%s' }], username: 'Kollege', settings: { homeAddr: 'Fremdweg 2', refreshSecs: 90 }, prefix: '::' };

on('H9 Ersetzen: ohne Name und Adresse, Ordner sichtbar, Rückgängig vollständig', list(), { ls: MINE }, async p => {
  await settings(p); const before = await all(p); await imp(p, OLD); assert.equal(await p.locator('.sfhl-modal input[type=checkbox]').count(), 5); await btn(p, 'Ersetzen'); await p.waitForTimeout(300);
  const a = await all(p); assert.equal(a.sfhl_snip_username, 'Ich'); assert.equal(a.sfhl_home_address, 'Meinweg 1'); assert.equal(a.sfhl_refresh_secs_v1, '90'); assert.equal(a.sfhl_snip_prefix, '::');
  const d = JSON.parse(a.sfhl_doku_links); assert.equal(d.length, 1); assert.equal(d[0].enabled, false); assert.doesNotMatch(a.sfhl_snippets_v1, /onerror/);
  await p.click('.sfhl-tab[data-tab=rules]'); assert.equal(await p.locator('.sfhl-row').count(), 2);
  await p.click('.sfhl-toast-act'); await p.waitForTimeout(300); assert.deepEqual(await all(p), before); assert.equal(await p.evaluate(() => window.pwn), undefined);
});
on('H9 Hinzufügen überschreibt nichts, einzelne Bereiche abwählbar', list(), { ls: MINE }, async p => {
  await settings(p); await imp(p, OLD); await p.locator('.sfhl-f-check', { hasText: 'Doku' }).click(); await btn(p, 'Hinzufügen'); await p.waitForTimeout(300);
  assert.deepEqual((await store(p, 'sfhl_config_v4')).map(r => r.term), ['meins', 'neu1']); assert.deepEqual((await store(p, 'sfhl_snippets_v1')).map(s => s.trigger + s.body), ['sigMEINE', 'neuok']); assert.equal((await store(p, 'sfhl_doku_links')).length, 1); assert.equal(await p.evaluate(() => localStorage.sfhl_snip_prefix || ';;'), ';;');
});
on('Sicherung und Export aus 4.13 lassen sich einspielen', list(), { ls: { ...MINE, sfhl_backups_v1: [{ at: 1750000000000, reason: 'import', rules: [rule('alt13', '#ff0000', { folder: 'f' })], folders: [{ id: 'f', name: 'F' }], snippets: [snip('a13', 'x')], prefix: ';;', username: 'Alt' }] } }, async p => {
  await settings(p); await p.locator('.sfhl-backup-list button').first().click(); await btn(p, 'Wiederherstellen'); await p.waitForTimeout(300);
  assert.equal((await store(p, 'sfhl_config_v4'))[0].term, 'alt13'); assert.equal((await store(p, 'sfhl_doku_links')).length, 1, 'Doku-Links waren damals nicht in der Sicherung und bleiben');
  await imp(p, { rules: [rule('exp13')], folders: [], snippets: [snip('e13', 'y')], prefix: ';;', username: 'Alt', version: '4.13.0' }); await btn(p, 'Ersetzen'); await p.waitForTimeout(300); assert.deepEqual((await store(p, 'sfhl_config_v4')).map(r => r.term), ['exp13']);
});
on('kaputte Dateien ändern nichts', list(), { ls: MINE }, async p => {
  await settings(p); const b = await all(p); for (const x of ['kein json', '{}', '[]', 'null', '{"rules":"x","snippets":[null,1]}']) { await imp(p, x); await p.keyboard.press('Escape'); if (!await p.evaluate(() => document.querySelector('.sfhl-panel').classList.contains('open'))) await settings(p); } assert.deepEqual(await all(p), b);
});
on('H12 Team-Datei ohne persönliche Daten, Backup vollständig', list(), { ls: MINE }, async p => {
  await settings(p); const b = await saveFile(p, '.sfhl-act-export'); assert.equal(b.personal.username, 'Ich'); assert.equal(b.dokuLinks[0].enabled, false);
  await p.click('.sfhl-act-export-team'); await p.fill('.sfhl-modal input', 'Team A'); const t = await saveFile(p, '.sfhl-modal .sfhl-btn-primary'); const s = JSON.stringify(t); assert.deepEqual(t.team, { name: 'Team A', version: 1 }); assert.doesNotMatch(s, /Meinweg|"Ich"|username|homeAddr/); assert.equal(t.rules[0].term, 'meins');
});
on('Team-Datei: Stand 2 ändert nur Unberührtes', list(), { ls: MINE }, async p => {
  await settings(p); const T = (v, r, s) => ({ team: { name: 'T', version: v }, rules: r, folders: [{ id: 'tf', name: 'Team' }], snippets: s });
  const r1 = [{ id: '1', term: 'eins', color: '#ff0000', folder: 'tf' }, { id: '2', term: 'zwei', color: '#ff0000' }, { id: '3', term: 'drei', color: '#ff0000' }, { id: '4', term: 'Meins', color: '#ff0000' }];
  await imp(p, T(1, r1, [{ id: 's', trigger: 'team', label: 'T', body: 'v1<b>x</b>' }, { id: 't', trigger: 'sig', label: 'T', body: 'TEAMSIG' }])); assert.match(await p.innerText('.sfhl-modal'), /4 neu[\s\S]*2 hast du schon selbst/); await btn(p, 'Übernehmen'); await p.waitForTimeout(300);
  await p.click('.sfhl-tab[data-tab=rules]'); const row2 = p.locator('.sfhl-row').filter({ has: p.locator('.sfhl-r-term[value=zwei]') }).locator('.sfhl-r-term'); await row2.fill('zwei+ich'); await p.keyboard.press('Enter'); await p.waitForTimeout(200);
  await imp(p, T(2, [{ ...r1[0], term: 'eins neu' }, { ...r1[1], term: 'zwei neu' }], [{ id: 's', trigger: 'team', label: 'T', body: 'v2' }, { id: 't', trigger: 'sig', label: 'T', body: 'TEAMSIG2' }]));
  const txt = await p.innerText('.sfhl-modal'); assert.match(txt, /Du hast Stand 1/); assert.match(txt, /2 geändert[\s\S]*1 im Team entfernt[\s\S]*1 von dir angepasst/); await btn(p, 'Übernehmen'); await p.waitForTimeout(300);
  assert.deepEqual((await store(p, 'sfhl_config_v4')).map(r => r.term).sort(), ['eins neu', 'meins', 'zwei+ich']); const s = await store(p, 'sfhl_snippets_v1'); assert.equal(s.find(x => x.trigger === 'team').body, 'v2'); assert.equal(s.find(x => x.trigger === 'sig').body, 'MEINE'); assert.equal((await store(p, 'sfhl_rule_folders_v1')).length, 1);
  await imp(p, T(2, [{ ...r1[0], term: 'eins neu' }, { ...r1[1], term: 'zwei neu' }], [{ id: 's', trigger: 'team', label: 'T', body: 'v2' }, { id: 't', trigger: 'sig', label: 'T', body: 'TEAMSIG2' }])); assert.equal(await p.locator('.sfhl-modal .sfhl-btn-primary').count(), 0);
});
on('M14 Alles zurücksetzen, Rückgängig und Sicherung', list(), { ls: MINE }, async p => {
  await settings(p); const b = await all(p); await p.locator('.sfhl-act-reset').click(); await btn(p, 'Zurücksetzen'); await p.waitForTimeout(300);
  const a = await all(p); assert.equal(a.sfhl_home_address, undefined); assert.equal(a.sfhl_doku_links, undefined); assert.equal(await p.inputValue('.sfhl-set-uname'), ''); await p.click('.sfhl-toast-act'); await p.waitForTimeout(300); assert.deepEqual(await all(p), b);
  await p.locator('.sfhl-act-reset-rules').click(); await btn(p, 'Zurücksetzen'); await p.waitForTimeout(200); assert.equal((await store(p, 'sfhl_config_v4')).length, 5);
  await p.locator('.sfhl-backup-list button').first().click(); await btn(p, 'Wiederherstellen'); await p.waitForTimeout(300); assert.deepEqual((await store(p, 'sfhl_config_v4')).map(r => r.term), ['meins']);
});
on('M13 Doku-Link: Löschen rückgängig, Bearbeiten behält „aus“', list(), { ls: MINE }, async p => {
  await tab(p, 'doku'); await p.click('.sfhl-doku-entry-del'); assert.equal((await store(p, 'sfhl_doku_links')).length, 0); await p.click('.sfhl-toast-act'); await p.click('.sfhl-doku-entry-edit'); await p.fill('.sfhl-doku-f-label', 'Neu'); await p.keyboard.press('Enter'); await p.waitForTimeout(150);
  const d = await store(p, 'sfhl_doku_links'); assert.equal(d[0].label, 'Neu'); assert.equal(d[0].enabled, false);
});
on('unlesbarer Speicher startet trotzdem und hebt die Daten auf', list(), { ls: { ...V, sfhl_config_v4: '{kaputt', sfhl_field_map_v1: 'x', sfhl_team: '[', sfhl_backups_v1: '{', sfhl_reminders_v1: '7' } }, async p => {
  await tab(p); assert.equal(await p.locator('.sfhl-row').count(), 5); assert.equal(await p.evaluate(() => localStorage.sfhl_config_v4_defekt), '{kaputt');
});
const F = [['Betreff', 'Pumpe steht'], ['Account Name', 'Meier AG'], ['Seriennummer', 'MC023616000'], ['Produkt', 'Druckmessgerät FMR60B']];
on('Case-Karte: Gerät, Kopfdaten, Rückfrage, Wiedervorlage', casep(caseTab({ n: 1, contact: 'Frau Anna Neumann', f: F })), { url: '/lightning/r/Case/500000000000001/view', ls: { ...V, sfhl_doku_links: [{ id: '1', key: 'Akte', label: 'A', type: 'serial', url: 'https://example.com/s/%s' }, { id: '2', key: 'Produkt', label: 'P', type: 'root', url: 'https://example.com/p/%s' }, { id: '3', key: 'Aus', label: 'P', type: 'root', url: 'https://example.com/n/%s', enabled: false }] } }, async p => {
  await tab(p); assert.deepEqual(await p.evaluate(() => [...document.querySelectorAll('.sfhl-case-card a')].map(a => a.href)), ['https://example.com/s/MC023616000', 'https://example.com/p/FMR60B']);
  const clip = () => p.evaluate(() => navigator.clipboard.readText()); await p.click('[data-cc=copy]'); await p.waitForTimeout(150); assert.match(await clip(), /^Case: 00012001\nBetreff: Pumpe steht\nFirma: Meier AG\nGerät: Druckmessgerät FMR60B\nSeriennummer: MC023616000\nLink: https:\/\/acme\.lightning\.force\.com\/lightning\/r\/Case\/500000000000001\/view$/);
  await p.click('[data-cc=ask]'); assert.equal(await p.locator('.sfhl-modal input').first().isChecked(), false); await p.locator('.sfhl-f-check').nth(1).click(); await btn(p, 'kopieren'); await p.waitForTimeout(150); assert.match(await clip(), /• Foto des Typenschilds$/);
  await p.click('[data-cc=remind]'); await btn(p, 'In 1 Stunde'); const r = await store(p, 'sfhl_reminders_v1'); assert.deepEqual(Object.keys(r[0]).sort(), ['at', 'id']);
  await p.evaluate(() => { const r = JSON.parse(localStorage.sfhl_reminders_v1); r[0].at = Date.now() - 1000; localStorage.sfhl_reminders_v1 = JSON.stringify(r); }); await p.waitForTimeout(21000); assert.match(await p.innerText('.sfhl-toast'), /Wiedervorlage ist fällig/); await p.click('[data-cc=done]'); assert.equal((await store(p, 'sfhl_reminders_v1')).length, 0);
});
on('Diagnose enthält keine Kundendaten', casep(caseTab({ n: 1, contact: 'Frau Anna Neumann', f: F })), { url: '/lightning/r/Case/500000000000001/view', ls: V }, async p => {
  await settings(p); await p.click('.sfhl-act-diag'); const t = await p.innerText('.sfhl-modal'); assert.match(t, /Feld Kontakt\s+gefunden/); assert.doesNotMatch(t, /Neumann|Meier|MC0236|500000/);
});
on('Erster Start: kurze Einrichtung', list(), {}, async p => {
  await tab(p); assert.match(await p.innerText('.sfhl-modal'), /Willkommen/); await p.fill('#sfhl-f0', 'Max'); await p.locator('.sfhl-f-check').first().click(); await btn(p, 'Fertig'); await p.waitForTimeout(200);
  assert.equal(await p.evaluate(() => localStorage.sfhl_snip_username), 'Max'); assert.equal((await store(p, 'sfhl_config_v4')).length, 0); await p.click('.sfhl-close-btn'); await p.waitForTimeout(350); await tab(p); assert.equal(await p.locator('.sfhl-modal').count(), 0);
});
on('Lesbarkeit und Bedienung: Schrift, Kontrast, Tastatur, Trefferflächen', list(), { ls: { ...V, sfhl_rule_folders_v1: [{ id: 'f', name: 'SLA' }], sfhl_config_v4: [rule('a'), rule('b', '#ccffcc', { folder: 'f', enabled: false }), rule('SLA', '#eeeeee', { alarm: true })], sfhl_doku_links: MINE.sfhl_doku_links } }, async p => {
  for (const t of ['rules', 'snippets', 'doku', '.sfhl-settings-btn', '.sfhl-help-btn']) {
    await tab(p, t); await p.waitForTimeout(250);
    const r = await p.evaluate(() => {
      const rgb = s => (s.match(/[\d.]+/g) || []).map(Number), lum = c => { const a = c.slice(0, 3).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * a[0] + 0.7152 * a[1] + 0.0722 * a[2]; }, vis = e => e.getClientRects().length > 0, out = [];
      for (const e of document.querySelectorAll('.sfhl-panel *')) { if (!vis(e) || e.closest('.disabled,svg,option') || ![...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue; const st = getComputedStyle(e); let b = e, bg = [255, 255, 255]; while (b) { const c = rgb(getComputedStyle(b).backgroundColor); if (c.length && c[3] !== 0) { bg = c; break; } b = b.parentElement; } const x = lum(rgb(st.color)) + 0.05, y = lum(bg) + 0.05, k = Math.max(x, y) / Math.min(x, y); if (parseFloat(st.fontSize) < 12) out.push('klein ' + e.className); if (k < 4.5) out.push('Kontrast ' + k.toFixed(2) + ' ' + (e.className || e.tagName)); }
      for (const e of document.querySelectorAll('.sfhl-panel button,.sfhl-panel [role=button],.sfhl-panel [role=tab],.sfhl-panel [class*="-tgl"]')) { if (!vis(e)) continue; const q = e.getBoundingClientRect(); if (q.width < 23.5 || q.height < 23.5) out.push('Fläche ' + e.className + ' ' + q.width + 'x' + q.height); if (e.matches('button,[role]') && e.tabIndex < 0) out.push('Fokus ' + e.className); if (e.matches('button,[role]') && !(e.textContent.trim() || e.getAttribute('aria-label'))) out.push('Name ' + e.className); }
      const pr = document.querySelector('.sfhl-panel'); if (pr.scrollWidth > pr.clientWidth + 1) out.push('Überlauf'); return [...new Set(out)];
    });
    assert.deepEqual(r, [], t);
  }
});
on('Nur Tastatur: Regel ausschalten, Panel zu, kein Fokus im geschlossenen Panel', list(), { ls: { ...V, sfhl_config_v4: [rule('Neu')] } }, async p => {
  await tab(p); await p.focus('.sfhl-toggle-rule'); await p.keyboard.press('Enter'); await p.waitForTimeout(150); assert.equal((await store(p, 'sfhl_config_v4'))[0].enabled, false);
  await p.keyboard.press('Escape'); await p.waitForTimeout(400); assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector('.sfhl-panel')).visibility), 'hidden');
  await p.keyboard.press('Alt+r'); await p.waitForTimeout(300); assert.equal(await p.evaluate(() => document.querySelector('.sfhl-panel').classList.contains('open')), true);
});
});
