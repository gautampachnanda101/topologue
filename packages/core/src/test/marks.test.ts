import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { BADGES, BY_NAME, MARKS, MARK_NAMES, SERVICE_MARKS, WORDS, glyphLines, markFor, placeMark, wantedMark, SERVICE_SHAPES, serviceShape } from '../index.js';

const inGrid = (set: Record<string, [number, number][][]>, size: number) => {
  for (const [name, lines] of Object.entries(set)) {
    assert.ok(lines.length > 0, name);
    for (const line of lines) {
      assert.ok(line.length >= 2, name);
      for (const [x, y] of line) assert.ok(x >= -0.01 && x <= size + 0.01 && y >= -0.01 && y <= size + 0.01, `${name} leaves its grid at ${x},${y}`);
    }
  }
};

describe('marks and badges', () => {
  it('has dozens of marks and a badge for every provider, all inside their grids', () => {
    assert.ok(MARK_NAMES.length >= 70);
    inGrid(MARKS, 10);
    inGrid(BADGES, 6);
    const providers = new Set(Object.keys(SERVICE_SHAPES).map((k) => k.split(':')[0]));
    assert.deepEqual([...providers].sort(), Object.keys(BADGES).sort());
  });

  it('only ever names marks that exist', () => {
    for (const mark of [...Object.values(BY_NAME), ...WORDS.map(([, m]) => m), ...Object.values(SERVICE_MARKS)]) assert.ok(Object.hasOwn(MARKS, mark), mark);
  });

  it('picks the mark a service is known for, then one from the words in its name, then one from the name itself', () => {
    assert.equal(wantedMark('Lambda'), 'bolt');
    assert.equal(wantedMark('Image Recognition Studio'), 'camera');
    const odd = wantedMark('Zzqx');
    assert.ok(MARK_NAMES.includes(odd));
    assert.equal(wantedMark('Zzqx'), odd);
  });

  it('gives every listed service a mark, and a service of the same kind and provider its own', () => {
    for (const key of Object.keys(SERVICE_SHAPES)) assert.ok(SERVICE_MARKS[key], key);
    assert.notEqual(SERVICE_MARKS['aws:lambda'], SERVICE_MARKS['aws:stepfunctions']);
    assert.equal(SERVICE_MARKS['aws:kinesisfirehose'], SERVICE_MARKS['aws:kinesisdatafirehose']);
  });

  it('draws well over a thousand different service icons', () => {
    const drawn = new Set(Object.keys(SERVICE_SHAPES).map((k) => `${k.split(':')[0]}|${SERVICE_SHAPES[k]}|${SERVICE_MARKS[k]}`));
    assert.ok(drawn.size >= 1000, `only ${drawn.size} different icons`);
  });

  it('finds the mark and badge of a service, however it is written, and nothing for another icon', () => {
    assert.deepEqual(markFor('AWS:Lambda'), { mark: 'bolt', badge: 'aws' });
    assert.deepEqual(markFor('cloudflare:Workers'), { mark: SERVICE_MARKS['cloudflare:workers'], badge: 'cloudflare' });
    assert.equal(markFor('aws:A Brand New Search Service')?.mark, 'magnifier');
    assert.equal(markFor(undefined), undefined);
    assert.equal(markFor('widget'), undefined);
    assert.equal(markFor('acme:widget'), undefined);
  });

  it('places a mark inside the square it is given', () => {
    const lines = placeMark(MARKS, 'plus', 10, 100, 200, 20);
    assert.deepEqual(lines, [[[110, 202], [110, 218]], [[102, 210], [118, 210]]]);
  });

  it('draws a cloud service as its shape, its mark and its badge, and anything else as before', () => {
    const plain = glyphLines('function', 0, 0, 24)!;
    const named = glyphLines('function', 0, 0, 24, 'aws:lambda')!;
    assert.ok(named.length > plain.length);
    assert.deepEqual(glyphLines('function', 0, 0, 24, 'acme:thing'), plain);
    assert.equal(glyphLines('person', 0, 0, 24, 'aws:lambda'), undefined);
    assert.equal(glyphLines(undefined, 0, 0, 24, 'aws:lambda'), undefined);
    assert.equal(serviceShape('aws:lambda'), 'function');
  });
});
