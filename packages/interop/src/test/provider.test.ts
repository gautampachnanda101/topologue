import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { exportModel } from '../index.js';
import { load } from './fixture.js';

const source = `system shop { container web }
deployment prod "Production" {
  provider aws
  region eu "Europe" {
    node n1 { run shop.web }
  }
}
deployment dr "Recovery" {
  region west "West" {
    provider gcp
    node n2 { run shop.web }
  }
}
deployment edge "Edge" {
  provider Fly.io
  region fra "Frankfurt" { node n3 { run shop.web } }
}
deployment plain "Plain" {
  region x "X" { node n4 { run shop.web } }
}`;

describe('naming the cloud provider on the diagram', () => {
  const model = load(source);
  const svg = (name: string) => exportModel(model, 'svg').files[`${name}.svg`]!;
  const titles = (name: string) => [...svg(name).matchAll(/<g class="boundary"[^>]*><title>([^<]*)<\/title>/g)].map((m) => m[1]);

  it('puts the provider, with its usual name, on the outermost boundary of the deployment', () => {
    assert.deepEqual(titles('prod')[0], 'AWS · Europe · region');
  });

  it('uses the nearest provider, so a region can differ from its deployment', () => {
    assert.deepEqual(titles('dr')[0], 'Google Cloud · West · region');
  });

  it('writes a provider it does not know as it was given, and says nothing when none is set', () => {
    assert.deepEqual(titles('edge')[0], 'Fly.io · Frankfurt · region');
    assert.deepEqual(titles('plain')[0], 'X · region');
  });

  it('knows `provider` as a property of the language', () => {
    assert.deepEqual(model.diagnostics.filter((d) => /provider/.test(d.message)), []);
  });
});

describe('saying what a box is and how it scales', () => {
  const model = load(`system shop {
  container web
  container nightly { shape function }
  container cache { shape cache }
}
deployment prod {
  region eu "Europe" {
    node n1 "Pool" {
      run shop.web replicas=3 scaling="2-10 on cpu" size="m5.large"
      run shop.nightly
    }
    node n2 { run shop.web replicas=2 }
  }
}`);
  const svg = exportModel(model, 'svg').files['prod.svg']!;

  it('names the kind of thing when the kind alone does not say it', () => {
    assert.match(svg, /container · function/);
    assert.doesNotMatch(svg, /container · service/);
  });

  it('shows how many run, how they scale and what size they are', () => {
    assert.match(svg, /container · ×3 · 2-10 on cpu · m5\.large/);
    assert.match(svg, /container · ×2/, 'each place keeps its own numbers');
  });

  it('names the type on boundaries too, unless the name already says it', () => {
    assert.match(svg, /Pool · virtual machine/);
    assert.match(svg, /<title>Europe · region<\/title>/);
    assert.doesNotMatch(exportModel(load('deployment d { region r "North region" { node n { run s.c } } }\nsystem s { container c }'), 'svg').files['d.svg']!, /region · region/, 'not said twice');
  });
});
