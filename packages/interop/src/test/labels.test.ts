import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Drawable } from '../graph.js';
import { png } from '../png.js';
import { scene } from '../scene.js';
import { svg } from '../svg.js';
import { pdf } from '../pdf.js';

const drawn = (label: string) => png(scene(
  { name: 'g', title: 'G', nodes: [{ id: 'a', path: 'a', label, kind: 'container', technology: '', description: '', external: false, lane: '' } as Drawable['nodes'][number]], edges: [] },
  new Map([['a', { x: 0, y: 0 }]]),
)).data;

describe('shortened names in a PNG', () => {
  it('end in three dots, because the font has no ellipsis', () => {
    assert.ok(drawn('Name…').equals(drawn('Name...')), 'an ellipsis is drawn as three dots');
    assert.ok(!drawn('Name…').equals(drawn('Name.')), 'and not as one');
  });
});

describe('a name beside a picture', () => {
  const draw = (label: string, extra: Record<string, unknown>) => scene(
    { name: 'g', title: 'G', nodes: [{ id: 'a', path: 'a', label, kind: 'container', technology: '', description: '', external: false, lane: '', ...extra } as Drawable['nodes'][number]], edges: [] },
    new Map([['a', { x: 0, y: 0 }]]),
  );
  const namesIn = (markup: string) => [...markup.matchAll(/<text class="name"[^>]*>([^<]*)</g)].map((m) => m[1]!);
  const long = 'Customer notifications';

  it('goes on two lines, so that it stops before the picture in the corner', () => {
    for (const extra of [{ shape: 'database' }, { shape: 'database', icon: 'aws:rds' }, { image: 'data:image/svg+xml,x' }]) {
      assert.deepEqual(namesIn(svg(draw(long, extra))), ['Customer', 'notifications'], JSON.stringify(extra));
    }
    assert.deepEqual(namesIn(svg(draw('Orders database', { shape: 'database' }))), ['Orders', 'database'], 'split at the space');
    assert.deepEqual(namesIn(svg(draw('Orders', { shape: 'database' }))), ['Orders']);
    assert.deepEqual(namesIn(svg(draw('Thirteen char', { shape: 'database' }))), ['Thirteen char'], 'thirteen letters fit on one line');
  });

  it('is split after a dot, dash or underscore when there is no space', () => {
    assert.deepEqual(namesIn(svg(draw('video.uploaded', { shape: 'database' }))), ['video.', 'uploaded']);
    assert.deepEqual(namesIn(svg(draw('order-fulfilment-queue', { shape: 'database' }))), ['order-', 'fulfilment-q…']);
    assert.deepEqual(namesIn(svg(draw('process_payment_events', { shape: 'database' }))), ['process_', 'payment_even…']);
  });

  it('is cut where there is no space, and shortened if two lines are not enough', () => {
    assert.deepEqual(namesIn(svg(draw('Abcdefghijklmnopqrstuvwxyz', { shape: 'database' }))), ['Abcdefghijklm', 'nopqrstuvwxyz']);
    assert.deepEqual(namesIn(svg(draw('Abcdefghijklmnopqrstuvwxyzabcdefghijkl', { shape: 'database' }))), ['Abcdefghijklm', 'nopqrstuvwxy…']);
  });

  it('may use the whole width of a box that has no picture', () => {
    assert.deepEqual(namesIn(svg(draw(long, {}))), [long]);
    assert.deepEqual(namesIn(svg(draw(long, { shape: 'person' }))), [long], 'a quiet shape draws no picture');
    assert.deepEqual(namesIn(svg(draw(long, { shape: 'uml-class' }))), [long], 'an outline has no corner picture');
  });

  it('is written on two lines in a PDF and a PNG as well', () => {
    const text = pdf([draw(long, { shape: 'database' })]).toString('latin1');
    assert.ok(text.includes('(Customer) Tj') && text.includes('(notifications) Tj'));
    assert.ok(pdf([draw(long, {})]).toString('latin1').includes(`(${long}) Tj`));
    const one = png(draw(long, { shape: 'database' })).data, two = png(draw('Customer', { shape: 'database' })).data;
    assert.ok(!one.equals(two));
  });
});
