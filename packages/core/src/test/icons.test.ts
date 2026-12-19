import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { glyphLines, ICON_SHAPES, SERVICE_SHAPES, serviceShape, inferShape, placeGlyph, tileColour, QUIET_SHAPES, SHAPE_GLYPHS, SHAPES, loadSources } from '../index.js';

const load = (source: string) => loadSources({ '/w/workspace.topo': source }, '/w/workspace.topo');
const warnings = (source: string) => load(source).diagnostics.filter((d) => d.code === 'unknown-shape');

describe('the icons that ship with Topologue', () => {
  it('draws every shape as lines inside its 24 by 24 grid', () => {
    assert.ok(SHAPES.length >= 28);
    for (const shape of SHAPES) {
      const lines = SHAPE_GLYPHS[shape];
      assert.ok(lines.length > 0, shape);
      for (const line of lines) {
        assert.ok(line.length >= 2, shape);
        for (const [x, y] of line) assert.ok(x >= 0 && x <= 24 && y >= 0 && y <= 24, `${shape} stays on the grid`);
      }
    }
  });

  it('includes the shapes for clouds, regions, clusters and common services', () => {
    for (const shape of ['cloud', 'region', 'az', 'k8s-cluster', 'vm', 'database', 'queue', 'api-gateway', 'load-balancer', 'cdn', 'firewall', 'vault', 'function', 'event-bus', 'bucket']) {
      assert.ok(SHAPES.includes(shape), shape);
    }
  });

  it('moves and scales a shape, rounded to two places', () => {
    const [first] = placeGlyph('database', 100, 50, 48)!;
    const [[px, py]] = SHAPE_GLYPHS.database;
    assert.deepEqual(first[0], [Math.round((100 + px[0] * 2) * 100) / 100, Math.round((50 + px[1] * 2) * 100) / 100]);
    assert.equal(placeGlyph('no-such-shape', 0, 0, 24), undefined);
    assert.equal(placeGlyph(undefined, 0, 0, 24), undefined);
    assert.equal(placeGlyph('toString', 0, 0, 24), undefined, 'inherited names are not shapes');
  });

  it('leaves out the quiet shapes when drawing on a box, because the kind already says it', () => {
    for (const shape of QUIET_SHAPES) {
      assert.ok(placeGlyph(shape, 0, 0, 24));
      assert.equal(glyphLines(shape, 0, 0, 24), undefined);
    }
    assert.ok(glyphLines('database', 0, 0, 24));
    assert.equal(glyphLines(undefined, 0, 0, 24), undefined);
  });
});

describe('the shape of an element', () => {
  const system = (shape: string) => `system s {\n  container a {\n    shape ${shape}\n  }\n}\n`;

  it('accepts every shape Topologue draws', () => {
    for (const shape of SHAPES) assert.deepEqual(warnings(system(shape)), [], shape);
  });

  it('warns about an unknown shape and suggests close ones', () => {
    const [w] = warnings(system('databse'));
    assert.match(w.message, /'databse' is not a shape Topologue draws \(did you mean 'database'\?\)/);
    assert.match(w.message, /the shapes are person, system/);
    assert.equal(w.severity, 'warning');
  });

  it('warns without a suggestion when nothing is close', () => {
    const [w] = warnings(system('zzzzzzzzzzzzzzzz'));
    assert.doesNotMatch(w.message, /did you mean/);
  });

  it('takes a default shape from the kind, including a deployment node', () => {
    const model = load('system s {\n  container a\n  datastore d\n}\ndeployment {\n  node n {\n    run s.a\n  }\n}\n');
    const shapes = Object.fromEntries([...model.elements.values()].map((e) => [e.kind, e.shape]));
    assert.equal(shapes.datastore, 'database');
    assert.equal(shapes.deployment, 'cloud');
  });
});

describe('choosing a shape from an icon name or a technology', () => {
  it('maps every named icon to a shape that is drawn', () => {
    assert.ok(SHAPES.length >= 60);
    for (const [name, shape] of Object.entries(ICON_SHAPES)) assert.ok(SHAPES.includes(shape), `${name} -> ${shape}`);
    for (const pack of ['aws', 'azure', 'gcp', 'k8s', 'tech']) assert.ok(Object.keys(ICON_SHAPES).some((k) => k.startsWith(`${pack}:`)), pack);
  });

  it('reads an icon name in any case and ignores dashes and spaces', () => {
    assert.equal(inferShape('aws:ecs', undefined), 'container');
    assert.equal(inferShape('AWS:Step-Functions', undefined), 'workflow');
    assert.equal(inferShape('gcp:nothing', undefined), 'cloud', 'a service of a known cloud that is not listed is still drawn, as a cloud');
    assert.equal(inferShape('acme:nothing', undefined), undefined, 'a name from no known pack says nothing');
    assert.equal(inferShape('gcp:cloud run', undefined), 'container', 'spaces are ignored');
  });

  it('falls back to words in the technology, and an icon wins over them', () => {
    assert.equal(inferShape(undefined, 'PostgreSQL 16'), 'database');
    assert.equal(inferShape(undefined, 'Kafka'), 'event-bus');
    assert.equal(inferShape(undefined, 'Swift, iOS'), 'mobile');
    assert.equal(inferShape(undefined, 'AWS S3'), 'bucket');
    assert.equal(inferShape(undefined, 'Go, Scenarios engine'), undefined, 'short words must stand alone');
    assert.equal(inferShape('aws:sqs', 'PostgreSQL'), 'queue');
    assert.equal(inferShape(undefined, undefined), undefined);
    assert.equal(inferShape('no:such', ''), undefined);
  });

  it('is used when a workspace gives no shape, and loses to a shape written in the file', () => {
    const shapeOf = (body: string) => load(`system s {\n  container a {\n    ${body}\n  }\n}\n`).elements.get('s.a')!.shape;
    assert.equal(shapeOf('technology "Redis"'), 'cache');
    assert.equal(shapeOf('icon aws:ecs'), 'container');
    assert.equal(shapeOf('technology "Redis"\n    shape queue'), 'queue');
    assert.equal(shapeOf('technology "Go"'), 'service', 'nothing said, so the kind decides');
  });
});

describe('the colour behind an icon', () => {
  it('is the colour of the family the shape belongs to, and the same for shapes in a family', () => {
    assert.ok(SHAPES.length >= 100);
    for (const shape of SHAPES.filter((s) => !QUIET_SHAPES.has(s))) assert.match(tileColour(shape), /^#[0-9a-f]{6}$/);
    assert.equal(tileColour('database'), tileColour('document-db'));
    assert.equal(tileColour('queue'), tileColour('topic'));
    assert.notEqual(tileColour('database'), tileColour('queue'));
    assert.notEqual(tileColour('firewall'), tileColour('vm'));
    assert.equal(new Set(SHAPES.map(tileColour)).size >= 10, true, 'ten families');
    for (const shape of SHAPES.filter((s) => !QUIET_SHAPES.has(s))) assert.notEqual(tileColour(shape), '#52606b', `${shape} belongs to a family`);
    assert.equal(tileColour('no-such-shape'), '#52606b');
  });
});

describe('every cloud service by name', () => {
  it('lists hundreds of AWS, Azure and Google Cloud services, each with a shape that exists', () => {
    for (const [name, shape] of Object.entries(SERVICE_SHAPES)) assert.ok(SHAPES.includes(shape), `${name} -> ${shape}`);
    for (const [provider, least] of [['aws', 200], ['azure', 150], ['gcp', 150]] as const) {
      assert.ok(Object.keys(SERVICE_SHAPES).filter((k) => k.startsWith(`${provider}:`)).length >= least, provider);
    }
  });

  it('knows the other clouds and platforms too, each with a shape that exists', () => {
    const least = { oracle: 100, ibm: 90, alibaba: 120, tencent: 90, huawei: 100, cloudflare: 60, digitalocean: 45, akamai: 45, hetzner: 20, ovh: 35, scaleway: 40, heroku: 25, vultr: 20, kubernetes: 50, openshift: 25, vmware: 30, snowflake: 35, databricks: 35 };
    for (const [provider, n] of Object.entries(least)) assert.ok(Object.keys(SERVICE_SHAPES).filter((k) => k.startsWith(`${provider}:`)).length >= n, provider);
    for (const [icon, shape] of [['oracle:Autonomous Database', 'database'], ['ibm:Code Engine', 'container'], ['alibaba:Function Compute', 'function'], ['tencent:TKE', 'k8s-cluster'], ['huawei:OBS', 'bucket'], ['cloudflare:Workers', 'edge-function'], ['digitalocean:Droplet', 'vm'], ['akamai:Linode', 'vm'], ['hetzner:Cloud Server', 'vm'], ['ovh:Object Storage', 'bucket'], ['scaleway:Kapsule', 'k8s-cluster'], ['heroku:Dyno', 'container'], ['vultr:VKE', 'k8s-cluster'], ['kubernetes:Ingress', 'api-gateway'], ['openshift:Route', 'api-gateway'], ['vmware:vSAN', 'disk'], ['snowflake:Warehouse', 'data-warehouse'], ['databricks:Unity Catalog', 'data-catalog']] as const) {
      assert.equal(inferShape(icon, undefined), shape, icon);
    }
    assert.equal(serviceShape('cloudflare:Brand New Queue Thing'), 'queue');
    assert.equal(serviceShape('oracle:Quantum Widget'), 'cloud');
  });

  it('finds a service however it is spelled', () => {
    for (const [icon, shape] of [['aws:Step Functions', 'workflow'], ['aws:step-functions', 'workflow'], ['azure:Cosmos DB', 'document-db'], ['azure:Key Vault', 'vault'], ['gcp:Cloud Run', 'container'], ['gcp:BigQuery', 'data-warehouse'], ['aws:Lambda', 'function']]) {
      assert.equal(inferShape(icon, undefined), shape, icon);
    }
  });

  it('knows services the older short list never had', () => {
    assert.equal(serviceShape('aws:Kinesis Data Firehose'), 'stream');
    assert.equal(inferShape('azure:Event Grid', undefined), 'event-bus');
    assert.equal(inferShape('gcp:Cloud Armor', undefined), 'firewall');
  });

  it('gives a service that is not listed a shape from the words in its name, and otherwise a cloud', () => {
    assert.equal(serviceShape('aws:Brand New Queue Thing'), 'queue');
    assert.equal(serviceShape('azure:Quantum Widget'), 'cloud');
    assert.equal(serviceShape('gcp:Fancy-Database'), 'database');
    assert.equal(inferShape('aws:Something Entirely New', undefined), 'cloud');
  });

  it('says nothing for a name from no cloud, so another icon pack can have it', () => {
    assert.equal(serviceShape('acme:widget'), undefined);
    assert.equal(serviceShape('widget'), undefined);
    assert.equal(inferShape('acme:widget', undefined), undefined);
  });
});
