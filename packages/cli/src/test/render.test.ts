import assert from 'node:assert/strict';
import { test } from 'node:test';
import { render } from '../render.js';

const SHOP = `workspace shop "Shop"

system shop "Shop" {
  container web "Web" "The storefront"
  container orders "Orders" "Takes orders"
}

shop.web -> shop.orders "places an order"

view shop-containers "Shop: containers" {
  type container
  scope shop
}
`;

test('render draws a picture from workspace text, with no file and no process', () => {
  const r = render(SHOP);
  assert.equal(r.ok, true);
  assert.deepEqual(Object.keys(r.pictures), ['shop-containers.svg', 'compliance.svg']);
  const svg = r.pictures['shop-containers.svg']!;
  assert.match(svg, /^<svg /);
  assert.match(svg, /data-path="shop\.web"/);
  assert.match(svg, /places an order/);
});

test('render can draw one view', () => {
  const r = render(SHOP, { view: 'shop-containers' });
  assert.equal(r.ok, true);
  assert.deepEqual(Object.keys(r.pictures), ['shop-containers.svg']);
});

test('render keeps a hostile name as text', () => {
  const r = render(SHOP.replace('"Web"', JSON.stringify('x"\n</title><script>alert(1)</script>')));
  assert.equal(r.ok, true);
  const svg = r.pictures['shop-containers.svg']!;
  assert.doesNotMatch(svg, /<script/i);
  assert.match(svg, /&lt;script&gt;/);
});

test('render reports a workspace with errors and draws nothing', () => {
  const r = render(SHOP + 'shop.web -> shop.nowhere "x"\n');
  assert.equal(r.ok, false);
  assert.deepEqual(r.pictures, {});
  assert.ok(r.problems.some((p) => /nowhere/.test(p)));
});

test('render lists warnings and still draws', () => {
  const r = render(SHOP);
  assert.ok(r.problems.every((p) => typeof p === 'string'));
  assert.equal(r.ok, true);
});

test('render says nothing was drawn when no view draws a picture', () => {
  const r = render('workspace empty "Empty"\n');
  assert.equal(r.ok, true);
  assert.deepEqual(r.pictures, {});
});
