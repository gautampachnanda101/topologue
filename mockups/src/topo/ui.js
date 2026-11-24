/* Topo UI kit: shared CSS, architecture diagram renderer (semantic zoom), code editor with highlighting,
   diagnostics, autocomplete and hover cards, plus list-view equivalents. Needs TOPO (core.js) and VDG (engine). */
(function () {
  'use strict';
  var T = window.TOPO, esc = T.esc;
  var CSS = [
    ':root, [data-theme="light"] { --pod-0:#1769aa; --pod-1:#0f6b63; --pod-2:#6a4c93; --pod-3:#2e7d4f; --pod-4:#8b6915; --pod-5:#9c3d6b; --pod-6:#3d5a80; --pod-x:#5f676e;',
    '  --tk-k:#6a4c93; --tk-d:#1769aa; --tk-r:#0f6b63; --tk-s:#8b4a12; --tk-c:#5f676e; --tk-n:#9c3d6b; --tk-pk:#18313f; --tk-a:#b3261e; --tk-kw:#6a4c93; --tk-v:#3d5a80; }',
    '[data-theme="dark"] { --pod-0:#9ed0ed; --pod-1:#6fd3c6; --pod-2:#c3a6f0; --pod-3:#7fd1a1; --pod-4:#e1c979; --pod-5:#f0a6c8; --pod-6:#a9bfe0; --pod-x:#8f989e;',
    '  --tk-k:#c3a6f0; --tk-d:#9ed0ed; --tk-r:#6fd3c6; --tk-s:#f0c38e; --tk-c:#8f989e; --tk-n:#f0a6c8; --tk-pk:#edf2f5; --tk-a:#ff8a80; --tk-kw:#c3a6f0; --tk-v:#a9bfe0; }',
    '@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { --pod-0:#9ed0ed; --pod-1:#6fd3c6; --pod-2:#c3a6f0; --pod-3:#7fd1a1; --pod-4:#e1c979; --pod-5:#f0a6c8; --pod-6:#a9bfe0; --pod-x:#8f989e;',
    '  --tk-k:#c3a6f0; --tk-d:#9ed0ed; --tk-r:#6fd3c6; --tk-s:#f0c38e; --tk-c:#8f989e; --tk-n:#f0a6c8; --tk-pk:#edf2f5; --tk-a:#ff8a80; --tk-kw:#c3a6f0; --tk-v:#a9bfe0; } }',
    /* syntax */
    '.tk-k{color:var(--tk-k);font-weight:600}.tk-d{color:var(--tk-d);font-weight:600}.tk-r{color:var(--tk-r)}.tk-s{color:var(--tk-s)}.tk-c{color:var(--tk-c);font-style:italic}.tk-n{color:var(--tk-n)}',
    '.tk-pk{color:var(--tk-pk);font-weight:600}.tk-a{color:var(--tk-a);font-weight:700}.tk-kw{color:var(--tk-kw);font-style:italic}.tk-v{color:var(--tk-v)}.tk-f{color:var(--tk-d)}.tk-o{color:var(--tk-a)}.tk-nm{color:var(--tk-pk)}.tk-p{color:var(--muted)}',
    /* code editor */
    '.ce{position:relative;display:grid;grid-template-columns:auto minmax(0,1fr);min-height:0;background:var(--surface);border:1px solid var(--rule);font:13px/20px var(--mono);overflow:hidden}',
    '.ce-gut{padding:10px 8px 10px 10px;color:var(--muted);text-align:right;user-select:none;border-right:1px solid var(--rule);background:var(--surface-2);overflow:hidden;min-width:3.2em}',
    '.ce-gut div{height:20px;font-size:12px}.ce-gut .g-err{color:var(--bad);font-weight:700}.ce-gut .g-warn{color:var(--warn);font-weight:700}',
    '.ce-main{position:relative;min-width:0;overflow:hidden}',
    '.ce-main pre, .ce-main textarea{margin:0;padding:10px 12px 40px;font:inherit;white-space:pre;tab-size:2;border:0;position:absolute;left:0;top:0;min-width:100%;box-sizing:border-box;letter-spacing:0}',
    '.ce-main pre{pointer-events:none;color:var(--ink)}',
    '.ce-sq{color:transparent}.ce-sq .sq-error{text-decoration:underline wavy var(--bad);text-decoration-skip-ink:none;text-underline-offset:3px;background:color-mix(in srgb,var(--bad) 10%,transparent)}.ce-sq .sq-warning{text-decoration:underline wavy var(--warn);text-decoration-skip-ink:none;text-underline-offset:3px}',
    '.ce-sq .fl{background:var(--vd-added-bg);box-shadow:inset 3px 0 0 var(--ok)}.ce-sq .cur{background:var(--vd-selection)}',
    '.ce-main textarea{width:100%;height:100%;resize:none;background:transparent;color:transparent;caret-color:var(--ink);overflow:auto;outline:none}',
    '.ce-main textarea::selection{background:var(--vd-selection);color:transparent}',
    '.ce:focus-within{outline:2px solid var(--focus);outline-offset:-2px}',
    '.ce.ro .ce-main textarea{caret-color:var(--muted)}',
    '.ce-tip{position:absolute;z-index:30;max-width:340px;background:var(--vd-ink);color:var(--vd-on-ink);border-left:2px solid var(--vd-gold);padding:8px 10px;font:12.5px/1.45 var(--sans);box-shadow:var(--vd-shadow)}',
    '.ce-tip[hidden]{display:none}.ce-tip b{font-family:var(--mono)}.ce-tip .m{color:var(--vd-on-ink-muted)}.ce-tip code{color:var(--vd-gold);background:none}',
    '.ce-ac{position:absolute;z-index:31;min-width:240px;max-width:380px;max-height:240px;overflow:auto;list-style:none;margin:0;padding:3px;background:var(--surface);border:1px solid var(--rule-strong);box-shadow:var(--vd-shadow);font:12.5px var(--mono)}',
    '.ce-ac[hidden]{display:none}.ce-ac li{display:flex;gap:10px;justify-content:space-between;padding:4px 8px;cursor:pointer;min-height:24px;align-items:center}',
    '.ce-ac li[aria-selected="true"]{background:var(--vd-ink);color:var(--vd-on-ink)}.ce-ac li .d{color:var(--muted);font:11.5px var(--sans)}.ce-ac li[aria-selected="true"] .d{color:var(--vd-on-ink-muted)}',
    '.ce-hint{position:absolute;right:8px;bottom:6px;font:11.5px var(--sans);color:var(--muted);background:var(--surface);padding:1px 6px;border:1px solid var(--rule);pointer-events:none}',
    '.ce:not(:focus-within) .ce-hint{display:none}',
    /* architecture diagram */
    '.ta-org > rect{fill:color-mix(in srgb,var(--surface-2) 55%,transparent);stroke:var(--rule-strong);stroke-width:1}',
    '.ta-org.unowned > rect{stroke:var(--bad);stroke-dasharray:6 4;fill:color-mix(in srgb,var(--bad) 5%,transparent)}',
    '.ta-org-name{font:700 18px var(--sans);fill:var(--ink-2);letter-spacing:-.01em}.ta-org-sub{font:12px var(--mono);fill:var(--muted)}',
    '.ta-sys > rect.box{fill:var(--surface);stroke:var(--vd-node-c4);stroke-width:1.4}',
    '.ta-sys.x-unowned > rect.box{stroke:var(--bad);stroke-dasharray:5 3}',
    '.ta-sys-name{font:700 14px var(--sans);fill:var(--ink-2)}.ta-sys-sub{font:11.5px var(--mono);fill:var(--muted)}',
    '.ta-far{font:700 calc(12px * min(var(--inv,1), 2.6)) var(--sans);fill:var(--ink-2);display:none}.ta-far-sub{font:500 calc(9.5px * min(var(--inv,1), 2.6)) var(--mono);fill:var(--muted)}',
    '.n{cursor:pointer}.n .card{fill:var(--surface);stroke:var(--rule-strong);stroke-width:1.2}',
    '.n.k-datastore .card,.n.k-queue .card{fill:color-mix(in srgb,var(--vd-node-channel) 8%,var(--surface));stroke:var(--vd-node-channel)}',
    '.n.k-person .card{fill:var(--vd-ink);stroke:var(--vd-ink)}.n.k-person text{fill:var(--vd-on-ink)}',
    '.n.k-external .card{fill:var(--surface-2);stroke-dasharray:5 3}',
    '.n .podbar{stroke:none}.n .c-name{font:600 13px var(--sans);fill:var(--ink)}.n .c-tech{font:11.5px var(--mono);fill:var(--muted)}',
    '.n .glyph{fill:none;stroke:var(--muted);stroke-width:1.4}',
    '.n .pill rect{fill:var(--k-op-bg);stroke:var(--k-op);stroke-width:1}.n .pill.events rect{fill:var(--k-message-bg);stroke:var(--k-message)}',
    '.n .pill text{font:11.5px var(--mono);fill:var(--ink)}.n .pill .vis{fill:var(--muted)}',
    '.n .pod-chip text{font:600 11px var(--sans)}.n .ico text{font:700 11px var(--mono);fill:#fbf9f4}.n .ico.bad rect{fill:var(--surface)!important;stroke:var(--warn);stroke-dasharray:3 2}.n .ico.bad text{fill:var(--warn)}',
    '.vdg[data-zoom="overview"] .ico{display:none}',
    '.n:hover .card,.n.hot .card{stroke:var(--vd-accent);stroke-width:2}',
    '.n.sel .card{stroke:var(--focus);stroke-width:3}.n.hl .card{stroke:var(--bad);stroke-width:3}.n.dim{opacity:.28}.n.added .card{stroke:var(--ok);stroke-width:3}',
    '.n:focus{outline:none}.n:focus-visible{outline:2px solid var(--focus);outline-offset:3px}.n:focus-visible .card{stroke:var(--focus);stroke-width:3}',
    '.n .badge rect{fill:var(--bad)}.n .badge text{font:700 11px var(--sans);fill:var(--surface)}.n .badge.warn rect{fill:var(--warn)}',
    '.te path.ln{fill:none;stroke:var(--vd-edge);stroke-width:1.5}.te.async path.ln{stroke:var(--vd-edge-flow);stroke-dasharray:2 4;stroke-linecap:round;stroke-width:2}',
    '.te.xorg path.ln{stroke:var(--vd-gold-deep);stroke-width:2.4}.te.viol path.ln{stroke:var(--bad);stroke-width:2.6;stroke-dasharray:7 4}',
    '.te.hot path.ln{stroke-width:3.2}.te.dim{opacity:.2}.te.added path.ln{stroke:var(--ok);stroke-width:3}',
    '.te .hit{fill:none;stroke:transparent;stroke-width:12}',
    '.te .el{display:none}.te .el text{font:11.5px var(--sans);fill:var(--ink)}.te .el rect{fill:var(--paper);stroke:var(--rule)}.te.viol .el text{fill:var(--bad);font-weight:700}',
    '.te .vmark{display:none}.te.viol .vmark{display:inline}.te .vmark rect{fill:var(--bad)}.te .vmark text{font:700 11px var(--sans);fill:var(--surface)}',
    '.ta-mk{fill:var(--vd-edge)}.ta-mk.x{fill:var(--vd-gold-deep)}.ta-mk.v{fill:var(--bad)}.ta-mk.a{fill:none;stroke:var(--vd-edge-flow);stroke-width:1.6}',
    /* semantic zoom */
    '.vdg[data-zoom="far"] .n:not(.k-person):not(.k-external), .vdg[data-zoom="far"] .n.k-person > :not(.card):not(.ta-far), .vdg[data-zoom="far"] .n.k-external > :not(.card):not(.ta-far), .vdg[data-zoom="far"] .te, .vdg[data-zoom="far"] .ta-sys-name, .vdg[data-zoom="far"] .ta-sys-sub, .vdg[data-zoom="far"] .ta-org-sub{display:none}',
    '.vdg[data-zoom="far"] .ta-far{display:inline}.vdg[data-zoom="far"] .ta-org-name{font-size:calc(14px * min(var(--inv,1), 2.6))}',
    '.ta-agg{display:none}.vdg[data-zoom="far"] .ta-agg{display:inline}.ta-agg path{fill:none;stroke:var(--vd-edge);stroke-width:calc(2px * min(var(--inv,1), 2.6))}.ta-agg.xorg path{stroke:var(--vd-gold-deep)}.ta-agg.viol path{stroke:var(--bad);stroke-dasharray:8 5}',
    '.ta-agg text{font:600 calc(11px * min(var(--inv,1), 2.6)) var(--mono);fill:var(--ink);paint-order:stroke;stroke:var(--paper);stroke-width:calc(4px * min(var(--inv,1), 2.6))}',
    '.vdg[data-zoom="overview"] .c-tech, .vdg[data-zoom="overview"] .pill, .vdg[data-zoom="overview"] .pod-chip, .vdg[data-zoom="overview"] .ta-sys-sub, .vdg[data-zoom="overview"] .badge text{display:none}',
    '.vdg[data-zoom="overview"] .ta-org-sub{display:none}',
    '.n .pill .vis{display:none}.vdg[data-zoom="close"] .n .pill .vis{display:inline}',
    '.vdg[data-zoom="working"] .te.hot .el, .vdg[data-zoom="close"] .te .el{display:inline}',
    '.vdg[data-zoom="working"] .te.viol .vmark, .vdg[data-zoom="close"] .te.viol .vmark{display:inline}.vdg[data-zoom="overview"] .te .vmark, .vdg[data-zoom="far"] .te .vmark{display:none}',
    '.ta-tmp{fill:none;stroke:var(--vd-accent);stroke-width:2.5;stroke-dasharray:6 4;pointer-events:none}',
    '.n .hnd{display:none}.n .hnd circle{fill:var(--vd-gold);stroke:var(--vd-ink);stroke-width:1.5}.n:hover .hnd,.n.sel .hnd,.n:focus-visible .hnd{display:inline}.vdg[data-zoom="far"] .hnd,.vdg[data-zoom="overview"] .hnd{display:none}',
    '.n.droptarget .card{stroke:var(--ok);stroke-width:3}',
    /* list views */
    '.tl{font-size:13px}.tl table{width:100%;border-collapse:collapse}.tl th,.tl td{text-align:left;padding:5px 8px;border-bottom:1px solid var(--rule);vertical-align:top}',
    '.tl th{font-weight:600;color:var(--ink-2);background:var(--surface-2);position:sticky;top:0}.tl td code{font-size:12px;word-break:break-all}.tl h3{font-size:13px;margin:16px 0 6px}',
    '.tl button.lnk{background:none;border:0;padding:2px 0;min-height:24px;color:var(--link);text-decoration:underline;cursor:pointer;font:inherit;text-align:left}',
    '.podsw{display:inline-block;width:10px;height:10px;margin-right:6px;vertical-align:-1px}',
    '.ce-main textarea:focus-visible{outline:2px solid var(--focus);outline-offset:-2px}',
    /* page chrome shared by the Topo pages */
    'html,body{height:100%}body{display:grid;grid-template-rows:auto 1fr;min-height:100vh}',
    '.topbar{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;padding:8px 14px;min-height:52px}',
    '.brand{display:flex;align-items:center;gap:9px;font-weight:700;font-size:15px;text-decoration:none;white-space:nowrap}.brand svg{width:26px;height:26px}',
    '.ws-name{font-size:13px;padding-left:12px;border-left:1px solid;white-space:nowrap}.topbar .spacer{flex:1}',
    '.tp-page{min-height:0;min-width:0}',
    '.tp-h{font:700 1.05rem/1.2 var(--sans);letter-spacing:-.01em;margin:0;color:var(--ink-2)}',
    '.tp-panel{background:var(--surface);border:1px solid var(--rule);min-width:0;min-height:0}',
    '.tp-bar{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:8px 10px;border-bottom:1px solid var(--rule);background:var(--surface)}',
    '.tp-bar .grow{flex:1}.tp-bar .lab{font-size:12.5px;color:var(--muted)}',
    '.tp-tabs{display:flex;gap:0;overflow-x:auto;border-bottom:1px solid var(--rule);background:var(--surface-2);scrollbar-width:thin}',
    '.tp-tabs [role="tab"]{border:0;border-right:1px solid var(--rule);background:none;padding:0 12px;min-height:34px;font:12.5px var(--mono);cursor:pointer;color:var(--muted);white-space:nowrap;display:inline-flex;gap:6px;align-items:center}',
    '.tp-tabs [role="tab"][aria-selected="true"]{background:var(--surface);color:var(--ink);font-weight:600;box-shadow:inset 0 2px 0 var(--vd-accent)}',
    '.tp-tabs [role="tab"]:focus-visible{outline:2px solid var(--focus);outline-offset:-2px}',
    '.tp-tabs .cnt{font:600 11px var(--sans);padding:0 5px;border:1px solid currentColor}.tp-tabs .cnt.e{color:var(--bad)}.tp-tabs .cnt.w{color:var(--warn)}',
    '.dlg{border:1px solid var(--rule-strong);background:var(--surface);color:var(--ink);padding:0;width:min(560px,calc(100vw - 24px));box-shadow:var(--vd-shadow)}.dlg.wide{width:min(860px,calc(100vw - 24px))}',
    '.dlg::backdrop{background:rgba(16,28,36,.5)}.dlg header{background:var(--vd-ink);color:var(--vd-on-ink);padding:12px 16px}.dlg header .eyebrow{color:var(--vd-gold)}',
    '.dlg h2{margin:2px 0 0;font-size:18px}.dlg .dbody{padding:14px 16px;display:grid;gap:10px;max-height:70vh;overflow:auto}.dlg .dfoot{display:flex;flex-wrap:wrap;gap:8px;justify-content:flex-end;padding:10px 16px 14px;border-top:1px solid var(--rule)}',
    '.dlg .err{color:var(--bad);font-size:13px;margin:0}',
    '.pb-list{list-style:none;margin:0;padding:0}.pb-list li{border-bottom:1px solid var(--rule)}',
    '.pb{width:100%;display:grid;grid-template-columns:5.2em minmax(0,1fr);gap:2px 10px;padding:7px 12px;background:none;border:0;text-align:left;cursor:pointer;color:var(--ink)}',
    '.pb:hover{background:var(--surface-2)}.pb .lvl{font:600 11px var(--mono);text-transform:uppercase;letter-spacing:.04em;color:var(--bad)}.pb .lvl.warning{color:var(--warn)}.pb .lvl.info{color:var(--link)}',
    '.pb .msg{font-size:13px}.pb .loc{grid-column:2;font:11.5px var(--mono);color:var(--muted)}',
    '.pb-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px}.pb-row .pb{flex:1 1 300px}.pb-row .fix{margin:4px 12px 6px auto}',
    '.bad-t{color:var(--bad)}.ok-t{color:var(--ok)}.warn-t{color:var(--warn)}.muted{color:var(--muted)}',
    '.legend-row{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:12px;color:var(--ink-2);padding:6px 10px;border-bottom:1px solid var(--rule);background:var(--surface)}',
    '.legend-row span{display:inline-flex;align-items:center;gap:6px}.legend-row svg{flex:none}',
    '.stage{position:relative;min-height:0;min-width:0;overflow:hidden}.stage > .vdg{position:absolute;inset:0}.stage > .tl-wrap{position:absolute;inset:0;overflow:auto;padding:10px 14px;background:var(--surface)}',
    '.stage > [hidden]{display:none}',
    '@media (max-width: 860px){ body{display:block;height:auto} .ws-name{display:none} }'
  ].join('\n');
  function injectCSS() { if (document.getElementById('topo-ui-css')) return; var s = document.createElement('style'); s.id = 'topo-ui-css'; s.textContent = CSS; document.head.appendChild(s); }
  injectCSS();

  /* ------------------------------------------------------------- pods */
  function podIndex(M) { var idx = {}, n = 0; M.order.forEach(function (id) { var e = M.E[id]; if (e.kind === 'pod' || e.kind === 'team') idx[id] = n++ % 7; }); return idx; }
  function podColor(M, podId, idx) { idx = idx || podIndex(M); return podId != null && idx[podId] != null ? 'var(--pod-' + idx[podId] + ')' : 'var(--pod-x)'; }
  function orgChain(M, id) {
    var e = M.E[id]; if (!e) return '';
    var p = e.pod && M.E[e.pod], d = e.domain && M.E[e.domain], o = e.org && M.E[e.org];
    return p ? p.name + ' → ' + d.name + ' → ' + o.name : 'No owner';
  }
  function kindName(k) { return ({ datastore: 'Datastore', queue: 'Queue', container: 'Container', system: 'System', person: 'Person', external: 'External system', api: 'API', events: 'Events', component: 'Component' })[k] || k; }

  /* ------------------------------------------------------------- architecture diagram */
  var CW = 188, GAP = 14, SYSPAD = 14, HDR = 46;
  function wrap2(s, n) { if (s.length <= n) return [s]; var w = s.split(' '), a = '', b = ''; w.forEach(function (x) { if (!b && (a + ' ' + x).trim().length <= n) a = (a + ' ' + x).trim(); else b = (b + ' ' + x).trim(); }); if (!a) { a = s.slice(0, n); b = s.slice(n); } return [a, b.length > n + 2 ? b.slice(0, n) + '…' : b]; }
  function textW(s, px) { return String(s).length * px * 0.58 + 4; }
  // M: model, o: { show(e)->bool, rels(r)->bool, colorBy:'pod', sel, hl:Set, dim(e)->bool, edgeLabel(r), added:Set, mk: prefix, handles:bool }
  function arch(M, o) {
    o = o || {}; var E = M.E, pidx = podIndex(M), mk = o.mk || 'ta';
    var show = o.show || function () { return true; };
    var orgs = M.order.filter(function (id) { return E[id].kind === 'org'; });
    var cols = [{ key: 'actors', name: 'People and external systems', items: [] }];
    orgs.forEach(function (id) { cols.push({ key: id, name: E[id].name, items: [], org: id }); });
    var unowned = { key: 'unowned', name: 'No owner', items: [], unowned: true };
    M.order.forEach(function (id) {
      var e = E[id];
      if ((e.kind === 'person' || e.kind === 'external') && show(e)) cols[0].items.push(id);
      if (e.kind === 'system' && show(e)) { var c = e.org ? cols.filter(function (x) { return x.org === e.org; })[0] : unowned; c.items.push(id); }
    });
    if (unowned.items.length) cols.push(unowned);
    cols = cols.filter(function (c) { return c.items.length; });
    var boxes = {}, svg = [], x = 0, maxH = 0, sysEls = [], nodes = [];
    function contractsOf(id) { return E[id].children.filter(function (c) { return T.CONTRACT[E[c].kind] && show(E[c]); }); }
    function cardH(id) { return 52 + contractsOf(id).length * 20 + (o.colorBy === 'pod' ? 0 : 0); }
    var colOf = {};
    cols.forEach(function (col, ci) {
      var y = 56, colW = col.key === 'actors' ? CW + 40 : 2 * CW + GAP + 2 * SYSPAD + 40, inner = [];
      if (col.key === 'actors') {
        col.items.forEach(function (id) { boxes[id] = { x: x + 20, y: y, w: CW, h: 56, kind: E[id].kind }; colOf[id] = ci; nodes.push(id); y += 56 + GAP * 2; });
      } else {
        col.items.forEach(function (sid) {
          var kids = E[sid].children.filter(function (c) { return T.SOFT[E[c].kind] && show(E[c]); });
          var sx = x + 20, sy = y, cy = sy + HDR, rowH = 0, rows = [];
          kids.forEach(function (c, i) { if (i % 2 === 0) rows.push([]); rows[rows.length - 1].push(c); });
          rows.forEach(function (r) { var h = Math.max.apply(null, r.map(cardH)); r.forEach(function (c, i) { boxes[c] = { x: sx + SYSPAD + i * (CW + GAP), y: cy, w: CW, h: cardH(c), kind: E[c].kind }; nodes.push(c); }); cy += h + GAP; });
          var sh = Math.max(cy - sy + (rows.length ? SYSPAD - GAP : 30), 90);
          boxes[sid] = { x: sx, y: sy, w: 2 * CW + GAP + 2 * SYSPAD, h: sh, kind: 'system', sys: true };
          colOf[sid] = ci; sysEls.push(sid); y += sh + 28;
        });
      }
      col.x = x; col.w = colW; col.h = y; maxH = Math.max(maxH, y); x += colW + 30;
    });
    // contract pill boxes
    nodes.forEach(function (id) { contractsOf(id).forEach(function (c, i) { var b = boxes[id]; boxes[c] = { x: b.x + 10, y: b.y + 46 + i * 20, w: b.w - 20, h: 17, kind: E[c].kind, pill: true, host: id }; }); });
    // org clusters
    cols.forEach(function (col) {
      if (col.key === 'actors') return;
      var org = col.org && E[col.org], sub = col.unowned ? 'Elements without an owner' : M.order.filter(function (d) { return E[d].kind === 'domain' && E[d].parent === col.org; }).map(function (d) { return E[d].name; }).join(', ');
      svg.push('<g class="ta-org' + (col.unowned ? ' unowned' : '') + '" data-org="' + esc(col.key) + '"><rect x="' + col.x + '" y="0" width="' + col.w + '" height="' + (maxH + 10) + '"/>' +
        '<text class="ta-org-name" x="' + (col.x + 18) + '" y="28">' + esc(col.name) + '</text><text class="ta-org-sub" x="' + (col.x + 18) + '" y="46">' + esc(sub) + (org ? ' · ' + esc(M.ws[org.ws] ? M.ws[org.ws].repo : '') : '') + '</text></g>');
    });
    // systems
    sysEls.forEach(function (sid) {
      var e = E[sid], b = boxes[sid], pod = e.pod && E[e.pod], lines = wrap2(e.name, 16);
      var nk = E[sid].children.filter(function (c) { return T.SOFT[E[c].kind] && show(E[c]); }).length;
      svg.push('<g class="ta-sys' + (!e.pod ? ' x-unowned' : '') + '" data-sys="' + esc(sid) + '"><rect class="box" x="' + b.x + '" y="' + b.y + '" width="' + b.w + '" height="' + b.h + '"/>' +
        (o.colorBy === 'pod' ? '<rect x="' + b.x + '" y="' + b.y + '" width="' + b.w + '" height="5" fill="' + podColor(M, e.pod, pidx) + '"/>' : '') +
        '<text class="ta-sys-name" x="' + (b.x + 14) + '" y="' + (b.y + 22) + '">' + esc(e.name) + '</text>' +
        '<text class="ta-sys-sub" x="' + (b.x + 14) + '" y="' + (b.y + 38) + '">' + esc(pod ? pod.name : 'No owner') + (e.props.lifecycle ? ' · ' + esc(e.props.lifecycle) : '') + '</text>' +
        '<text class="ta-far" x="' + (b.x + b.w / 2) + '" y="' + (b.y + b.h / 2) + '" text-anchor="middle">' + lines.map(function (l, i) { return '<tspan x="' + (b.x + b.w / 2) + '" dy="' + (i ? '1.15em' : (lines.length > 1 ? '-0.6em' : '-0.1em')) + '">' + esc(l) + (i < lines.length - 1 ? ' ' : '') + '</tspan>'; }).join('') + '<tspan class="ta-far-sub" x="' + (b.x + b.w / 2) + '" dy="1.5em">' + esc(pod ? pod.name : 'No owner') + '</tspan>' + (nk ? '<tspan class="ta-far-sub" x="' + (b.x + b.w / 2) + '" dy="1.25em">' + nk + ' container' + (nk > 1 ? 's' : '') + '</tspan>' : '') + '</text></g>');
    });
    // edges
    var rels = M.rels.filter(function (r) { return r.src && r.dst && (o.rels ? o.rels(r) : true); });
    function vis(id) { while (id && !boxes[id]) id = E[id] && E[id].parent; return id; }
    function anchor(b, side, ty) { if (side === 'r') return [b.x + b.w, ty != null ? ty : b.y + b.h / 2]; if (side === 'l') return [b.x, ty != null ? ty : b.y + b.h / 2]; if (side === 'b') return [b.x + b.w / 2, b.y + b.h]; return [b.x + b.w / 2, b.y]; }
    var labels = [], edgeSvg = [], agg = {};
    function placeLabel(x0, y0, w, h) { var y1 = y0, tries = 0; while (tries++ < 12 && labels.some(function (l) { return Math.abs(l.x - x0) < (l.w + w) / 2 && Math.abs(l.y - y1) < (l.h + h) / 2 + 1; })) y1 += (tries % 2 ? 1 : -1) * tries * (h + 2); labels.push({ x: x0, y: y1, w: w, h: h }); return y1; }
    /* Orthogonal router for container-level links: a sparse grid built from every card's edges (plus a
       margin), shortest path with a penalty per bend, so links run around cards instead of through them. */
    var RG = null;
    function routerGrid() {
      if (RG) return RG;
      var M = 9, obs = nodes.map(function (id) { return boxes[id]; }), xs = {}, ys = {};
      obs.forEach(function (b) {
        xs[b.x - M] = xs[b.x + b.w + M] = xs[b.x + b.w / 2] = 1; ys[b.y - M] = ys[b.y + b.h + M] = ys[b.y + b.h / 2] = 1;
      });
      nodes.forEach(function (id) { contractsOf(id).forEach(function (c) { ys[boxes[c].y + boxes[c].h / 2] = 1; }); });
      cols.forEach(function (c, i) { xs[corrX(i + 1)] = 1; });
      // frames (systems and org columns): links may cross them but never run along them
      var frames = sysEls.map(function (id) { return boxes[id]; }).concat(cols.filter(function (c) { return c.key !== 'actors'; }).map(function (c) { return { x: c.x, y: 0, w: c.w, h: maxH + 10 }; }));
      sysEls.forEach(function (id) { var b = boxes[id]; xs[b.x - 12] = xs[b.x + b.w + 12] = 1; ys[b.y - 12] = ys[b.y + b.h + 14] = 1; });
      xs = Object.keys(xs).map(Number).sort(function (a, b) { return a - b; });
      ys = Object.keys(ys).map(Number).sort(function (a, b) { return a - b; });
      var X = xs.length, Y = ys.length, m = M - 1;
      function inside(x, y) { return obs.some(function (b) { return x > b.x - m && x < b.x + b.w + m && y > b.y - m && y < b.y + b.h + m; }); }
      function hAlong(x1, x2, y) { if (sysEls.some(function (id) { var b = boxes[id]; return y > b.y && y < b.y + HDR - 6 && x2 > b.x && x1 < b.x + b.w; })) return true; return frames.some(function (f) { return (Math.abs(y - f.y) < 6 || Math.abs(y - f.y - f.h) < 6) && x2 > f.x && x1 < f.x + f.w; }); }
      function vAlong(y1, y2, x) { return frames.some(function (f) { return (Math.abs(x - f.x) < 6 || Math.abs(x - f.x - f.w) < 6) && y2 > f.y && y1 < f.y + f.h; }); }
      function hBlocked(x1, x2, y) { return hAlong(x1, x2, y) || obs.some(function (b) { return y > b.y - m && y < b.y + b.h + m && x2 > b.x - m && x1 < b.x + b.w + m; }); }
      function vBlocked(y1, y2, x) { return vAlong(y1, y2, x) || obs.some(function (b) { return x > b.x - m && x < b.x + b.w + m && y2 > b.y - m && y1 < b.y + b.h + m; }); }
      var free = new Uint8Array(X * Y), right = new Uint8Array(X * Y), down = new Uint8Array(X * Y);
      for (var j = 0; j < Y; j++) for (var i = 0; i < X; i++) free[j * X + i] = inside(xs[i], ys[j]) ? 0 : 1;
      for (j = 0; j < Y; j++) for (i = 0; i < X - 1; i++) if (free[j * X + i] && free[j * X + i + 1] && !hBlocked(xs[i], xs[i + 1], ys[j])) right[j * X + i] = 1;
      for (j = 0; j < Y - 1; j++) for (i = 0; i < X; i++) if (free[j * X + i] && free[(j + 1) * X + i] && !vBlocked(ys[j], ys[j + 1], xs[i])) down[j * X + i] = 1;
      var xi = {}, yi = {}; xs.forEach(function (v, k) { xi[v] = k; }); ys.forEach(function (v, k) { yi[v] = k; });
      RG = { M: M, xs: xs, ys: ys, X: X, Y: Y, free: free, right: right, down: down, xi: xi, yi: yi, used: new Uint8Array(X * Y * 2) };
      return RG;
    }
    function orthoRoute(aId, bId) {
      var G = routerGrid(), A = boxes[aId], Bx = boxes[bId], T = Bx.pill ? boxes[Bx.host] : Bx, M = G.M, X = G.X;
      if (!A || !T || A === T) return null;
      var DX = [1, 0, -1, 0], DY = [0, 1, 0, -1]; // r, d, l, u
      function ports(b, fixedY, toward) {
        var cx = b.x + b.w / 2, cy = fixedY != null ? fixedY : b.y + b.h / 2, out = [];
        out.push({ p: [b.x + b.w, cy], s: [b.x + b.w + M, cy], dir: 0 }, { p: [b.x, cy], s: [b.x - M, cy], dir: 2 });
        if (fixedY == null) out.push({ p: [cx, b.y + b.h], s: [cx, b.y + b.h + M], dir: 1 }, { p: [cx, b.y], s: [cx, b.y - M], dir: 3 });
        out.forEach(function (o) { var vx = toward[0] - o.p[0], vy = toward[1] - o.p[1]; o.away = (DX[o.dir] * vx + DY[o.dir] * vy) < 0 ? 60 : 0; o.i = G.xi[o.s[0]]; o.j = G.yi[o.s[1]]; });
        return out.filter(function (o) { return o.i != null && o.j != null && G.free[o.j * X + o.i]; });
      }
      var tc = [T.x + T.w / 2, T.y + T.h / 2], acn = [A.x + A.w / 2, A.y + A.h / 2];
      var starts = ports(A, null, tc), goals = ports(T, Bx.pill ? Bx.y + Bx.h / 2 : null, acn);
      if (!starts.length || !goals.length) return null;
      var BEND = 36, N = X * G.Y * 4, dist = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), heap = [];
      function push(c, st) { heap.push([c, st]); var k = heap.length - 1; while (k) { var q = (k - 1) >> 1; if (heap[q][0] <= heap[k][0]) break; var t = heap[q]; heap[q] = heap[k]; heap[k] = t; k = q; } }
      function pop() { var top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; var k = 0; for (;;) { var l = 2 * k + 1, r = l + 1, mm = k; if (l < heap.length && heap[l][0] < heap[mm][0]) mm = l; if (r < heap.length && heap[r][0] < heap[mm][0]) mm = r; if (mm === k) break; var t = heap[mm]; heap[mm] = heap[k]; heap[k] = t; k = mm; } } return top; }
      starts.forEach(function (o) { var st = (o.j * X + o.i) * 4 + o.dir; if (o.away < dist[st]) { dist[st] = o.away; push(o.away, st); } });
      var goalAt = {}; goals.forEach(function (o) { goalAt[o.j * X + o.i] = o; });
      var best = Infinity, bestSt = -1, bestGoal = null;
      while (heap.length) {
        var cur = pop(), c = cur[0], st = cur[1]; if (c > dist[st] || c >= best) continue;
        var cell = st >> 2, dir = st & 3, i = cell % X, j = (cell - i) / X;
        var g = goalAt[cell]; if (g) { var inward = (g.dir + 2) % 4, fc = c + (dir === inward ? 0 : BEND) + g.away; if (fc < best) { best = fc; bestSt = st; bestGoal = g; } }
        for (var nd = 0; nd < 4; nd++) {
          if (nd === (dir + 2) % 4) continue;
          var ni = i + DX[nd], nj = j + DY[nd]; if (ni < 0 || nj < 0 || ni >= X || nj >= G.Y) continue;
          var ok = nd === 0 ? G.right[j * X + i] : nd === 2 ? G.right[j * X + ni] : nd === 1 ? G.down[j * X + i] : G.down[nj * X + i];
          if (!ok) continue;
          var seg = (nd === 0 ? j * X + i : nd === 2 ? j * X + ni : nd === 1 ? j * X + i : nj * X + i) * 2 + (nd % 2);
          var len = Math.abs(G.xs[ni] - G.xs[i]) + Math.abs(G.ys[nj] - G.ys[j]), ns = (nj * X + ni) * 4 + nd, ncost = c + len * (1 + 0.6 * G.used[seg]) + 14 * G.used[seg] + (nd === dir ? 0 : BEND);
          if (ncost < dist[ns]) { dist[ns] = ncost; prev[ns] = st; push(ncost, ns); }
        }
      }
      if (bestSt < 0) return null;
      var cells = [], s2 = bestSt; while (s2 >= 0) { var ce = s2 >> 2, ii = ce % X, jj = (ce - ii) / X, pv = prev[s2]; cells.unshift([G.xs[ii], G.ys[jj]]);
        if (pv >= 0) { var pc = pv >> 2, pi = pc % X, pj = (pc - pi) / X, sg = (pj === jj ? jj * X + Math.min(pi, ii) : Math.min(pj, jj) * X + ii) * 2 + (pj === jj ? 0 : 1); if (G.used[sg] < 6) G.used[sg]++; }
        s2 = pv; }
      var first = starts.filter(function (o) { return o.s[0] === cells[0][0] && o.s[1] === cells[0][1]; })[0] || starts[0];
      var pts = [first.p].concat(cells, [bestGoal.p]);
      var simp = [pts[0]]; for (var k = 1; k < pts.length - 1; k++) { var P = simp[simp.length - 1], Q = pts[k], R = pts[k + 1]; if ((P[0] === Q[0] && Q[0] === R[0]) || (P[1] === Q[1] && Q[1] === R[1])) continue; simp.push(Q); } simp.push(pts[pts.length - 1]);
      var rp = rpath(simp), bs = null;
      for (k = 1; k < rp.pts.length; k++) { var U = rp.pts[k - 1], V = rp.pts[k], L = Math.abs(V[0] - U[0]) + Math.abs(V[1] - U[1]); if (!bs || L > bs.L) bs = { L: L, x: (U[0] + V[0]) / 2, y: (U[1] + V[1]) / 2 }; }
      return { d: rp.d, mx: bs.x, my: bs.y, pts: rp.pts };
    }
    // A label goes on its own link where it covers no card, no system title and no other label.
    function pickLabel(pts, w, h) {
      var segs = []; for (var i = 1; i < pts.length; i++) segs.push([pts[i - 1], pts[i], Math.abs(pts[i][0] - pts[i - 1][0]) + Math.abs(pts[i][1] - pts[i - 1][1])]);
      segs.sort(function (a, b) { return b[2] - a[2]; });
      var heads = sysEls.map(function (id) { var b = boxes[id]; return { x: b.x, y: b.y, w: b.w, h: HDR - 6 }; });
      var blocks = nodes.map(function (id) { return boxes[id]; }).concat(heads);
      function clear(x, y) {
        var L = x - w / 2 - 3, R = x + w / 2 + 3, T = y - h / 2 - 2, B = y + h / 2 + 2;
        return !blocks.some(function (b) { return R > b.x && L < b.x + b.w && B > b.y && T < b.y + b.h; }) &&
          !labels.some(function (l) { return Math.abs(l.x - x) < (l.w + w) / 2 + 2 && Math.abs(l.y - y) < (l.h + h) / 2 + 1; });
      }
      for (var k = 0; k < segs.length; k++) {
        var a = segs[k][0], b = segs[k][1], horiz = a[1] === b[1];
        if (segs[k][2] < (horiz ? w + 12 : h + 12)) continue;
        for (var t = 0; t < 5; t++) { var f = [0.5, 0.35, 0.65, 0.2, 0.8][t], x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f; if (clear(x, y)) return [x, y]; }
      }
      var s0 = segs[0]; return [(s0[0][0] + s0[1][0]) / 2, (s0[0][1] + s0[1][1]) / 2];
    }
    rels.forEach(function (r) {
      var a = vis(r.src), b = vis(r.dst); if (!a || !b) return;
      var ha = boxes[a].pill ? boxes[a].host : a, sa = E[ha], sysA = up(a), sysB = up(b);
      if (sysA && sysB && sysA !== sysB) { var key = sysA + '>' + sysB; var g = agg[key] = agg[key] || { a: sysA, b: sysB, n: 0, xorg: false, viol: false, async: true }; g.n++; g.xorg = g.xorg || r.xorg; g.viol = g.viol || !!r.violation; g.async = g.async && r.async; }
      if (ha === b || a === b) return;
      var A = boxes[ha], B = boxes[b], ac = [A.x + A.w / 2, A.y + A.h / 2], bc = [B.x + B.w / 2, B.y + B.h / 2], p1, p2, c1, c2;
      var hsep = A.x > B.x + B.w || B.x > A.x + A.w;
      if (hsep) { var right = bc[0] > ac[0]; p1 = anchor(A, right ? 'r' : 'l'); p2 = anchor(B, right ? 'l' : 'r', B.pill ? B.y + B.h / 2 : null); var dx = Math.max(40, Math.abs(p2[0] - p1[0]) * 0.45) * (right ? 1 : -1); c1 = [p1[0] + dx, p1[1]]; c2 = [p2[0] - dx, p2[1]]; }
      else if (B.pill && B.host && boxes[B.host] && (boxes[B.host].x === A.x)) { p1 = anchor(A, 'r'); p2 = [B.x + B.w + 10, B.y + B.h / 2]; c1 = [p1[0] + 50, p1[1]]; c2 = [p2[0] + 50, p2[1]]; }
      else { var down = bc[1] > ac[1]; p1 = anchor(A, down ? 'b' : 't'); p2 = B.pill ? [B.x + B.w, B.y + B.h / 2] : anchor(B, down ? 't' : 'b'); var dy = Math.max(30, Math.abs(p2[1] - p1[1]) * 0.4) * (down ? 1 : -1); c1 = [p1[0], p1[1] + dy]; c2 = B.pill ? [p2[0] + 50, p2[1]] : [p2[0], p2[1] - dy]; }
      var d = 'M' + p1.join(',') + ' C' + c1.join(',') + ' ' + c2.join(',') + ' ' + p2.join(',');
      var mx = 0.125 * p1[0] + 0.375 * c1[0] + 0.375 * c2[0] + 0.125 * p2[0], my = 0.125 * p1[1] + 0.375 * c1[1] + 0.375 * c2[1] + 0.125 * p2[1];
      var rt = orthoRoute(ha, b); if (rt) { d = rt.d; mx = rt.mx; my = rt.my; }
      var lab = o.edgeLabel ? o.edgeLabel(r) : r.label, lw = textW(lab, 11.5) + 8, ly;
      if (rt) { var lp = pickLabel(rt.pts, lw, 17); mx = lp[0]; ly = lp[1]; labels.push({ x: mx, y: ly, w: lw, h: 17 }); } else ly = placeLabel(mx, my, lw, 17);
      var cls = 'te' + (r.async ? ' async' : '') + (r.xorg ? ' xorg' : '') + (r.violation ? ' viol' : '') + (o.added && o.added.has(r.id) ? ' added' : '') + (o.dimRel && o.dimRel(r) ? ' dim' : '');
      var mkid = r.violation ? 'v' : r.async ? 'a' : r.xorg ? 'x' : 'n';
      edgeSvg.push('<g class="' + cls + '" data-rel="' + r.id + '" data-from="' + esc(r.src) + '" data-to="' + esc(r.dst) + '"><path class="hit" d="' + d + '"/><path class="ln" d="' + d + '" marker-end="url(#' + mk + '-' + mkid + ')"/>' +
        (lab ? '<g class="el"><rect x="' + (mx - lw / 2) + '" y="' + (ly - 9) + '" width="' + lw + '" height="17"/><text x="' + mx + '" y="' + (ly + 4) + '" text-anchor="middle">' + esc(lab) + '</text></g>' : '') +
        (r.violation ? '<g class="vmark"><rect x="' + (mx - lw / 2 - 22) + '" y="' + (ly - 9) + '" width="18" height="17"/><text x="' + (mx - lw / 2 - 13) + '" y="' + (ly + 4) + '" text-anchor="middle">!</text></g>' : '') + '</g>');
    });
    function up(id) { var e = E[id]; while (e && e.kind !== 'system' && !(e.kind === 'person' || e.kind === 'external')) e = E[e.parent]; return e && boxes[e.id] ? e.id : null; }
    /* Enterprise-level (far zoom) links between systems, routed orthogonally so they never cross a box:
       through the corridors between org columns, straight across when a clear row exists, otherwise
       along a lane under the columns. Each corridor and lane gives every link its own track, and links
       sharing a box side get their own port. */
    var aggSvg = [], routes = [], corr = {}, laneN = 0;
    function corrX(k) { return k === 0 ? cols[0].x - 15 : cols[k - 1].x + cols[k - 1].w + 15; }
    function rowFree(y, c0, c1) { // no top-level box in columns strictly between c0 and c1 covers y
      return !Object.keys(colOf).some(function (id) { var c = colOf[id], b = boxes[id]; return c > c0 && c < c1 && y > b.y - 10 && y < b.y + b.h + 10; });
    }
    function useCorr(k, r) { (corr[k] = corr[k] || []).push(r); }
    Object.keys(agg).forEach(function (k) {
      var g = agg[k], A = boxes[g.a], B = boxes[g.b]; if (!A || !B || g.a === g.b) return;
      var ca = colOf[g.a], cb = colOf[g.b], r = { g: g, A: A, B: B, ca: ca, cb: cb };
      if (ca === cb) { r.type = 'same'; r.sa = 'r'; r.sb = 'r'; r.k1 = ca + 1; useCorr(r.k1, r); }
      else {
        var fwd = cb > ca; r.sa = fwd ? 'r' : 'l'; r.sb = fwd ? 'l' : 'r';
        r.k1 = fwd ? ca + 1 : ca; r.k2 = fwd ? cb : cb + 1;
        var lo = Math.max(A.y, B.y) + 14, hi = Math.min(A.y + A.h, B.y + B.h) - 14, c0 = Math.min(ca, cb), c1 = Math.max(ca, cb);
        if (Math.abs(cb - ca) === 1) { r.type = 'adj'; useCorr(r.k1, r); }
        else {
          var y = null;
          if (hi >= lo) for (var t = 0; t <= 8 && y == null; t++) { var yy = lo + (hi - lo) * (t % 2 ? 0.5 - t / 18 : 0.5 + t / 18); if (rowFree(yy, c0, c1)) y = yy; }
          if (y != null) { r.type = 'straight'; r.y = y; }
          else { r.type = 'lane'; r.lane = laneN++; useCorr(r.k1, r); useCorr(r.k2, r); }
        }
      }
      routes.push(r);
    });
    // ports: spread the links that share a box side along that side, ordered by where they go
    var ports = {};
    routes.forEach(function (r) { if (r.type === 'straight') return; [['a', r.A, r.sa, r.g.a], ['b', r.B, r.sb, r.g.b]].forEach(function (e) { var key = e[3] + ':' + e[2]; (ports[key] = ports[key] || []).push({ r: r, end: e[0], box: e[1] }); }); });
    Object.keys(ports).forEach(function (key) {
      var list = ports[key], b = list[0].box;
      list.sort(function (p, q) { var o1 = p.end === 'a' ? p.r.B : p.r.A, o2 = q.end === 'a' ? q.r.B : q.r.A; return (o1.y + (p.r.type === 'lane' ? 1e5 : 0)) - (o2.y + (q.r.type === 'lane' ? 1e5 : 0)); });
      var top = b.y + Math.min(26, b.h / 3), bot = b.y + b.h - Math.min(18, b.h / 4);
      list.forEach(function (p, i) { p.r[p.end === 'a' ? 'ya' : 'yb'] = list.length === 1 ? b.y + b.h / 2 : top + (bot - top) * i / (list.length - 1); });
    });
    // corridor tracks: links sharing a corridor get separate x positions, spaced 9px around its centre
    var track = {};
    Object.keys(corr).forEach(function (k) { var l = corr[k]; l.forEach(function (r, i) { track[k + ':' + routes.indexOf(r)] = corrX(+k) + (i - (l.length - 1) / 2) * Math.min(18, 62 / Math.max(1, l.length - 1 || 1)); }); });
    function tx(k, r) { return track[k + ':' + routes.indexOf(r)]; }
    function side(b, s) { return s === 'r' ? b.x + b.w : b.x; }
    function rpath(pts) {
      pts = pts.filter(function (p, i) { return !i || Math.abs(p[0] - pts[i - 1][0]) > .5 || Math.abs(p[1] - pts[i - 1][1]) > .5; });
      var d = 'M' + pts[0][0] + ',' + pts[0][1];
      for (var i = 1; i < pts.length - 1; i++) {
        var P = pts[i - 1], C = pts[i], N = pts[i + 1], l1 = Math.hypot(C[0] - P[0], C[1] - P[1]), l2 = Math.hypot(N[0] - C[0], N[1] - C[1]), rr = Math.min(10, l1 / 2, l2 / 2);
        var a = [C[0] - (C[0] - P[0]) / l1 * rr, C[1] - (C[1] - P[1]) / l1 * rr], b = [C[0] + (N[0] - C[0]) / l2 * rr, C[1] + (N[1] - C[1]) / l2 * rr];
        d += ' L' + a[0] + ',' + a[1] + ' Q' + C[0] + ',' + C[1] + ' ' + b[0] + ',' + b[1];
      }
      var L = pts[pts.length - 1]; return { d: d + ' L' + L[0] + ',' + L[1], pts: pts };
    }
    var laneY0 = maxH + 30;
    routes.forEach(function (r) {
      var A = r.A, B = r.B, p;
      if (r.type === 'straight') p = [[side(A, r.sa), r.y], [side(B, r.sb), r.y]];
      else if (r.type === 'same' || r.type === 'adj') { var x1 = tx(r.k1, r); p = [[side(A, r.sa), r.ya], [x1, r.ya], [x1, r.yb], [side(B, r.sb), r.yb]]; }
      else { var xa = tx(r.k1, r), xb = tx(r.k2, r), ly = laneY0 + r.lane * 18; p = [[side(A, r.sa), r.ya], [xa, r.ya], [xa, ly], [xb, ly], [xb, r.yb], [side(B, r.sb), r.yb]]; }
      var rp = rpath(p), g = r.g, lab = '';
      if (g.n > 1) { // count on the longest horizontal segment, with a paper halo so it never sits on a line
        var best = null; for (var i = 1; i < rp.pts.length; i++) { var P = rp.pts[i - 1], Q = rp.pts[i]; if (Math.abs(P[1] - Q[1]) < .5 && (!best || Math.abs(Q[0] - P[0]) > best.len)) best = { len: Math.abs(Q[0] - P[0]), x: (P[0] + Q[0]) / 2, y: P[1] }; }
        if (best && best.len > 30) lab = '<text x="' + best.x + '" y="' + (best.y - 6) + '" text-anchor="middle">×' + g.n + '</text>';
      }
      aggSvg.push('<g class="ta-agg' + (g.xorg ? ' xorg' : '') + (g.viol ? ' viol' : '') + '"><title>' + esc(E[g.a].name + ' → ' + E[g.b].name + ': ' + g.n + ' link' + (g.n > 1 ? 's' : '') + (g.viol ? ', includes a visibility violation' : '')) + '</title><path d="' + rp.d + '" marker-end="url(#' + mk + '-' + (g.viol ? 'v' : g.xorg ? 'x' : 'n') + ')"/>' + lab + '</g>');
    });
    if (laneN) maxH = Math.max(maxH, laneY0 + laneN * 18 - 10);
    // nodes
    var nodeSvg = [];
    nodes.forEach(function (id) {
      var e = E[id], b = boxes[id], pod = e.pod && E[e.pod], parentSys = E[e.parent], diffOwner = pod && parentSys && parentSys.pod !== e.pod;
      var cls = 'n k-' + e.kind + (o.sel === id ? ' sel' : '') + (o.hl && o.hl.has(id) ? ' hl' : '') + (o.dim && o.dim(e) ? ' dim' : '') + (o.added && o.added.has(id) ? ' added' : '');
      var aria = kindName(e.kind) + ' ' + e.name + (pod ? ', owned by ' + pod.name : (T.SOFT[e.kind] ? ', no owner' : '')) + (e.props.technology ? ', ' + e.props.technology : '');
      var h = '<g class="' + cls + '" data-id="' + esc(id) + '" tabindex="0" role="button" aria-label="' + esc(aria) + '">';
      h += '<rect class="card" x="' + b.x + '" y="' + b.y + '" width="' + b.w + '" height="' + b.h + '"/>';
      if (e.kind === 'person' || e.kind === 'external') { var al = wrap2(e.name, 14); h += '<text class="ta-far" aria-hidden="true" x="' + (b.x + b.w / 2) + '" y="' + (b.y + b.h / 2) + '" text-anchor="middle">' + al.map(function (l, i) { return '<tspan x="' + (b.x + b.w / 2) + '" dy="' + (i ? '1.1em' : (al.length > 1 ? '-0.2em' : '0.35em')) + '">' + esc(l) + (i < al.length - 1 ? ' ' : '') + '</tspan>'; }).join('') + '</text>'; }
      if (o.colorBy === 'pod' && T.SOFT[e.kind]) h += '<rect class="podbar" x="' + b.x + '" y="' + b.y + '" width="5" height="' + b.h + '" fill="' + podColor(M, e.pod, pidx) + '"/>';
      var gx = b.x + 12, gy = b.y + 11, shp = e.props.shape || T.DEFAULT_SHAPE[e.kind] || 'service';
      h += glyph(shp, gx, gy, e.kind === 'person');
      var nm = e.name.length > 21 ? e.name.slice(0, 20) + '…' : e.name, subMax = e.props.icon || diffOwner ? 14 : 26;
      h += '<text class="c-name" x="' + (b.x + 30) + '" y="' + (b.y + 22) + '">' + esc(nm) + '</text>';
      var sub = e.kind === 'person' || e.kind === 'external' ? (e.desc || kindName(e.kind)) : (e.props.technology || (e.kind === 'container' ? 'No technology' : kindName(e.kind)));
      if (sub.length > subMax) sub = sub.slice(0, subMax - 1) + '…';
      h += '<text class="c-tech" x="' + (b.x + 30) + '" y="' + (b.y + 38) + '">' + esc(sub) + '</text>';
      var tw = diffOwner ? textW(pod.name, 11) + 10 : 0;
      if (e.props.icon) { var ic = String(e.props.icon), pk = ic.split(':')[0], inm = ic.split(':')[1] || '', ix = b.x + b.w - 6 - (tw ? tw + 4 : 0) - 34;
        h += '<g class="ico' + (e.iconOk ? '' : ' bad') + '"><title>' + esc(e.iconOk ? 'Icon ' + ic : 'Unknown icon ' + ic) + '</title><rect x="' + ix + '" y="' + (b.y + 29) + '" width="34" height="16" fill="' + (PACK_COLOR[pk] || 'var(--vd-ink)') + '"/><text x="' + (ix + 17) + '" y="' + (b.y + 41) + '" text-anchor="middle">' + esc(e.iconOk ? mono(inm) : '?') + '</text></g>'; }
      if (diffOwner) { h += '<g class="pod-chip"><rect x="' + (b.x + b.w - tw - 6) + '" y="' + (b.y + 30) + '" width="' + tw + '" height="15" fill="' + podColor(M, e.pod, pidx) + '"/><text x="' + (b.x + b.w - tw / 2 - 6) + '" y="' + (b.y + 41) + '" text-anchor="middle" fill="var(--surface)">' + esc(pod.name) + '</text></g>'; }
      contractsOf(id).forEach(function (c) {
        var cb = boxes[c], ce = E[c], ttl = ce.short.length > 18 ? ce.short.slice(0, 17) + '…' : ce.short;
        h += '<g class="pill ' + ce.kind + '" data-contract="' + esc(c) + '"><rect x="' + cb.x + '" y="' + cb.y + '" width="' + cb.w + '" height="' + cb.h + '"/><text x="' + (cb.x + 6) + '" y="' + (cb.y + 13) + '">' + (ce.kind === 'events' ? '≋ ' : '◇ ') + esc(ttl) + '</text><text class="vis" x="' + (cb.x + cb.w - 6) + '" y="' + (cb.y + 13) + '" text-anchor="end">' + esc(ce.vis) + '</text></g>';
      });
      var bd = o.badge && o.badge(e);
      if (bd) h += '<g class="badge ' + (bd.tone || '') + '"><title>' + esc(bd.title || '') + '</title><rect x="' + (b.x + b.w - 26) + '" y="' + (b.y + 6) + '" width="20" height="17"/><text x="' + (b.x + b.w - 16) + '" y="' + (b.y + 19) + '" text-anchor="middle">' + esc(bd.text) + '</text></g>';
      if (o.handles && T.SOFT[e.kind]) h += '<g class="hnd" data-hnd="' + esc(id) + '"><circle cx="' + (b.x + b.w) + '" cy="' + (b.y + 16) + '" r="7"/></g>';
      nodeSvg.push(h + '</g>');
    });
    var W = x - 30, H = maxH + 10;
    var defs = ['n', 'x', 'v', 'a'].map(function (k) { return '<marker id="' + mk + '-' + k + '" viewBox="0 -5 10 10" refX="9" refY="0" markerWidth="9" markerHeight="9" markerUnits="userSpaceOnUse" orient="auto"><path class="ta-mk ' + k + '" d="' + (k === 'a' ? 'M1,-4 L9,0 L1,4' : 'M0,-4.5 L10,0 L0,4.5 Z') + '"/></marker>'; }).join('');
    return { svg: svg.join('') + '<g class="ta-aggs">' + aggSvg.join('') + '</g><g class="ta-edges">' + edgeSvg.join('') + '</g><g class="ta-nodes">' + nodeSvg.join('') + '</g>', defs: defs, bounds: { x: -10, y: -10, w: W + 44, h: H + 20 }, boxes: boxes, nodes: nodes, systems: sysEls };
  }
  var PACK_COLOR = { aws: '#7a3e00', azure: '#0b5394', gcp: '#1e6b35', k8s: '#2f4a8a', tech: '#18313f', acme: '#6b4f0d' };
  function mono(n) { var p = n.split('-'); return (p.length > 1 ? p.map(function (x) { return x[0]; }).join('') : n.slice(0, 3)).toUpperCase().slice(0, 3); }
  // built-in shape glyphs (12x12 at gx,gy); the card's text always names the element too
  function glyph(shape, gx, gy, onInk) {
    var c = onInk ? ' style="stroke:var(--vd-on-ink)"' : '', P = function (d) { return '<path class="glyph"' + c + ' d="' + d + '"/>'; }, x = gx, y = gy;
    switch (shape) {
      case 'person': return '<circle class="glyph"' + c + ' cx="' + (x + 6) + '" cy="' + (y + 4) + '" r="3.5"/>' + P('M' + x + ',' + (y + 14) + ' a6,5 0 0,1 12,0');
      case 'database': case 'data-warehouse': case 'vector-store': return P('M' + x + ',' + (y + 3) + ' a6,2.5 0 1,0 12,0 a6,2.5 0 1,0 -12,0 v9 a6,2.5 0 0,0 12,0 v-9');
      case 'cache': return P('M' + x + ',' + (y + 3) + ' a6,2.5 0 1,0 12,0 a6,2.5 0 1,0 -12,0 v9 a6,2.5 0 0,0 12,0 v-9 M' + (x + 7) + ',' + (y + 5) + ' l-3,4 h4 l-3,4');
      case 'queue': return P('M' + x + ',' + (y + 2) + ' h12 v10 h-12 z M' + (x + 4) + ',' + (y + 2) + ' v10 M' + (x + 8) + ',' + (y + 2) + ' v10');
      case 'topic': case 'event-bus': return P('M' + x + ',' + (y + 4) + ' h12 M' + x + ',' + (y + 8) + ' h12 M' + x + ',' + (y + 12) + ' h12 M' + (x + 9) + ',' + (y + 1) + ' l3,3 -3,3');
      case 'function': return P('M' + (x + 2) + ',' + (y + 1) + ' q3,0 4,3 l4,10 M' + (x + 6) + ',' + (y + 6) + ' l-4,8');
      case 'browser': return P('M' + x + ',' + (y + 1) + ' h12 v12 h-12 z M' + x + ',' + (y + 4) + ' h12') + '<circle class="glyph"' + c + ' cx="' + (x + 2) + '" cy="' + (y + 2.5) + '" r=".4"/>';
      case 'mobile': return P('M' + (x + 2) + ',' + y + ' h8 v14 h-8 z M' + (x + 5) + ',' + (y + 12) + ' h2');
      case 'bucket': return P('M' + x + ',' + (y + 2) + ' h12 l-2,11 h-8 z');
      case 'load-balancer': return P('M' + x + ',' + (y + 7) + ' h4 M' + (x + 4) + ',' + (y + 7) + ' l8,-5 M' + (x + 4) + ',' + (y + 7) + ' h8 M' + (x + 4) + ',' + (y + 7) + ' l8,5');
      case 'api-gateway': return P('M' + x + ',' + (y + 1) + ' h12 v12 h-12 z M' + (x + 3) + ',' + (y + 7) + ' h6 M' + (x + 6) + ',' + (y + 4) + ' l3,3 -3,3');
      case 'firewall': return P('M' + x + ',' + (y + 1) + ' h12 v12 h-12 z M' + x + ',' + (y + 5) + ' h12 M' + x + ',' + (y + 9) + ' h12 M' + (x + 6) + ',' + (y + 1) + ' v4 M' + (x + 3) + ',' + (y + 5) + ' v4 M' + (x + 9) + ',' + (y + 5) + ' v4');
      case 'identity': case 'vault': case 'key-management': return P('M' + (x + 2) + ',' + (y + 6) + ' h8 v7 h-8 z M' + (x + 4) + ',' + (y + 6) + ' v-2 a2,2 0 0,1 4,0 v2');
      case 'ml-model': case 'ai-agent': return '<circle class="glyph"' + c + ' cx="' + (x + 6) + '" cy="' + (y + 7) + '" r="5.5"/>' + P('M' + (x + 3) + ',' + (y + 7) + ' h6 M' + (x + 6) + ',' + (y + 4) + ' v6');
      default: return '<rect class="glyph"' + c + ' x="' + x + '" y="' + (y + 1) + '" width="12" height="11"/>' + P('M' + x + ',' + (y + 4) + ' h12');
    }
  }
  function archLevel(k) { return k < 0.42 ? 'far' : k < 0.75 ? 'overview' : k < 1.35 ? 'working' : 'close'; }
  var ARCH_LEVELS = { far: 'Enterprise: orgs and systems', overview: 'Containers', working: 'Contracts and technology', close: 'Every label and visibility' };
  // mount an architecture surface with selection + hot edges. Returns { s, render(model, opts), select(id) }
  function archView(el, o) {
    var cur = null, sel = null;
    var s = VDG.surface(el, { label: o.label || 'Architecture diagram', minimap: o.minimap !== false, levelOf: o.levelOf || archLevel, minKFit: true, levelNames: { far: 'Enterprise', overview: 'Containers', working: 'Contracts', close: 'Detail' }, levelText: ARCH_LEVELS, noPanOn: '.n', defs: '', onZoomSel: function () { if (sel && cur && cur.boxes[sel]) { var b = cur.boxes[sel]; s.zoomToBox({ x: b.x - 60, y: b.y - 60, w: b.w + 120, h: b.h + 120 }, 1.6); } }, miniContent: function () { return cur ? cur.nodes.concat(cur.systems).map(function (id) { var b = cur.boxes[id]; return '<rect class="mm-node" x="' + b.x + '" y="' + b.y + '" width="' + b.w + '" height="' + b.h + '"/>'; }).join('') : ''; } });
    var defsEl = s.svg.querySelector('defs');
    function hot(id) {
      s.viewport.querySelectorAll('.te.hot, .n.hot').forEach(function (x) { x.classList.remove('hot'); });
      if (!id) return;
      s.viewport.querySelectorAll('.te').forEach(function (g) { var f = g.getAttribute('data-from'), t = g.getAttribute('data-to'); if (f === id || t === id || (t && t.indexOf(id + '.') === 0) || (f && f.indexOf(id + '.') === 0)) g.classList.add('hot'); });
    }
    function render(M, ro, keepView) {
      cur = arch(M, Object.assign({ mk: s.uid + 'a' }, ro || {})); defsEl.innerHTML = VDG.markerDefs(s.uid) + cur.defs;
      s.set(cur.svg, cur.bounds); if (!keepView) s.fit(false); if (sel) hot(sel);
      return cur;
    }
    el.addEventListener('mouseover', function (ev) { var n = ev.target.closest('.n'); if (n) hot(n.getAttribute('data-id')); });
    el.addEventListener('mouseout', function (ev) { var n = ev.target.closest('.n'); if (n && !n.contains(ev.relatedTarget)) hot(sel); });
    el.addEventListener('focusin', function (ev) { var n = ev.target.closest && ev.target.closest('.n'); if (n) hot(n.getAttribute('data-id')); });
    el.addEventListener('click', function (ev) { var n = ev.target.closest('.n'); if (n && !ev.target.closest('.hnd') && o.onSelect) o.onSelect(n.getAttribute('data-id'), ev); });
    el.addEventListener('keydown', function (ev) { var n = ev.target.closest && ev.target.closest('.n'); if (n && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); if (o.onSelect) o.onSelect(n.getAttribute('data-id'), ev); } });
    return {
      s: s, render: render, cur: function () { return cur; },
      select: function (id, center) {
        sel = id; s.viewport.querySelectorAll('.n.sel').forEach(function (x) { x.classList.remove('sel'); });
        var n = id && s.viewport.querySelector('.n[data-id="' + CSS.escape(id) + '"]'); if (n) n.classList.add('sel'); hot(id);
        if (center && cur && cur.boxes[id]) { var v = s.view(), b = cur.boxes[id], k = Math.max(v.k, 0.8); s.zoomToBox({ x: b.x + b.w / 2 - 300 / k, y: b.y + b.h / 2 - 200 / k, w: 600 / k, h: 400 / k }, k); }
      },
      toGraph: function (cx, cy) { var r = s.svg.getBoundingClientRect(), v = s.view(); return { x: (cx - r.left - v.x) / v.k, y: (cy - r.top - v.y) / v.k }; }
    };
  }
  // list equivalent of the architecture diagram
  function archList(M, o) {
    o = o || {}; var E = M.E, show = o.show || function () { return true; };
    var rows = M.order.filter(function (id) { var e = E[id]; return (T.SOFT[e.kind] || e.kind === 'person' || e.kind === 'external') && show(e); });
    var h = '<div class="tl"><h3>Elements <span class="muted">(' + rows.length + ')</span></h3><table><thead><tr><th scope="col">Element</th><th scope="col">Kind</th><th scope="col">Owner: pod → domain → org</th><th scope="col">Contracts</th></tr></thead><tbody>';
    rows.forEach(function (id) { var e = E[id]; h += '<tr><td><button type="button" class="lnk" data-goto="' + esc(id) + '">' + esc(e.name) + '</button><br><code>' + esc(id) + '</code></td><td>' + kindName(e.kind) + '</td><td>' + esc(orgChain(M, id)) + '</td><td>' + E[id].children.filter(function (c) { return T.CONTRACT[E[c].kind]; }).map(function (c) { return '<code>' + esc(E[c].short) + '</code> (' + E[c].vis + ')'; }).join(', ') + '</td></tr>'; });
    h += '</tbody></table>';
    var rels = M.rels.filter(function (r) { return r.src && r.dst && (o.rels ? o.rels(r) : true); });
    h += '<h3>Relationships <span class="muted">(' + rels.length + ')</span></h3><table><thead><tr><th scope="col">From</th><th scope="col">To</th><th scope="col">Description</th><th scope="col">Notes</th></tr></thead><tbody>';
    rels.forEach(function (r) { h += '<tr><td><code>' + esc(r.src) + '</code></td><td><code>' + esc(r.dst) + '</code></td><td>' + (r.async ? 'Async: ' : '') + esc(r.label) + '</td><td>' + [r.xorg ? 'Cross-org' : '', r.props.agreement ? 'Agreement ' + esc(r.props.agreement) : '', r.violation ? '<strong class="bad-t">Visibility violation</strong>' : ''].filter(Boolean).join('; ') + '</td></tr>'; });
    return h + '</tbody></table></div>';
  }

  /* ------------------------------------------------------------- code editor */
  var UID = 0;
  function editor(host, o) {
    o = o || {}; var id = 'ce' + (++UID);
    host.classList.add('ce');
    host.innerHTML = '<div class="ce-gut" aria-hidden="true"></div><div class="ce-main"><pre class="ce-hl" aria-hidden="true"></pre><pre class="ce-sq" aria-hidden="true"></pre>' +
      '<textarea spellcheck="false" autocapitalize="off" autocomplete="off" wrap="off" aria-label="' + esc(o.label || 'Topo source') + '" aria-autocomplete="list" aria-controls="' + id + '-ac" aria-describedby="' + id + '-help"></textarea></div>' +
      '<ul class="ce-ac" id="' + id + '-ac" role="listbox" aria-label="Suggestions" hidden></ul><div class="ce-tip" role="tooltip" id="' + id + '-tip" hidden></div>' +
      '<span class="sr-only" id="' + id + '-help">Topo editor. Control+Space suggests, F12 goes to the definition, Control+I shows details of the reference at the caret. Press Escape, then Tab, to leave the editor.</span>' +
      '<span class="ce-hint" aria-hidden="true">Esc, then Tab to leave · Ctrl+Space suggest · F12 definition</span><div class="sr-only" aria-live="polite"></div>';
    var gut = host.querySelector('.ce-gut'), hl = host.querySelector('.ce-hl'), sq = host.querySelector('.ce-sq'), ta = host.querySelector('textarea'), ac = host.querySelector('.ce-ac'), tip = host.querySelector('.ce-tip'), live = host.querySelector('[aria-live]'), main = host.querySelector('.ce-main');
    var st = { diags: [], flash: null, cur: null, escaped: false, ac: null, acSel: 0, cw: 7.8, lh: 20 };
    function measure() { var s = document.createElement('span'); s.style.cssText = 'position:absolute;visibility:hidden;white-space:pre;font:13px/20px ' + getComputedStyle(ta).fontFamily; s.textContent = 'MMMMMMMMMMMMMMMMMMMM'; host.appendChild(s); st.cw = s.getBoundingClientRect().width / 20 || 7.8; s.remove(); }
    function say(t) { live.textContent = ''; setTimeout(function () { live.textContent = t; }, 20); if (window.VDA) VDA.push(t); }
    function paint() {
      var text = ta.value;
      hl.innerHTML = T.highlight(text) + '\n';
      // squiggles, flashed lines, current-ref highlight
      var marks = [];
      st.diags.forEach(function (d) { if (d.s != null) marks.push({ s: d.s, e: Math.max(d.e, d.s + 1), c: 'sq-' + (d.sev === 'error' ? 'error' : 'warning'), t: d.msg }); });
      if (st.flash) marks.push({ s: st.flash.s, e: st.flash.e, c: 'fl' });
      if (st.cur) marks.push({ s: st.cur.s, e: st.cur.e, c: 'cur' });
      marks.sort(function (a, b) { return a.s - b.s; });
      var out = '', pos = 0;
      marks.forEach(function (m) { if (m.s < pos) m.s = pos; if (m.e <= m.s) return; out += esc(text.slice(pos, m.s)) + '<span class="' + m.c + '">' + esc(text.slice(m.s, Math.min(m.e, text.length))) + '</span>'; pos = Math.min(m.e, text.length); });
      sq.innerHTML = out + esc(text.slice(pos)) + '\n';
      var n = text.split('\n').length, lines = {}, g = '';
      st.diags.forEach(function (d) { var l = d.line || T.lineCol(text, d.s).line; lines[l] = lines[l] === 'g-err' || d.sev === 'error' ? 'g-err' : 'g-warn'; });
      for (var i = 1; i <= n; i++) g += '<div' + (lines[i] ? ' class="' + lines[i] + '"' : '') + '>' + (lines[i] ? (lines[i] === 'g-err' ? '✕ ' : '! ') : '') + i + '</div>';
      gut.innerHTML = g; sync();
    }
    function sync() { var x = -ta.scrollLeft, y = -ta.scrollTop; hl.style.transform = sq.style.transform = 'translate(' + x + 'px,' + y + 'px)'; gut.scrollTop = ta.scrollTop; gut.style.transform = ''; gut.firstChild && (gut.style.marginTop = ''); gut.scrollTop = ta.scrollTop; }
    function caretXY(off) { var lc = T.lineCol(ta.value, off); return { x: 12 + (lc.col - 1) * st.cw - ta.scrollLeft + gut.offsetWidth, y: 10 + (lc.line - 1) * st.lh - ta.scrollTop }; }
    function offAt(cx, cy) { var r = ta.getBoundingClientRect(), x = cx - r.left + ta.scrollLeft - 12, y = cy - r.top + ta.scrollTop - 10; var line = Math.floor(y / st.lh) + 1, col = Math.floor(x / st.cw) + 1; var ls = ta.value.split('\n'); if (line < 1 || line > ls.length || col < 1 || col > ls[line - 1].length + 1) return -1; return T.offsetOf(ta.value, line, col); }
    function showTip(html, off) { if (!html) { tip.hidden = true; return; } tip.innerHTML = html; tip.hidden = false; var p = caretXY(off), w = host.clientWidth; tip.style.left = Math.max(4, Math.min(p.x, w - 350)) + 'px'; tip.style.top = (p.y + st.lh + 4 > host.clientHeight - 120 ? p.y - tip.offsetHeight - 4 : p.y + st.lh + 2) + 'px'; }
    // autocomplete
    function openAC(force) {
      if (!o.complete || ta.readOnly) return closeAC();
      var r = o.complete(ta.value, ta.selectionStart); if (!r || !r.items.length || (!force && r.word === '' && !r.always)) return closeAC();
      st.ac = r; st.acSel = 0;
      ac.innerHTML = r.items.slice(0, 40).map(function (it, i) { return '<li role="option" id="' + id + '-o' + i + '" aria-selected="' + (i === 0) + '" data-i="' + i + '"><span>' + esc(it.label) + '</span><span class="d">' + esc(it.detail || '') + '</span></li>'; }).join('');
      ac.hidden = false; var p = caretXY(r.from); ac.style.left = Math.max(4, Math.min(p.x, host.clientWidth - 250)) + 'px'; ac.style.top = (p.y + st.lh + 2) + 'px';
      if (p.y + st.lh + 2 + ac.offsetHeight > host.clientHeight) ac.style.top = Math.max(0, p.y - ac.offsetHeight - 2) + 'px';
      ta.setAttribute('aria-activedescendant', id + '-o0'); say(r.items.length + ' suggestions. Up and down to choose, Enter to insert.');
    }
    function closeAC() { st.ac = null; ac.hidden = true; ta.removeAttribute('aria-activedescendant'); }
    function moveAC(d) { var n = Math.min(st.ac.items.length, 40); st.acSel = (st.acSel + d + n) % n; ac.querySelectorAll('li').forEach(function (li, i) { li.setAttribute('aria-selected', i === st.acSel); }); var li = ac.children[st.acSel]; li.scrollIntoView({ block: 'nearest' }); ta.setAttribute('aria-activedescendant', li.id); }
    function acceptAC(i) { var it = st.ac.items[i == null ? st.acSel : i], from = st.ac.from, to = ta.selectionStart, ins = it.insert || it.label; replace(from, to, ins, true); closeAC(); say('Inserted ' + it.label); }
    function replace(from, to, text, user) { ta.focus(); ta.setSelectionRange(from, to); var ok = false; try { ok = document.execCommand('insertText', false, text); } catch (e) { ok = false; } if (!ok) { ta.setRangeText(text, from, to, 'end'); } changed(user); }
    var timer = null;
    function changed() { paint(); clearTimeout(timer); timer = setTimeout(function () { if (o.onChange) o.onChange(ta.value); }, 140); }
    ta.addEventListener('input', function (ev) { changed(); if (ev.inputType === 'insertText' && /[A-Za-z.\- ]/.test(ev.data || '')) openAC(false); else if (st.ac) openAC(false); });
    ta.addEventListener('scroll', function () { sync(); tip.hidden = true; closeAC(); });
    ta.addEventListener('keydown', function (ev) {
      if (st.ac) {
        if (ev.key === 'ArrowDown') { ev.preventDefault(); moveAC(1); return; } if (ev.key === 'ArrowUp') { ev.preventDefault(); moveAC(-1); return; }
        if (ev.key === 'Enter' || ev.key === 'Tab') { ev.preventDefault(); acceptAC(); return; } if (ev.key === 'Escape') { ev.preventDefault(); closeAC(); return; }
      }
      if ((ev.ctrlKey || ev.metaKey) && ev.key === ' ' || (ev.ctrlKey && ev.code === 'Space')) { ev.preventDefault(); openAC(true); return; }
      if (ev.key === 'Escape') { if (!tip.hidden) { tip.hidden = true; return; } st.escaped = true; say('Press Tab to leave the editor.'); return; }
      if (ev.key === 'F12' || ((ev.ctrlKey || ev.metaKey) && ev.key === 'b')) { ev.preventDefault(); if (o.gotoAt && !o.gotoAt(ta.selectionStart)) say('No definition at the caret.'); return; }
      if ((ev.ctrlKey || ev.metaKey) && (ev.key === 'i' || ev.key === 'I')) { ev.preventDefault(); var hh = o.hover && o.hover(ta.selectionStart); showTip(hh, ta.selectionStart); if (hh) say(tip.textContent); else say('Nothing to describe at the caret.'); return; }
      if (ev.key === 'Tab' && !st.escaped && !ta.readOnly) {
        ev.preventDefault(); var s = ta.selectionStart, v = ta.value, ls = v.lastIndexOf('\n', s - 1) + 1;
        if (ev.shiftKey) { if (v.slice(ls, ls + 2) === '  ') { replace(ls, ls + 2, '', true); ta.setSelectionRange(s - 2, s - 2); } } else replace(s, ta.selectionEnd, '  ', true);
        return;
      }
      if (ev.key !== 'Tab' && ev.key !== 'Shift') st.escaped = false;
      if (ev.key === 'Enter' && !ta.readOnly && !ev.shiftKey) { // keep indentation
        ev.preventDefault(); var s2 = ta.selectionStart, v2 = ta.value, ls2 = v2.lastIndexOf('\n', s2 - 1) + 1, ind = v2.slice(ls2).match(/^ */)[0]; if (/\{\s*$/.test(v2.slice(ls2, s2))) ind += '  '; replace(s2, ta.selectionEnd, '\n' + ind, true);
      }
    });
    ta.addEventListener('blur', function () { st.escaped = false; setTimeout(function () { if (!host.contains(document.activeElement)) closeAC(); }, 150); });
    ac.addEventListener('mousedown', function (ev) { var li = ev.target.closest('li'); if (li) { ev.preventDefault(); acceptAC(+li.getAttribute('data-i')); } });
    var hoverT = null, lastOff = -1;
    ta.addEventListener('mousemove', function (ev) {
      clearTimeout(hoverT); var off = offAt(ev.clientX, ev.clientY);
      ta.style.cursor = (ev.metaKey || ev.ctrlKey) && o.isRef && off >= 0 && o.isRef(off) ? 'pointer' : '';
      if (off === lastOff) return; lastOff = off;
      hoverT = setTimeout(function () { if (off < 0 || !o.hover) { tip.hidden = true; return; } showTip(o.hover(off), off); }, 260);
    });
    ta.addEventListener('mouseleave', function () { clearTimeout(hoverT); tip.hidden = true; lastOff = -1; });
    ta.addEventListener('mousedown', function (ev) { if ((ev.metaKey || ev.ctrlKey) && o.gotoAt) { var off = offAt(ev.clientX, ev.clientY); if (off >= 0 && o.isRef && o.isRef(off)) { ev.preventDefault(); o.gotoAt(off); } } });
    ['keyup', 'click'].forEach(function (e) { ta.addEventListener(e, function () { if (o.onCaret) o.onCaret(ta.selectionStart); }); });
    tip.addEventListener('click', function (ev) { var b = ev.target.closest('[data-goto-off]'); if (b && o.gotoAt) o.gotoAt(+b.getAttribute('data-goto-off')); });
    if (window.ResizeObserver) new ResizeObserver(sync).observe(main);
    measure();
    var api = {
      ta: ta, host: host,
      set: function (text, ro) { ta.value = text; ta.readOnly = !!ro; host.classList.toggle('ro', !!ro); ta.setAttribute('aria-readonly', ro ? 'true' : 'false'); st.flash = null; st.cur = null; ta.scrollTop = 0; ta.scrollLeft = 0; closeAC(); tip.hidden = true; paint(); },
      get: function () { return ta.value; },
      diags: function (list) { st.diags = list || []; paint(); },
      flash: function (s, e) { st.flash = s == null ? null : { s: s, e: e }; paint(); },
      mark: function (s, e) { st.cur = s == null ? null : { s: s, e: e }; paint(); },
      reveal: function (s, e, focus) { var lc = T.lineCol(ta.value, s); var top = (lc.line - 1) * st.lh; if (top < ta.scrollTop + 20 || top > ta.scrollTop + ta.clientHeight - 60) ta.scrollTop = Math.max(0, top - ta.clientHeight / 3); if (focus) { ta.focus(); ta.setSelectionRange(s, e == null ? s : e); } sync(); },
      replace: replace, focus: function () { ta.focus(); }, say: say, repaint: paint
    };
    return api;
  }

  /* ------------------------------------------------------------- completion + hover for the model */
  function blockKindAt(text, off) {
    var L = T.lex(text.slice(0, off)), stack = [], first = null, second = null, rel = false;
    L.toks.forEach(function (t) {
      if (t.t === 'nl') { first = null; second = null; rel = false; return; }
      if (t.t === 'cmt' || t.t === 'eof') return;
      if (t.t === 'p' && t.v === '{') { stack.push(rel ? 'relationship' : first === 'provides' ? second : first); first = null; second = null; rel = false; return; }
      if (t.t === 'p' && t.v === '}') { stack.pop(); first = null; return; }
      if (t.t === 'arrow') rel = true;
      if (first == null) first = t.v; else if (second == null) second = t.v;
    });
    return stack.length ? stack[stack.length - 1] : '';
  }
  function complete(M, ws, text, caret) {
    var ls = text.lastIndexOf('\n', caret - 1) + 1, pre = text.slice(ls, caret), wm = pre.match(/[A-Za-z0-9_.@:-]*$/), word = wm ? wm[0] : '', before = pre.slice(0, pre.length - word.length);
    var parentKind = blockKindAt(text, caret), items = [], E = M.E;
    function refs(filter) {
      return M.order.filter(function (id) { var e = E[id]; if (!(T.SOFT[e.kind] || T.CONTRACT[e.kind] || e.kind === 'person' || e.kind === 'external')) return false; if (e.ws !== ws && !M.fedVisible(id)) return false; return !filter || filter(e); })
        .map(function (id) { var e = E[id]; return { label: T.refFrom(M, id, ws), detail: kindName(e.kind) + (e.ws !== ws ? ' · ' + (M.ws[e.ws] || {}).title : '') }; });
    }
    var firstWord = before.trim().split(/\s+/)[0] || '';
    if (/^\s*$/.test(before)) {
      (T.CHILD[parentKind] || []).forEach(function (k) { items.push({ label: k, detail: T.KINDS[k] ? 'element kind' : 'property', insert: k + ' ' }); });
      if (parentKind === '' || parentKind === 'flow') items = items.concat(refs());
    } else if (/(->|~>)\s*$/.test(before) || /(->|~>)\s*[A-Za-z0-9_.-]*\s*$/.test(before) && /(->|~>)/.test(before)) {
      items = /"/.test(before.split(/->|~>/).pop()) ? [] : refs();
    } else if (/^\s*[A-Za-z0-9_.-]+\s+$/.test(before) && !T.KINDS[firstWord] && !T.PROPS[firstWord] && firstWord !== 'provides') {
      items = [{ label: '->', detail: 'calls or uses (sync)', insert: '-> ' }, { label: '~>', detail: 'publishes or subscribes (async)', insert: '~> ' }];
    } else if (firstWord === 'icon' && /^\s*icon\s+$/.test(before)) {
      items = []; Object.keys(M.packs).forEach(function (pk) { M.packs[pk].names.forEach(function (nm) { items.push({ label: pk + ':' + nm, detail: M.packs[pk].title }); }); });
    } else if (firstWord === 'shape' && /^\s*shape\s+$/.test(before)) {
      items = T.SHAPES.map(function (x) { return { label: x, detail: 'built-in shape' }; });
    } else if (firstWord === 'owner') {
      items = M.order.filter(function (id) { return E[id].kind === 'pod' || E[id].kind === 'team'; }).map(function (id) { return { label: id, detail: E[id].name }; });
    } else if (firstWord === 'provides' && before.trim() === 'provides') {
      items = [{ label: 'api', detail: 'OpenAPI contract', insert: 'api ' }, { label: 'events', detail: 'AsyncAPI contract', insert: 'events ' }, { label: 'schema', detail: 'native schema', insert: 'schema ' }];
    } else if (T.ENUMS[firstWord] && before.trim() === firstWord) {
      items = T.ENUMS[firstWord].map(function (v) { return { label: v, detail: firstWord }; });
    } else if (firstWord === 'run' || firstWord === 'affects' || firstWord === 'scope') {
      items = refs(firstWord === 'run' ? function (e) { return T.SOFT[e.kind]; } : null);
    } else if (firstWord === 'deny' || firstWord === 'require') {
      items = ['source.kind', 'source.pod', 'source.domain', 'source.org', 'target.kind', 'target.pod', 'target.domain', 'target.org', 'target.visibility', 'agreement', 'protocol', 'criticality', 'async', 'kind', 'owner', 'lifecycle', 'technology', 'tags', 'and', 'or', 'not', 'exists', 'contains', 'in'].map(function (f) { return { label: f, detail: /\./.test(f) || T.FIELD_ROOTS[f] ? 'field' : 'operator' }; });
    } else if (/\{\s*$/.test(before) && /(->|~>)/.test(before)) {
      items = T.CHILD.relationship.map(function (k) { return { label: k, detail: 'relationship property', insert: k + ' ' }; });
    }
    var lw = word.toLowerCase();
    items = items.filter(function (it) { return !word || it.label.toLowerCase().indexOf(lw) === 0 || (lw.indexOf('.') < 0 && it.label.toLowerCase().indexOf('.' + lw) >= 0); });
    items.sort(function (a, b) { var ap = a.label.toLowerCase().indexOf(lw) === 0 ? 0 : 1, bp = b.label.toLowerCase().indexOf(lw) === 0 ? 0 : 1; return ap - bp || a.label.split('.').length - b.label.split('.').length || a.label.localeCompare(b.label); });
    return { from: caret - word.length, word: word, items: items, always: /(->|~>)\s*$/.test(before) || (T.ENUMS[firstWord] && before.trim() === firstWord) || firstWord === 'owner' || ((firstWord === 'icon' || firstWord === 'shape') && /^\s*(icon|shape)\s+$/.test(before)) };
  }
  function refAt(M, ws, file, off) { return M.refs.filter(function (r) { return r.ws === ws && r.file === file && r.s <= off && off <= r.e; })[0] || null; }
  function declAt(M, ws, file, off) { return M.order.map(function (id) { return M.E[id]; }).filter(function (e) { return e.ws === ws && e.file === file && e.idS <= off && off <= e.idE; })[0] || null; }
  function hoverHTML(M, ws, file, off) {
    var r = refAt(M, ws, file, off), e = r ? M.E[r.id] : declAt(M, ws, file, off);
    var d = M.diags.filter(function (x) { return x.ws === ws && x.file === file && x.s <= off && off <= x.e; })[0];
    var h = '';
    if (d) h += '<div><b style="color:' + (d.sev === 'error' ? '#ffb3ab' : '#e1c979') + '">' + esc(d.sev) + ' ' + esc(d.code) + '</b><br>' + esc(d.msg) + '</div>';
    if (r && !r.id && !d) h += '<div><b>' + esc(r.text) + '</b><br>Unresolved reference</div>';
    if (e) {
      if (h) h += '<hr style="border:0;border-top:1px solid rgba(244,241,234,.2);margin:6px 0">';
      h += '<div><span class="m">' + esc(kindName(e.kind)) + '</span> <b>' + esc(e.name) + '</b></div><div><code>' + esc(e.id) + '</code></div>';
      if (T.SOFT[e.kind] || T.CONTRACT[e.kind]) h += '<div>Owner: ' + esc(orgChain(M, e.id)) + (e.inherited ? ' <span class="m">(inherited)</span>' : '') + '</div><div>Visibility: ' + esc(e.vis) + (e.props.technology ? ' · ' + esc(e.props.technology) : '') + '</div>';
      if (e.kind === 'pod') h += '<div>Lead ' + esc(e.props.lead || '—') + ' · ' + esc(e.props.channel || '') + '</div>';
      h += '<div class="m">' + esc((M.ws[e.ws] || {}).title || e.ws) + ' · ' + esc(e.file) + ':' + e.line + '</div>';
      if (r) h += '<div class="m">F12 or ⌘/Ctrl+click: go to definition</div>';
    }
    return h || null;
  }

  window.TOPO_UI = { css: CSS, arch: arch, archView: archView, archList: archList, archLevel: archLevel, editor: editor, complete: complete, refAt: refAt, declAt: declAt, hoverHTML: hoverHTML, podIndex: podIndex, podColor: podColor, orgChain: orgChain, kindName: kindName, blockKindAt: blockKindAt };
})();
