'use strict';
// Nachgebaute Salesforce-Seiten für die Tests. Alle Anfragen werden abgefangen, es gibt keinen Zugriff aufs Netz.
// SCRIPT=/pfad/datei.js prüft eine andere Fassung des Skripts.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const SCRIPT = process.env.SCRIPT || path.join(__dirname, '..', 'sfautorefreshhighlights.user.js');
const BASE='https://acme.lightning.force.com';
const id=i=>'500000000000'+String(i).padStart(3,'0');
const R=[['00012001','24/7, 2h, Visual Support, Smart Support','Pumpe steht','Neu'],['00012002','8/5, 4h, Visual Support, Smart Support','FMR60B Anzeige dunkel','In Arbeit'],['00012003','Support Case - SLA SOS','ET: Ersatzteil Sensor','Neu'],['00012004','Standard','Frage zur Kalibrierung','Wartet'],['00012005','Complaint - Prio','Reklamation Lieferung','Neu'],['00012006','Standard','Dringend: Ausfall Linie 3','Neu']];
const row=(r,i)=>`<tr><td><input type=checkbox></td><th scope=row style="font-weight:400"><a href="/lightning/r/Case/${id(i)}/view">${r[0]}</a></th><td>${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td><td>vor ${i+3} Min.</td></tr>`;
const css=`body{margin:0;font:13px system-ui;background:#eef1f6}header{background:#fff;height:50px;display:flex;align-items:center;justify-content:space-between;padding:0 16px;border-bottom:3px solid #0176d3}ul{list-style:none;display:flex;gap:8px}lst-list-view-manager{display:block;background:#fff;margin:12px;padding:12px;border-radius:4px}table{width:100%;border-collapse:collapse}td,th{padding:7px;border-bottom:1px solid #ddd;text-align:left}lst-list-view-manager-button-bar{display:block;text-align:right}lst-list-view-manager-button-bar button{width:32px;height:32px}.tab{background:#fff;margin:12px;padding:12px}`;
const hdr=`<header class="slds-global-header"><b>Service Console</b><ul class="slds-global-actions"><li>🔔</li><li>👤</li></ul></header>`;
const list=(rows=R)=>`<title>Alle offenen Cases | Cases | Salesforce</title><style>${css}</style>${hdr}<lst-list-view-manager><h2>Alle offenen Cases</h2><lst-list-view-manager-button-bar><lightning-button-icon><button id=cfg title="Listenansicht-Steuerelemente">⚙</button></lightning-button-icon><lightning-button-icon><button id=ref title="Aktualisieren"><svg width=14 height=14><circle cx=7 cy=7 r=6 /></svg></button></lightning-button-icon></lst-list-view-manager-button-bar><lst-common-list-internal><table><thead><tr><th></th><th aria-label="Vorgangsnummer">Vorgangsnummer</th><th aria-label="Entitlement">Entitlement</th><th aria-label="Betreff">Betreff</th><th aria-label="Status">Status</th><th aria-label="Alter">Alter</th></tr></thead><tbody>${rows.map(row).join('')}</tbody></table></lst-common-list-internal></lst-list-view-manager>`;
const fld=(l,v)=>`<div class="slds-form-element"><span class="slds-form-element__label">${l}</span><div class="slds-form-element__control"><lightning-formatted-text>${v}</lightning-formatted-text></div></div>`;
const cid=n=>'00300000000000'+n;
const caseTab=(o,hidden)=>`<section class=tab ${hidden?'aria-hidden=true style="display:none"':''}>${o.contact?fld('Kontaktname',`<a href="/lightning/r/Contact/${cid(o.n)}/view">${o.contact}</a>`):''}${(o.f||[]).map(x=>fld(...x)).join('')}</section>`;
const casep=(tabs,extra='')=>`<title>00012001 | Case | Salesforce</title><style>${css}</style>${hdr}${tabs}<div class=tab><p>Kommentar</p><textarea id=ta style="width:600px;height:120px"></textarea><p>E-Mail</p><div id=ce contenteditable=true style="border:1px solid #ccc;min-height:120px;width:600px;padding:8px"></div><iframe id=fr srcdoc="<body contenteditable=true style='font:13px sans-serif'></body>" style="width:600px;height:160px"></iframe></div>${extra}`;
async function start(html,{ls={},url='/lightning/r/Case/500000000000001/view',api,w=1400,h=850,clock=false,dsf=1,browser,ctx}={}){
 const own=!ctx; browser=browser||(own?await chromium.launch():null);
 ctx=ctx||await browser.newContext({viewport:{width:w,height:h},deviceScaleFactor:dsf,locale:'de-DE',permissions:['clipboard-read','clipboard-write']});
 const p=await ctx.newPage(); p.setDefaultTimeout(4000);p.errs=[];p.dlg=[];p.answers=[];
 p.on('pageerror',e=>p.errs.push(e.message));
 p.on('dialog',async d=>{p.dlg.push(d.type()+': '+d.message());const a=p.answers.shift(); a===null?await d.dismiss():await d.accept(a===undefined?(d.type()=='prompt'?'':undefined):a)});
 await p.route('**/*',async rt=>{const u=rt.request().url(); if(u.includes('/ui-api/')){return api?api(rt,u):rt.fulfill({status:401,body:'[]'})} if(u.startsWith(BASE+'/lightning/'))return rt.fulfill({contentType:'text/html; charset=utf-8',body:'<!doctype html>'+html}); return rt.fulfill({status:204,body:''})});
 if(clock)await p.clock.install();
 await p.addInitScript(ls=>{if(window!==top)return;for(const k in ls)if(localStorage.getItem(k)===null)localStorage.setItem(k,typeof ls[k]=='string'?ls[k]:JSON.stringify(ls[k]))},ls);
 await p.goto(BASE+url); await p.addScriptTag({content:fs.readFileSync(SCRIPT,'utf8')}); if(!clock)await p.waitForTimeout(400);
 return {p,browser,ctx};
}
const snip=(trigger,body,x={})=>({id:'s'+trigger,trigger,label:trigger,body,bodyEn:'',category:'',favorite:false,...x});
const V = { sfhl_data_version: '4.9.0', sfhl_snip_defaults_ver: '4.9.0', sfhl_setup_done: '1' };
const NW = { ...V, sfhl_wrap_enabled: '0' };
const LU = '/lightning/o/Case/list?filterName=x';
const rule = (term, color = '#ffcccc', x = {}) => ({ id: 'r' + term, term, color, enabled: true, folder: null, alarm: false, ...x });
async function type(p, sel, txt) { await p.click(sel); await p.keyboard.type(txt, { delay: 15 }); await p.waitForTimeout(260); }
async function insert(p, sel, trigger, key = 'Enter') { await type(p, sel, trigger); await p.keyboard.press(key); await p.waitForTimeout(300); }
async function tab(p, t) { if (!await p.evaluate(() => document.querySelector('.sfhl-panel').classList.contains('open'))) { await p.keyboard.press('Alt+r'); await p.waitForTimeout(350); } if (t) await p.click(t[0] === '.' ? t : `.sfhl-tab[data-tab=${t}]`); }
const store = (p, k) => p.evaluate(x => JSON.parse(localStorage.getItem(x)), k);
const contactApi = (map, delay = 0) => async (rt, u) => {
  await new Promise(r => setTimeout(r, delay));
  const c = map[Object.keys(map).find(k => u.includes(k))]; if (!c) return rt.fulfill({ status: 404, body: '[]' });
  return rt.fulfill({ json: { fields: c.ContactId ? { ContactId: { value: c.ContactId } } : { Salutation: { value: c[0] }, FirstName: { value: c[1] }, LastName: { value: c[2] }, Name: { value: c[1] + ' ' + c[2] }, Phone: { value: '' }, MobilePhone: { value: '' } } } });
};
module.exports = { start, list, casep, caseTab, snip, V, NW, LU, rule, type, insert, tab, store, contactApi, R, row, id, fld, BASE, cid };
