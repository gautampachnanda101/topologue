# Mockup engine API (src/engine.js)

Inlined into each page by `node mockups/build.mjs` (replaces `/*@@engine@@*/` in a `<script>` and `/*@@base@@*/` in a `<style>`).
Pages also need `<link rel="stylesheet" href="tokens.css">` and `<script src="data.js"></script>` before the engine.
Stable: names below are only ever added to, never renamed or removed.

## Data (data.js)
- `VD_DATA` = Shop workspace: `{ docs, nodes, edges, diff, server }`.
- `VD_WORKSPACES[id]` = `{ id, title, style?, docs, nodes, edges, errors? }` for `shop`, `large`, `payments`, `broken`.
- Node: `{ id, kind: 'op'|'channel'|'message'|'schema'|'branch'|'c4', label, doc, pointer, desc, props?: [{ name, type, ref?, array?, required?, format?, enum?, desc?, mark?: 'added'|'changed'|'doc' }], method/path (op), c4/tech (c4: person|system|container|external|broker|db|component), group? (Far-zoom cluster key) }`.
- Edge: `{ id, from, to, kind: 'references'|'composesWith'|'produces'|'consumes'|'cycle'|'uses'|'async'|'error', label?, prop?, crossDoc? }`.

## VDG
- `VDG.create(el, opts)` → interactive Schema Graph View. opts: `graph {nodes,edges}`, `label`, `selected`, `expanded[]`, `visible[]`, `minimap`, `controls` (default true), `storageKey` (session expand state), `hash` (true: write `z,cx,cy,sel` to URL hash and restore), `decorate(n) → {cls, badge:{text,tone:'bad'|'warn'|'ok'|'info',title}, editable, tag}`, `decorateEdge(e) → class string`, `onSelect(id)`, `onExpand(id,on)`, `onLevel(level)`, `menuItems(n) → [{label,hint,action(n)}]`, `onEscape`, `clusterBy(n)`, `clusterName(key)`, `minFit` (default 1), `fixedLevel`.
  Returns: `select(id,{center,focus,silent})`, `toggleExpand(id)`, `setExpanded(id,on)`, `expandAll(on)`, `fit(animate, force)`, `centerOn(id)`, `zoomBy(f)`, `zoomTo(k, id)`, `zoomToSelection()`, `level()`, `panBy(dx,dy)`, `setVisible(ids|null,{keepView,instant})`, `setHighlight(Set)`, `redecorate()`, `update()` (after mutating graph.nodes/edges in place), `setGraph(g)`, `relayout()`, `focusNode(id)`, `openMenu(id)`, `state()`, `layout()`, `geometry()`, `visibleIds()`, `visibleEdges()`, `isExpanded(id)`, `screenRect(id)`, `toGraph(clientX, clientY)`.
  Semantic zoom: root gets `data-zoom="far|overview|working|close"` (k <0.4, <1, <1.6, ≥1.6). Far draws clusters per `clusterBy`.
- `VDG.surface(el, opts)` → zoom/pan surface for any SVG (sequence, matrix, C4…): opts `content` (SVG string for the viewport), `bounds {x,y,w,h}`, `label`, `minimap`, `hash`, `levelOf(k)`, `levelNames`, `levelText`, `onLevel(lv)`, `onView(v)`, `onZoomSel()`, `noPanOn` (selector), `ownKeys` (selector), `defs`, `maxFit`, `minK`, `maxK`.
  Returns `set(svg, bounds)`, `fit(animate, bounds)`, `zoomAt(f,cx,cy)`, `zoomToBox(b, maxK)`, `announce(t)`, `view()`, `level()`, `viewport` (the `<g>`), `uid` (marker id prefix: `url(#<uid>-m-<edgeKind>)`).
- `VDG.renderStatic(graph, {expanded, decorate, edgeCls, prefix})` → `{ svg, bounds, layout, geo, defs }` (laid-out node/edge markup for nesting inside a surface; put `defs` in the svg `<defs>`; markers use `prefix`).
- `VDG.listView(el, graph, {selected, visible, onSelect})` – accessible list equivalent.
- `VDG.legendHTML()`, `VDG.kindIcon(kind, size)`, `VDG.edgeSwatch(kind)`, `VDG.KIND_NAME`, `VDG.EDGE_NAME`, `VDG.LEVELS`, `VDG.levelOf(k)`, `VDG.esc`, `VDG.nodeName(n)`.
- `VDG.initTheme(button)` – light/dark toggle, shared `localStorage['vd-theme']`, follows OS until chosen.
- `VDG.a11yKit(hostEl, extraKeys?)` – adds "?" shortcuts dialog + "SR log" (screen-reader announcements panel) buttons.
- `VDG.workspaceSwitcher(hostEl, currentId, onChange(id))` – header select over `VD_WORKSPACES`; writes `ws=` to hash.
- `VDG.download(name, text|Blob, mime)`, `VDG.svgToPng(svgText, scale, cb(blob))`, `VDG.computeLayout`, `VDG.nodeSize`, `VDG.shapePath`, `VDG.markerDefs(prefix)`.

## VDQ (core-query)
`byId(G)`, `neighbours(G,id)`, `neighbourhood(G,id,n)`, `usages(G,id)` (transitive, `{id,depth,edge,path}`), `uses(G,id)`, `usedBy(G,id)`, `impact(G, ids) → Map(id→depth)`, `search(G, q)`, `example(G, schemaId)`, `exampleProp`.

## VDX (exporters, light-theme token colours)
`mermaid`, `mermaidClass`, `plantuml`, `d2`, `dot`, `graphml`, `json`, `drawio`, `excalidraw`, `svg` — all `(nodes, edges, meta, docs)`; meta `{ title, source, generatedAt, layout, geometry, expanded:Set, legend, includeMeta }`. `VDX.palette`.

## Shared globals
- `VDH.get(key)`, `VDH.set({k:v|null})`, `VDH.all()` – URL hash params (`ws, sel, z, cx, cy, demo, tab…`). A bare `#Order` hash is read as `sel=Order`.
- `VDA.push(text)`, `VDA.items` – announcement log (every graph/surface announce goes here).

## CSS (base.css + tokens.css)
Use `--vd-*` tokens. Helpers: `.topbar` (ink header), `.eyebrow`, `.num`, `.btn` (`.primary` gold, `.outline`, `.ghost`, `.danger`), `.seg`, `.input`, `.field`, `.tag(.ok|.warn|.bad)`, `.term` + `.term-bar .dot` (terminal block), `pre.term`, `.diff .ln(.add|.del|.cmt) / .hunk`, `.style-badge`, `.legend`, `.sr-only`, `.skip`.
