/* Topologue mockup engine: layered layout, SVG Schema Graph View, queries (core-query) and exporters.
 * Inlined into every mockup page by build.mjs. Vanilla JS, no dependencies, no network.
 */
(function () {
  'use strict';
  /* test hook: uncaught errors are mirrored to <html data-errors> so headless checks can read them */
  window.__vdErrors = window.__vdErrors || [];
  window.addEventListener('error', function (ev) { window.__vdErrors.push(ev.message + ' @' + (ev.lineno || '?')); document.documentElement.setAttribute('data-errors', window.__vdErrors.join(' | ')); });
  var NS = 'http://www.w3.org/2000/svg';
  var KIND_NAME = { op: 'Operation', channel: 'Channel', message: 'Message', schema: 'Schema', branch: 'Composition', c4: 'Architecture element' };
  var EDGE_NAME = { references: 'references ($ref)', composesWith: 'composesWith', produces: 'produces', consumes: 'consumes', cycle: 'cycle (recursive $ref)', uses: 'uses (sync)', async: 'sends / receives (async)', error: 'unresolved $ref' };
  var EDGE_VERB = { references: 'references', composesWith: 'composes with', produces: 'produces', consumes: 'consumes', cycle: 'refers back to', uses: 'uses', async: 'sends to', error: 'points at missing' };
  var LEVELS = { far: 'showing documents as clusters', overview: 'showing names only', working: 'showing names and key fields', close: 'showing all properties and relationship labels' };
  // Text is 13px in graph units, so it stays >= 11px on screen down to k = 0.85 (Working); below that it is hidden or counter-scaled.
  function levelOf(k) { return k < 0.4 ? 'far' : k < 0.85 ? 'overview' : k < 1.6 ? 'working' : 'close'; }
  /* URL hash state shared by every page: #ws=shop&sel=Order&z=1.2&cx=..&cy=..&demo=... */
  var VDH = {
    all: function () { var h = location.hash.replace(/^#/, ''); if (h && h.indexOf('=') < 0) h = 'sel=' + h; return new URLSearchParams(h); },
    get: function (k) { return VDH.all().get(k); },
    set: function (obj) {
      var p = VDH.all(); Object.keys(obj).forEach(function (k) { if (obj[k] == null || obj[k] === '') p.delete(k); else p.set(k, obj[k]); });
      try { history.replaceState(null, '', '#' + p.toString()); } catch (e) { /* file:// in some browsers */ }
    }
  };
  /* Screen-reader announcements log, shared by every component on a page */
  var VDA = { items: [], listeners: [], push: function (t) { VDA.items.unshift({ t: t, at: new Date() }); VDA.items = VDA.items.slice(0, 40); VDA.listeners.forEach(function (f) { f(); }); } };
  var H = 54, ROW = 22, ROWPAD = 6, LOOP = 40, LAYER_GAP = 80, NODE_GAP = 22, DUMMY_GAP = 10;
  var MONO = '"IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace', SANS = '"Space Grotesk", ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif';
  var FONT_NAME = '600 13px ' + MONO, FONT_META = '400 13px ' + SANS, FONT_ROW = '400 13px ' + MONO, FONT_PILL = '600 13px ' + MONO, FONT_ELABEL = '500 13px ' + MONO;
  var UID = 0;
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Wheel: a mouse wheel zooms (like Miro, IcePanel, Structurizr); a trackpad pinch (ctrlKey) zooms;
     two-finger trackpad scrolling pans; Shift + wheel pans sideways. Returns a zoom factor, or 0 to pan. */
  function wheelZoom(ev) {
    if (ev.ctrlKey || ev.metaKey) return Math.exp(-ev.deltaY * 0.01);
    if (ev.shiftKey) return 0;
    var mouse = ev.deltaMode === 1 || ev.deltaMode === 2 || (ev.deltaX === 0 && Math.abs(ev.deltaY) >= 40 && Math.abs(ev.deltaY) % 1 === 0);
    if (!mouse) return 0;
    var dy = ev.deltaMode === 1 ? ev.deltaY * 33 : ev.deltaMode === 2 ? ev.deltaY * 400 : ev.deltaY;
    return Math.exp(-Math.max(-300, Math.min(300, dy)) * 0.0016);
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var mctx;
  function textW(s, font) {
    if (!mctx) mctx = document.createElement('canvas').getContext('2d');
    mctx.font = font; return mctx.measureText(String(s)).width;
  }
  function indexOf(G) { var m = {}; G.nodes.forEach(function (n) { m[n.id] = n; }); return m; }

  /* ------------------------------------------------------------------ queries (core-query) */
  var VDQ = {
    byId: indexOf,
    neighbours: function (G, id, edges) {
      var s = new Set(); (edges || G.edges).forEach(function (e) { if (e.from === id) s.add(e.to); if (e.to === id) s.add(e.from); }); s.delete(id); return s;
    },
    neighbourhood: function (G, id, n) {
      var seen = new Set([id]), frontier = [id];
      for (var d = 0; d < n; d++) {
        var next = [];
        frontier.forEach(function (f) { G.edges.forEach(function (e) {
          var o = e.from === f ? e.to : e.to === f ? e.from : null;
          if (o && !seen.has(o)) { seen.add(o); next.push(o); }
        }); });
        frontier = next;
      }
      return seen;
    },
    /* everything that (transitively) uses id: walk edges backwards */
    usages: function (G, id) {
      var out = [], seen = new Set([id]), frontier = [{ id: id, path: [] }], depth = 0;
      while (frontier.length) {
        depth++; var next = [];
        frontier.forEach(function (f) {
          G.edges.forEach(function (e) {
            if (e.to === f.id && !seen.has(e.from)) {
              seen.add(e.from);
              var item = { id: e.from, depth: depth, edge: e, path: [e].concat(f.path) };
              out.push(item); next.push({ id: e.from, path: item.path });
            }
          });
        });
        frontier = next;
      }
      return out;
    },
    uses: function (G, id) { return G.edges.filter(function (e) { return e.from === id; }); },
    usedBy: function (G, id) { return G.edges.filter(function (e) { return e.to === id && e.from !== id; }); },
    impact: function (G, ids) {
      var m = new Map(); ids.forEach(function (i) { m.set(i, 0); });
      ids.forEach(function (i) { VDQ.usages(G, i).forEach(function (u) { if (!m.has(u.id) || m.get(u.id) > u.depth) m.set(u.id, u.depth); }); });
      return m;
    },
    search: function (G, q, docs) {
      q = q.trim().toLowerCase(); if (!q) return [];
      var res = [];
      function score(text) {
        text = text.toLowerCase(); var i = text.indexOf(q);
        if (i === 0) return 100 - text.length * 0.1;
        if (i > 0) return 80 - i - text.length * 0.1;
        var ti = 0, s = 0, run = 0;
        for (var qi = 0; qi < q.length; qi++) {
          var f = text.indexOf(q[qi], ti); if (f < 0) return -1;
          run = f === ti ? run + 1 : 0; s += 2 + run; ti = f + 1;
        }
        return 20 + s - text.length * 0.2;
      }
      G.nodes.forEach(function (n) {
        if (n.kind === 'branch') return;
        var s = score(n.label); if (n.summary) s = Math.max(s, score(n.summary) - 10);
        if (s >= 0) res.push({ node: n, score: s, text: n.label });
        (n.props || []).forEach(function (p) {
          var t = n.label + '.' + p.name, ps = Math.max(score(t), score(p.name) - 5);
          if (ps >= 0) res.push({ node: n, prop: p, score: ps - 15, text: t });
        });
      });
      res.sort(function (a, b) { return b.score - a.score; });
      return res.slice(0, 40);
    },
    example: function (G, id, seen, depth) {
      var by = G._by || (G._by = indexOf(G)); var n = by[id]; seen = seen || new Set(); depth = depth || 0;
      if (!n) return null;
      if (n.oneOf) return VDQ.example(G, n.oneOf[0], seen, depth);
      if (seen.has(id) || depth > 5) return {};
      var s2 = new Set(seen); s2.add(id); var o = {};
      (n.props || []).forEach(function (p) { o[p.name] = VDQ.exampleProp(G, p, s2, depth); });
      return o;
    },
    exampleProp: function (G, p, seen, depth) {
      if (p.ref) {
        if (seen.has(p.ref)) return p.array ? [] : {};
        var v = VDQ.example(G, p.ref, seen, depth + 1); return p.array ? [v] : v;
      }
      if (p.example !== undefined) return p.example;
      if (p.enum) return p.enum[0];
      if (p.type.charAt(0) === '"') return JSON.parse(p.type);
      if (p.format === 'uuid') return '3f6c9a52-8a3e-4d1b-9b0e-51c0c1f2a7d4';
      if (p.format === 'date-time') return '2026-11-22T10:15:00Z';
      if (p.format === 'email') return 'ada@example.com';
      if (p.type === 'integer') return 1;
      if (p.type === 'number') return 1.5;
      if (/\[\]$/.test(p.type)) return [];
      return 'string';
    }
  };

  /* ------------------------------------------------------------------ sizing & shapes */
  function metaText(n) {
    if (n.kind === 'op') return n.summary || '';
    if (n.kind === 'channel') return (n.action === 'send' ? 'sends' : 'receives') + ' on ' + (n.protocol || 'broker');
    if (n.kind === 'branch') return '';
    var c = (n.props || []).length, s = c + (c === 1 ? ' field' : ' fields');
    if (n.oneOf) s += ', ' + n.oneOf.length + ' variants';
    if (n.alsoIn && n.alsoIn.length) s += ', in ' + (1 + n.alsoIn.length) + ' docs';
    return s;
  }
  function fullType(p) { var t = p.type; if (p.format) t += ' <' + p.format + '>'; if (p.enum) t += ' {' + p.enum.join('|') + '}'; if (p.required) t += ' req'; return t; }
  function nameText(n) { return n.kind === 'op' ? n.path : n.label; }
  function nodeSize(n, expanded) {
    if (n.kind === 'branch') return { w: 64, h: 64 };
    if (n.kind === 'c4') {
      var cw = Math.max(170, textW(n.label, '700 14px ' + SANS) + 40, textW('[' + (n.tech || '') + ']', FONT_META) + 30);
      return { w: Math.ceil(Math.min(cw, 260)), h: n.c4 === 'person' ? 104 : 92 };
    }
    var pill = n.kind === 'op' ? textW(n.method, FONT_PILL) + 22 : 24;
    var w = 14 + pill + textW(nameText(n), FONT_NAME) + 34;
    w = Math.max(w, 14 + pill + textW(metaText(n), FONT_META) + 24);
    if (n.kind === 'channel') w += 14;
    var h = H;
    if (expanded && n.props && n.props.length) {
      n.props.forEach(function (p) { w = Math.max(w, 30 + textW(p.name, FONT_ROW) + 22 + textW(fullType(p), FONT_ROW) + 18); });
      h = H + ROWPAD + n.props.length * ROW + ROWPAD;
    }
    return { w: Math.ceil(Math.min(Math.max(w, 150), 400)), h: h };
  }
  function shapePath(kind, w, h, sub) {
    if (kind === 'c4') {
      if (sub === 'db') return 'M0,10 Q' + w / 2 + ',-6 ' + w + ',10 V' + (h - 10) + ' Q' + w / 2 + ',' + (h + 6) + ' 0,' + (h - 10) + ' Z';
      if (sub === 'broker') return 'M14,0 H' + (w - 14) + ' Q' + w + ',' + h / 2 + ' ' + (w - 14) + ',' + h + ' H14 Q0,' + h / 2 + ' 14,0 Z';
      if (sub === 'person') return 'M0,26 H' + w + ' V' + h + ' H0 Z';
      return 'M0,0 H' + w + ' V' + h + ' H0 Z';
    }
    if (kind === 'channel') return 'M12,0 H' + (w - 12) + ' L' + w + ',' + h / 2 + ' L' + (w - 12) + ',' + h + ' H12 L0,' + h / 2 + ' Z';
    if (kind === 'message') return 'M0,0 H' + (w - 14) + ' L' + w + ',14 V' + h + ' H0 Z';
    if (kind === 'branch') return 'M32,0 L64,32 L32,64 L0,32 Z';
    if (kind !== 'op') return 'M0,0 H' + w + ' V' + h + ' H0 Z';
    var r = 12;
    return 'M' + r + ',0 H' + (w - r) + ' Q' + w + ',0 ' + w + ',' + r + ' V' + (h - r) + ' Q' + w + ',' + h + ' ' + (w - r) + ',' + h + ' H' + r + ' Q0,' + h + ' 0,' + (h - r) + ' V' + r + ' Q0,0 ' + r + ',0 Z';
  }
  function glyph(kind, x, y) {
    var t = 'transform="translate(' + x + ',' + y + ')"';
    if (kind === 'schema') return '<g class="vdg-glyph" ' + t + '><rect x="0.5" y="0.5" width="13" height="13" rx="2"/><path d="M0.5,4.5 H13.5 M5,4.5 V13.5"/></g>';
    if (kind === 'message') return '<g class="vdg-glyph" ' + t + '><rect x="0.5" y="2.5" width="13" height="10" rx="1.5"/><path d="M1,3 L7,8 L13,3"/></g>';
    if (kind === 'channel') return '<g class="vdg-glyph" ' + t + '><path d="M0.5,4.5 H11 M8,1.5 L11.5,4.5 L8,7.5 M13.5,10.5 H3 M6,7.5 L2.5,10.5 L6,13.5"/></g>';
    return '';
  }
  function kindIcon(kind, size) {
    size = size || 14;
    var inner;
    if (kind === 'op') inner = '<rect x="1" y="3" width="12" height="8" rx="4"/>';
    else if (kind === 'channel') inner = '<path d="M4,2.5 H10 L13,7 L10,11.5 H4 L1,7 Z"/>';
    else if (kind === 'message') inner = '<path d="M1,2 H10 L13,5 V12 H1 Z"/>';
    else if (kind === 'branch') inner = '<path d="M7,1 L13,7 L7,13 L1,7 Z"/>';
    else inner = '<rect x="1.5" y="1.5" width="11" height="11"/><path d="M1.5,5 H12.5" />';
    return '<svg class="kind-icon k-' + kind + '" width="' + size + '" height="' + size + '" viewBox="0 0 14 14" aria-hidden="true" focusable="false">' + inner + '</svg>';
  }
  function edgeSwatch(kind) {
    return '<svg class="edge-swatch" width="40" height="12" viewBox="0 0 40 12" aria-hidden="true" focusable="false">' +
      '<path class="vdg-line e-' + kind + '" d="M2,6 H30"/>' + markerShape(kind, 30, 6, true) + '</svg>';
  }
  function markerShape(kind, x, y, inline) {
    var c = 'mk mk-' + kind;
    if (kind === 'composesWith') return '<path class="' + c + '" d="M' + x + ',' + (y - 5) + ' L' + (x + 9) + ',' + y + ' L' + x + ',' + (y + 5) + ' Z"/>';
    if (kind === 'produces' || kind === 'async') return '<path class="' + c + '" d="M' + x + ',' + (y - 5) + ' L' + (x + 8) + ',' + y + ' L' + x + ',' + (y + 5) + '" fill="none"/>';
    if (kind === 'consumes') return '<circle class="' + c + '" cx="' + (x + 4) + '" cy="' + y + '" r="3.5"/>';
    return '<path class="' + c + '" d="M' + x + ',' + (y - 4.5) + ' L' + (x + 9) + ',' + y + ' L' + x + ',' + (y + 4.5) + ' Z"/>';
  }
  function legendHTML(opts) {
    opts = opts || {};
    var nk = ['op', 'channel', 'message', 'schema', 'branch'], ek = ['references', 'composesWith', 'produces', 'consumes', 'cycle'];
    var h = '<div class="legend"><div class="legend-group"><h3 class="legend-title">Nodes</h3><ul>';
    nk.forEach(function (k) { h += '<li>' + kindIcon(k, 16) + '<span>' + KIND_NAME[k] + (k === 'branch' ? ' (oneOf/allOf)' : '') + '</span></li>'; });
    h += '</ul></div><div class="legend-group"><h3 class="legend-title">Relationships</h3><ul>';
    ek.forEach(function (k) { h += '<li>' + edgeSwatch(k) + '<span>' + EDGE_NAME[k] + '</span></li>'; });
    h += '<li><svg class="edge-swatch" width="40" height="12" viewBox="0 0 40 12" aria-hidden="true"><path class="vdg-line e-references" d="M2,6 H38"/><g transform="translate(20,6)">' + xdocGlyph() + '</g></svg><span>crosses documents</span></li>';
    h += '</ul></div>' + (opts.extra || '') + '</div>';
    return h;
  }
  function xdocGlyph() { return '<g class="vdg-xdoc"><rect x="-6" y="-6" width="12" height="12" rx="3"/><path d="M-3,1 V-3 H1 M-1,3 H3 V-1"/></g>'; }

  /* ------------------------------------------------------------------ layout (Sugiyama-style) */
  function computeLayout(ids, edges, sizes) {
    var idSet = new Set(ids);
    var dag = edges.filter(function (e) { return e.from !== e.to && e.kind !== 'cycle' && idSet.has(e.from) && idSet.has(e.to); });
    var preds = {}, succs = {}, indeg = {}, layer = {};
    ids.forEach(function (i) { preds[i] = []; succs[i] = []; layer[i] = 0; });
    dag.forEach(function (e) { succs[e.from].push(e.to); preds[e.to].push(e.from); });
    ids.forEach(function (i) { indeg[i] = preds[i].length; });
    var q = ids.filter(function (i) { return indeg[i] === 0; }), qi = 0;
    while (qi < q.length) { var n = q[qi++]; succs[n].forEach(function (m) { layer[m] = Math.max(layer[m], layer[n] + 1); if (--indeg[m] === 0) q.push(m); }); }
    ids.forEach(function (i) { if (!preds[i].length && succs[i].length) layer[i] = Math.max(0, Math.min.apply(null, succs[i].map(function (s) { return layer[s]; })) - 1); });
    var minL = Math.min.apply(null, ids.map(function (i) { return layer[i]; }).concat([0]));
    ids.forEach(function (i) { layer[i] -= minL; });

    var V = {}, vp = {}, vs = {}, chainIds = {};
    function addV(v) { V[v.id] = v; vp[v.id] = []; vs[v.id] = []; }
    ids.forEach(function (id) { addV({ id: id, dummy: false, w: sizes[id].w, h: sizes[id].h + (sizes[id].loop ? LOOP : 0), layer: layer[id] }); });
    function link(a, b) { vs[a].push(b); vp[b].push(a); }
    dag.forEach(function (e) {
      var a = layer[e.from], b = layer[e.to], prev = e.from, chain = [];
      for (var l = a + 1; l < b; l++) { var d = { id: '~' + e.id + '_' + l, dummy: true, w: 0, h: 2, layer: l }; addV(d); link(prev, d.id); chain.push(d.id); prev = d.id; }
      if (b > a) link(prev, e.to);
      chainIds[e.id] = chain;
    });
    var maxL = 0; Object.keys(V).forEach(function (k) { maxL = Math.max(maxL, V[k].layer); });
    var layers = []; for (var l = 0; l <= maxL; l++) layers.push([]);
    Object.keys(V).forEach(function (k) { layers[V[k].layer].push(k); });
    var pos = {};
    function setPos() { layers.forEach(function (L) { L.forEach(function (id, i) { pos[id] = i; }); }); }
    function crossings() {
      var c = 0;
      for (var l = 0; l < maxL; l++) {
        var es = []; layers[l].forEach(function (a) { vs[a].forEach(function (b) { es.push([pos[a], pos[b]]); }); });
        for (var i = 0; i < es.length; i++) for (var j = i + 1; j < es.length; j++) if ((es[i][0] - es[j][0]) * (es[i][1] - es[j][1]) < 0) c++;
      }
      return c;
    }
    setPos();
    var best = layers.map(function (L) { return L.slice(); }), bestC = crossings();
    for (var it = 0; it < 12; it++) {
      var down = it % 2 === 0;
      for (var s = 0; s <= maxL; s++) {
        var li = down ? s : maxL - s, nb = down ? vp : vs;
        if ((down && li === 0) || (!down && li === maxL)) continue;
        var bary = {};
        layers[li].forEach(function (id) { var ns = nb[id]; bary[id] = ns.length ? ns.reduce(function (t, x) { return t + pos[x]; }, 0) / ns.length : pos[id]; });
        layers[li].sort(function (a, b) { return (bary[a] - bary[b]) || (pos[a] - pos[b]); });
        layers[li].forEach(function (id, i) { pos[id] = i; });
      }
      var c = crossings(); if (c < bestC) { bestC = c; best = layers.map(function (L) { return L.slice(); }); }
    }
    layers = best; setPos();

    var colW = layers.map(function (L) { return Math.max.apply(null, [0].concat(L.map(function (id) { return V[id].w; }))); });
    var colX = [], x = 0;
    layers.forEach(function (L, i) { colX[i] = x; x += (colW[i] || 24) + LAYER_GAP; });
    function gap(a, b) { return (V[a].dummy || V[b].dummy) ? DUMMY_GAP : NODE_GAP; }
    var y = {};
    layers.forEach(function (L) {
      var cy = 0; L.forEach(function (id, i) { if (i) cy += gap(L[i - 1], id); y[id] = cy; cy += V[id].h; });
      L.forEach(function (id) { y[id] -= cy / 2; });
    });
    for (var pass = 0; pass < 16; pass++) {
      for (var s2 = 0; s2 <= maxL; s2++) {
        var L2 = layers[pass % 2 === 0 ? s2 : maxL - s2];
        var des = L2.map(function (id) {
          var ns = vp[id].concat(vs[id]);
          if (!ns.length) return y[id];
          var w = 0, t = 0;
          ns.forEach(function (m) { var wt = V[m].dummy ? 1.4 : 1; t += (y[m] + V[m].h / 2) * wt; w += wt; });
          return t / w - V[id].h / 2;
        });
        var A = des.slice(), B = des.slice(), k;
        for (k = 1; k < L2.length; k++) A[k] = Math.max(A[k], A[k - 1] + V[L2[k - 1]].h + gap(L2[k - 1], L2[k]));
        for (k = L2.length - 2; k >= 0; k--) B[k] = Math.min(B[k], B[k + 1] - V[L2[k]].h - gap(L2[k], L2[k + 1]));
        L2.forEach(function (id, i) { y[id] = (A[i] + B[i]) / 2; });
      }
    }
    var out = { pos: {}, chains: {}, cols: layers.map(function (L, i) { return { x: colX[i], w: colW[i] }; }), layerOf: layer };
    ids.forEach(function (id) {
      var v = V[id], l = v.layer, lp = sizes[id].loop ? LOOP : 0;
      out.pos[id] = { x: colX[l] + (colW[l] - v.w) / 2, y: y[id] + lp, w: v.w, h: sizes[id].h, layer: l };
    });
    Object.keys(chainIds).forEach(function (eid) {
      out.chains[eid] = chainIds[eid].map(function (did) { var d = V[did]; return { x1: colX[d.layer] - 4, x2: colX[d.layer] + colW[d.layer] + 4, y: y[did] + 1 }; });
    });
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    ids.forEach(function (id) { var p = out.pos[id], top = p.y - (sizes[id].loop ? LOOP : 0); minX = Math.min(minX, p.x); minY = Math.min(minY, top); maxX = Math.max(maxX, p.x + p.w + (sizes[id].loop ? 50 : 0)); maxY = Math.max(maxY, p.y + p.h); });
    Object.keys(out.chains).forEach(function (k) { out.chains[k].forEach(function (c) { minY = Math.min(minY, c.y); maxY = Math.max(maxY, c.y); }); });
    if (!ids.length) { minX = minY = 0; maxX = maxY = 100; }
    out.bounds = { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
    return out;
  }

  function rowIndex(n, prop) { if (!prop || !n.props) return -1; for (var i = 0; i < n.props.length; i++) if (n.props[i].name === prop) return i; return -1; }
  function sideX(n, p, dy, right) {
    // x offset on the node outline at vertical offset dy from the node's centre line
    if (n.kind === 'branch') { var a = Math.min(Math.abs(dy), 30); return right ? p.x + 64 - a : p.x + a; }
    if (n.kind === 'channel') { var t = 1 - Math.min(Math.abs(dy) / (p.h / 2), 1); return right ? p.x + p.w - 12 * (1 - t) : p.x + 12 * (1 - t); }
    return right ? p.x + p.w : p.x;
  }
  function edgeGeometry(L, edges, by, expanded) {
    var outs = {}, ins = {}, sy = {}, ey = {}, res = [];
    edges.forEach(function (e) { if (!L.pos[e.from] || !L.pos[e.to] || e.from === e.to) return; (outs[e.from] = outs[e.from] || []).push(e); (ins[e.to] = ins[e.to] || []).push(e); });
    function cy(id) { var p = L.pos[id]; return p.y + (p.h > H && by[id].kind !== 'branch' ? H / 2 : p.h / 2); }
    Object.keys(outs).forEach(function (id) {
      var p = L.pos[id], n = by[id], list = outs[id];
      function ty(e) { var c = L.chains[e.id]; return c && c.length ? c[0].y : cy(e.to); }
      list.sort(function (a, b) { return ty(a) - ty(b); });
      var free = [];
      list.forEach(function (e) { var ri = expanded.has(id) ? rowIndex(n, e.prop) : -1; if (ri >= 0) sy[e.id] = p.y + H + ROWPAD + ri * ROW + ROW / 2; else free.push(e); });
      var span = n.kind === 'branch' ? 28 : Math.min(H, p.h) - 18, top = n.kind === 'branch' ? p.y + 18 : p.y + 9;
      free.forEach(function (e, i) { sy[e.id] = free.length === 1 ? cy(id) : top + span * (i + 1) / (free.length + 1); });
    });
    Object.keys(ins).forEach(function (id) {
      var p = L.pos[id], n = by[id], list = ins[id];
      function fy(e) { var c = L.chains[e.id]; return c && c.length ? c[c.length - 1].y : (sy[e.id] || cy(e.from)); }
      list.sort(function (a, b) { return fy(a) - fy(b); });
      var span = n.kind === 'branch' ? 28 : Math.min(H, p.h) - 14, top = n.kind === 'branch' ? p.y + 18 : p.y + 7;
      list.forEach(function (e, i) { ey[e.id] = list.length === 1 ? cy(id) : top + span * (i + 1) / (list.length + 1); });
    });
    edges.forEach(function (e) {
      var a = L.pos[e.from], b = L.pos[e.to]; if (!a || !b) return;
      var na = by[e.from], nb = by[e.to], d, mid, pts;
      if (e.from === e.to) {
        var ri = expanded.has(e.from) ? rowIndex(na, e.prop) : -1;
        var s0 = ri >= 0 ? a.y + H + ROWPAD + ri * ROW + ROW / 2 : a.y + 16;
        var sx = a.x + a.w, top = a.y - LOOP + 8, ex = a.x + a.w - 40;
        d = 'M' + sx + ',' + s0 + ' C' + (sx + 46) + ',' + s0 + ' ' + (sx + 40) + ',' + top + ' ' + (sx - 6) + ',' + top +
          ' C' + (ex - 10) + ',' + top + ' ' + ex + ',' + (top + 6) + ' ' + ex + ',' + (a.y - 11);
        mid = { x: sx + 14, y: top + 2 };
        res.push({ e: e, d: d, mid: mid, end: { x: ex, y: a.y - 2 } });
        return;
      }
      var s = { x: sideX(na, a, sy[e.id] - (a.y + a.h / 2), true), y: sy[e.id] };
      var t = { x: sideX(nb, b, ey[e.id] - (b.y + b.h / 2), false) - 10, y: ey[e.id] };
      pts = [s];
      (L.chains[e.id] || []).forEach(function (c) { pts.push({ x: c.x1, y: c.y }); pts.push({ x: c.x2, y: c.y }); });
      pts.push(t);
      if (t.x <= s.x) {
        d = 'M' + s.x + ',' + s.y + ' C' + (s.x + 120) + ',' + (s.y + 140) + ' ' + (t.x - 120) + ',' + (t.y + 140) + ' ' + t.x + ',' + t.y;
        mid = { x: (s.x + t.x) / 2, y: Math.max(s.y, t.y) + 105 };
      } else {
        d = 'M' + s.x + ',' + s.y;
        for (var i = 1; i < pts.length; i++) {
          var p0 = pts[i - 1], p1 = pts[i], dx = (p1.x - p0.x) * 0.5;
          if (Math.abs(p1.y - p0.y) < 0.5) d += ' L' + p1.x + ',' + p1.y;
          else d += ' C' + (p0.x + dx) + ',' + p0.y + ' ' + (p1.x - dx) + ',' + p1.y + ' ' + p1.x + ',' + p1.y;
        }
        var si = Math.floor((pts.length - 1) / 2), m0 = pts[si], m1 = pts[si + 1];
        mid = { x: (m0.x + m1.x) / 2, y: (m0.y + m1.y) / 2 };
      }
      res.push({ e: e, d: d, mid: mid, pts: pts });
    });
    return res;
  }

  /* ------------------------------------------------------------------ node markup */
  function nodeMarkup(n, p, expanded, deco) {
    var w = p.w, h = p.h, s = '';
    s += '<rect class="vdg-ring" x="-5" y="-5" width="' + (w + 10) + '" height="' + (h + 10) + '" rx="' + (n.kind === 'op' ? 16 : 0) + '"/>';
    s += '<path class="vdg-shape' + (n.c4 ? ' c4-' + n.c4 : '') + '" d="' + shapePath(n.kind, w, h, n.c4) + '"/>';
    if (n.kind === 'c4') {
      var top = n.c4 === 'person' ? 26 : 0;
      if (n.c4 === 'person') s += '<circle class="vdg-shape c4-person" cx="' + w / 2 + '" cy="13" r="12"/>';
      if (n.c4 === 'db') s += '<path class="vdg-fold" d="M0,10 Q' + w / 2 + ',26 ' + w + ',10"/>';
      if (n.c4 === 'broker') s += '<path class="vdg-fold" d="M' + (w - 14) + ',0 Q' + (w - 28) + ',' + h / 2 + ' ' + (w - 14) + ',' + h + '"/>';
      s += '<text class="vdg-name c4-name" x="' + w / 2 + '" y="' + (top + 24) + '" text-anchor="middle">' + esc(n.label) + '</text>';
      s += '<text class="vdg-meta" x="' + w / 2 + '" y="' + (top + 41) + '" text-anchor="middle">[' + esc(n.tech || n.c4) + ']</text>';
      if (n.desc) { var words = String(n.desc).split(' '), l1 = '', l2 = ''; words.forEach(function (wd) { if (textW(l1 + ' ' + wd, FONT_META) < w - 20 && !l2) l1 += (l1 ? ' ' : '') + wd; else l2 += (l2 ? ' ' : '') + wd; }); if (textW(l2, FONT_META) > w - 20) { while (l2.length && textW(l2 + '…', FONT_META) > w - 20) l2 = l2.slice(0, -1); l2 += '…'; } s += '<text class="vdg-meta c4-desc" x="' + w / 2 + '" y="' + (top + 60) + '" text-anchor="middle">' + esc(l1) + '</text><text class="vdg-meta c4-desc" x="' + w / 2 + '" y="' + (top + 75) + '" text-anchor="middle">' + esc(l2) + '</text>'; }
      if (deco && deco.badge) s += '<g class="vdg-badge tone-' + (deco.badge.tone || 'info') + '" transform="translate(' + (w - 2) + ',' + (top - 2) + ')"><circle r="10"/><text y="4" text-anchor="middle">' + esc(deco.badge.text) + '</text>' + (deco.badge.title ? '<title>' + esc(deco.badge.title) + '</title>' : '') + '</g>';
      if (deco && deco.tag) s += '<g class="vdg-prov" transform="translate(6,' + (h - 6) + ')"><text>' + esc(deco.tag) + '</text></g>';
      return s;
    }
    if (n.kind === 'schema') s += '<rect class="vdg-band" x="0" y="0" width="' + w + '" height="4"/>';
    if (n.kind === 'message') s += '<path class="vdg-fold" d="M' + (w - 14) + ',0 V14 H' + w + '"/>';
    if (n.kind === 'branch') {
      s += '<text class="vdg-branch-label" x="32" y="37" text-anchor="middle">' + esc(n.label) + ' </text>';
    } else {
      var tx = 14;
      if (n.kind === 'op') {
        var pw = textW(n.method, FONT_PILL) + 12;
        s += '<rect class="vdg-pill m-' + n.method.toLowerCase() + '" x="12" y="9" width="' + pw + '" height="19"/>';
        s += '<text class="vdg-pill-text" x="' + (12 + pw / 2) + '" y="23" text-anchor="middle">' + esc(n.method) + '</text>';
        // Overview level: the pill text is too small to read, so the method joins the (scaled) name instead.
        s += '<text class="vdg-name vdg-name-ov" x="12" y="23" aria-hidden="true"><tspan class="vdg-m m-' + n.method.toLowerCase() + '">' + esc(n.method) + '</tspan> ' + esc(nameText(n)) + '</text>';
        tx = 12 + pw + 8;
      } else {
        s += glyph(n.kind, n.kind === 'channel' ? 16 : 12, 11);
        tx = n.kind === 'channel' ? 38 : 34;
      }
      s += '<text class="vdg-name" x="' + tx + '" y="23">' + esc(nameText(n)) + ' </text>';
      s += '<text class="vdg-meta" x="' + tx + '" y="43">' + esc(metaText(n)) + ' </text>';
      if (n.props && n.props.length) {
        var cx = w - 16;
        s += '<path class="vdg-chev" d="' + (expanded ? 'M' + (cx - 4) + ',22 L' + cx + ',26 L' + (cx + 4) + ',22' : 'M' + (cx - 2) + ',20 L' + (cx + 2) + ',24 L' + (cx - 2) + ',28') + '"/>';
      }
      if (expanded && n.props) {
        s += '<path class="vdg-sep" d="M0,' + H + ' H' + w + '"/>';
        n.props.forEach(function (pr, i) {
          var ry = H + ROWPAD + i * ROW;
          var cls = 'vdg-row' + (pr.ref ? ' is-ref' : '') + (pr.mark ? ' mark-' + pr.mark : '');
          s += '<g class="' + cls + '"' + (pr.ref ? ' data-ref="' + esc(pr.ref) + '"' : '') + ' transform="translate(0,' + ry + ')">';
          s += '<rect class="vdg-row-bg" x="3" y="0" width="' + (w - 6) + '" height="' + ROW + '" rx="3"/>';
          if (pr.required) s += '<circle class="vdg-req" cx="16" cy="11" r="2.6"/>';
          s += '<text class="vdg-row-name" x="26" y="15.5">' + esc(pr.name) + ' </text>';
          s += '<text class="vdg-row-type" x="' + (w - 12) + '" y="15.5" text-anchor="end">' + esc(pr.type) + ' </text>';
          s += '<text class="vdg-row-full" x="' + (w - 12) + '" y="15.5" text-anchor="end">' + esc(fullType(pr)) + ' </text>';
          if (pr.note) s += '<title>' + esc(pr.note) + '</title>';
          if (deco && deco.editable && n.kind === 'schema') s += '<circle class="vdg-port" data-port="' + esc(pr.name) + '" cx="' + w + '" cy="11" r="6"/>';
          s += '</g>';
        });
      }
    }
    if (deco && deco.editable && n.kind === 'schema') s += '<g class="vdg-port vdg-port-new" data-port="" transform="translate(' + w + ',' + (H / 2) + ')"><circle r="8"/><path d="M-3,0 H3 M0,-3 V3"/></g>';
    if (deco && deco.badge) {
      var bx = n.kind === 'branch' ? 54 : w - 2;
      s += '<g class="vdg-badge tone-' + (deco.badge.tone || 'info') + '" transform="translate(' + bx + ',-2)"><circle r="11"/><text y="4.5" text-anchor="middle">' + esc(deco.badge.text) + ' </text>' + (deco.badge.title ? '<title>' + esc(deco.badge.title) + '</title>' : '') + '</g>';
    }
    return s;
  }
  function nodeDesc(G, n, selected, expanded) {
    var s = KIND_NAME[n.kind] + '. ';
    if (n.props && n.props.length) s += (expanded ? 'Fields shown' : 'Fields hidden, press Enter to show') + '. ';
    if (expanded && n.props) { var rq = n.props.filter(function (p) { return p.required; }).map(function (p) { return p.name; }); if (rq.length) s += 'Required: ' + rq.join(', ') + '. '; }
    s += 'Uses ' + VDQ.uses(G, n.id).length + ', used by ' + VDQ.usedBy(G, n.id).length + '.';
    if (selected) s += ' Selected.';
    return s;
  }
  function nodeAria(G, n, selected, expanded, deco) {
    var by = G._by || (G._by = indexOf(G));
    var uses = VDQ.uses(G, n.id).length, usedBy = VDQ.usedBy(G, n.id).length;
    // Starts with the visible text (name, then the meta line) so the accessible name contains what sighted users read (WCAG 2.5.3).
    var s = (n.kind === 'op' ? n.method + ' ' + n.path : n.kind === 'c4' ? n.label + ' [' + (n.tech || n.c4) + ']' : n.label) + (n.kind === 'c4' || n.kind === 'branch' ? '' : ' ' + metaText(n));
    var ex = expanded && n.props && n.props.length;
    if (ex) s += ' ' + n.props.map(function (p) { return p.name + ' ' + p.type + (p.note ? ' ' + p.note : ''); }).join(' ');
    if (deco && deco.badge) s += ' ' + deco.badge.text + ' ' + (deco.badge.title || '');
    if (ex) s += '. Required: ' + (n.props.filter(function (p) { return p.required; }).map(function (p) { return p.name; }).join(', ') || 'none');
    s += '. ' + KIND_NAME[n.kind] + '. ';
    if (n.props && n.props.length) s += n.props.length + ' fields, ' + (expanded ? 'expanded. ' : 'collapsed. ');
    s += 'Uses ' + uses + ', used by ' + usedBy + '.';
    if (selected) s += ' Selected.';
    return s;
  }

  /* ------------------------------------------------------------------ graph view component */
  function create(root, opts) {
    var G = opts.graph; G._by = indexOf(G); var by = G._by;
    var uid = 'vdg' + (++UID);
    var st = { visible: opts.visible ? new Set(opts.visible) : null, selected: opts.selected || null, expanded: new Set(opts.expanded || []),
      highlight: null, view: { x: 0, y: 0, k: 1 }, layout: null, geo: [], focusId: null, menu: null };
    var skey = opts.storageKey ? 'vd-expanded-' + opts.storageKey : null;
    if (skey) { try { var saved = sessionStorage.getItem(skey); if (saved) st.expanded = new Set(JSON.parse(saved)); } catch (e) { /* storage unavailable */ } }

    root.classList.add('vdg');
    var markers = ['references', 'composesWith', 'produces', 'consumes', 'cycle', 'uses', 'async', 'error'].map(function (k) {
      return '<marker id="' + uid + '-m-' + k + '" viewBox="0 -6 12 12" refX="1" refY="0" markerWidth="12" markerHeight="12" markerUnits="userSpaceOnUse" orient="auto">' + markerShape(k, 0, 0) + '</marker>';
    }).join('');
    root.innerHTML =
      '<div class="vdg-canvas" tabindex="-1">' +
        '<svg class="vdg-svg" role="group" aria-roledescription="schema graph" aria-label="' + esc(opts.label || 'Schema graph') + '" aria-describedby="' + uid + '-help">' +
          '<defs>' + markers + '</defs><g class="vdg-vp"><g class="vdg-edges"></g><g class="vdg-nodes"></g><g class="vdg-clusters"></g></g></svg>' +
      '</div>' +
      '<div class="vdg-tip" role="tooltip" id="' + uid + '-tip" hidden></div>' +
      (opts.controls === false ? '' :
      '<div class="vdg-ctrl" role="toolbar" aria-label="Pan and zoom">' +
        '<div class="vdg-pad">' +
          '<button type="button" class="vdg-btn p-up" data-act="pan-up" aria-label="Pan up" title="Pan up (Shift+↑)"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4,10 L8,6 L12,10"/></svg></button>' +
          '<button type="button" class="vdg-btn p-left" data-act="pan-left" aria-label="Pan left" title="Pan left (Shift+←)"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10,4 L6,8 L10,12"/></svg></button>' +
          '<button type="button" class="vdg-btn p-fit" data-act="fit" aria-label="Fit graph to view" title="Fit (0)"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3,6 V3 H6 M10,3 H13 V6 M13,10 V13 H10 M6,13 H3 V10"/></svg></button>' +
          '<button type="button" class="vdg-btn p-right" data-act="pan-right" aria-label="Pan right" title="Pan right (Shift+→)"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6,4 L10,8 L6,12"/></svg></button>' +
          '<button type="button" class="vdg-btn p-down" data-act="pan-down" aria-label="Pan down" title="Pan down (Shift+↓)"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4,6 L8,10 L12,6"/></svg></button>' +
        '</div>' +
        '<div class="vdg-zoom">' +
          '<button type="button" class="vdg-btn" data-act="zoom-in" aria-label="Zoom in" title="Zoom in (+)"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8,3 V13 M3,8 H13"/></svg></button>' +
          '<output class="vdg-zoomval" aria-live="off">100%</output>' +
          '<button type="button" class="vdg-btn" data-act="zoom-sel" aria-label="Zoom to selection" title="Zoom to selection (Z)"><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4"/><path d="M10 10 L14 14 M7 5 V9 M5 7 H9"/></svg></button>' +
          '<button type="button" class="vdg-btn" data-act="zoom-out" aria-label="Zoom out" title="Zoom out (−)"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3,8 H13"/></svg></button>' +
        '</div>' +
      '</div>') +
      (opts.minimap ? '<div class="vdg-mini" aria-hidden="true"><svg></svg></div>' : '') +
      '<div class="vdg-level" aria-hidden="true"><span class="lv-name"></span></div>' +
      '<div class="vdg-live sr-only" aria-live="polite"></div>' +
      '<p class="sr-only" id="' + uid + '-help">Arrow keys move between nodes and select them. Enter expands or collapses a node\'s fields. Close bracket and open bracket step through the selected node\'s relationships. Shift plus arrow keys pans. Plus and minus zoom, 0 fits the graph. Shift F10 opens node actions.</p>';
    var canvas = root.querySelector('.vdg-canvas'), svg = root.querySelector('.vdg-svg'), vp = root.querySelector('.vdg-vp');
    var gE = root.querySelector('.vdg-edges'), gN = root.querySelector('.vdg-nodes'), tip = root.querySelector('.vdg-tip');
    var live = root.querySelector('.vdg-live'), mini = root.querySelector('.vdg-mini svg'), zoomval = root.querySelector('.vdg-zoomval');
    var nodeEls = {}, gC = root.querySelector('.vdg-clusters'), lvEl = root.querySelector('.lv-name');
    var clusterKey = opts.clusterBy || function (n) { return n.group || n.doc || 'other'; };
    var clusterName = opts.clusterName || function (k) { return window.VD_DATA && VD_DATA.docs && VD_DATA.docs[k] ? VD_DATA.docs[k].title : k; };

    function visibleIds() { return G.nodes.filter(function (n) { return !st.visible || st.visible.has(n.id); }).map(function (n) { return n.id; }); }
    function visibleEdges() { var v = new Set(visibleIds()); return G.edges.filter(function (e) { return v.has(e.from) && v.has(e.to); }); }
    function persist() { if (skey) { try { sessionStorage.setItem(skey, JSON.stringify(Array.from(st.expanded))); } catch (e) { /* ignore */ } } }

    function relayout(animate) {
      var ids = visibleIds(), ves = visibleEdges(), sizes = {};
      ids.forEach(function (id) { sizes[id] = nodeSize(by[id], st.expanded.has(id)); });
      ves.forEach(function (e) { if (e.from === e.to) sizes[e.from].loop = true; });
      var grouped = opts.groupLayout || ids.length > 120;
      var old = st.layout; st.layout = grouped ? groupedLayout(ids, ves, sizes) : computeLayout(ids, ves, sizes);
      // Far shows document clusters only when documents are laid out as separate blocks; otherwise nodes stay as text-free blocks.
      root.classList.toggle('no-clusters', !grouped);
      // node elements
      Object.keys(nodeEls).forEach(function (id) { if (ids.indexOf(id) < 0) { nodeEls[id].remove(); delete nodeEls[id]; } });
      ids.forEach(function (id) {
        var g = nodeEls[id];
        if (!g) {
          g = document.createElementNS(NS, 'g'); g.setAttribute('class', 'vdg-node k-' + by[id].kind); g.setAttribute('data-id', id);
          g.setAttribute('tabindex', '-1'); g.setAttribute('role', 'button'); g.setAttribute('focusable', 'true');
          nodeEls[id] = g; gN.appendChild(g); g._new = true;
        }
        drawNode(id);
      });
      st.geo = edgeGeometry(st.layout, ves, by, st.expanded);
      var L = st.layout;
      if (animate && old && !reduced) {
        var from = {}; ids.forEach(function (id) { var o = old.pos[id]; from[id] = o ? { x: o.x, y: o.y } : null; });
        gE.style.opacity = '0'; drawEdges();
        var t0 = performance.now(), dur = 280;
        (function step(now) {
          var t = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - t, 3);
          ids.forEach(function (id) {
            var p = L.pos[id], f = from[id], g = nodeEls[id];
            if (!f) { g.style.opacity = String(e); g.setAttribute('transform', 'translate(' + p.x + ',' + p.y + ')'); }
            else g.setAttribute('transform', 'translate(' + (f.x + (p.x - f.x) * e) + ',' + (f.y + (p.y - f.y) * e) + ')');
          });
          if (t < 1) requestAnimationFrame(step); else { gE.style.opacity = ''; ids.forEach(function (id) { nodeEls[id].style.opacity = ''; }); }
        })(t0);
      } else {
        ids.forEach(function (id) { var p = L.pos[id]; nodeEls[id].setAttribute('transform', 'translate(' + p.x + ',' + p.y + ')'); });
        drawEdges();
      }
      ids.forEach(function (id) { nodeEls[id]._new = false; });
      refresh();
      drawMini();
      if (st.level === 'far') drawClusters();
    }
    function groupedLayout(ids, ves, sizes) {
      // Lay out each cluster (document) on its own, then tile clusters in a grid, so Far zoom shows separate blocks.
      var groups = {}, order = [];
      ids.forEach(function (id) { var k = clusterKey(by[id]); if (!groups[k]) { groups[k] = []; order.push(k); } groups[k].push(id); });
      var out = { pos: {}, chains: {}, cols: [], layerOf: {} }, cols = Math.ceil(Math.sqrt(order.length)), x = 0, y = 0, rowH = 0, gap = 160, minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
      order.forEach(function (k, gi) {
        var set = new Set(groups[k]), L = computeLayout(groups[k], ves.filter(function (e) { return set.has(e.from) && set.has(e.to); }), sizes), b = L.bounds;
        if (gi && gi % cols === 0) { x = 0; y += rowH + gap; rowH = 0; }
        var dx = x - b.x, dy = y - b.y;
        Object.keys(L.pos).forEach(function (id) { var p = L.pos[id]; out.pos[id] = { x: p.x + dx, y: p.y + dy, w: p.w, h: p.h, layer: p.layer }; });
        Object.keys(L.chains).forEach(function (eid) { out.chains[eid] = L.chains[eid].map(function (c) { return { x1: c.x1 + dx, x2: c.x2 + dx, y: c.y + dy }; }); });
        minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x + b.w); maxY = Math.max(maxY, y + b.h);
        x += b.w + gap; rowH = Math.max(rowH, b.h);
      });
      out.bounds = { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
      return out;
    }
    function drawNode(id) {
      var n = by[id], p = st.layout.pos[id], g = nodeEls[id], deco = opts.decorate ? opts.decorate(n) : null;
      g.innerHTML = nodeMarkup(n, p, st.expanded.has(id), deco);
      g._deco = deco;
      if (n.props && n.props.length) g.setAttribute('aria-expanded', st.expanded.has(id) ? 'true' : 'false'); else g.removeAttribute('aria-expanded');
    }
    function drawEdges() {
      var h = '';
      st.geo.forEach(function (g) {
        var e = g.e, a = by[e.from], b = by[e.to];
        var extra = opts.decorateEdge ? (opts.decorateEdge(e) || '') : '';
        var aria = edgeText(e);
        h += '<g class="vdg-edge e-' + e.kind + ' ' + extra + '" data-id="' + e.id + '" tabindex="-1" role="img" aria-label="' + esc(aria) + '">' +
          '<path class="vdg-hit" d="' + g.d + '"/>' +
          '<path class="vdg-line e-' + e.kind + '" d="' + g.d + '" marker-end="url(#' + uid + '-m-' + e.kind + ')"/>';
        if (e.kind === 'cycle') h += '<g class="vdg-cycle-tag" transform="translate(' + g.mid.x + ',' + g.mid.y + ')"><rect x="-26" y="-9" width="52" height="18" rx="9"/><text y="4" text-anchor="middle">cycle</text></g>';
        else if (e.crossDoc) h += '<g transform="translate(' + g.mid.x + ',' + g.mid.y + ')">' + xdocGlyph() + '</g>';
        var lbl = e.kind === 'composesWith' && e.from !== 'pm_oneOf' ? '' : (e.label || '');
        if (lbl && e.kind !== 'cycle') {
          var lw = textW(lbl, FONT_ELABEL) + 12;
          h += '<g class="vdg-elabel" data-w="' + lw + '" transform="translate(' + g.mid.x + ',' + g.mid.y + ')"><rect x="' + (-lw / 2) + '" y="-10" width="' + lw + '" height="20"/><text y="4.5" text-anchor="middle">' + esc(lbl) + '</text></g>';
        }
        h += '</g>';
      });
      gE.innerHTML = h;
      placeLabels();
    }
    /* Edge-label collision avoidance: try positions along each edge (middle first) and keep the first that clears every
       node box and every label already placed. Placed labels are drawn in a layer above the nodes, so none is hidden. */
    function placeLabels() {
      var boxes = Object.keys(st.layout.pos).map(function (id) { var p = st.layout.pos[id]; return { x0: p.x - 4, y0: p.y - 15, x1: p.x + p.w + 15, y1: p.y + p.h + 4 }; }); // top/right pad clears node badges
      var placed = [], ts = [0.5, 0.38, 0.62, 0.26, 0.74, 0.16, 0.84];
      function over(a, o) { return a.x0 < o.x1 && a.x1 > o.x0 && a.y0 < o.y1 && a.y1 > o.y0; }
      function hit(b) { return boxes.some(function (o) { return over(b, o); }) || placed.some(function (o) { return over(b, o); }); }
      var top = vp.querySelector('.vdg-labels'); if (!top) { top = document.createElementNS(NS, 'g'); top.setAttribute('class', 'vdg-labels'); vp.insertBefore(top, gC); }
      top.innerHTML = '';
      Array.prototype.forEach.call(gE.querySelectorAll('.vdg-edge'), function (eg) {
        var lab = eg.querySelector('.vdg-elabel'), path = eg.querySelector('.vdg-line'); if (!lab || !path) return;
        var w = +lab.getAttribute('data-w'), len = 0, best = null; try { len = path.getTotalLength(); } catch (x) { return; }
        function tryAll(strict) {
          var tt = [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8, 0.12, 0.88];
          for (var i = 0; i < tt.length; i++) {
            var pt = path.getPointAtLength(len * tt[i]);
            for (var j = 0; j <= 4; j++) {
              var dy = j === 0 ? 0 : (j % 2 ? -1 : 1) * Math.ceil(j / 2) * 23, b = { x0: pt.x - w / 2, y0: pt.y + dy - 11, x1: pt.x + w / 2, y1: pt.y + dy + 11 };
              if (strict ? !hit(b) : !placed.some(function (o) { return over(b, o); })) return { pt: { x: pt.x, y: pt.y + dy }, b: b };
            }
          }
          return null;
        }
        if (len) best = tryAll(true) || tryAll(false);
        if (!best) { var p0 = len ? path.getPointAtLength(len * 0.5) : { x: 0, y: 0 }; best = { pt: p0, b: { x0: p0.x - w / 2, y0: p0.y - 11, x1: p0.x + w / 2, y1: p0.y + 11 } }; }
        placed.push(best.b); lab.setAttribute('transform', 'translate(' + best.pt.x + ',' + best.pt.y + ')');
        lab.setAttribute('data-edge', eg.getAttribute('data-id')); top.appendChild(lab);
      });
      syncLabels();
    }
    function syncLabels() {
      var top = vp.querySelector('.vdg-labels'); if (!top) return;
      Array.prototype.forEach.call(top.children, function (c) { var eg = gE.querySelector('.vdg-edge[data-id="' + c.getAttribute('data-edge') + '"]'); if (!eg) return; c.classList.toggle('is-on', eg.classList.contains('is-hl') || eg.classList.contains('is-focus') || eg.classList.contains('always-label')); c.classList.toggle('is-dim', eg.classList.contains('is-dim')); });
    }
    function edgeText(e) {
      var a = by[e.from], b = by[e.to];
      var an = a.kind === 'op' ? a.method + ' ' + a.path : a.label, bn = b.kind === 'op' ? b.method + ' ' + b.path : b.label;
      var s = an + ' ' + EDGE_VERB[e.kind] + ' ' + bn;
      if (e.label) s += (e.kind === 'references' || e.kind === 'cycle' ? ' via ' : ', ') + e.label;
      if (e.crossDoc) s += '. Crosses documents.';
      return s;
    }
    function selNeighbours() {
      if (!st.selected) return null;
      var s = new Set([st.selected]);
      st.geo.forEach(function (g) { if (g.e.from === st.selected) s.add(g.e.to); if (g.e.to === st.selected) s.add(g.e.from); });
      return s;
    }
    function refresh() {
      var nb = selNeighbours(), hl = st.highlight;
      Object.keys(nodeEls).forEach(function (id) {
        var g = nodeEls[id], d = g._deco, c = 'vdg-node k-' + by[id].kind;
        if (d && d.cls) c += ' ' + d.cls;
        if (id === st.selected) c += ' is-selected';
        else if (nb && nb.has(id)) c += ' is-nb';
        else if (nb) c += ' is-dim';
        if (hl && hl.has(id)) c += ' is-match'; else if (hl && !nb) c += ' is-dim';
        g.setAttribute('class', c);
        // Name comes from the node's visible text (so it always matches what is shown, WCAG 2.5.3); kind, relationships and state go in the description.
        var dsc = g.querySelector('desc.vdg-desc'); if (!dsc) { dsc = document.createElementNS(NS, 'desc'); dsc.setAttribute('class', 'vdg-desc'); g.insertBefore(dsc, g.firstChild); }
        dsc.textContent = nodeDesc(G, by[id], id === st.selected, st.expanded.has(id));
        g.setAttribute('tabindex', id === (st.focusId || st.selected || firstId()) ? '0' : '-1');
      });
      Array.prototype.forEach.call(gE.children, function (g) {
        var eid = g.getAttribute('data-id'), e = G.edges.filter(function (x) { return x.id === eid; })[0];
        var on = st.selected && (e.from === st.selected || e.to === st.selected);
        g.classList.toggle('is-hl', !!on);
        g.classList.toggle('is-dim', !!(st.selected && !on));
      });
      syncLabels();
    }
    function firstId() { var ids = visibleIds(); return ids[0]; }

    /* view transform */
    function applyView() {
      var v = st.view;
      vp.setAttribute('transform', 'translate(' + v.x + ',' + v.y + ') scale(' + v.k + ')');
      canvas.style.backgroundPosition = v.x + 'px ' + v.y + 'px';
      canvas.style.backgroundSize = (22 * v.k) + 'px ' + (22 * v.k) + 'px';
      if (zoomval) zoomval.textContent = Math.round(v.k * 100) + '%';
      svg.style.setProperty('--inv', String(1 / v.k));
      var lv = opts.fixedLevel || levelOf(v.k);
      if (lv !== st.level) {
        var prev = st.level; st.level = lv; root.setAttribute('data-zoom', lv); if (lvEl) lvEl.textContent = lv.charAt(0).toUpperCase() + lv.slice(1);
        if (lv === 'far') drawClusters();
        if (prev && !st.quiet) announceZoom();
        if (opts.onLevel) opts.onLevel(lv);
      }
      drawMiniView();
      if (opts.hash) { clearTimeout(st.hashT); st.hashT = setTimeout(writeHash, 250); }
    }
    function announceZoom() { clearTimeout(st.annT); st.annT = setTimeout(function () { announce('Zoom ' + Math.round(st.view.k * 100) + '%, ' + LEVELS[st.level] + '.'); }, 350); }
    function writeHash() {
      var c = size(), v = st.view, o = {}; o.z = v.k.toFixed(2); o.cx = Math.round((c.w / 2 - v.x) / v.k); o.cy = Math.round((c.h / 2 - v.y) / v.k); o.sel = st.selected || '';
      VDH.set(o);
    }
    function drawClusters() {
      var groups = {}, L = st.layout, h = '';
      Object.keys(L.pos).forEach(function (id) { var k = clusterKey(by[id]), p = L.pos[id], g = groups[k] || (groups[k] = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9, n: 0, kinds: {} }); g.x0 = Math.min(g.x0, p.x); g.y0 = Math.min(g.y0, p.y); g.x1 = Math.max(g.x1, p.x + p.w); g.y1 = Math.max(g.y1, p.y + p.h); g.n++; g.kinds[by[id].kind] = (g.kinds[by[id].kind] || 0) + 1; });
      var cross = {};
      st.geo.forEach(function (gg) { var a = clusterKey(by[gg.e.from]), b = clusterKey(by[gg.e.to]); if (a !== b) { var key = a + '|' + b; cross[key] = (cross[key] || 0) + 1; } });
      Object.keys(cross).forEach(function (key) {
        var ab = key.split('|'); if (ab[0] > ab[1] && cross[ab[1] + '|' + ab[0]]) return; if (cross[ab[1] + '|' + ab[0]]) cross[key] += cross[ab[1] + '|' + ab[0]];
        ab = key.split('|'); var A = groups[ab[0]], B = groups[ab[1]]; if (!A || !B) return;
        var ax = (A.x0 + A.x1) / 2, ay = (A.y0 + A.y1) / 2, bx = (B.x0 + B.x1) / 2, by2 = (B.y0 + B.y1) / 2;
        h += '<g class="cl-edge"><path d="M' + ax + ',' + ay + ' L' + bx + ',' + by2 + '" marker-end="url(#' + uid + '-m-references)"/><text x="' + (ax + bx) / 2 + '" y="' + (ay + by2) / 2 + '" text-anchor="middle">' + cross[key] + ' refs</text></g>';
      });
      Object.keys(groups).forEach(function (k) {
        var g = groups[k], pad = 30;
        var summary = Object.keys(g.kinds).map(function (kk) { return g.kinds[kk] + ' ' + KIND_NAME[kk].toLowerCase() + (g.kinds[kk] > 1 ? 's' : ''); }).join(', ');
        h += '<g class="cl" data-cluster="' + esc(k) + '" role="button" aria-label="' + esc(clusterName(k) + ', ' + g.n + ' nodes. Zoom in') + '"><rect x="' + (g.x0 - pad) + '" y="' + (g.y0 - pad) + '" width="' + (g.x1 - g.x0 + pad * 2) + '" height="' + (g.y1 - g.y0 + pad * 2) + '"/>' +
          '<text class="cl-name" x="' + (g.x0 + g.x1) / 2 + '" y="' + ((g.y0 + g.y1) / 2) + '" text-anchor="middle">' + esc(clusterName(k)) + '</text>' +
          '<text class="cl-count" x="' + (g.x0 + g.x1) / 2 + '" y="' + ((g.y0 + g.y1) / 2) + '" text-anchor="middle" dy="1.6em">' + g.n + ' nodes</text><title>' + esc(summary) + '</title></g>';
      });
      gC.innerHTML = h; st.clusters = groups;
    }
    gC.addEventListener('click', function (ev) {
      var c = ev.target.closest('.cl'); if (!c) return; var g = st.clusters[c.getAttribute('data-cluster')], cs = size();
      var k = Math.max(1, Math.min(1.4, Math.min(cs.w / (g.x1 - g.x0 + 80), cs.h / (g.y1 - g.y0 + 80))));
      animateView({ k: k, x: cs.w / 2 - (g.x0 + g.x1) / 2 * k, y: cs.h / 2 - (g.y0 + g.y1) / 2 * k });
    });
    function animateView(to) {
      if (reduced) { st.view = to; applyView(); return; }
      var from = { x: st.view.x, y: st.view.y, k: st.view.k }, t0 = performance.now(), dur = 240;
      (function step(now) {
        var t = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - t, 3);
        st.view = { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, k: from.k + (to.k - from.k) * e };
        applyView(); if (t < 1) requestAnimationFrame(step);
      })(t0);
    }
    function size() { return { w: canvas.clientWidth || 800, h: canvas.clientHeight || 500 }; }
    function fitBox(b, c, maxK) {
      // Padding keeps content clear of the overlays: level badge (top right), minimap (bottom left), zoom controls (bottom right).
      var P = opts.fitPads || { t: 44, r: 24, b: opts.controls !== false ? 130 : 24, l: 24 };
      if (c.w < 500) P = { t: 40, r: 12, b: opts.controls !== false ? 124 : 12, l: 12 };
      var aw = Math.max(80, c.w - P.l - P.r), ah = Math.max(80, c.h - P.t - P.b);
      var k = Math.max(0.12, Math.min(aw / Math.max(b.w, 1), ah / Math.max(b.h, 1), maxK));
      return { k: k, x: P.l + (aw - b.w * k) / 2 - b.x * k, y: P.t + (ah - b.h * k) / 2 - b.y * k };
    }
    function neighbourhoodBox() {
      var ids = [st.selected]; st.geo.forEach(function (g) { if (g.e.from === st.selected) ids.push(g.e.to); if (g.e.to === st.selected) ids.push(g.e.from); });
      var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      ids.forEach(function (id) { var p = st.layout.pos[id]; if (!p) return; x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x + p.w); y1 = Math.max(y1, p.y + p.h); });
      return { x: x0 - 16, y: y0 - 16, w: x1 - x0 + 32, h: y1 - y0 + 32 };
    }
    function fitView(animate, force) {
      var b = st.layout.bounds, c = size();
      var to = fitBox(b, c, opts.maxFit || 1.1), k = to.k;
      var minK = opts.minFit == null ? 0.85 : opts.minFit;
      if (!force && k < minK && st.selected && st.layout.pos[st.selected]) {
        // Whole graph is too small to read: fit the selection's 1-hop neighbourhood instead (the minimap shows the rest).
        to = fitBox(neighbourhoodBox(), c, 1.1);
        if (to.k < (opts.minNeighbourFit || 0.6)) {
          // Still too small (narrow screens): keep Working zoom and centre on the selected node.
          var sp = st.layout.pos[st.selected], kk = minK;
          to = { k: kk, x: c.w / 2 - (sp.x + Math.min(sp.w, c.w / kk - 40) / 2) * kk, y: 50 - (sp.y - 10) * kk };
          if (sp.h * kk < c.h - 180) to.y = (c.h - 130 + 44) / 2 - (sp.y + sp.h / 2) * kk;
        }
      }
      if (animate) animateView(to); else { st.view = to; applyView(); }
    }
    function zoomAt(f, cx, cy) {
      var v = st.view, c = size();
      // Never zoom out past ~80% of "fit all": below that the graph is a speck in empty space.
      var lo = st.layout && st.layout.bounds ? Math.max(0.08, Math.min(0.5, 0.8 * fitBox(st.layout.bounds, c, 9).k)) : 0.2;
      var k = Math.max(Math.min(lo, v.k), Math.min(3, v.k * f));
      if (cx == null) { cx = c.w / 2; cy = c.h / 2; }
      st.view = { k: k, x: cx - (cx - v.x) * (k / v.k), y: cy - (cy - v.y) * (k / v.k) }; applyView();
    }
    function zoomKey(f) {
      var id = st.focusId || st.selected, p = id && st.layout.pos[id], v = st.view;
      if (p) zoomAt(f, v.x + (p.x + p.w / 2) * v.k, v.y + (p.y + Math.min(p.h, H) / 2) * v.k); else zoomAt(f);
      announceZoom();
    }
    function zoomToSel() {
      var id = st.selected; if (!id) { announce('Nothing selected. Select a node first.'); return; }
      var p = st.layout.pos[id], c = size(), k = Math.max(1.7, st.view.k);
      if (p.w * k > c.w - 60) k = Math.max(1, (c.w - 60) / p.w);
      animateView({ k: k, x: c.w / 2 - (p.x + p.w / 2) * k, y: c.h / 2 - (p.y + Math.min(p.h, 400) / 2) * k }); announceZoom();
    }
    function resetZoom() {
      var id = st.selected, p = id && st.layout.pos[id], c = size(), b = st.layout.bounds, cx = p ? p.x + p.w / 2 : b.x + b.w / 2, cy = p ? p.y + Math.min(p.h, H) / 2 : b.y + b.h / 2;
      animateView({ k: 1, x: c.w / 2 - cx, y: c.h / 2 - cy }); announceZoom();
    }
    function panBy(dx, dy, animate) { var to = { k: st.view.k, x: st.view.x + dx, y: st.view.y + dy }; if (animate) animateView(to); else { st.view = to; applyView(); } }
    function centerOn(id, animate) {
      var p = st.layout.pos[id]; if (!p) return; var c = size(), k = st.view.k;
      var to = { k: k, x: c.w / 2 - (p.x + p.w / 2) * k, y: c.h / 2 - (p.y + Math.min(p.h, 160) / 2) * k };
      if (animate !== false) animateView(to); else { st.view = to; applyView(); }
    }
    function ensureVisible(id) {
      var p = st.layout.pos[id]; if (!p) return; var v = st.view, c = size(), m = 40;
      var x0 = v.x + p.x * v.k, y0 = v.y + p.y * v.k, x1 = x0 + p.w * v.k, y1 = y0 + Math.min(p.h, 200) * v.k, dx = 0, dy = 0;
      if (x0 < m) dx = m - x0; else if (x1 > c.w - m) dx = Math.max(c.w - m - x1, m - x0);
      if (y0 < m) dy = m - y0; else if (y1 > c.h - m) dy = Math.max(c.h - m - y1, m - y0);
      if (dx || dy) panBy(dx, dy, true);
    }

    /* minimap */
    function drawMini() {
      if (!mini) return;
      var b = st.layout.bounds, pad = 20;
      mini.setAttribute('viewBox', (b.x - pad) + ' ' + (b.y - pad) + ' ' + (b.w + pad * 2) + ' ' + (b.h + pad * 2));
      var h = '';
      Object.keys(st.layout.pos).forEach(function (id) { var p = st.layout.pos[id]; h += '<rect class="mm-node k-' + by[id].kind + (id === st.selected ? ' is-selected' : '') + '" x="' + p.x + '" y="' + p.y + '" width="' + p.w + '" height="' + p.h + '" rx="6"/>'; });
      h += '<rect class="mm-view" x="0" y="0" width="0" height="0"/>';
      mini.innerHTML = h; drawMiniView();
    }
    function drawMiniView() {
      if (!mini) return; var r = mini.querySelector('.mm-view'); if (!r) return;
      var v = st.view, c = size();
      r.setAttribute('x', -v.x / v.k); r.setAttribute('y', -v.y / v.k); r.setAttribute('width', c.w / v.k); r.setAttribute('height', c.h / v.k);
    }
    if (mini) {
      var mdrag = false;
      function miniMove(ev) {
        var pt = mini.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
        var gp = pt.matrixTransform(mini.getScreenCTM().inverse()), c = size();
        st.view = { k: st.view.k, x: c.w / 2 - gp.x * st.view.k, y: c.h / 2 - gp.y * st.view.k }; applyView();
      }
      mini.addEventListener('pointerdown', function (ev) { mdrag = true; mini.setPointerCapture(ev.pointerId); miniMove(ev); });
      mini.addEventListener('pointermove', function (ev) { if (mdrag) miniMove(ev); });
      mini.addEventListener('pointerup', function () { mdrag = false; });
    }

    /* selection & expansion */
    function select(id, o) {
      o = o || {};
      if (id && !by[id]) return;
      if (id && st.visible && !st.visible.has(id)) { if (opts.onHiddenSelect) opts.onHiddenSelect(id); else return; }
      st.selected = id; st.focusId = id || st.focusId; refresh(); drawMini();
      if (id) {
        if (o.center) centerOn(id); else ensureVisible(id);
        if (o.focus) { var g = nodeEls[id]; if (g) g.focus({ preventScroll: true }); }
        var n = by[id]; announce((n.kind === 'op' ? n.method + ' ' + n.path : n.label) + ' selected. Uses ' + VDQ.uses(G, id).length + ', used by ' + VDQ.usedBy(G, id).length + '.');
      }
      if (!o.silent && opts.onSelect) opts.onSelect(id);
    }
    function toggleExpand(id, force) {
      var n = by[id]; if (!n.props || !n.props.length) return;
      var on = force == null ? !st.expanded.has(id) : force;
      if (on) st.expanded.add(id); else st.expanded.delete(id);
      persist(); relayout(true);
      announce((n.label) + (on ? ' expanded, ' + n.props.length + ' fields shown.' : ' collapsed.'));
      if (opts.onExpand) opts.onExpand(id, on);
    }
    function announce(t) { live.textContent = ''; setTimeout(function () { live.textContent = t; }, 30); VDA.push(t); }

    /* tooltip */
    function showTip(e, x, y) {
      var a = by[e.from], b = by[e.to];
      tip.innerHTML = '<strong>' + esc(EDGE_NAME[e.kind]) + '</strong><span>' + esc(edgeText(e)) + '</span>' +
        (e.crossDoc ? '<span class="tip-x">' + esc((window.VD_DATA && VD_DATA.docs[a.doc] ? VD_DATA.docs[a.doc].file : a.doc) + ' to ' + (window.VD_DATA && VD_DATA.docs[b.doc] ? VD_DATA.docs[b.doc].file : b.doc)) + '</span>' : '');
      tip.hidden = false;
      var r = root.getBoundingClientRect(), tw = tip.offsetWidth, th = tip.offsetHeight;
      var lx = Math.min(Math.max(8, x - tw / 2), r.width - tw - 8), ly = y - th - 14; if (ly < 8) ly = y + 18;
      tip.style.left = lx + 'px'; tip.style.top = ly + 'px';
    }
    function hideTip() { tip.hidden = true; }
    function edgeById(id) { for (var i = 0; i < G.edges.length; i++) if (G.edges[i].id === id) return G.edges[i]; }
    function geoById(id) { for (var i = 0; i < st.geo.length; i++) if (st.geo[i].e.id === id) return st.geo[i]; }

    gE.addEventListener('mousemove', function (ev) {
      var g = ev.target.closest('.vdg-edge'); if (!g) return;
      var r = root.getBoundingClientRect(); showTip(edgeById(g.getAttribute('data-id')), ev.clientX - r.left, ev.clientY - r.top);
    });
    gE.addEventListener('mouseleave', hideTip);
    gE.addEventListener('focusin', function (ev) {
      var g = ev.target.closest('.vdg-edge'); if (!g) return;
      var geo = geoById(g.getAttribute('data-id')), v = st.view;
      showTip(geo.e, v.x + geo.mid.x * v.k, v.y + geo.mid.y * v.k);
      g.classList.add('is-focus'); syncLabels();
    });
    gE.addEventListener('focusout', function (ev) { var g = ev.target.closest('.vdg-edge'); if (g) g.classList.remove('is-focus'); hideTip(); syncLabels(); });
    gE.addEventListener('click', function (ev) {
      var g = ev.target.closest('.vdg-edge'); if (!g) return; var e = edgeById(g.getAttribute('data-id'));
      select(e.to === st.selected ? e.from : e.to, { center: true });
    });

    /* pointer: pan, select, expand */
    var drag = null, touches = {}, pinch = null;
    canvas.addEventListener('pointerdown', function (ev) {
      if (ev.pointerType === 'touch') {
        touches[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
        var ids = Object.keys(touches);
        if (ids.length === 2) { var a = touches[ids[0]], b = touches[ids[1]]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), k: st.view.k }; drag = null; return; }
      }
      if (ev.button !== 0) return;
      closeMenu();
      if (ev.target.closest('.vdg-node') || ev.target.closest('.vdg-edge')) return;
      drag = { x: ev.clientX, y: ev.clientY, vx: st.view.x, vy: st.view.y, moved: false };
      canvas.setPointerCapture(ev.pointerId); canvas.classList.add('is-panning');
    });
    canvas.addEventListener('pointermove', function (ev) {
      if (touches[ev.pointerId]) touches[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
      if (pinch) {
        var ids = Object.keys(touches); if (ids.length < 2) return; var a = touches[ids[0]], b = touches[ids[1]], r = canvas.getBoundingClientRect();
        var d = Math.hypot(a.x - b.x, a.y - b.y), target = pinch.k * d / pinch.d;
        zoomAt(target / st.view.k, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top); return;
      }
      if (!drag) return; var dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
      if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
      st.view = { k: st.view.k, x: drag.vx + dx, y: drag.vy + dy }; applyView();
    });
    function endDrag(ev) { if (ev && touches[ev.pointerId]) { delete touches[ev.pointerId]; if (Object.keys(touches).length < 2) pinch = null; } drag = null; canvas.classList.remove('is-panning'); }
    canvas.addEventListener('pointerup', endDrag); canvas.addEventListener('pointercancel', endDrag);
    canvas.addEventListener('wheel', function (ev) {
      ev.preventDefault(); hideTip();
      var r = canvas.getBoundingClientRect();
      var z = wheelZoom(ev);
      if (z) zoomAt(z, ev.clientX - r.left, ev.clientY - r.top);
      else panBy(-(ev.shiftKey ? ev.deltaY : ev.deltaX), -(ev.shiftKey ? 0 : ev.deltaY));
    }, { passive: false });
    gN.addEventListener('click', function (ev) {
      var g = ev.target.closest('.vdg-node'); if (!g) return;
      var row = ev.target.closest('.vdg-row[data-ref]');
      if (row) { select(row.getAttribute('data-ref'), { center: true, focus: true }); return; }
      select(g.getAttribute('data-id'), { focus: true });
    });
    gN.addEventListener('dblclick', function (ev) { var g = ev.target.closest('.vdg-node'); if (g && !ev.target.closest('.vdg-row[data-ref]')) toggleExpand(g.getAttribute('data-id')); });
    gN.addEventListener('contextmenu', function (ev) {
      var g = ev.target.closest('.vdg-node'); if (!g || !opts.menuItems) return; ev.preventDefault();
      var id = g.getAttribute('data-id'); select(id, { focus: true });
      var r = root.getBoundingClientRect(); openMenu(id, ev.clientX - r.left, ev.clientY - r.top);
    });
    gN.addEventListener('focusin', function (ev) { var g = ev.target.closest('.vdg-node'); if (g) { st.focusId = g.getAttribute('data-id'); ensureVisible(st.focusId); } });

    /* keyboard */
    function move(dir) {
      var cur = st.focusId || st.selected || firstId(), p = st.layout.pos[cur]; if (!p) return;
      var cx = p.x + p.w / 2, cy = p.y + Math.min(p.h, H) / 2, best = null, bs = Infinity;
      Object.keys(st.layout.pos).forEach(function (id) {
        if (id === cur) return; var q = st.layout.pos[id], qx = q.x + q.w / 2, qy = q.y + Math.min(q.h, H) / 2;
        var dx = qx - cx, dy = qy - cy, prim, orth;
        if (dir === 'right') { prim = dx; orth = Math.abs(dy); } else if (dir === 'left') { prim = -dx; orth = Math.abs(dy); }
        else if (dir === 'down') { prim = dy; orth = Math.abs(dx); } else { prim = -dy; orth = Math.abs(dx); }
        if (prim <= 4) return; var sc = prim + orth * 2.2; if (sc < bs) { bs = sc; best = id; }
      });
      if (best) select(best, { focus: true });
    }
    function edgesOf(id) { return Array.prototype.filter.call(gE.children, function (g) { var e = edgeById(g.getAttribute('data-id')); return e.from === id || e.to === id; }); }
    root.addEventListener('keydown', function (ev) {
      if (ev.target.closest('.vdg-menu') || ev.target.closest('.vdg-ctrl')) return;
      var k = ev.key, nodeG = ev.target.closest && ev.target.closest('.vdg-node'), edgeG = ev.target.closest && ev.target.closest('.vdg-edge');
      var step = 80;
      if (ev.shiftKey && /^Arrow/.test(k)) {
        ev.preventDefault();
        panBy(k === 'ArrowLeft' ? step : k === 'ArrowRight' ? -step : 0, k === 'ArrowUp' ? step : k === 'ArrowDown' ? -step : 0, true); return;
      }
      if (k === '+' || k === '=') { ev.preventDefault(); zoomKey(1.25); return; }
      if (k === '-' || k === '_' || k === '−') { ev.preventDefault(); zoomKey(1 / 1.25); return; }
      if (k === '0') { ev.preventDefault(); resetZoom(); return; }
      if (k === 'f' || k === 'F') { ev.preventDefault(); fitView(true, true); announceZoom(); return; }
      if (k === 'z' || k === 'Z') { ev.preventDefault(); zoomToSel(); return; }
      if (edgeG) {
        var eid = edgeG.getAttribute('data-id'), e = edgeById(eid);
        if (k === 'Escape' || k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown') { ev.preventDefault(); var g0 = nodeEls[st.selected || e.from]; if (g0) g0.focus(); return; }
        if (k === 'Enter' || k === ' ') { ev.preventDefault(); select(e.to === st.selected ? e.from : e.to, { focus: true, center: true }); return; }
        if (k === ']' || k === '[') { ev.preventDefault(); var list = edgesOf(st.selected || e.from), i = list.indexOf(edgeG); var nx = list[(i + (k === ']' ? 1 : -1) + list.length) % list.length]; if (nx) nx.focus(); return; }
        return;
      }
      if (!nodeG) {
        if (/^Arrow/.test(k)) { ev.preventDefault(); panBy(k === 'ArrowLeft' ? 80 : k === 'ArrowRight' ? -80 : 0, k === 'ArrowUp' ? 80 : k === 'ArrowDown' ? -80 : 0, true); }
        if (k === 'Enter' || k === ' ') { var t = st.selected || firstId(); if (t) { ev.preventDefault(); select(t, { focus: true }); } }
        return;
      }
      var id = nodeG.getAttribute('data-id');
      if (k === 'ArrowRight') { ev.preventDefault(); move('right'); }
      else if (k === 'ArrowLeft') { ev.preventDefault(); move('left'); }
      else if (k === 'ArrowDown') { ev.preventDefault(); move('down'); }
      else if (k === 'ArrowUp') { ev.preventDefault(); move('up'); }
      else if (k === 'Enter') { ev.preventDefault(); if (st.selected !== id) select(id, { focus: true }); toggleExpand(id); setTimeout(function () { if (nodeEls[id]) nodeEls[id].focus({ preventScroll: true }); }, 0); }
      else if (k === ' ') { ev.preventDefault(); select(id, { focus: true }); }
      else if (k === ']' || k === '[') { ev.preventDefault(); if (st.selected !== id) select(id); var es = edgesOf(id); if (es.length) (k === ']' ? es[0] : es[es.length - 1]).focus(); else announce('No relationships.'); }
      else if ((k === 'F10' && ev.shiftKey) || k === 'ContextMenu') {
        ev.preventDefault(); if (!opts.menuItems) return; select(id); var p = st.layout.pos[id], v = st.view; openMenu(id, v.x + (p.x + p.w) * v.k, v.y + p.y * v.k);
      }
      else if (k === 'Escape') { if (opts.onEscape) opts.onEscape(); }
    });

    /* action menu (FR-5) */
    function openMenu(id, x, y) {
      closeMenu(); var items = opts.menuItems(by[id]); if (!items || !items.length) return;
      var m = document.createElement('div'); m.className = 'vdg-menu'; m.setAttribute('role', 'menu'); m.setAttribute('aria-label', 'Actions for ' + by[id].label);
      m.innerHTML = items.map(function (it, i) { return '<button type="button" role="menuitem" tabindex="-1" data-i="' + i + '">' + esc(it.label) + (it.hint ? '<kbd>' + esc(it.hint) + '</kbd>' : '') + '</button>'; }).join('');
      root.appendChild(m);
      var r = root.getBoundingClientRect();
      m.style.left = Math.min(x, r.width - m.offsetWidth - 8) + 'px'; m.style.top = Math.min(y, r.height - m.offsetHeight - 8) + 'px';
      var btns = m.querySelectorAll('button'); btns[0].focus(); st.menu = { el: m, id: id };
      m.addEventListener('keydown', function (ev) {
        var i = Array.prototype.indexOf.call(btns, document.activeElement);
        if (ev.key === 'ArrowDown') { ev.preventDefault(); btns[(i + 1) % btns.length].focus(); }
        else if (ev.key === 'ArrowUp') { ev.preventDefault(); btns[(i - 1 + btns.length) % btns.length].focus(); }
        else if (ev.key === 'Escape' || ev.key === 'Tab') { ev.preventDefault(); closeMenu(true); }
      });
      m.addEventListener('click', function (ev) { var b = ev.target.closest('button'); if (!b) return; var it = items[+b.getAttribute('data-i')]; closeMenu(true); it.action(by[id]); });
    }
    function closeMenu(refocus) {
      if (!st.menu) return; var id = st.menu.id; st.menu.el.remove(); st.menu = null;
      if (refocus && nodeEls[id]) nodeEls[id].focus({ preventScroll: true });
    }
    document.addEventListener('pointerdown', function (ev) { if (st.menu && !st.menu.el.contains(ev.target)) closeMenu(); });

    /* toolbar buttons */
    root.addEventListener('click', function (ev) {
      var b = ev.target.closest('.vdg-btn'); if (!b) return; var a = b.getAttribute('data-act'), s = 120;
      if (a === 'pan-up') panBy(0, s, true); else if (a === 'pan-down') panBy(0, -s, true);
      else if (a === 'pan-left') panBy(s, 0, true); else if (a === 'pan-right') panBy(-s, 0, true);
      else if (a === 'zoom-in') zoomKey(1.25); else if (a === 'zoom-out') zoomKey(1 / 1.25); else if (a === 'fit') { fitView(true, true); announceZoom(); } else if (a === 'zoom-sel') zoomToSel();
    });
    var ro = window.ResizeObserver ? new ResizeObserver(function () { drawMiniView(); }) : null; if (ro) ro.observe(canvas);

    relayout(false);
    st.quiet = true;
    fitView(false);
    if (opts.hash && VDH.get('z')) {
      var hz = parseFloat(VDH.get('z')), hcx = parseFloat(VDH.get('cx')), hcy = parseFloat(VDH.get('cy')), cs0 = size();
      if (hz > 0 && !isNaN(hcx)) { st.view = { k: hz, x: cs0.w / 2 - hcx * hz, y: cs0.h / 2 - hcy * hz }; applyView(); }
    }
    st.quiet = false;
    if (st.selected) { refresh(); }

    var api = {
      graph: G, root: root, svg: svg,
      select: select, toggleExpand: toggleExpand, fit: function (a, force) { fitView(a !== false, force); }, centerOn: centerOn,
      zoomBy: function (f) { zoomAt(f); announceZoom(); }, zoomTo: function (k, id) { var c = size(), p = id ? st.layout.pos[id] : null, b = st.layout.bounds, cx = p ? p.x + p.w / 2 : b.x + b.w / 2, cy = p ? p.y + Math.min(p.h, 300) / 2 : b.y + b.h / 2; animateView({ k: k, x: c.w / 2 - cx * k, y: c.h / 2 - cy * k }); announceZoom(); }, level: function () { return st.level; }, zoomToSelection: function () { zoomToSel(); }, panBy: function (dx, dy) { panBy(dx, dy, true); },
      setVisible: function (ids, o) { st.visible = ids ? new Set(ids) : null; relayout(!(o && o.instant)); if (!(o && o.keepView)) setTimeout(function () { fitView(true); }, reduced ? 0 : 300); },
      setHighlight: function (set) { st.highlight = set && set.size ? set : null; refresh(); },
      setExpanded: function (id, on) { toggleExpand(id, on); },
      expandAll: function (on) { G.nodes.forEach(function (n) { if (n.props && n.props.length) { if (on) st.expanded.add(n.id); else st.expanded.delete(n.id); } }); persist(); relayout(true); },
      redecorate: function () { Object.keys(nodeEls).forEach(drawNode); drawEdges(); refresh(); },
      relayout: function () { relayout(true); },
      focusNode: function (id) { var g = nodeEls[id || st.selected]; if (g) g.focus({ preventScroll: true }); },
      openMenu: function (id) { var p = st.layout.pos[id], v = st.view; if (p) openMenu(id, v.x + (p.x + p.w) * v.k, v.y + p.y * v.k); },
      state: function () { return { selected: st.selected, expanded: new Set(st.expanded), visible: st.visible ? new Set(st.visible) : null, view: st.view }; },
      layout: function () { return st.layout; },
      geometry: function () { return st.geo; },
      visibleIds: visibleIds, visibleEdges: visibleEdges, isExpanded: function (id) { return st.expanded.has(id); },
      update: function () { G._by = indexOf(G); by = G._by; if (st.selected && !by[st.selected]) st.selected = null; relayout(true); },
      screenRect: function (id) { var p = st.layout.pos[id], v = st.view; return p ? { x: v.x + p.x * v.k, y: v.y + p.y * v.k, w: p.w * v.k, h: p.h * v.k, k: v.k } : null; },
      toGraph: function (cx, cy) { var r = canvas.getBoundingClientRect(), v = st.view; return { x: (cx - r.left - v.x) / v.k, y: (cy - r.top - v.y) / v.k }; },
      setGraph: function (g2) { G = g2; G._by = indexOf(G); by = G._by; api.graph = G; Object.keys(nodeEls).forEach(function (id) { nodeEls[id].remove(); delete nodeEls[id]; }); relayout(false); }
    };
    return api;
  }

  /* ------------------------------------------------------------------ static render (nested graphs, thumbnails) */
  function renderStatic(G, o) {
    o = o || {}; G._by = indexOf(G); var by = G._by, ids = G.nodes.map(function (n) { return n.id; }), sizes = {}, ex = new Set(o.expanded || []);
    ids.forEach(function (id) { sizes[id] = nodeSize(by[id], ex.has(id)); });
    G.edges.forEach(function (e) { if (e.from === e.to && sizes[e.from]) sizes[e.from].loop = true; });
    var L = computeLayout(ids, G.edges, sizes), geo = edgeGeometry(L, G.edges, by, ex), h = '', pre = o.prefix || 'st';
    geo.forEach(function (g) { h += '<g class="vdg-edge e-' + g.e.kind + ' ' + (o.edgeCls ? o.edgeCls(g.e) || '' : '') + '"><path class="vdg-line e-' + g.e.kind + '" d="' + g.d + '" marker-end="url(#' + pre + '-m-' + g.e.kind + ')"/></g>'; });
    ids.forEach(function (id) { var p = L.pos[id], d = o.decorate ? o.decorate(by[id]) : null; h += '<g class="vdg-node k-' + by[id].kind + ' ' + (d && d.cls || '') + '" data-id="' + esc(id) + '" transform="translate(' + p.x + ',' + p.y + ')">' + nodeMarkup(by[id], p, ex.has(id), d) + '</g>'; });
    return { svg: h, bounds: L.bounds, layout: L, geo: geo, defs: markerDefs(pre) };
  }
  function markerDefs(pre) {
    return ['references', 'composesWith', 'produces', 'consumes', 'cycle', 'uses', 'async', 'error'].map(function (k) {
      return '<marker id="' + pre + '-m-' + k + '" viewBox="0 -6 12 12" refX="1" refY="0" markerWidth="12" markerHeight="12" markerUnits="userSpaceOnUse" orient="auto">' + markerShape(k, 0, 0) + '</marker>';
    }).join('');
  }

  /* ------------------------------------------------------------------ generic zoom surface (sequence, matrix, timeline, C4 canvas…) */
  function surface(root, o) {
    o = o || {};
    var uid = 'vds' + (++UID), st = { view: { x: 0, y: 0, k: 1 }, level: null, bounds: o.bounds || { x: 0, y: 0, w: 800, h: 600 } };
    root.classList.add('vdg');
    root.innerHTML = '<div class="vdg-canvas" tabindex="0" role="group" aria-roledescription="zoomable diagram" aria-label="' + esc(o.label || 'Diagram') + '. Arrow keys pan, plus and minus zoom, F fits.">' +
      '<svg class="vdg-svg" aria-hidden="' + (o.svgHidden ? 'true' : 'false') + '"><defs>' + markerDefs(uid) + (o.defs || '') + '</defs><g class="vdg-vp"></g></svg></div>' +
      '<div class="vdg-ctrl" role="toolbar" aria-label="Pan and zoom"><div class="vdg-pad">' +
      '<button type="button" class="vdg-btn p-up" data-act="pan-up" aria-label="Pan up"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4,10 L8,6 L12,10"/></svg></button>' +
      '<button type="button" class="vdg-btn p-left" data-act="pan-left" aria-label="Pan left"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10,4 L6,8 L10,12"/></svg></button>' +
      '<button type="button" class="vdg-btn p-fit" data-act="fit" aria-label="Fit to view"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3,6 V3 H6 M10,3 H13 V6 M13,10 V13 H10 M6,13 H3 V10"/></svg></button>' +
      '<button type="button" class="vdg-btn p-right" data-act="pan-right" aria-label="Pan right"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6,4 L10,8 L6,12"/></svg></button>' +
      '<button type="button" class="vdg-btn p-down" data-act="pan-down" aria-label="Pan down"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4,6 L8,10 L12,6"/></svg></button></div>' +
      '<div class="vdg-zoom"><button type="button" class="vdg-btn" data-act="zoom-in" aria-label="Zoom in"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8,3 V13 M3,8 H13"/></svg></button><output class="vdg-zoomval">100%</output>' +
      (o.onZoomSel ? '<button type="button" class="vdg-btn" data-act="zoom-sel" aria-label="Zoom to selection"><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="7" cy="7" r="4"/><path d="M10 10 L14 14 M7 5 V9 M5 7 H9"/></svg></button>' : '') +
      '<button type="button" class="vdg-btn" data-act="zoom-out" aria-label="Zoom out"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3,8 H13"/></svg></button></div></div>' +
      (o.minimap ? '<div class="vdg-mini" aria-hidden="true"><svg></svg></div>' : '') +
      '<div class="vdg-level" aria-hidden="true"><span class="lv-name"></span></div><div class="vdg-live sr-only" aria-live="polite"></div>';
    var canvas = root.querySelector('.vdg-canvas'), svg = root.querySelector('svg'), vp = root.querySelector('.vdg-vp'), live = root.querySelector('.vdg-live'), zv = root.querySelector('.vdg-zoomval'), lvEl = root.querySelector('.lv-name'), mini = root.querySelector('.vdg-mini svg');
    var levelFn = o.levelOf || levelOf;
    function size() { return { w: canvas.clientWidth || 800, h: canvas.clientHeight || 500 }; }
    function announce(t) { live.textContent = ''; setTimeout(function () { live.textContent = t; }, 30); VDA.push(t); }
    function apply() {
      var v = st.view; vp.setAttribute('transform', 'translate(' + v.x + ',' + v.y + ') scale(' + v.k + ')');
      canvas.style.backgroundPosition = v.x + 'px ' + v.y + 'px'; canvas.style.backgroundSize = (22 * v.k) + 'px ' + (22 * v.k) + 'px';
      zv.textContent = Math.round(v.k * 100) + '%'; svg.style.setProperty('--inv', String(1 / v.k));
      var lv = levelFn(v.k); if (lv !== st.level) { var prev = st.level; st.level = lv; root.setAttribute('data-zoom', lv); lvEl.textContent = (o.levelNames && o.levelNames[lv]) || (lv.charAt(0).toUpperCase() + lv.slice(1)); if (o.onLevel) o.onLevel(lv); if (prev) ann(); }
      if (o.onView) o.onView(v);
      if (mini) { var r = mini.querySelector('.mm-view'), c = size(); if (r) { r.setAttribute('x', -v.x / v.k); r.setAttribute('y', -v.y / v.k); r.setAttribute('width', c.w / v.k); r.setAttribute('height', c.h / v.k); } }
      if (o.hash) { clearTimeout(st.hT); st.hT = setTimeout(function () { var c = size(); VDH.set({ z: v.k.toFixed(2), cx: Math.round((c.w / 2 - v.x) / v.k), cy: Math.round((c.h / 2 - v.y) / v.k) }); }, 250); }
    }
    function ann() { clearTimeout(st.aT); st.aT = setTimeout(function () { announce('Zoom ' + Math.round(st.view.k * 100) + '%' + (o.levelText ? ', ' + o.levelText[st.level] : LEVELS[st.level] ? ', ' + LEVELS[st.level] : '') + '.'); }, 350); }
    function anim(to) {
      if (reduced) { st.view = to; apply(); return; }
      var f = { x: st.view.x, y: st.view.y, k: st.view.k }, t0 = performance.now();
      (function step(now) { var t = Math.min(1, (now - t0) / 320), q = 1 - Math.pow(1 - t, 3); st.view = { x: f.x + (to.x - f.x) * q, y: f.y + (to.y - f.y) * q, k: f.k + (to.k - f.k) * q }; apply(); if (t < 1) requestAnimationFrame(step); })(t0);
    }
    function zoomAt(f, cx, cy) { var v = st.view, c = size(), lo = o.minK || 0.15; if (o.minKFit && st.bounds) lo = Math.max(lo, Math.min(0.5, 0.8 * Math.min((c.w - 40) / st.bounds.w, (c.h - 40) / st.bounds.h))); var k = Math.max(Math.min(lo, v.k), Math.min(o.maxK || 8, v.k * f)); if (cx == null) { cx = c.w / 2; cy = c.h / 2; } st.view = { k: k, x: cx - (cx - v.x) * (k / v.k), y: cy - (cy - v.y) * (k / v.k) }; apply(); }
    function fit(animate, b) {
      b = b || st.bounds; var c = size(), pad = o.pad || 30, k = Math.min((c.w - pad * 2) / b.w, (c.h - pad * 2) / b.h, o.maxFit || 1.4);
      var to = { k: k, x: (c.w - b.w * k) / 2 - b.x * k, y: (c.h - b.h * k) / 2 - b.y * k }; if (animate) anim(to); else { st.view = to; apply(); }
    }
    function set(content, bounds) {
      vp.innerHTML = content; if (bounds) st.bounds = bounds;
      if (mini) { var b = st.bounds; mini.setAttribute('viewBox', (b.x - 20) + ' ' + (b.y - 20) + ' ' + (b.w + 40) + ' ' + (b.h + 40)); mini.innerHTML = (o.miniContent ? o.miniContent() : '<rect x="' + b.x + '" y="' + b.y + '" width="' + b.w + '" height="' + b.h + '" class="mm-node"/>') + '<rect class="mm-view"/>'; apply(); }
    }
    if (mini) {
      var md = false;
      function mm(ev) { var pt = mini.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY; var gp = pt.matrixTransform(mini.getScreenCTM().inverse()), c = size(); st.view = { k: st.view.k, x: c.w / 2 - gp.x * st.view.k, y: c.h / 2 - gp.y * st.view.k }; apply(); }
      mini.addEventListener('pointerdown', function (ev) { md = true; mini.setPointerCapture(ev.pointerId); mm(ev); });
      mini.addEventListener('pointermove', function (ev) { if (md) mm(ev); });
      mini.addEventListener('pointerup', function () { md = false; });
    }
    var drag = null, touches = {}, pinch = null;
    canvas.addEventListener('pointerdown', function (ev) {
      if (ev.pointerType === 'touch') { touches[ev.pointerId] = { x: ev.clientX, y: ev.clientY }; var ids = Object.keys(touches); if (ids.length === 2) { var a = touches[ids[0]], b = touches[ids[1]]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), k: st.view.k }; drag = null; return; } }
      if (ev.button !== 0 || (o.noPanOn && ev.target.closest(o.noPanOn))) return;
      drag = { x: ev.clientX, y: ev.clientY, vx: st.view.x, vy: st.view.y }; canvas.setPointerCapture(ev.pointerId); canvas.classList.add('is-panning');
    });
    canvas.addEventListener('pointermove', function (ev) {
      if (touches[ev.pointerId]) touches[ev.pointerId] = { x: ev.clientX, y: ev.clientY };
      if (pinch) { var ids = Object.keys(touches); if (ids.length < 2) return; var a = touches[ids[0]], b = touches[ids[1]], r = canvas.getBoundingClientRect(); zoomAt(pinch.k * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d / st.view.k, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top); return; }
      if (!drag) return; st.view = { k: st.view.k, x: drag.vx + ev.clientX - drag.x, y: drag.vy + ev.clientY - drag.y }; apply();
    });
    function end(ev) { if (touches[ev.pointerId]) { delete touches[ev.pointerId]; if (Object.keys(touches).length < 2) pinch = null; } drag = null; canvas.classList.remove('is-panning'); }
    canvas.addEventListener('pointerup', end); canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('wheel', function (ev) { ev.preventDefault(); var r = canvas.getBoundingClientRect(); var z = wheelZoom(ev); if (z) zoomAt(z, ev.clientX - r.left, ev.clientY - r.top); else { st.view = { k: st.view.k, x: st.view.x - (ev.shiftKey ? ev.deltaY : ev.deltaX), y: st.view.y - (ev.shiftKey ? 0 : ev.deltaY) }; apply(); } }, { passive: false });
    root.addEventListener('keydown', function (ev) {
      if (ev.target.closest('input, select, textarea, .vdg-ctrl') || (o.ownKeys && ev.target.closest(o.ownKeys))) return;
      var k = ev.key, s = 80;
      if (/^Arrow/.test(k)) { ev.preventDefault(); anim({ k: st.view.k, x: st.view.x + (k === 'ArrowLeft' ? s : k === 'ArrowRight' ? -s : 0), y: st.view.y + (k === 'ArrowUp' ? s : k === 'ArrowDown' ? -s : 0) }); }
      else if (k === '+' || k === '=') { ev.preventDefault(); zoomAt(1.25); ann(); }
      else if (k === '-' || k === '_') { ev.preventDefault(); zoomAt(0.8); ann(); }
      else if (k === '0') { ev.preventDefault(); var c = size(), b = st.bounds; anim({ k: 1, x: c.w / 2 - (b.x + b.w / 2), y: c.h / 2 - (b.y + b.h / 2) }); ann(); }
      else if (k === 'f' || k === 'F') { ev.preventDefault(); fit(true); ann(); }
      else if ((k === 'z' || k === 'Z') && o.onZoomSel) { ev.preventDefault(); o.onZoomSel(); }
    });
    root.addEventListener('click', function (ev) {
      var b = ev.target.closest('.vdg-btn'); if (!b) return; var a = b.getAttribute('data-act'), s = 120, v = st.view;
      if (a === 'pan-up') anim({ k: v.k, x: v.x, y: v.y + s }); else if (a === 'pan-down') anim({ k: v.k, x: v.x, y: v.y - s });
      else if (a === 'pan-left') anim({ k: v.k, x: v.x + s, y: v.y }); else if (a === 'pan-right') anim({ k: v.k, x: v.x - s, y: v.y });
      else if (a === 'zoom-in') { zoomAt(1.25); ann(); } else if (a === 'zoom-out') { zoomAt(0.8); ann(); } else if (a === 'fit') { fit(true); ann(); } else if (a === 'zoom-sel' && o.onZoomSel) o.onZoomSel();
    });
    if (o.content) set(o.content, o.bounds);
    fit(false);
    if (o.hash && VDH.get('z')) { var hz = parseFloat(VDH.get('z')), c0 = size(); if (hz > 0) { st.view = { k: hz, x: c0.w / 2 - parseFloat(VDH.get('cx')) * hz, y: c0.h / 2 - parseFloat(VDH.get('cy')) * hz }; apply(); } }
    return {
      set: set, fit: function (a, b) { fit(a !== false, b); }, zoomAt: zoomAt, announce: announce, view: function () { return st.view; }, level: function () { return st.level; },
      zoomToBox: function (b, maxK) { var c = size(), k = Math.min((c.w - 60) / b.w, (c.h - 60) / b.h, maxK || 4); anim({ k: k, x: c.w / 2 - (b.x + b.w / 2) * k, y: c.h / 2 - (b.y + b.h / 2) * k }); ann(); },
      root: root, svg: svg, viewport: vp, uid: uid
    };
  }

  /* ------------------------------------------------------------------ a11y kit: ? shortcuts overlay + screen-reader log (every page) */
  function a11yKit(host, extraKeys) {
    var keys = [['Tab', 'Move into the graph or to the next control'], ['Arrow keys', 'On a node: move to the nearest node. On the canvas: pan'], ['Shift + arrows', 'Pan'], ['+ / −', 'Zoom in or out, keeping the focused node in place'], ['0', 'Reset zoom to 100%'], ['F', 'Fit everything'], ['Z', 'Zoom to the selection'], ['Enter', 'Expand or collapse a node’s fields'], ['] and [', 'Step through a node’s relationships'], ['Shift + F10', 'Open the node’s action menu'], ['⌘K / Ctrl+K', 'Search'], ['?', 'Show this list']].concat(extraKeys || []);
    var wrap = document.createElement('span'); wrap.className = 'a11y-kit';
    wrap.innerHTML = '<button type="button" class="btn ghost" data-kit="keys" aria-haspopup="dialog" title="Keyboard shortcuts (?)">?<span class="sr-only"> Keyboard shortcuts</span></button>' +
      '<button type="button" class="btn ghost" data-kit="log" aria-pressed="false" aria-controls="srLog" title="Show what a screen reader announces">SR log</button>';
    host.appendChild(wrap);
    var dlg = document.createElement('dialog'); dlg.className = 'kbd-dialog'; dlg.setAttribute('aria-labelledby', 'kbdH');
    dlg.innerHTML = '<form method="dialog"><header><div class="eyebrow">Keyboard</div><h2 id="kbdH">Shortcuts</h2></header><dl class="kbd-list">' + keys.map(function (k) { return '<dt><kbd>' + esc(k[0]) + '</kbd></dt><dd>' + esc(k[1]) + '</dd>'; }).join('') + '</dl><div class="dfoot"><button class="btn primary" value="ok">Close</button></div></form>';
    document.body.appendChild(dlg);
    var log = document.createElement('aside'); log.id = 'srLog'; log.className = 'sr-log'; log.hidden = true; log.setAttribute('aria-label', 'Screen reader announcements');
    document.body.appendChild(log);
    function draw() { log.innerHTML = '<header><span class="eyebrow">Screen reader hears</span><button type="button" class="btn ghost" data-kit="close" aria-label="Close log">×</button></header><ol>' + (VDA.items.length ? VDA.items.map(function (i) { return '<li><time>' + i.at.toTimeString().slice(0, 8) + '</time> ' + esc(i.t) + '</li>'; }).join('') : '<li class="muted">Nothing announced yet. Select a node or zoom.</li>') + '</ol>'; }
    VDA.listeners.push(function () { if (!log.hidden) draw(); });
    function toggleLog(on) { log.hidden = !on; wrap.querySelector('[data-kit="log"]').setAttribute('aria-pressed', on ? 'true' : 'false'); if (on) draw(); }
    document.addEventListener('click', function (ev) { var b = ev.target.closest('[data-kit]'); if (!b) return; var k = b.getAttribute('data-kit'); if (k === 'keys') dlg.showModal(); if (k === 'log') toggleLog(log.hidden); if (k === 'close') toggleLog(false); });
    document.addEventListener('keydown', function (ev) { if (ev.key === '?' && !ev.target.closest('input, textarea, select, [contenteditable]')) { ev.preventDefault(); if (!dlg.open) dlg.showModal(); } });
  }

  /* ------------------------------------------------------------------ mobile panes: at <= 860px show one region at a time (WCAG 1.4.10 reflow) */
  function mobilePanes(host, panes, initial, onChange) {
    var bar = document.createElement('nav'); bar.className = 'mpanes'; bar.setAttribute('aria-label', 'Panels');
    bar.innerHTML = panes.map(function (p) { return '<button type="button" data-mp="' + p[0] + '">' + esc(p[1]) + '</button>'; }).join('');
    host.appendChild(bar);
    function set(id) {
      document.body.setAttribute('data-mpane', id);
      Array.prototype.forEach.call(document.querySelectorAll('[data-pane]'), function (el) { el.classList.toggle('pane-on', el.getAttribute('data-pane').split(' ').indexOf(id) >= 0); });
      Array.prototype.forEach.call(bar.children, function (b) { b.setAttribute('aria-current', b.getAttribute('data-mp') === id ? 'true' : 'false'); });
      if (onChange) onChange(id);
      window.dispatchEvent(new Event('resize'));
    }
    bar.addEventListener('click', function (ev) { var b = ev.target.closest('[data-mp]'); if (b) set(b.getAttribute('data-mp')); });
    set(initial || panes[0][0]);
    return { set: set };
  }

  /* ------------------------------------------------------------------ workspace switcher (header) */
  function workspaceSwitcher(host, current, onChange) {
    var W = window.VD_WORKSPACES || {};
    var s = document.createElement('label'); s.className = 'ws-switch';
    s.innerHTML = '<span class="sr-only">Workspace</span><select class="input">' + Object.keys(W).map(function (k) { return '<option value="' + k + '"' + (k === current ? ' selected' : '') + '>' + esc(W[k].title) + (W[k].style ? ' (' + esc(W[k].style) + ')' : '') + '</option>'; }).join('') + '</select>';
    host.appendChild(s);
    s.querySelector('select').addEventListener('change', function (ev) { VDH.set({ ws: ev.target.value, sel: null, z: null, cx: null, cy: null }); onChange(ev.target.value); });
    return s.querySelector('select');
  }

  /* ------------------------------------------------------------------ list view (NFR-2 equivalent) */
  function listView(el, G, o) {
    o = o || {}; var by = G._by || (G._by = indexOf(G)), vis = o.visible ? new Set(o.visible) : null;
    var groups = [['op', 'Operations'], ['channel', 'Channels'], ['message', 'Messages'], ['schema', 'Schemas'], ['branch', 'Compositions']];
    function nm(n) { return n.kind === 'op' ? n.method + ' ' + n.path : n.label; }
    var h = '<p class="list-intro">Every node and relationship in the graph, as a list. Choose a name to select it.</p>';
    groups.forEach(function (gp) {
      var ns = G.nodes.filter(function (n) { return n.kind === gp[0] && (!vis || vis.has(n.id)); }); if (!ns.length) return;
      h += '<h3 class="list-h">' + gp[1] + ' <span class="count">(' + ns.length + ')</span></h3><ul class="list-nodes">';
      ns.forEach(function (n) {
        var uses = VDQ.uses(G, n.id).filter(function (e) { return !vis || vis.has(e.to); }), usedBy = VDQ.usedBy(G, n.id).filter(function (e) { return !vis || vis.has(e.from); });
        h += '<li class="' + (n.id === o.selected ? 'is-selected' : '') + '">' + kindIcon(n.kind) + ' <button type="button" class="linkish" data-sel="' + n.id + '"' + (n.id === o.selected ? ' aria-current="true"' : '') + '>' + esc(nm(n)) + '</button> <span class="muted">' + KIND_NAME[n.kind] + '</span>';
        if (uses.length) h += '<div class="rel"><span class="rel-k">Uses</span> ' + uses.map(function (e) { return '<button type="button" class="chip" data-sel="' + e.to + '">' + esc(nm(by[e.to])) + '</button><span class="muted"> ' + esc(EDGE_NAME[e.kind] + (e.label ? ', ' + e.label : '')) + '</span>'; }).join('; ') + '</div>';
        if (usedBy.length) h += '<div class="rel"><span class="rel-k">Used by</span> ' + usedBy.map(function (e) { return '<button type="button" class="chip" data-sel="' + e.from + '">' + esc(nm(by[e.from])) + '</button>'; }).join(' ') + '</div>';
        h += '</li>';
      });
      h += '</ul>';
    });
    el.innerHTML = h;
    el.onclick = function (ev) { var b = ev.target.closest('[data-sel]'); if (b && o.onSelect) o.onSelect(b.getAttribute('data-sel')); };
  }

  /* ------------------------------------------------------------------ exporters (Section 16) */
  // Light-theme token values (tokens.css) so exported files look the same in any tool.
  var PAL = {
    op: { fill: '#E4EDF5', stroke: '#1769AA' }, channel: { fill: '#EDE8F3', stroke: '#6A4C93' }, message: { fill: '#E5F0E9', stroke: '#2E7D4F' },
    schema: { fill: '#FBF9F4', stroke: '#18313F' }, branch: { fill: '#F2ECDD', stroke: '#8B6915' },
    edge: { references: '#1769AA', composesWith: '#8B6915', produces: '#2E7D4F', consumes: '#2E7D4F', cycle: '#5F676E' }, ink: '#263238', muted: '#5F676E', paper: '#FBF9F4'
  };
  function nm(n) { return n.kind === 'op' ? n.method + ' ' + n.path : n.label; }
  function sid(id) { return id.replace(/[^A-Za-z0-9_]/g, '_'); }
  function xml(s) { return esc(s).replace(/\n/g, '&#10;'); }
  function stamp(meta) { return 'Generated by Topologue from ' + meta.source + ' at ' + meta.generatedAt; }
  var VDX = {
    palette: PAL,
    mermaid: function (nodes, edges, meta) {
      var l = ['%% ' + stamp(meta), '%% Layout is computed by Mermaid, not Topologue.', 'flowchart LR'];
      nodes.forEach(function (n) {
        var t = '"' + nm(n).replace(/"/g, "'") + (meta.expanded && meta.expanded.has(n.id) && n.props ? '<br/>' + n.props.map(function (p) { return (p.required ? '* ' : '') + p.name + ': ' + p.type.replace(/"/g, "'"); }).join('<br/>') : '') + '"';
        var s = n.kind === 'op' ? '([' + t + '])' : n.kind === 'channel' ? '[/' + t + '/]' : n.kind === 'message' ? '>' + t + ']' : n.kind === 'branch' ? '{' + t + '}' : '[' + t + ']';
        l.push('  ' + sid(n.id) + s);
      });
      edges.forEach(function (e) {
        var lab = (e.kind === 'references' ? '$ref ' : e.kind === 'cycle' ? 'cycle ' : e.kind === 'composesWith' ? '' : e.kind + ' ') + (e.label || '');
        var arrow = e.kind === 'produces' ? '==>' : e.kind === 'consumes' ? '-.->' : e.kind === 'composesWith' ? '-.->' : '-->';
        l.push('  ' + sid(e.from) + ' ' + arrow + '|"' + lab.trim().replace(/"/g, "'") + '"| ' + sid(e.to));
      });
      ['op', 'channel', 'message', 'schema', 'branch'].forEach(function (k) {
        var ids = nodes.filter(function (n) { return n.kind === k; }).map(function (n) { return sid(n.id); });
        if (!ids.length) return;
        l.push('  classDef ' + k + ' fill:' + PAL[k].fill + ',stroke:' + PAL[k].stroke + ',color:' + PAL.ink);
        l.push('  class ' + ids.join(',') + ' ' + k);
      });
      if (meta.legend) l.push('  subgraph Legend', '    L1([Operation]):::op', '    L2[/Channel/]:::channel', '    L3>Message]:::message', '    L4[Schema]:::schema', '    L5{oneOf}:::branch', '  end');
      return l.join('\n') + '\n';
    },
    mermaidClass: function (nodes, edges, meta) {
      var l = ['%% ' + stamp(meta), 'classDiagram'];
      nodes.forEach(function (n) {
        if (n.kind === 'branch') { l.push('  class ' + sid(n.id) + ' {', '    <<oneOf>>', '  }'); return; }
        l.push('  class ' + sid(n.id) + '["' + nm(n) + '"] {');
        l.push('    <<' + KIND_NAME[n.kind] + '>>');
        (n.props || []).forEach(function (p) { l.push('    +' + p.type.replace(/[\[\]"]/g, function (c) { return c === '"' ? "'" : c === '[' ? '~' : '~'; }).replace(/~~$/, '[]') + ' ' + p.name); });
        l.push('  }');
      });
      edges.forEach(function (e) {
        var rel = e.kind === 'composesWith' ? '..>' : e.kind === 'produces' ? '-->' : e.kind === 'consumes' ? '..>' : '-->';
        l.push('  ' + sid(e.from) + ' ' + rel + ' ' + sid(e.to) + ' : ' + (e.kind === 'references' ? '' : e.kind + ' ') + (e.label || ''));
      });
      return l.join('\n') + '\n';
    },
    plantuml: function (nodes, edges, meta) {
      var l = ['@startuml', "' " + stamp(meta), 'left to right direction', 'hide empty members'];
      var st = { op: '<<Operation>> #EAF0FC', channel: '<<Channel>> #E3F4F1', message: '<<Message>> #FBF0DE', schema: '<<Schema>> #F1EBFA', branch: '<<oneOf>> #EDF0F4' };
      nodes.forEach(function (n) {
        l.push('class "' + nm(n) + '" as ' + sid(n.id) + ' ' + st[n.kind] + ' {');
        (n.props || []).forEach(function (p) { l.push('  ' + (p.required ? '+' : '~') + p.name + ' : ' + p.type.replace(/"/g, "'")); });
        l.push('}');
      });
      edges.forEach(function (e) { l.push(sid(e.from) + (e.kind === 'composesWith' ? ' ..|> ' : e.kind === 'consumes' ? ' ..> ' : ' --> ') + sid(e.to) + ' : ' + e.kind + (e.label ? ' ' + e.label : '')); });
      if (meta.legend) l.push('legend right', 'Solid: $ref, produces | Dashed: oneOf, consumes', 'endlegend');
      l.push('@enduml'); return l.join('\n') + '\n';
    },
    d2: function (nodes, edges, meta) {
      var l = ['# ' + stamp(meta), 'direction: right'];
      var sh = { op: 'oval', channel: 'queue', message: 'page', schema: 'rectangle', branch: 'diamond' };
      nodes.forEach(function (n) { l.push(sid(n.id) + ': "' + nm(n) + '" {', '  shape: ' + sh[n.kind], '  style.fill: "' + PAL[n.kind].fill + '"', '  style.stroke: "' + PAL[n.kind].stroke + '"', '}'); });
      edges.forEach(function (e) { l.push(sid(e.from) + ' -> ' + sid(e.to) + ': "' + e.kind + (e.label ? ' ' + e.label : '') + '"' + (e.kind === 'composesWith' || e.kind === 'consumes' ? ' {style.stroke-dash: 4}' : '')); });
      return l.join('\n') + '\n';
    },
    dot: function (nodes, edges, meta) {
      var l = ['// ' + stamp(meta), 'digraph VisualDocs {', '  rankdir=LR; node [fontname="Helvetica", fontsize=11]; edge [fontname="Helvetica", fontsize=9];'];
      var sh = { op: 'box, style="rounded,filled"', channel: 'cds, style=filled', message: 'note, style=filled', schema: 'box, style=filled', branch: 'diamond, style=filled' };
      nodes.forEach(function (n) { l.push('  ' + sid(n.id) + ' [label="' + nm(n) + '", shape=' + sh[n.kind] + ', fillcolor="' + PAL[n.kind].fill + '", color="' + PAL[n.kind].stroke + '", tooltip="' + n.pointer + '"];'); });
      edges.forEach(function (e) { l.push('  ' + sid(e.from) + ' -> ' + sid(e.to) + ' [label="' + e.kind + (e.label ? ' ' + e.label.replace(/"/g, "'") : '') + '", color="' + PAL.edge[e.kind] + '"' + (e.kind === 'composesWith' || e.kind === 'consumes' ? ', style=dashed' : '') + (e.kind === 'cycle' ? ', constraint=false' : '') + '];'); });
      l.push('}'); return l.join('\n') + '\n';
    },
    graphml: function (nodes, edges, meta, docs) {
      var l = ['<?xml version="1.0" encoding="UTF-8"?>', '<!-- ' + stamp(meta) + ' -->', '<graphml xmlns="http://graphml.graphdrawing.org/xmlns">',
        '  <key id="label" for="node" attr.name="label" attr.type="string"/>', '  <key id="kind" for="all" attr.name="kind" attr.type="string"/>',
        '  <key id="source" for="node" attr.name="sourceFile" attr.type="string"/>', '  <key id="pointer" for="node" attr.name="jsonPointer" attr.type="string"/>',
        '  <graph id="G" edgedefault="directed">'];
      nodes.forEach(function (n) { l.push('    <node id="' + xml(n.id) + '"><data key="label">' + xml(nm(n)) + '</data><data key="kind">' + n.kind + '</data><data key="source">' + xml(docs[n.doc].file) + '</data><data key="pointer">' + xml(n.pointer) + '</data></node>'); });
      edges.forEach(function (e) { l.push('    <edge id="' + e.id + '" source="' + xml(e.from) + '" target="' + xml(e.to) + '"><data key="kind">' + e.kind + '</data></edge>'); });
      l.push('  </graph>', '</graphml>'); return l.join('\n') + '\n';
    },
    json: function (nodes, edges, meta, docs) {
      return JSON.stringify({ generator: 'topologue', source: meta.source, generatedAt: meta.generatedAt,
        nodes: nodes.map(function (n) { var p = meta.layout && meta.layout.pos[n.id]; return { id: n.id, kind: n.kind, label: nm(n), sourceFile: docs[n.doc].file, pointer: n.pointer, position: p ? { x: Math.round(p.x), y: Math.round(p.y), w: p.w, h: p.h } : undefined }; }),
        edges: edges.map(function (e) { return { id: e.id, kind: e.kind, from: e.from, to: e.to, label: e.label }; }) }, null, 2) + '\n';
    },
    drawio: function (nodes, edges, meta, docs) {
      var L = meta.layout, ox = -L.bounds.x + 40, oy = -L.bounds.y + 40;
      var sty = {
        op: 'rounded=1;arcSize=40;whiteSpace=wrap;html=1;fillColor=#E4EDF5;strokeColor=#1769AA;fontColor=#263238;fontFamily=Space Grotesk;fontSize=12;align=left;spacingLeft=8;verticalAlign=top;',
        channel: 'shape=hexagon;perimeter=hexagonPerimeter2;size=12;fixedSize=1;whiteSpace=wrap;html=1;fillColor=#EDE8F3;strokeColor=#6A4C93;fontColor=#263238;fontFamily=Space Grotesk;fontSize=12;',
        message: 'shape=card;flipH=1;size=14;whiteSpace=wrap;html=1;fillColor=#E5F0E9;strokeColor=#2E7D4F;fontColor=#263238;fontFamily=Space Grotesk;fontSize=12;align=left;spacingLeft=8;verticalAlign=top;',
        schema: 'rounded=0;whiteSpace=wrap;html=1;fillColor=#FBF9F4;strokeColor=#18313F;fontColor=#263238;fontFamily=Space Grotesk;fontSize=12;align=left;spacingLeft=8;verticalAlign=top;',
        branch: 'rhombus;whiteSpace=wrap;html=1;fillColor=#F2ECDD;strokeColor=#8B6915;fontColor=#263238;fontFamily=Space Grotesk;fontSize=11;'
      };
      var esty = {
        references: 'endArrow=block;endFill=1;strokeColor=#1769AA;',
        composesWith: 'endArrow=block;endFill=0;dashed=1;dashPattern=8 4;strokeColor=#8B6915;',
        produces: 'endArrow=open;strokeWidth=2;strokeColor=#2E7D4F;',
        consumes: 'endArrow=oval;endFill=1;dashed=1;dashPattern=2 3;strokeWidth=2;strokeColor=#2E7D4F;',
        cycle: 'endArrow=block;endFill=1;dashed=1;dashPattern=8 3 2 3;strokeColor=#5F676E;'
      };
      var o = ['<?xml version="1.0" encoding="UTF-8"?>', '<!-- ' + xml(stamp(meta)) + ' -->',
        '<mxfile host="topologue" agent="Topologue mockup exporter" version="24.0.0">',
        '  <diagram id="vd-' + sid(meta.title) + '" name="' + xml(meta.title) + '">',
        '    <mxGraphModel dx="1200" dy="800" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="' + Math.ceil(L.bounds.w + 120) + '" pageHeight="' + Math.ceil(L.bounds.h + 260) + '" math="0" shadow="0">',
        '      <root>', '        <mxCell id="0"/>', '        <mxCell id="1" parent="0"/>'];
      nodes.forEach(function (n) {
        var p = L.pos[n.id], label = n.kind === 'op' ? '<b>' + esc(n.method) + '</b> ' + esc(n.path) : '<b>' + esc(n.label) + '</b>';
        if (meta.expanded && meta.expanded.has(n.id) && n.props) label += '<hr>' + n.props.map(function (pr) { return (pr.required ? '&#9679; ' : '') + esc(pr.name) + ': <i>' + esc(pr.type) + '</i>'; }).join('<br>');
        var md = meta.includeMeta ? ' vd_id="' + xml(n.id) + '" vd_kind="' + n.kind + '" vd_source="' + xml(docs[n.doc].file) + '" vd_pointer="' + xml(n.pointer) + '" link="' + xml('topologue://' + docs[n.doc].file + n.pointer) + '"' : '';
        o.push('        <object id="' + xml(n.id) + '" label="' + xml(label) + '"' + md + '>');
        o.push('          <mxCell style="' + sty[n.kind] + '" vertex="1" parent="1">');
        o.push('            <mxGeometry x="' + Math.round(p.x + ox) + '" y="' + Math.round(p.y + oy) + '" width="' + p.w + '" height="' + p.h + '" as="geometry"/>');
        o.push('          </mxCell>', '        </object>');
      });
      edges.forEach(function (e) {
        var pts = (L.chains[e.id] || []).map(function (c) { return '<mxPoint x="' + Math.round(c.x1 + ox) + '" y="' + Math.round(c.y + oy) + '"/><mxPoint x="' + Math.round(c.x2 + ox) + '" y="' + Math.round(c.y + oy) + '"/>'; }).join('');
        var style = esty[e.kind] + (e.from === e.to ? 'edgeStyle=orthogonalEdgeStyle;loop=1;' : 'curved=1;') + 'html=1;fontSize=10;fontColor=#5F676E;';
        o.push('        <mxCell id="' + e.id + '" value="' + xml(e.kind + (e.label ? ': ' + e.label : '')) + '" style="' + style + '" edge="1" parent="1" source="' + xml(e.from) + '" target="' + xml(e.to) + '">');
        o.push('          <mxGeometry relative="1" as="geometry">' + (pts ? '<Array as="points">' + pts + '</Array>' : '') + '</mxGeometry>', '        </mxCell>');
      });
      var ly = Math.round(L.bounds.h + oy + 50);
      if (meta.legend) {
        o.push('        <mxCell id="legend" value="Legend" style="swimlane;startSize=24;fillColor=#FFFFFF;strokeColor=#D5DBE3;fontStyle=1;html=1;" vertex="1" parent="1"><mxGeometry x="40" y="' + ly + '" width="760" height="90" as="geometry"/></mxCell>');
        ['op', 'channel', 'message', 'schema', 'branch'].forEach(function (k, i) {
          o.push('        <mxCell id="legend-' + k + '" value="' + KIND_NAME[k] + '" style="' + sty[k].replace('verticalAlign=top;', 'verticalAlign=middle;') + '" vertex="1" parent="legend"><mxGeometry x="' + (12 + i * 148) + '" y="36" width="' + (k === 'branch' ? 44 : 130) + '" height="40" as="geometry"/></mxCell>');
        });
      }
      o.push('        <mxCell id="footer" value="' + xml(stamp(meta)) + '" style="text;html=1;fontSize=10;fontColor=#5F676E;align=left;" vertex="1" parent="1"><mxGeometry x="40" y="' + (ly + (meta.legend ? 100 : 0)) + '" width="600" height="20" as="geometry"/></mxCell>');
      o.push('      </root>', '    </mxGraphModel>', '  </diagram>', '</mxfile>');
      return o.join('\n') + '\n';
    },
    excalidraw: function (nodes, edges, meta) {
      var L = meta.layout, els = [], seed = 1;
      function base(type, x, y, w, h, extra) { var o = { id: type + '-' + (seed), type: type, x: x, y: y, width: w, height: h, angle: 0, strokeColor: '#18202C', backgroundColor: 'transparent', fillStyle: 'hachure', strokeWidth: 1, strokeStyle: 'solid', roughness: 1, opacity: 100, seed: seed++, version: 1, isDeleted: false, groupIds: [], boundElements: null, locked: false }; for (var k in extra) o[k] = extra[k]; return o; }
      nodes.forEach(function (n) {
        var p = L.pos[n.id], t = n.kind === 'branch' ? 'diamond' : n.kind === 'op' ? 'ellipse' : 'rectangle';
        var shape = base(t, p.x, p.y, p.w, p.h, { id: 'n-' + n.id, strokeColor: PAL[n.kind].stroke, backgroundColor: PAL[n.kind].fill, customData: { irId: n.id, kind: n.kind, pointer: n.pointer } });
        els.push(shape);
        els.push(base('text', p.x + 10, p.y + 14, p.w - 20, 20, { text: nm(n), fontSize: 16, fontFamily: 3, textAlign: 'left', verticalAlign: 'top', containerId: null, originalText: nm(n), lineHeight: 1.25, baseline: 14 }));
      });
      (meta.geometry || []).forEach(function (g) {
        var pts = g.pts || [{ x: g.mid.x - 20, y: g.mid.y }, { x: g.mid.x + 20, y: g.mid.y }], x0 = pts[0].x, y0 = pts[0].y;
        els.push(base('arrow', x0, y0, 1, 1, { id: 'e-' + g.e.id, strokeColor: PAL.edge[g.e.kind], strokeStyle: g.e.kind === 'composesWith' || g.e.kind === 'consumes' ? 'dashed' : 'solid', points: pts.map(function (p) { return [p.x - x0, p.y - y0]; }), startBinding: { elementId: 'n-' + g.e.from, focus: 0, gap: 4 }, endBinding: { elementId: 'n-' + g.e.to, focus: 0, gap: 4 }, endArrowhead: 'arrow', startArrowhead: null }));
      });
      return JSON.stringify({ type: 'excalidraw', version: 2, source: 'topologue', elements: els, appState: { viewBackgroundColor: '#ffffff' }, files: {} }, null, 2) + '\n';
    },
    svg: function (nodes, edges, meta, docs) {
      var L = meta.layout, geo = meta.geometry, pad = 30, legendH = meta.legend ? 70 : 0;
      var W = Math.ceil(L.bounds.w + pad * 2 + 60), Hh = Math.ceil(L.bounds.h + pad * 2 + legendH + 24);
      var ox = -L.bounds.x + pad, oy = -L.bounds.y + pad;
      var font = 'font-family="Space Grotesk, Helvetica, Arial, sans-serif"';
      var s = ['<?xml version="1.0" encoding="UTF-8"?>', '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + Hh + '" viewBox="0 0 ' + W + ' ' + Hh + '" role="img" aria-labelledby="t d">',
        '<title id="t">' + esc(meta.title) + '</title>', '<desc id="d">' + esc(stamp(meta)) + '. ' + nodes.length + ' nodes, ' + edges.length + ' relationships.</desc>',
        '<rect width="100%" height="100%" fill="' + PAL.paper + '"/>', '<defs>'];
      ['references', 'composesWith', 'produces', 'consumes', 'cycle'].forEach(function (k) {
        var c = PAL.edge[k], sh = markerShape(k, 0, 0).replace(/class="[^"]*"/, k === 'produces' ? 'stroke="' + c + '" stroke-width="1.6"' : k === 'composesWith' ? 'fill="#FFFFFF" stroke="' + c + '" stroke-width="1.4"' : 'fill="' + c + '"');
        s.push('<marker id="m-' + k + '" viewBox="0 -6 12 12" refX="1" refY="0" markerWidth="12" markerHeight="12" markerUnits="userSpaceOnUse" orient="auto">' + sh + '</marker>');
      });
      s.push('</defs>', '<g transform="translate(' + ox + ',' + oy + ')">');
      var dash = { references: '', composesWith: ' stroke-dasharray="7 4"', produces: '', consumes: ' stroke-dasharray="2 3"', cycle: ' stroke-dasharray="7 3 2 3"' };
      geo.forEach(function (g) {
        s.push('<path d="' + g.d + '" fill="none" stroke="' + PAL.edge[g.e.kind] + '" stroke-width="' + (g.e.kind === 'produces' || g.e.kind === 'consumes' ? 2 : 1.5) + '"' + dash[g.e.kind] + ' marker-end="url(#m-' + g.e.kind + ')"><title>' + esc(g.e.from + ' ' + EDGE_VERB[g.e.kind] + ' ' + g.e.to + (g.e.label ? ' (' + g.e.label + ')' : '')) + '</title></path>');
      });
      nodes.forEach(function (n) {
        var p = L.pos[n.id], c = PAL[n.kind], ex = meta.expanded && meta.expanded.has(n.id) && n.props;
        s.push('<g transform="translate(' + p.x + ',' + p.y + ')" data-ir-id="' + esc(n.id) + '"><title>' + esc(KIND_NAME[n.kind] + ' ' + nm(n)) + '</title><desc>' + esc(docs[n.doc].file + n.pointer) + '</desc>');
        s.push('<path d="' + shapePath(n.kind, p.w, p.h) + '" fill="' + c.fill + '" stroke="' + c.stroke + '" stroke-width="1.5"/>');
        if (n.kind === 'branch') s.push('<text x="32" y="36" text-anchor="middle" ' + font + ' font-size="11" font-weight="700" fill="' + PAL.ink + '">' + esc(n.label) + '</text>');
        else {
          s.push('<text x="14" y="22" ' + font + ' font-size="13" font-weight="700" fill="' + PAL.ink + '">' + esc(nm(n)) + '</text>');
          s.push('<text x="14" y="39" ' + font + ' font-size="11" fill="' + PAL.muted + '">' + esc(metaText(n)) + '</text>');
          if (ex) n.props.forEach(function (pr, i) {
            var ry = H + ROWPAD + i * ROW + 14;
            s.push('<text x="14" y="' + ry + '" ' + font + ' font-size="11.5" fill="' + PAL.ink + '">' + (pr.required ? '● ' : '') + esc(pr.name) + '</text><text x="' + (p.w - 12) + '" y="' + ry + '" text-anchor="end" ' + font + ' font-size="11.5" fill="' + (pr.ref ? c.stroke : PAL.muted) + '">' + esc(pr.type) + '</text>');
          });
        }
        s.push('</g>');
      });
      s.push('</g>');
      var ly = Hh - legendH - 18;
      if (meta.legend) {
        s.push('<g transform="translate(' + pad + ',' + ly + ')" ' + font + ' font-size="11" fill="' + PAL.ink + '"><text font-weight="700">Legend</text>');
        ['op', 'channel', 'message', 'schema', 'branch'].forEach(function (k, i) { s.push('<g transform="translate(' + (i * 120) + ',12)"><rect width="16" height="12" rx="3" fill="' + PAL[k].fill + '" stroke="' + PAL[k].stroke + '"/><text x="22" y="10">' + KIND_NAME[k] + '</text></g>'); });
        ['references', 'composesWith', 'produces', 'consumes', 'cycle'].forEach(function (k, i) { s.push('<g transform="translate(' + (i * 120) + ',38)"><path d="M0,6 H18" stroke="' + PAL.edge[k] + '" stroke-width="2"' + dash[k] + '/><text x="24" y="10">' + k + '</text></g>'); });
        s.push('</g>');
      }
      s.push('<text x="' + pad + '" y="' + (Hh - 8) + '" ' + font + ' font-size="10" fill="' + PAL.muted + '">' + esc(stamp(meta)) + '</text>', '</svg>');
      return s.join('\n') + '\n';
    }
  };

  function download(name, text, type) {
    var blob = text instanceof Blob ? text : new Blob([text], { type: type || 'text/plain' });
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function svgToPng(svgText, scale, cb) {
    var img = new Image(), url = URL.createObjectURL(new Blob([svgText], { type: 'image/svg+xml' }));
    img.onload = function () {
      var c = document.createElement('canvas'); c.width = img.width * scale; c.height = img.height * scale;
      var x = c.getContext('2d'); x.scale(scale, scale); x.drawImage(img, 0, 0); URL.revokeObjectURL(url);
      c.toBlob(function (b) { cb(b); }, 'image/png');
    };
    img.onerror = function () { cb(null); };
    img.src = url;
  }

  /* theme toggle shared by all pages */
  function initTheme(btn) {
    var rootEl = document.documentElement, mq = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null, saved = null;
    try { saved = localStorage.getItem('vd-theme'); } catch (e) { /* storage unavailable */ }
    if (saved === 'light' || saved === 'dark') rootEl.setAttribute('data-theme', saved); else rootEl.removeAttribute('data-theme');
    function isDark() { var t = rootEl.getAttribute('data-theme'); return t ? t === 'dark' : !!(mq && mq.matches); }
    if (btn) {
      // Accessible name "Theme: Light" contains the visible text (WCAG 2.5.3). Not a toggle: the label states the current theme.
      btn.removeAttribute('aria-label'); btn.removeAttribute('aria-pressed');
      if (!btn.querySelector('.theme-pre')) { var pre = document.createElement('span'); pre.className = 'sr-only theme-pre'; pre.textContent = 'Theme: '; var lb = btn.querySelector('.theme-label'); btn.insertBefore(pre, lb || btn.firstChild); }
      if (!btn.getAttribute('title')) btn.setAttribute('title', 'Switch between light and dark theme');
    }
    function label() {
      if (!btn) return; var d = isDark();
      var l = btn.querySelector('.theme-label'); if (l) l.textContent = d ? 'Dark' : 'Light';
    }
    label();
    if (mq && mq.addEventListener) mq.addEventListener('change', label);
    window.addEventListener('storage', function (ev) { if (ev.key === 'vd-theme' && ev.newValue) { rootEl.setAttribute('data-theme', ev.newValue); label(); } });
    if (btn) btn.addEventListener('click', function () {
      var next = isDark() ? 'light' : 'dark'; rootEl.setAttribute('data-theme', next);
      try { localStorage.setItem('vd-theme', next); } catch (e) { /* ignore */ }
      label();
    });
  }

  window.VDH = VDH; window.VDA = VDA;
  window.VDG = { mobilePanes: mobilePanes, renderStatic: renderStatic, surface: surface, a11yKit: a11yKit, workspaceSwitcher: workspaceSwitcher, markerDefs: markerDefs, levelOf: levelOf, LEVELS: LEVELS, create: create, listView: listView, legendHTML: legendHTML, kindIcon: kindIcon, edgeSwatch: edgeSwatch, KIND_NAME: KIND_NAME, EDGE_NAME: EDGE_NAME, esc: esc, initTheme: initTheme, download: download, svgToPng: svgToPng, nodeName: nm, computeLayout: computeLayout, nodeSize: nodeSize, shapePath: shapePath };
  window.VDQ = VDQ;
  window.VDX = VDX;
})();
