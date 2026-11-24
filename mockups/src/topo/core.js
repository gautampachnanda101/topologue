/* Topo core: lexer, parser (five statement shapes), resolver, built-in checks, rule conditions, formatter, highlighter.
   DOM-free so it can be tested under node. Exposes window.TOPO (or module.exports). */
(function (G) {
  'use strict';
  var KINDS = {
    workspace: 'workspace', enterprise: 'org', org: 'org', domain: 'org', pod: 'org', team: 'org', role: 'org',
    person: 'actor', external: 'actor',
    system: 'software', container: 'software', component: 'software', datastore: 'software', queue: 'software', library: 'software', website: 'software',
    api: 'contract', events: 'contract', schema: 'contract',
    deployment: 'deploy', region: 'deploy', zone: 'deploy', cluster: 'deploy', node: 'deploy', database: 'deploy', 'function': 'deploy',
    flow: 'behaviour', state: 'behaviour', decision: 'gov', rule: 'gov', view: 'gov'
  };
  var ENUMS = {
    lifecycle: ['experimental', 'production', 'deprecated', 'retired'], visibility: ['public', 'partner', 'internal', 'private'],
    criticality: ['low', 'medium', 'high'], severity: ['error', 'warning', 'info'], protocol: ['https', 'grpc', 'amqp', 'kafka', 'iso8583'],
    type: ['landscape', 'context', 'container', 'component', 'deployment', 'dynamic'], preset: ['microservices', 'event-driven', 'gateway', 'hexagonal']
  };
  // property key -> value type; 'ref' and 'reflist' values are references
  var PROPS = {
    owner: 'ref', technology: 'str', lifecycle: 'enum', tags: 'list', visibility: 'enum', url: 'str', docs: 'str', since: 'str', sunset: 'str',
    provides: 'element', run: 'ref', affects: 'reflist', protocol: 'enum', criticality: 'enum', agreement: 'str', async: 'bool', data: 'ident',
    version: 'str', lead: 'str', members: 'list', channel: 'str', openapi: 'str', asyncapi: 'str', deny: 'cond', require: 'cond', severity: 'enum',
    type: 'enum', scope: 'ref', preset: 'enum', include: 'cond', vocabulary: 'block', element: 'any', icon: 'icon', shape: 'shape', icons: 'pack'
  };
  // icon packs (names only; artwork is installed with `topo icons add <pack>`) and the built-in shape library (spec 13.5)
  var ICON_PACKS = {
    aws: { title: 'AWS Architecture Icons', names: ['ecs', 'eks', 'lambda', 'rds', 'aurora', 'dynamodb', 's3', 'sqs', 'sns', 'eventbridge', 'msk', 'kinesis', 'api-gateway', 'cloudfront', 'elasticache', 'opensearch', 'cognito', 'secrets-manager', 'step-functions', 'elb', 'route53', 'waf'] },
    azure: { title: 'Azure Architecture Icons', names: ['app-service', 'functions', 'aks', 'sql-database', 'cosmos-db', 'service-bus', 'event-hubs', 'storage', 'key-vault', 'front-door', 'api-management'] },
    gcp: { title: 'Google Cloud icons', names: ['cloud-run', 'gke', 'cloud-functions', 'cloud-sql', 'spanner', 'bigquery', 'pubsub', 'cloud-storage', 'memorystore'] },
    k8s: { title: 'Kubernetes icons', names: ['deployment', 'pod', 'service', 'ingress', 'statefulset', 'cronjob', 'namespace', 'configmap', 'secret'] },
    tech: { title: 'Technology logos (Simple Icons)', names: ['go', 'java', 'kotlin', 'scala', 'python', 'rust', 'nodejs', 'typescript', 'nextjs', 'csharp', 'elixir', 'postgresql', 'mongodb', 'mysql', 'sqlserver', 'cockroachdb', 'redis', 'kafka', 'rabbitmq', 'opensearch', 'elasticsearch', 'drools', 'graphql', 'grpc'] }
  };
  var SHAPES = ['person', 'team', 'browser', 'mobile', 'desktop', 'cli', 'iot-device', 'ai-agent', 'service', 'container', 'function', 'batch-job', 'scheduler', 'worker', 'vm',
    'database', 'cache', 'data-warehouse', 'data-lake', 'bucket', 'file', 'search-index', 'ml-model', 'vector-store', 'queue', 'topic', 'event-bus', 'webhook', 'email', 'sms',
    'load-balancer', 'api-gateway', 'cdn', 'dns', 'firewall', 'vpn', 'service-mesh', 'identity', 'vault', 'key-management', 'monitoring', 'logging', 'tracing', 'pipeline'];
  var DEFAULT_SHAPE = { person: 'person', datastore: 'database', queue: 'queue', website: 'browser', container: 'service', component: 'service', system: 'service', external: 'service', library: 'file' };
  var TECH_ICON = { 'go': 'tech:go', 'java': 'tech:java', 'kotlin': 'tech:kotlin', 'scala': 'tech:scala', 'python': 'tech:python', 'rust': 'tech:rust', 'node.js': 'tech:nodejs', 'typescript': 'tech:typescript', 'next.js': 'tech:nextjs', 'c#': 'tech:csharp', 'elixir': 'tech:elixir',
    'postgresql': 'tech:postgresql', 'mongodb': 'tech:mongodb', 'sql server': 'tech:sqlserver', 'cockroachdb': 'tech:cockroachdb', 'kafka': 'tech:kafka', 'opensearch': 'tech:opensearch', 'drools': 'tech:drools', 'lambda': 'aws:lambda', 'redis': 'tech:redis', 'dynamodb': 'aws:dynamodb' };
  function lev(a, b) { var m = [], i, j; for (i = 0; i <= a.length; i++) { m[i] = [i]; } for (j = 0; j <= b.length; j++) m[0][j] = j; for (i = 1; i <= a.length; i++) for (j = 1; j <= b.length; j++) m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return m[a.length][b.length]; }
  function closest(name, list, n) { return list.map(function (x) { return [x, lev(name, x)]; }).sort(function (a, b) { return a[1] - b[1]; }).slice(0, n || 3).map(function (x) { return x[0]; }); }
  function suggestIcon(tech) { return tech ? TECH_ICON[String(tech).toLowerCase()] || null : null; }
  // what may appear inside what (autocomplete + light validation)
  var CHILD = {
    '': ['workspace', 'enterprise', 'person', 'external', 'system', 'schema', 'deployment', 'flow', 'decision', 'rule', 'view'],
    workspace: ['version', 'import', 'icons', 'vocabulary'],
    enterprise: ['org'], org: ['domain', 'lead', 'channel'], domain: ['pod', 'team', 'lead', 'channel'], pod: ['lead', 'members', 'channel'], team: ['lead', 'members', 'channel'],
    system: ['container', 'component', 'datastore', 'queue', 'library', 'website', 'owner', 'lifecycle', 'tags', 'visibility', 'url', 'docs', 'technology', 'icon', 'shape'],
    container: ['component', 'technology', 'icon', 'shape', 'owner', 'provides', 'lifecycle', 'tags', 'visibility', 'docs'],
    component: ['technology', 'owner', 'provides', 'tags', 'visibility'], datastore: ['technology', 'icon', 'shape', 'owner', 'visibility', 'tags'], queue: ['technology', 'icon', 'shape', 'owner', 'visibility', 'tags'],
    api: ['openapi', 'visibility', 'owner', 'lifecycle', 'since', 'sunset'], events: ['asyncapi', 'visibility', 'owner', 'lifecycle'],
    deployment: ['region'], region: ['zone', 'cluster', 'node', 'database', 'function'], zone: ['cluster', 'node', 'database'], cluster: ['run', 'node'], node: ['run'], database: ['run'], 'function': ['run'],
    person: ['tags'], external: ['url', 'tags'], decision: ['affects'], rule: ['deny', 'require', 'severity'], view: ['type', 'scope', 'preset', 'include'],
    relationship: ['protocol', 'criticality', 'agreement', 'data', 'async']
  };
  var ORG = { enterprise: 1, org: 1, domain: 1, pod: 1, team: 1, role: 1 };
  var SOFT = { system: 1, container: 1, component: 1, datastore: 1, queue: 1, library: 1, website: 1 };
  var CONTRACT = { api: 1, events: 1 };
  var BUILTINS = [
    ['syntax', 'error', 'Text that is not one of the five statement shapes'],
    ['unresolved-reference', 'error', 'A reference that names no element'],
    ['duplicate-id', 'error', 'Two elements with the same id in the same parent'],
    ['unknown-kind', 'error', 'An element kind that is not in the vocabulary'],
    ['missing-owner', 'warning', 'Software with no owning pod or team'],
    ['visibility-violation', 'error', 'A dependency that its visibility does not allow'],
    ['unknown-property', 'warning', 'A property key that is not in the vocabulary'],
    ['sync-cycle', 'warning', 'Synchronous calls that form a cycle'],
    ['unknown-icon', 'warning', 'An icon that is not in an installed pack'],
    ['unknown-shape', 'warning', 'A shape that is not in the shape library']
  ];

  /* ------------------------------------------------------------- lexer */
  function lex(src) {
    var toks = [], errs = [], i = 0, line = 1, ls = 0, n = src.length;
    function push(t, v, s, extra) { var o = { t: t, v: v, s: s, e: i, line: line, col: s - ls + 1 }; if (extra) for (var k in extra) o[k] = extra[k]; toks.push(o); return o; }
    function err(msg, s, e) { errs.push({ code: 'syntax', sev: 'error', msg: msg, s: s, e: Math.max(e, s + 1), line: line, col: s - ls + 1 }); }
    while (i < n) {
      var c = src[i], s = i;
      if (c === '\n') { i++; push('nl', '\n', s); line++; ls = i; continue; }
      if (c === ' ' || c === '\t' || c === '\r') { i++; continue; }
      if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; push('cmt', src.slice(s, i), s); continue; }
      if (c === '#' && toks.length === 0) { while (i < n && src[i] !== '\n') i++; push('cmt', src.slice(s, i), s); continue; }
      if (c === '/' && src[i + 1] === '*') {
        var l0 = line, c0 = s - ls + 1; i += 2;
        while (i < n && !(src[i] === '*' && src[i + 1] === '/')) { if (src[i] === '\n') { line++; ls = i + 1; } i++; }
        if (i >= n) err('Unterminated block comment', s, n); else i += 2;
        toks.push({ t: 'cmt', v: src.slice(s, i), s: s, e: i, line: l0, col: c0, block: true }); continue;
      }
      if (c === '"') {
        i++; var v = '';
        while (i < n && src[i] !== '"' && src[i] !== '\n') { if (src[i] === '\\' && i + 1 < n) { var nx = src[i + 1]; v += nx === 'n' ? '\n' : nx; i += 2; } else v += src[i++]; }
        if (src[i] !== '"') err('Unterminated string: add a closing "', s, i); else i++;
        push('str', v, s); continue;
      }
      if ((c === '-' || c === '~') && src[i + 1] === '>') { i += 2; push('arrow', c + '>', s); continue; }
      if (/[0-9]/.test(c) || (c === '-' && /[0-9]/.test(src[i + 1] || ''))) { i++; while (i < n && /[0-9.]/.test(src[i])) i++; push('num', src.slice(s, i), s); continue; }
      if (/[A-Za-z_@]/.test(c)) {
        i++;
        while (i < n && /[A-Za-z0-9_-]/.test(src[i])) { if (src[i] === '-' && src[i + 1] === '>') break; i++; }
        var w = src.slice(s, i); push(w === 'true' || w === 'false' ? 'bool' : 'ident', w, s); continue;
      }
      if ((c === '=' || c === '!') && src[i + 1] === '=') { i += 2; push('op', src.slice(s, i), s); continue; }
      if ('{}[],=:.()'.indexOf(c) >= 0) { i++; push('p', c, s); continue; }
      i++; err('Unexpected character "' + c + '"', s, i);
    }
    push('eof', '', i);
    return { toks: toks, errs: errs };
  }

  /* ------------------------------------------------------------- parser */
  function isP(t, v) { return t && t.t === 'p' && t.v === v; }
  function parse(src) {
    var L = lex(src), T = L.toks.filter(function (t) { return t.t !== 'cmt'; }), p = 0, diags = L.errs.slice();
    function err(msg, a, b) { diags.push({ code: 'syntax', sev: 'error', msg: msg, s: a.s, e: (b || a).e || a.s + 1, line: a.line, col: a.col }); }
    function block(depth) {
      var out = [];
      for (;;) {
        var t = T[p];
        if (t.t === 'eof') { if (depth > 0) err('Missing "}" to close a block', t); return out; }
        if (t.t === 'nl') { p++; continue; }
        if (isP(t, '}')) { p++; if (depth === 0) { err('Unexpected "}"', t); continue; } return out; }
        var st = statement(depth); if (st) out.push(st);
      }
    }
    function statement(depth) {
      var toks = [], bd = 0;
      for (;;) {
        var t = T[p];
        if (t.t === 'eof') break;
        if (bd === 0 && (t.t === 'nl' || isP(t, '{') || isP(t, '}'))) break;
        if (isP(t, '[')) bd++; if (isP(t, ']')) bd--;
        if (t.t !== 'nl') toks.push(t);
        p++;
      }
      if (!toks.length) { if (isP(T[p], '{')) { err('A block needs a statement before "{"', T[p]); p++; block(depth + 1); } return null; }
      var st = classify(toks);
      if (isP(T[p], '{')) { st.open = T[p]; p++; st.block = block(depth + 1); st.close = T[p - 1]; st.e = st.close.e; }
      return st;
    }
    function ref(toks, i) {
      var t = toks[i]; if (!t || t.t !== 'ident') return null;
      var segs = [t.v], mem = null, s = t.s, e = t.e, j = i + 1;
      while (isP(toks[j], '.') && toks[j + 1] && (toks[j + 1].t === 'ident' || toks[j + 1].t === 'str')) {
        if (toks[j + 1].t === 'str') mem = toks[j + 1].v; else if (mem == null) segs.push(toks[j + 1].v);
        e = toks[j + 1].e; j += 2;
      }
      return { segs: segs, text: segs.join('.'), member: mem, s: s, e: e, line: t.line, col: t.col, next: j };
    }
    function value(toks, i) {
      var t = toks[i]; if (!t) return null;
      if (t.t === 'str') return { t: 'str', v: t.v, s: t.s, e: t.e, next: i + 1 };
      if (t.t === 'num') return { t: 'num', v: Number(t.v), s: t.s, e: t.e, next: i + 1 };
      if (t.t === 'bool') return { t: 'bool', v: t.v === 'true', s: t.s, e: t.e, next: i + 1 };
      if (t.t === 'ident' && isP(toks[i + 1], ':') && toks[i + 2] && toks[i + 2].t === 'ident') return { t: 'icon', v: t.v + ':' + toks[i + 2].v, pack: t.v, name: toks[i + 2].v, s: t.s, e: toks[i + 2].e, line: t.line, col: t.col, next: i + 3 };
      if (t.t === 'ident') { var r = ref(toks, i); r.t = 'ref'; r.v = r.text; return r; }
      if (isP(t, '[')) {
        var items = [], j = i + 1;
        while (toks[j] && !isP(toks[j], ']')) { if (isP(toks[j], ',')) { j++; continue; } var v = value(toks, j); if (!v) { err('Unexpected token in list', toks[j]); j++; continue; } items.push(v); j = v.next; }
        if (!toks[j]) err('Missing "]"', t);
        return { t: 'list', v: items, s: t.s, e: toks[j] ? toks[j].e : t.e, next: j + 1 };
      }
      return null;
    }
    function args(st, toks, i) {
      st.values = []; st.named = {};
      while (i < toks.length) {
        if (toks[i].t === 'ident' && isP(toks[i + 1], '=')) { var v = value(toks, i + 2); if (!v) { err('Missing value after "="', toks[i + 1]); return; } st.named[toks[i].v] = v; v.key = toks[i]; i = v.next; continue; }
        var v2 = value(toks, i); if (!v2) { err('Unexpected "' + (toks[i].v || toks[i].t) + '"', toks[i]); i++; continue; }
        st.values.push(v2); i = v2.next;
      }
    }
    function element(toks, k, st) {
      st.shape = 'element'; st.kind = toks[k].v; st.kindTok = toks[k];
      var i = k + 1;
      if (toks[i] && toks[i].t === 'ident' && !isP(toks[i + 1], '=') && !isP(toks[i + 1], '.')) { st.id = toks[i].v; st.idTok = toks[i]; i++; }
      if (toks[i] && toks[i].t === 'str') { st.title = toks[i].v; st.titleTok = toks[i]; i++; }
      if (toks[i] && toks[i].t === 'str') { st.desc = toks[i].v; i++; }
      args(st, toks, i);
      return st;
    }
    function classify(toks) {
      var t0 = toks[0], st = { s: t0.s, e: toks[toks.length - 1].e, line: t0.line, col: t0.col, first: t0 };
      if (t0.t === 'ident' && t0.v === 'import') {
        st.shape = 'import';
        if (toks[1] && toks[1].t === 'str') st.path = toks[1].v;
        else if (toks[1] && toks[1].t === 'ident' && toks[2] && toks[2].v === 'from' && toks[3] && toks[3].t === 'str') { st.alias = toks[1].v; st.aliasTok = toks[1]; st.path = toks[3].v; }
        else err('Write import "<path>" or import <alias> from "<location>"', t0, toks[toks.length - 1]);
        return st;
      }
      var ai = -1; for (var q = 0; q < toks.length; q++) if (toks[q].t === 'arrow') { ai = q; break; }
      if (ai > 0 && t0.t === 'ident') {
        st.shape = 'relationship'; st.from = ref(toks, 0); st.arrow = toks[ai].v; st.arrowTok = toks[ai];
        if (st.from.next !== ai) err('Expected an arrow after the reference', toks[st.from.next]);
        st.to = ref(toks, ai + 1);
        if (!st.to) { err('Expected a reference after ' + st.arrow, toks[ai]); return st; }
        var j = st.to.next; if (toks[j] && toks[j].t === 'str') { st.label = toks[j].v; st.labelTok = toks[j]; j++; }
        args(st, toks, j); return st;
      }
      if (t0.t === 'ident' && isP(toks[1], ':')) { st.shape = 'field'; st.name = t0.v; st.type = toks[2] ? toks[2].v : ''; args(st, toks, 3); return st; }
      if (t0.t === 'ident' && KINDS[t0.v]) return element(toks, 0, st);
      if (t0.t === 'ident' && t0.v === 'provides') {
        if (!toks[1] || !CONTRACT[toks[1].v] && toks[1].v !== 'schema') { err('provides expects api, events or schema', t0, toks[1]); st.shape = 'property'; st.key = 'provides'; st.keyTok = t0; st.values = []; st.named = {}; return st; }
        element(toks, 1, st); st.provided = true; return st;
      }
      if (t0.t === 'ident') {
        st.shape = 'property'; st.key = t0.v; st.keyTok = t0;
        if (t0.v === 'deny' || t0.v === 'require' || t0.v === 'include') {
          var w = toks[1] && toks[1].v === 'where' ? 1 : 2;
          st.subject = w === 2 ? toks[1] && toks[1].v : null;
          if (!toks[w] || toks[w].v !== 'where') { err('Expected "where" before the condition', toks[w] || t0); st.cond = ''; return st; }
          st.condToks = toks.slice(w + 1); st.condS = toks[w + 1] ? toks[w + 1].s : toks[w].e; st.cond = toks[w + 1] ? src.slice(toks[w + 1].s, toks[toks.length - 1].e) : '';
          st.values = []; st.named = {}; return st;
        }
        // "foo bar "Baz"" looks like an element with an unknown kind
        if (toks[1] && toks[1].t === 'ident' && toks[2] && toks[2].t === 'str' && !PROPS[t0.v] && !/^x-/.test(t0.v)) { st.unknownKind = true; return element(toks, 0, st); }
        args(st, toks, 1); return st;
      }
      err('Expected a statement: an element, a relationship, a property or an import', t0, toks[toks.length - 1]);
      st.shape = 'error'; return st;
    }
    var stmts = block(0);
    return { stmts: stmts, diags: diags, toks: L.toks };
  }

  /* ------------------------------------------------------------- model */
  function adrName(path) {
    var b = String(path).split('/').pop().replace(/\.md$/, ''), m = b.match(/^(\d+)-(.*)$/);
    return { id: m ? 'adr-' + m[1] : b, name: m ? m[2].replace(/-/g, ' ').replace(/^./, function (c) { return c.toUpperCase(); }) : b };
  }
  // files: [{ws, path, text}], opts: {workspaces: {id:{prefix, repo}}, builtins: {code: sev|'off'}, rules: bool}
  function build(files, opts) {
    opts = opts || {};
    var WS = opts.workspaces || {}, E = {}, order = [], rels = [], flows = [], decisions = [], rules = [], places = [], views = [], refs = [], diags = [], imports = {}, parsed = {};
    var builtins = opts.builtins || {}, customPacks = {}, iconUses = [];
    function D(code, sev, msg, file, a, extra) {
      var sv = builtins[code] || sev; if (sv === 'off') return;
      var d = { code: code, sev: sv, msg: msg, file: file, s: a.s, e: a.e, line: a.line, col: a.col }; if (extra) for (var k in extra) d[k] = extra[k]; diags.push(d); return d;
    }
    files.forEach(function (f) {
      var P = parsed[f.ws + ':' + f.path] = parse(f.text); f.parsed = P;
      P.diags.forEach(function (d) { d.file = f.path; d.ws = f.ws; if (builtins.syntax !== 'off') diags.push(d); });
    });
    // pass 1: declarations
    files.forEach(function (f) {
      var ws = WS[f.ws] || { prefix: '' }; imports[f.ws] = imports[f.ws] || {};
      walk(f.parsed.stmts, { ws: f.ws, file: f.path, parent: null, local: [], org: [], parentKind: '' });
      function walk(list, ctx) {
        list.forEach(function (st) {
          if (st.shape === 'import') {
            if (st.alias) { var target = null; for (var k in WS) if (WS[k].repo && st.path.indexOf(WS[k].repo.split('/')[0]) >= 0) target = k; imports[ctx.ws][st.alias] = { ws: target, path: st.path, file: ctx.file, st: st }; if (!target) D('unresolved-reference', 'error', 'Cannot find the workspace at ' + st.path, ctx.file, st, { ws: ctx.ws }); }
            return;
          }
          if (st.shape === 'relationship') {
            var r = { id: 'r' + rels.length, from: st.from, to: st.to, arrow: st.arrow, async: st.arrow === '~>', label: st.label || '', props: {}, file: ctx.file, ws: ctx.ws, s: st.s, e: st.e, line: st.line, col: st.col, ctx: { ws: ctx.ws, local: ctx.local }, flow: ctx.parentKind === 'flow' ? ctx.parent : null, st: st };
            (st.block || []).forEach(function (b) { if (b.shape === 'property') { r.props[b.key] = b.values.length === 1 ? b.values[0].v : b.values.map(function (v) { return v.v; }); if (!CHILD.relationship.includes(b.key) && !/^x-/.test(b.key)) D('unknown-property', 'warning', 'Unknown relationship property "' + b.key + '"', ctx.file, b.keyTok, { ws: ctx.ws }); } });
            for (var nk in st.named) r.props[nk] = st.named[nk].v;
            if (r.flow) { r.step = E[r.flow].steps.length + 1; E[r.flow].steps.push(r); } else rels.push(r);
            return;
          }
          if (st.shape === 'property') { prop(st, ctx); return; }
          if (st.shape === 'field') { if (ctx.parent && E[ctx.parent]) (E[ctx.parent].fields = E[ctx.parent].fields || []).push({ name: st.name, type: st.type, mods: st.values.map(function (v) { return v.v; }), named: st.named }); return; }
          if (st.shape !== 'element') return;
          if (st.unknownKind) D('unknown-kind', 'error', 'Unknown element kind "' + st.kind + '". Add it to the vocabulary or use one of: system, container, component, datastore, queue…', ctx.file, st.kindTok, { ws: ctx.ws });
          var kind = st.kind, id = st.id, name = st.title, cid, child = { ws: ctx.ws, file: ctx.file, local: ctx.local, org: ctx.org, parentKind: kind };
          if (kind === 'decision' && !id) { var a = adrName(st.title || ('decision-' + decisions.length)); id = a.id; name = a.name; }
          if (!id) id = kind + '-' + (st.line);
          if (kind === 'workspace') cid = 'workspace:' + ctx.ws;
          else if (ORG[kind]) { child.org = ctx.org.concat(id); cid = child.org.join('.'); }
          else if (kind === 'rule' || kind === 'decision' || kind === 'view') cid = kind + ':' + ws.prefix + id;
          else { child.local = ctx.local.concat(id); cid = ws.prefix + child.local.join('.'); }
          var prev = E[cid];
          if (prev && !(kind === 'enterprise' && prev.kind === 'enterprise') && !(kind === 'workspace')) {
            D('duplicate-id', 'error', 'Duplicate id "' + id + '": already declared in ' + prev.file + ':' + prev.line, ctx.file, st.idTok || st.kindTok, { ws: ctx.ws, related: { file: prev.file, ws: prev.ws, s: prev.s, line: prev.line } });
            cid = cid + '#' + st.line;
          }
          var el = prev && prev.kind === kind && (kind === 'enterprise' || kind === 'workspace') ? prev : null;
          if (!el) {
            el = { id: cid, short: id, kind: kind, name: name || id, desc: st.desc || '', parent: ctx.parent, ws: ctx.ws, file: ctx.file, s: st.s, e: st.e, line: st.line, col: st.col, idS: (st.idTok || st.kindTok).s, idE: (st.idTok || st.kindTok).e, props: {}, children: [], decls: [], provided: !!st.provided };
            if (kind === 'flow') el.steps = [];
            E[cid] = el; order.push(cid);
            if (ctx.parent && E[ctx.parent]) E[ctx.parent].children.push(cid);
          }
          el.decls.push({ file: ctx.file, ws: ctx.ws, s: st.s, line: st.line });
          for (var nk2 in st.named) el.props[nk2] = st.named[nk2].v;
          if (kind === 'decision') { el.path = st.title; decisions.push(el); }
          if (kind === 'rule') rules.push(el);
          if (kind === 'view') views.push(el);
          child.parent = cid;
          if (st.block) walk(st.block, child);
          if (kind === 'flow') flows.push(el);
        });
      }
      function prop(st, ctx) {
        var el = ctx.parent ? E[ctx.parent] : null, key = st.key;
        var allowed = CHILD[ctx.parentKind || ''] || [];
        if (!PROPS[key] && !/^x-/.test(key)) D('unknown-property', 'warning', 'Unknown property "' + key + '"' + (allowed.length ? '. Expected one of: ' + allowed.filter(function (a) { return !KINDS[a]; }).slice(0, 6).join(', ') : ''), ctx.file, st.keyTok, { ws: ctx.ws });
        if (!el) return;
        if (key === 'deny' || key === 'require') { el.mode = key; el.subject = st.subject; el.cond = st.cond; el.condS = st.condS; el.condLine = st.line; return; }
        if (key === 'icons') { var pk = st.values[0] && st.values[0].v; if (pk) customPacks[pk] = { title: 'Custom pack (' + (st.values[2] ? st.values[2].v : '') + ')', names: (opts.customIcons || {})[pk] || [], custom: true, ws: ctx.ws }; return; }
        if (key === 'icon' && st.values[0]) iconUses.push({ el: el, v: st.values[0], file: ctx.file, ws: ctx.ws });
        if (key === 'shape' && st.values[0] && SHAPES.indexOf(String(st.values[0].v)) < 0) D('unknown-shape', 'warning', 'Unknown shape "' + st.values[0].v + '". Closest: ' + closest(String(st.values[0].v), SHAPES).join(', '), ctx.file, st.values[0], { ws: ctx.ws, fixes: closest(String(st.values[0].v), SHAPES).map(function (x) { return { label: 'Use shape ' + x, text: x }; }) });
        if (key === 'run') { places.push({ node: el.id, ref: st.values[0], named: st.named, file: ctx.file, ws: ctx.ws, ctx: { ws: ctx.ws, local: ctx.local } }); return; }
        var vals = st.values.map(function (v) { return v.t === 'list' ? v.v.map(function (x) { return x.v; }) : v.v; });
        el.props[key] = vals.length === 1 ? vals[0] : vals;
        if (ENUMS[key] && PROPS[key] === 'enum' && st.values[0] && ENUMS[key].indexOf(String(st.values[0].v)) < 0 && key !== 'protocol') D('unknown-property', 'warning', 'Unknown ' + key + ' "' + st.values[0].v + '". Use ' + ENUMS[key].join(', '), ctx.file, st.values[0], { ws: ctx.ws });
        if (PROPS[key] === 'ref' && st.values[0] && st.values[0].t === 'ref') { el[key + 'Ref'] = st.values[0]; el[key + 'Ctx'] = { ws: ctx.ws, local: ctx.local }; }
        if (PROPS[key] === 'reflist' && st.values[0] && st.values[0].t === 'list') { el[key + 'Refs'] = st.values[0].v; el[key + 'Ctx'] = { ws: ctx.ws, local: ctx.local }; }
      }
    });
    // icons: pack:name must exist in an installed pack (built-in catalogue or a custom pack declared with `icons`)
    iconUses.forEach(function (u) {
      var v = u.v, packs = Object.assign({}, ICON_PACKS, customPacks);
      if (v.t !== 'icon') { D('unknown-icon', 'warning', 'Write icons as pack:name, for example aws:ecs or tech:postgresql', u.file, v, { ws: u.ws }); return; }
      var P = packs[v.pack];
      if (!P) { D('unknown-icon', 'warning', 'Icon pack "' + v.pack + '" is not installed. Run topo icons add ' + v.pack + ', or use one of: ' + Object.keys(packs).join(', '), u.file, v, { ws: u.ws }); return; }
      if (P.names.indexOf(v.name) < 0) { var cl = closest(v.name, P.names); D('unknown-icon', 'warning', 'Unknown icon "' + v.v + '". Closest matches: ' + cl.map(function (c) { return v.pack + ':' + c; }).join(', '), u.file, v, { ws: u.ws, el: u.el.id, fixes: cl.map(function (c) { return { label: 'Use ' + v.pack + ':' + c, text: v.pack + ':' + c }; }) }); }
      else u.el.iconOk = true;
    });
    // derived helpers
    function up(id, kinds) { var e = E[id]; while (e) { if (kinds[e.kind]) return e; e = E[e.parent]; } return null; }
    function wsOfAlias(ctxWs, a) { return imports[ctxWs] && imports[ctxWs][a] && imports[ctxWs][a].ws; }
    function fedVisible(id) {
      var e = E[id]; if (!e) return false;
      if (ORG[e.kind] || e.kind === 'person' || e.kind === 'external') return true;
      var v = e.props.visibility; if (v === 'public' || v === 'partner') return true;
      return e.children.some(fedVisible);
    }
    function resolve(r, ctx, role, file) {
      if (!r || !r.segs) return null;
      var segs = r.segs, ws = WS[ctx.ws] || { prefix: '' }, hit = null, via = null, aw = wsOfAlias(ctx.ws, segs[0]);
      if (aw) { via = aw; var id = (WS[aw] ? WS[aw].prefix : '') + segs.slice(1).join('.'); if (E[id]) hit = id; }
      else if (E[segs.join('.')] && ORG[E[segs.join('.')].kind]) hit = segs.join('.');
      else for (var i = ctx.local.length; i >= 0 && !hit; i--) { var c = ws.prefix + ctx.local.slice(0, i).concat(segs).join('.'); if (E[c] && !ORG[E[c].kind]) hit = c; }
      var use = { file: file, ws: ctx.ws, s: r.s, e: r.e, line: r.line, col: r.col, text: r.text, member: r.member, id: hit, role: role, via: via };
      refs.push(use);
      return use;
    }
    // pass 2: resolve
    order.forEach(function (id) {
      var e = E[id];
      if (e.ownerRef) { var u = resolve(e.ownerRef, e.ownerCtx, 'owner', e.file); if (!u.id) D('unresolved-reference', 'error', 'Owner "' + u.text + '" is not a pod or team', e.file, u, { ws: e.ws }); else if (!(E[u.id].kind === 'pod' || E[u.id].kind === 'team')) D('unresolved-reference', 'error', 'Owner must be a pod or team; "' + u.text + '" is a ' + E[u.id].kind, e.file, u, { ws: e.ws }); else e.ownerId = u.id; }
      if (e.affectsRefs) e.affects = e.affectsRefs.map(function (rv) { var u = resolve(rv, e.affectsCtx, 'affects', e.file); if (!u.id) D('unresolved-reference', 'error', 'Cannot find "' + u.text + '"', e.file, u, { ws: e.ws }); return u.id; }).filter(Boolean);
      if (e.scopeRef) { var su = resolve(e.scopeRef, e.scopeCtx, 'scope', e.file); if (!su.id) D('unresolved-reference', 'error', 'Cannot find "' + su.text + '"', e.file, su, { ws: e.ws }); }
    });
    places.forEach(function (pl) { var u = resolve(pl.ref, pl.ctx, 'run', pl.file); pl.id = u && u.id; if (u && !u.id) D('unresolved-reference', 'error', 'Cannot find "' + u.text + '" to run here', pl.file, u, { ws: pl.ws }); });
    function ownerOf(id) { var e = E[id]; while (e) { if (e.ownerId) return e.ownerId; if (!(SOFT[e.kind] || CONTRACT[e.kind] || e.kind === 'schema')) return null; e = E[e.parent]; } return null; }
    order.forEach(function (id) {
      var e = E[id];
      if (SOFT[e.kind] || CONTRACT[e.kind]) {
        e.pod = ownerOf(id);
        var d = e.pod && up(e.pod, { domain: 1 }), o = e.pod && up(e.pod, { org: 1 });
        e.domain = d ? d.id : null; e.org = o ? o.id : null;
        e.inherited = !e.ownerId && !!e.pod;
      }
      e.vis = e.props.visibility || (e.kind === 'person' || e.kind === 'external' ? 'public' : 'internal');
    });
    function allRels() { return rels.concat.apply(rels, flows.map(function (f) { return f.steps; })); }
    allRels().forEach(function (r) {
      var a = resolve(r.from, r.ctx, 'source', r.file), b = r.to ? resolve(r.to, r.ctx, 'target', r.file) : null;
      r.src = a && a.id; r.dst = b && b.id; r.member = b && b.member;
      [a, b].forEach(function (u) {
        if (!u) return;
        if (!u.id) D('unresolved-reference', 'error', 'Cannot find "' + u.text + '"' + (u.via ? ' in the ' + (WS[u.via] ? WS[u.via].title : u.via) + ' workspace' : ''), r.file, u, { ws: r.ws });
        else if (u.via && u.via !== r.ws && !fedVisible(u.id)) D('visibility-violation', 'error', '"' + u.text + '" is ' + E[u.id].vis + ' to ' + orgName(E[u.id]) + ' and is not exported through the "' + r.from.segs[0] + '" import', r.file, u, { ws: r.ws, rel: r.id });
      });
    });
    function orgName(e) { var o = e && E[e.org]; return o ? o.name : 'its workspace'; }
    // visibility + missing owner
    rels.forEach(function (r) {
      var s = E[r.src], t = E[r.dst]; if (!s || !t) return;
      r.xorg = !!(s.org && t.org && s.org !== t.org);
      if (!s.org || !t.org) return;
      var v = t.vis, bad = null;
      if (v === 'partner' && s.org !== t.org && !r.props.agreement) bad = t.name + ' is a partner ' + (CONTRACT[t.kind] ? 'contract' : 'element') + ' of ' + E[t.org].name + '; ' + E[s.org].name + ' must name an agreement to use it';
      if (v === 'internal' && s.org !== t.org) bad = t.name + ' is internal to ' + E[t.org].name + ' and cannot be used from ' + E[s.org].name;
      if (v === 'private' && s.domain !== t.domain) bad = t.name + ' is private to the ' + E[t.domain].name + ' domain and cannot be used from ' + E[s.domain].name;
      if (bad) { r.violation = 'visibility-violation'; var d = D('visibility-violation', 'error', bad, r.file, r.to, { ws: r.ws, rel: r.id }); if (d) r.vdiag = d; }
    });
    order.forEach(function (id) {
      var e = E[id];
      if (SOFT[e.kind] && !e.pod && !(E[e.parent] && SOFT[E[e.parent].kind])) D('missing-owner', 'warning', e.name + ' has no owner, so it does not resolve to a pod, domain or org. Add owner <enterprise.org.domain.pod>', e.file, { s: e.idS, e: e.idE, line: e.line, col: e.col }, { ws: e.ws, el: id });
    });
    // sync cycles between software elements
    (function () {
      var adj = {}; function host(id) { var e = E[id]; while (e && !SOFT[e.kind]) e = E[e.parent]; return e && e.id; }
      rels.forEach(function (r) { if (r.async || !r.src || !r.dst) return; var a = host(r.src), b = host(r.dst); if (a && b && a !== b) (adj[a] = adj[a] || []).push({ to: b, r: r }); });
      var color = {}, seen = {};
      function dfs(u, stack) { color[u] = 1; stack.push(u); (adj[u] || []).forEach(function (x) { if (color[x.to] === 1) { var cyc = stack.slice(stack.indexOf(x.to)), key = cyc.slice().sort().join(); if (!seen[key]) { seen[key] = 1; D('sync-cycle', 'warning', 'Synchronous cycle: ' + cyc.concat(x.to).join(' -> '), x.r.file, x.r.from, { ws: x.r.ws }); } } else if (!color[x.to]) dfs(x.to, stack); }); stack.pop(); color[u] = 2; }
      Object.keys(adj).forEach(function (u) { if (!color[u]) dfs(u, []); });
    })();
    var M = { packs: Object.assign({}, ICON_PACKS, customPacks), E: E, order: order, rels: rels, flows: flows, decisions: decisions, rules: rules, views: views, places: places, refs: refs, diags: diags, imports: imports, files: files, ws: WS, fedVisible: fedVisible, up: up, allRels: allRels };
    // custom rules
    if (opts.rules !== false) rules.forEach(function (ru) {
      if (opts.ruleOff && opts.ruleOff[ru.short]) return;
      var res = runRule(M, ru); ru.result = res;
      res.hits.forEach(function (h) { var at = h.rel || E[h.el]; var d = { code: ru.short, sev: ru.props.severity || 'error', msg: ru.name + ': ' + h.text, file: at.file, ws: at.ws, s: h.rel ? h.rel.s : at.idS, e: h.rel ? h.rel.e : at.idE, line: at.line, col: at.col, rule: ru.id, rel: h.rel && h.rel.id, el: h.el }; diags.push(d); });
      if (res.error) diags.push({ code: 'rule-syntax', sev: 'error', msg: 'Rule ' + ru.short + ': ' + res.error.msg, file: ru.file, ws: ru.ws, s: ru.condS + res.error.s, e: ru.condS + res.error.e, line: ru.condLine, col: 1 });
    });
    diags.forEach(function (d) { if (!d.ws) d.ws = (files.filter(function (f) { return f.path === d.file; })[0] || {}).ws; });
    return M;
  }

  /* ------------------------------------------------------------- rule conditions */
  var FIELD_ROOTS = { source: 1, target: 1, kind: 1, owner: 1, pod: 1, domain: 1, org: 1, lifecycle: 1, visibility: 1, tags: 1, technology: 1, async: 1, protocol: 1, criticality: 1, agreement: 1, name: 1, id: 1, label: 1, workspace: 1 };
  function parseCond(text) {
    var L = lex(text), T = L.toks.filter(function (t) { return t.t !== 'nl' && t.t !== 'cmt'; }), p = 0;
    if (L.errs.length) return { error: { msg: L.errs[0].msg, s: L.errs[0].s, e: L.errs[0].e }, toks: T };
    function fail(msg, t) { var e = new Error(msg); e.tok = t || T[p]; throw e; }
    function kw(v) { return T[p].t === 'ident' && T[p].v === v; }
    function or() { var l = and(); while (kw('or')) { p++; l = { op: 'or', a: l, b: and() }; } return l; }
    function and() { var l = un(); while (kw('and')) { p++; l = { op: 'and', a: l, b: un() }; } return l; }
    function un() {
      if (kw('not') && !(T[p + 1] && T[p + 1].v === 'in')) { p++; return { op: 'not', a: un() }; }
      if (isP(T[p], '(')) { p++; var x = or(); if (!isP(T[p], ')')) fail('Missing ")"'); p++; return x; }
      return cmp();
    }
    function operand() {
      var t = T[p];
      if (t.t === 'str') { p++; return { lit: t.v }; }
      if (t.t === 'num') { p++; return { lit: Number(t.v) }; }
      if (t.t === 'bool') { p++; return { lit: t.v === 'true' }; }
      if (isP(t, '[')) { p++; var items = []; while (!isP(T[p], ']')) { if (T[p].t === 'eof') fail('Missing "]"'); if (isP(T[p], ',')) { p++; continue; } items.push(operand().lit); } p++; return { lit: items }; }
      if (t.t === 'ident') {
        var segs = [t.v]; p++;
        while (isP(T[p], '.') && T[p + 1] && T[p + 1].t === 'ident') { segs.push(T[p + 1].v); p += 2; }
        if (FIELD_ROOTS[segs[0]]) return { path: segs, s: t.s };
        if (segs.length === 1) return { lit: segs[0], bare: true };
        return { path: segs, s: t.s };
      }
      fail(t.t === 'eof' ? 'The condition ends too early' : 'Unexpected "' + t.v + '"', t);
    }
    function cmp() {
      var a = operand(), t = T[p];
      if (t.t === 'op') { p++; return { op: t.v, a: a, b: operand() }; }
      if (kw('in')) { p++; return { op: 'in', a: a, b: operand() }; }
      if (kw('not') && T[p + 1] && T[p + 1].v === 'in') { p += 2; return { op: 'not', a: { op: 'in', a: a, b: operand() } }; }
      if (kw('contains')) { p++; return { op: 'contains', a: a, b: operand() }; }
      if (kw('exists')) { p++; return { op: 'exists', a: a }; }
      if (a.path && (a.path[a.path.length - 1] === 'async')) return { op: 'truthy', a: a };
      fail('Expected ==, !=, in, contains or exists after "' + (a.path ? a.path.join('.') : a.lit) + '"', t);
    }
    try {
      if (T[0].t === 'eof') fail('Write a condition, for example: target.kind == datastore');
      var ast = or(); if (T[p].t !== 'eof') fail('Unexpected "' + T[p].v + '"; join conditions with and / or');
      return { ast: ast, toks: T };
    } catch (e) { var tk = e.tok || T[T.length - 1]; return { error: { msg: e.message, s: tk.s, e: Math.max(tk.e, tk.s + 1) }, toks: T }; }
  }
  function condText(n) {
    if (!n) return '';
    if (n.path) return n.path.join('.');
    if ('lit' in n) return Array.isArray(n.lit) ? '[' + n.lit.join(', ') + ']' : typeof n.lit === 'string' && !n.bare ? '"' + n.lit + '"' : String(n.lit);
    if (n.op === 'and' || n.op === 'or') return '(' + condText(n.a) + ' ' + n.op + ' ' + condText(n.b) + ')';
    if (n.op === 'not') return 'not ' + condText(n.a);
    if (n.op === 'exists') return condText(n.a) + ' exists';
    if (n.op === 'truthy') return condText(n.a);
    return condText(n.a) + ' ' + n.op + ' ' + condText(n.b);
  }
  function elView(M, id) {
    var e = M.E[id]; if (!e) return {};
    var sh = function (x) { return x ? M.E[x].short : undefined; };
    return { id: id, kind: e.kind, name: e.name, owner: e.pod, pod: sh(e.pod), domain: sh(e.domain), org: sh(e.org), lifecycle: e.props.lifecycle, visibility: e.vis, tags: [].concat(e.props.tags || []), technology: e.props.technology, workspace: e.ws };
  }
  function evalCond(n, subj) {
    function get(o) { if (!o) return undefined; if ('lit' in o) return o.lit; var v = subj; o.path.forEach(function (k) { v = v == null ? undefined : v[k]; }); return v; }
    switch (n.op) {
      case 'and': return evalCond(n.a, subj) && evalCond(n.b, subj);
      case 'or': return evalCond(n.a, subj) || evalCond(n.b, subj);
      case 'not': return !evalCond(n.a, subj);
      case 'exists': var x = get(n.a); return x != null && x !== '' && !(Array.isArray(x) && !x.length);
      case 'truthy': return !!get(n.a);
      case '==': return String(get(n.a)) === String(get(n.b));
      case '!=': return String(get(n.a)) !== String(get(n.b));
      case 'in': var l = get(n.b); return Array.isArray(l) && l.map(String).indexOf(String(get(n.a))) >= 0;
      case 'contains': var c = get(n.a); return Array.isArray(c) ? c.map(String).indexOf(String(get(n.b))) >= 0 : String(c || '').indexOf(String(get(n.b))) >= 0;
    }
    return false;
  }
  function runRule(M, ru, condOverride) {
    var P = parseCond(condOverride != null ? condOverride : ru.cond || ''), hits = [];
    if (P.error) return { error: P.error, hits: hits, checked: 0 };
    var subjectRel = (ru.subject || 'relationship') === 'relationship', deny = (ru.mode || 'deny') === 'deny', checked = 0;
    if (subjectRel) M.rels.forEach(function (r) {
      if (!r.src || !r.dst) return; checked++;
      var subj = { source: elView(M, r.src), target: elView(M, r.dst), async: r.async, protocol: r.props.protocol, criticality: r.props.criticality, agreement: r.props.agreement, label: r.label };
      var v = evalCond(P.ast, subj); if (deny ? v : !v) hits.push({ rel: r, text: r.from.text + ' ' + r.arrow + ' ' + r.to.text });
    });
    else M.order.forEach(function (id) {
      var e = M.E[id]; if (!(SOFT[e.kind] || CONTRACT[e.kind])) return; checked++;
      var v = evalCond(P.ast, elView(M, id)); if (deny ? v : !v) hits.push({ el: id, text: e.name + ' (' + id + ')' });
    });
    return { ast: P.ast, hits: hits, checked: checked };
  }

  /* ------------------------------------------------------------- formatter (keeps comments) */
  function format(src) {
    var L = lex(src); if (L.errs.length) return { text: src, error: L.errs[0].msg + ' on line ' + L.errs[0].line };
    var lines = {}, out = [], depth = 0, bdepth = 0;
    L.toks.forEach(function (t) { if (t.t === 'nl' || t.t === 'eof') return; (lines[t.line] = lines[t.line] || []).push(t); });
    var srcLines = src.split('\n'), skipUntil = 0;
    for (var ln = 1; ln <= srcLines.length; ln++) {
      if (ln <= skipUntil) continue;
      var ts = lines[ln];
      if (!ts) { out.push(''); continue; }
      var d = depth + bdepth; if (isP(ts[0], '}')) d = Math.max(0, d - 1); if (isP(ts[0], ']')) d = Math.max(0, d - 1);
      var s = '';
      ts.forEach(function (t, i) {
        var txt = src.slice(t.s, t.e), prev = ts[i - 1];
        if (t.t === 'cmt' && t.block && txt.indexOf('\n') >= 0) { skipUntil = ln + txt.split('\n').length - 1; }
        if (!prev) { s += txt; return; }
        var tight = isP(t, '.') || isP(prev, '.') || isP(t, ',') || isP(t, ']') || isP(t, ')') || isP(t, ':') || isP(prev, '[') || isP(prev, '(') || isP(t, '=') || isP(prev, '=') || (isP(prev, ':') && i !== 2);
        s += (t.t === 'cmt' ? '  ' : tight ? '' : ' ') + txt;
        if (isP(t, '{')) depth++; if (isP(t, '}') && i > 0) depth = Math.max(0, depth - 1);
        if (isP(t, '[')) bdepth++; if (isP(t, ']') && i > 0) bdepth = Math.max(0, bdepth - 1);
      });
      if (isP(ts[0], '}')) depth = Math.max(0, depth - 1); if (isP(ts[0], '{')) depth++;
      if (isP(ts[0], ']')) bdepth = Math.max(0, bdepth - 1); if (isP(ts[0], '[')) bdepth++;
      if (skipUntil > ln) { out.push(new Array(d + 1).join('  ') + s); for (var q = ln + 1; q <= skipUntil; q++) out.push(srcLines[q - 1]); continue; }
      out.push(new Array(d + 1).join('  ') + s);
    }
    // blank-line rules: at most one, none after "{" or before "}", none at the ends
    var res = [];
    out.forEach(function (l, i) {
      if (l === '') { var p = res[res.length - 1]; var nx = out.slice(i + 1).filter(function (x) { return x !== ''; })[0]; if (p === undefined || p === '' || /\{\s*$/.test(p) || (nx && /^\s*\}/.test(nx)) || nx === undefined) return; }
      res.push(l.replace(/\s+$/, ''));
    });
    return { text: res.join('\n') + '\n' };
  }

  /* ------------------------------------------------------------- highlighter: token classes */
  var KW = { import: 1, from: 1, where: 1, and: 1, or: 1, not: 1, in: 1, contains: 1, exists: 1, relationship: 1, element: 1 };
  function esc(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function highlight(src) {
    var L = lex(src), out = '', pos = 0, start = true, mode = '', afterKind = false, key = '';
    var T = L.toks;
    for (var i = 0; i < T.length; i++) {
      var t = T[i]; if (t.t === 'eof') break;
      if (t.s > pos) out += esc(src.slice(pos, t.s));
      var txt = src.slice(t.s, t.e), cls = '';
      if (t.t === 'nl' || isP(t, '{') || isP(t, '}')) { out += esc(txt); pos = t.e; if (!(t.t === 'nl' && mode === 'list')) { start = true; mode = ''; afterKind = false; } continue; }
      if (t.t === 'cmt') cls = 'tk-c';
      else if (t.t === 'str') cls = 'tk-s';
      else if (t.t === 'num' || t.t === 'bool') cls = 'tk-n';
      else if (t.t === 'arrow') cls = 'tk-a';
      else if (t.t === 'op') cls = 'tk-o';
      else if (t.t === 'p') { cls = 'tk-p'; if (t.v === '[') mode = mode === 'ref' ? 'list' : mode; }
      else if (t.t === 'ident') {
        if (start) {
          var j = i, rel = false; while (T[j] && T[j].t !== 'nl' && !isP(T[j], '{') && !isP(T[j], '}') && T[j].t !== 'eof') { if (T[j].t === 'arrow') rel = true; j++; }
          if (rel) { cls = 'tk-r'; mode = 'relref'; }
          else if (KINDS[t.v]) { cls = 'tk-k'; afterKind = true; mode = 'el'; }
          else if (t.v === 'provides') { cls = 'tk-pk'; mode = 'provides'; }
          else if (KW[t.v]) { cls = 'tk-kw'; mode = 'import'; }
          else { cls = 'tk-pk'; key = t.v; mode = PROPS[t.v] === 'ref' || PROPS[t.v] === 'reflist' ? 'ref' : PROPS[t.v] === 'cond' ? 'cond' : 'val'; }
          start = false;
        } else if (mode === 'provides' && KINDS[t.v]) { cls = 'tk-k'; afterKind = true; mode = 'el'; }
        else if (afterKind) { cls = 'tk-d'; afterKind = false; }
        else if (mode === 'relref' || mode === 'ref' || mode === 'list') cls = 'tk-r';
        else if (mode === 'cond') cls = KW[t.v] ? 'tk-kw' : FIELD_ROOTS[t.v] ? 'tk-f' : 'tk-v';
        else if (KW[t.v]) cls = 'tk-kw';
        else if (T[i + 1] && isP(T[i + 1], '=')) cls = 'tk-nm';
        else cls = 'tk-v';
      }
      if (t.t === 'str' && mode === 'relref') mode = 'val';
      if (t.t === 'arrow') mode = 'relref';
      out += cls ? '<span class="' + cls + '">' + esc(txt) + '</span>' : esc(txt);
      pos = t.e;
    }
    out += esc(src.slice(pos));
    return out;
  }

  /* ------------------------------------------------------------- helpers */
  function sampleFiles(sample, override) {
    var out = [];
    Object.keys(sample.workspaces).forEach(function (w) { var ws = sample.workspaces[w]; Object.keys(ws.files).forEach(function (p) { out.push({ ws: w, path: p, text: override && override[w + ':' + p] != null ? override[w + ':' + p] : ws.files[p] }); }); });
    return out;
  }
  function lineCol(text, off) { var l = 1, c = 1; for (var i = 0; i < off && i < text.length; i++) { if (text[i] === '\n') { l++; c = 1; } else c++; } return { line: l, col: c }; }
  function offsetOf(text, line, col) { var ls = text.split('\n'), o = 0; for (var i = 0; i < line - 1 && i < ls.length; i++) o += ls[i].length + 1; return o + (col || 1) - 1; }
  // reference text for `id` as written from workspace `ws` (alias-prefixed across workspaces)
  function refFrom(M, id, ws) {
    var e = M.E[id]; if (!e) return id;
    if (ORG[e.kind]) return id;
    if (e.ws === ws) return id.slice((M.ws[ws] || { prefix: '' }).prefix.length);
    var al = M.imports[ws] || {}; for (var a in al) if (al[a].ws === e.ws) return a + '.' + id.slice((M.ws[e.ws] || { prefix: '' }).prefix.length);
    return id;
  }
  function label(M, id) { var e = M.E[id]; return e ? e.name : id; }

  var API = { ICON_PACKS: ICON_PACKS, SHAPES: SHAPES, DEFAULT_SHAPE: DEFAULT_SHAPE, TECH_ICON: TECH_ICON, suggestIcon: suggestIcon, closest: closest, KINDS: KINDS, PROPS: PROPS, ENUMS: ENUMS, CHILD: CHILD, ORG: ORG, SOFT: SOFT, CONTRACT: CONTRACT, BUILTINS: BUILTINS, FIELD_ROOTS: FIELD_ROOTS,
    lex: lex, parse: parse, build: build, parseCond: parseCond, condText: condText, evalCond: evalCond, runRule: runRule, elView: elView, format: format, highlight: highlight, esc: esc,
    sampleFiles: sampleFiles, lineCol: lineCol, offsetOf: offsetOf, refFrom: refFrom, label: label, adrName: adrName };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else G.TOPO = API;
})(typeof window !== 'undefined' ? window : this);
