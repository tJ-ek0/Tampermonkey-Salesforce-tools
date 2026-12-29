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

