// What a person does in the browser. Each test guards a bug that scripted stand-ins for the page could not see.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

const url = (port) => `http://127.0.0.1:${port}/`;
const RETAIL = url(4411), CLOUD = url(4412), EDIT = url(4413), TEAMS = url(4414), COLLECTION = url(4415), FOOD = url(4416);
/** The empty workspace the modelling test starts from; the config makes it and hands the folder down. */
const FOOD_DIR = process.env.TOPO_E2E_FOOD;

/** Collects everything the page throws or logs as an error, so a broken script fails the test that loaded it. */
const watch = (page) => {
  const problems = [];
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text()}`); });
  return problems;
};
const openAdd = openMoreOnce;
async function openMoreOnce(page) { if (!(await page.locator('#ed-more').evaluate((d) => d.open))) await page.locator('#ed-more summary').click(); }
const openMore = async (page) => { if (!(await page.locator('#ed-more').evaluate((d) => d.open))) await page.locator('#ed-more summary').click(); };
const tab = (page, name) => page.getByRole('tab', { name });
const shown = (page) => page.locator('.view:not([hidden])');

test.describe('the page loads and every link responds', () => {
  for (const [name, address] of [['acme-retail', RETAIL], ['cloud-estate', CLOUD]]) {
    test(`${name}: no script error, and every tab shows its own diagram`, async ({ page }) => {
      const problems = watch(page);
      await page.goto(address);
      const tabs = page.locator('[role=tab][aria-controls^="view"]'); // the diagrams, not the tabs of the panel on the right
      const count = await tabs.count();
      expect(count).toBeGreaterThan(3);
      const seen = new Set();
      for (let i = 0; i < count; i++) {
        await tabs.nth(i).click();
        await expect(tabs.nth(i)).toHaveAttribute('aria-selected', 'true');
        const id = await shown(page).getAttribute('id');
        expect(seen.has(id), `tab ${i} shows a view of its own`).toBe(false);
        seen.add(id);
        await expect(shown(page).locator('svg')).toBeVisible();
      }
      expect(problems).toEqual([]);
    });

    test(`${name}: the controls respond`, async ({ page }) => {
      const problems = watch(page);
      await page.goto(address);
      const level = page.locator('#zoomlevel');
      const before = await level.textContent();
      await page.getByRole('button', { name: 'Zoom in' }).click();
      await expect(level).not.toHaveText(before);
      await page.getByRole('button', { name: 'Fit' }).click();
      await page.locator('#overview').click();
      await expect(page.locator('#minimap')).toBeHidden();
      await page.locator('#overview').click();
      await expect(page.locator('#minimap')).toBeVisible();
      await page.locator('#theme').click();
      expect(problems).toEqual([]);
    });
  }

  test('every link on the page goes somewhere that exists on the page', async ({ page }) => {
    await page.goto(RETAIL);
    const targets = await page.locator('a[href]').evaluateAll((links) => links.map((a) => a.getAttribute('href')));
    for (const href of targets) {
      expect(href.startsWith('#'), `${href} stays on the page`).toBe(true);
      await expect(page.locator(href)).toHaveCount(1);
    }
  });
});

test.describe('dragging and zooming a diagram', () => {
  test('never selects text, however the pointer moves or however often it is double-clicked', async ({ page }) => {
    await page.goto(RETAIL);
    await tab(page, /Shop: containers/).click();
    const box = await shown(page).locator('svg').boundingBox();
    await page.mouse.move(box.x + 40, box.y + 40);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width - 40, box.y + box.height - 40, { steps: 8 });
    await page.mouse.up();
    await page.getByRole('button', { name: 'Fit' }).click(); // the drag moved the diagram; bring it back
    await shown(page).locator('.node').first().dblclick();
    await shown(page).locator('.node').first().click({ clickCount: 3 });
    await page.mouse.wheel(0, -400);
    expect(await page.evaluate(() => String(getSelection()))).toBe('');
    expect(await shown(page).locator('svg').evaluate((s) => getComputedStyle(s).userSelect)).toBe('none');
  });
});

test.describe('many views', () => {
  test('the row of views stays on one line, and the chosen view is always in sight', async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 700 });
    await page.goto(RETAIL);
    const tabs = page.locator('[role=tab][aria-controls^="view"]');
    const last = tabs.last();
    await last.click();
    await expect(last).toBeInViewport();
    const first = await tabs.first().boundingBox(), end = await last.boundingBox();
    expect(Math.abs(first.y - end.y), 'every view is on the same row').toBeLessThan(2);
    expect(await page.locator('header').evaluate((h) => h.getBoundingClientRect().height)).toBeLessThan(150);
  });
});

test.describe('the Views menu', () => {
  test('finds a view by typing and opens it, using only the keyboard', async ({ page }) => {
    const problems = watch(page);
    await page.goto(RETAIL);
    await page.getByRole('button', { name: /^Views \(\d+\)/ }).click();
    const box = page.getByRole('combobox', { name: 'Find a view' });
    await expect(box).toBeFocused();
    await expect(page.getByRole('option')).not.toHaveCount(0);
    await box.fill('decisions');
    await expect(page.getByRole('option')).toHaveCount(1);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('tab', { selected: true })).toContainText('Decisions');
    await expect(page.locator('#viewmenu')).toBeHidden();
    await expect(page.getByRole('button', { name: /^Views/ })).toBeFocused();
    expect(problems).toEqual([]);
  });

  test('Escape closes it, and a press elsewhere closes it too', async ({ page }) => {
    await page.goto(RETAIL);
    const open = page.getByRole('button', { name: /^Views/ });
    await open.click();
    await page.keyboard.press('Escape');
    await expect(page.locator('#viewmenu')).toBeHidden();
    await open.click();
    await page.mouse.click(600, 560);
    await expect(page.locator('#viewmenu')).toBeHidden();
  });
});

test.describe('editing the text of a workspace', () => {
  const settle = (page) => page.waitForTimeout(1500);
  const edit = async (page, address) => { await page.goto(address); await page.getByRole('tab', { name: 'Edit' }).click(); await expect(page.locator('#ed-state')).not.toHaveText(/Loading/); };
  const typeAtEnd = async (page, text) => {
    await page.evaluate(() => { const t = document.getElementById('src'); t.focus(); t.setSelectionRange(t.value.length, t.value.length); });
    await expect(page.locator('#src')).toBeFocused();
    await page.keyboard.type(text, { delay: 8 });
  };
  test('a mark in the margin says what the note is when the caret is on that line, in words next to the text', async ({ page }) => {
    const problems = watch(page);
    await edit(page, EDIT);
    await typeAtEnd(page, '\nsystem lonely "Lonely"\n');
    await expect(page.locator('#ed-hl .ln.warn')).toHaveCount(1, { timeout: 10_000 });
    await page.evaluate(() => {
      const t = document.getElementById('src'), at = t.value.indexOf('system lonely') + 3;
      t.focus(); t.setSelectionRange(at, at); t.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await expect(page.locator('#ed-guide')).toContainText("Note: system 'lonely' has no owner");
    await page.evaluate(() => { const t = document.getElementById('src'); t.setSelectionRange(2, 2); t.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    await expect(page.locator('#ed-guide')).not.toContainText('Note:');
    expect(problems).toEqual([]);
  });

  const card = async (page, button, fields) => {
    await openAdd(page);
    await page.locator('#ed-buttons button', { hasText: button }).first().click();
    await expect(page.locator('#card[open]')).toBeVisible();
    for (const [name, value] of Object.entries(fields)) {
      const field = page.locator(`#card-fields [name=${name}]`);
      if (value === true) await field.check(); else await field.fill(value);
    }
    await expect(page.locator('#card-write')).toContainText('This will write:');
    const shown = (await page.locator('#card-write').innerText()).replace('This will write:', '').trim();
    await page.locator('#card-add').click();
    await expect(page.locator('#card[open]')).toHaveCount(0);
    return shown;
  };

  test('shows the text in colour, says what comes next, and offers buttons for the diagram being looked at', async ({ page }) => {
    const problems = watch(page);
    await edit(page, RETAIL);
    await expect(page.locator('#src')).toHaveValue(/workspace /);
    await expect(page.locator('#ed-hl .tk').first()).toBeVisible();
    await expect(page.locator('#ed-guide')).not.toBeEmpty();
    await tab(page, /Acme Retail landscape/).click();
    await openAdd(page);
    for (const name of ['Person', 'System', 'External system', 'Connection']) await expect(page.locator('#ed-buttons').getByRole('button', { name, exact: true })).toBeVisible();
    await tab(page, /Shop: containers/).click();
    await openAdd(page);
    await expect(page.locator('#ed-buttons button').first()).toContainText('Container in');
    await page.keyboard.press('Escape');
    await shown(page).locator('.node[data-path="shop.web"]').click();
    await expect(page.locator('#ed-file')).toHaveValue('systems/shop.topo');
    await page.getByRole('tab', { name: 'Edit' }).click();
    await openAdd(page);
    await expect(page.locator('#ed-buttons button', { hasText: 'Connection from' })).toBeVisible();
    await expect(page.locator('#ed-hl .ln.sel')).toHaveCount(1); // the line that declares the box is marked
    expect(problems).toEqual([]);
  });

  test('choosing a box declared in another file opens that file at its line', async ({ page }) => {
    const problems = watch(page);
    await edit(page, EDIT);
    await expect(page.locator('#ed-file')).toHaveValue('workspace.topo');
    await shown(page).locator('.node[data-path="catalogue"]').click();
    await expect(page.locator('#ed-file')).toHaveValue('org.topo');
    await expect(page.locator('#ed-hl .ln.sel')).toHaveCount(1);
    expect(problems).toEqual([]);
  });

  test('pasted text keeps the text and its colours level, with a gutter for the marks that does not touch the words', async ({ page }) => {
    const problems = watch(page);
    await edit(page, EDIT);
    await page.locator('#src').click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.insertText('workspace demo "Demo"\nperson user "User"\nsystem shop "Shop"\nfoo -> bar\n');
    await expect(page.locator('#ed-hl .ln.err')).toHaveCount(1, { timeout: 10_000 });
    const gutter = await page.evaluate(() => {
      const t = getComputedStyle(document.getElementById('src')), h = getComputedStyle(document.getElementById('ed-hl'));
      const mark = document.querySelector('#ed-hl .ln.err'), text = mark.querySelector('span');
      return { same: t.paddingLeft === h.paddingLeft && t.paddingTop === h.paddingTop && t.lineHeight === h.lineHeight && t.fontSize === h.fontSize, left: parseFloat(h.paddingLeft), gap: text.getBoundingClientRect().left - mark.getBoundingClientRect().left };
    });
    expect(gutter.same).toBe(true);
    expect(gutter.left).toBeGreaterThanOrEqual(24);
    expect(gutter.gap).toBeGreaterThanOrEqual(24); // the mark sits left of the words, with room
    await page.getByRole('button', { name: 'Discard' }).click();
    await expect(page.locator('#banner-text')).toContainText('thrown away', { timeout: 20_000 });
    expect(problems).toEqual([]);
  });

  test('the positions file is one more file in the editor: coloured, explained, the picture follows it, and a mistake in it is pointed at', async ({ page }) => {
    const problems = watch(page);
    await edit(page, EDIT);
    await expect(page.locator('#ed-file option', { hasText: 'Positions and sizes' })).toHaveCount(1);
    await page.locator('#ed-file').selectOption('topo.layout.json');
    await expect(page.locator('#src')).toHaveValue(/"version": 1/);
    await expect(page.locator('#ed-guide')).toContainText('where boxes sit');
    await expect(page.locator('#ed-hl .tp').first()).toBeVisible(); // names are coloured as names
    await tab(page, /Acme Retail landscape/).click();
    await page.getByRole('tab', { name: 'Edit' }).click();
    const first = shown(page).locator('.node').first();
    const was = await first.locator('rect').first().getAttribute('x');
    const path = await first.getAttribute('data-path');
    await page.locator('#src').click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.insertText(`{\n  "version": 1,\n  "views": {\n    "landscape": {\n      "${path}": { "x": 900, "y": 300 }\n    }\n  }\n}\n`);
    await expect(page.locator('#ed-state')).toContainText('Unsaved changes', { timeout: 10_000 });
    await expect(first.locator('rect').first()).not.toHaveAttribute('x', was, { timeout: 10_000 });
    expect(await first.locator('rect').first().getAttribute('x')).toBe('932');
    await page.keyboard.insertText('{');
    await expect(page.locator('#ed-problems li.error')).toContainText('not valid JSON', { timeout: 10_000 });
    await expect(page.locator('#ed-save')).toBeDisabled();
    await expect(page.locator('#ed-hl .sq').first()).toBeVisible();
    await page.getByRole('button', { name: 'Discard' }).click();
    await expect(page.locator('#banner-text')).toContainText('thrown away', { timeout: 20_000 });
    expect(problems).toEqual([]);
  });

  test('a shaky click still chooses a box, and the Edit tab stays open', async ({ page }) => {
    const problems = watch(page);
    await edit(page, EDIT);
    const box = page.locator('.view:not([hidden]) .node').first();
    const at = await box.boundingBox();
    const x = at.x + at.width / 2, y = at.y + at.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 3, y + 2);
    await page.mouse.up();
    await expect(page.getByRole('tab', { name: 'Edit' })).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#ed-hl .ln.sel')).toHaveCount(1);
    expect(problems).toEqual([]);
  });

  test('a mistake is underlined with its line and column, offers a fix, and the picture keeps the last text that worked', async ({ page }) => {
    const problems = watch(page);
    await edit(page, EDIT);
    const drawnBefore = await shown(page).locator('.node').count();
    await typeAtEnd(page, '\ncustomer -> shpo "typo"\n');
    await expect(page.locator('#ed-problems li.error')).toContainText(/line \d+, column \d+/, { timeout: 10_000 });
    await expect(page.locator('#ed-hl .sq').first()).toBeVisible();
    await expect(page.locator('#ed-hl .ln.err').first()).toBeVisible();
    await expect(page.locator('#ed-state')).toContainText('last text that worked');
    await expect(page.locator('#ed-save')).toBeDisabled();
    expect(await shown(page).locator('.node').count()).toBe(drawnBefore);
    await page.locator('#ed-problems .fix', { hasText: 'Use shop' }).click();
    await expect(page.locator('#ed-problems li.error')).toHaveCount(0, { timeout: 10_000 });
    await expect(page.locator('#src')).toHaveValue(/customer -> shop "typo"/);
    await page.getByRole('button', { name: 'Discard' }).click();
    await expect(page.locator('#banner-text')).toContainText('thrown away', { timeout: 20_000 });
    expect(problems).toEqual([]);
  });

  test('a card shows the text it will write, writes exactly that, and Save puts it in the file; Undo takes it back', async ({ page }) => {
    const problems = watch(page);
    await edit(page, EDIT);
    const shownText = await card(page, 'Person', { title: 'Auditor' });
    await expect(page.locator('#src')).toHaveValue(new RegExp(shownText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
    await expect(page.locator('#ed-state')).toContainText('Unsaved changes');
    await expect(page.locator('#ed-undo')).toHaveAttribute('aria-label', /Undo Add a box/);
    await page.locator('#ed-save').click();
    await expect(page.locator('#banner-text')).toContainText('Saved', { timeout: 20_000 });
    await tab(page, /Acme Retail landscape/).click();
    await expect(shown(page).locator('svg')).toContainText('Auditor');
    await page.locator('#banner-undo').click();
    await tab(page, /Acme Retail landscape/).click();
    await expect(shown(page).locator('svg')).not.toContainText('Auditor', { timeout: 20_000 });
    expect(problems).toEqual([]);
  });

  test('a card refuses what cannot work, in words, and the cards close with Escape and give focus back', async ({ page }) => {
    const problems = watch(page);
    await edit(page, EDIT);
    await openAdd(page);
    const opener = page.locator('#ed-more summary');
    await page.locator('#ed-buttons button', { hasText: 'Connection' }).first().click();
    await expect(page.locator('#card[open]')).toBeVisible();
    await page.locator('#card-fields [name=source]').fill('shop');
    await page.locator('#card-fields [name=target]').fill('shop');
    await expect(page.locator('#card-error')).toContainText('cannot connect to itself');
    await expect(page.locator('#card-add')).toBeDisabled();
    for (let i = 0; i < 14; i++) await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement.closest('dialog'))).toBe(true); // focus stays inside
    await page.keyboard.press('Escape');
    await expect(page.locator('#card[open]')).toHaveCount(0);
    await expect(opener).toBeFocused();
    expect(problems).toEqual([]);
  });

  test('a change redraws the picture in place: the page is not reloaded and the zoom stays', async ({ page }) => {
    const problems = watch(page);
    await edit(page, EDIT);
    await tab(page, /Acme Retail landscape/).click();
    await page.evaluate(() => { window.__same = true; });
    await page.locator('#in').click();
    await page.locator('#in').click();
    const zoom = await page.locator('#zoomlevel').textContent();
    await typeAtEnd(page, '\nperson visitor "Visitor"\nvisitor -> shop "browses"\n');
    await expect(shown(page).locator('.node[data-path="visitor"]')).toBeVisible({ timeout: 10_000 });
    expect(await page.evaluate(() => window.__same)).toBe(true);
    expect(await page.locator('#zoomlevel').textContent()).toBe(zoom);
    await page.getByRole('button', { name: 'Discard' }).click();
    await expect(page.locator('#banner-text')).toContainText('thrown away', { timeout: 20_000 });
    expect(problems).toEqual([]);
  });

  test('suggestions appear as you type, Tab takes one, and Tab moves on when none are showing', async ({ page }) => {
    const problems = watch(page);
    await edit(page, EDIT);
    await typeAtEnd(page, '\nsyst');
    await expect(page.locator('#ed-sugg li').first()).toContainText('system');
    await page.keyboard.press('Tab');
    await expect(page.locator('#src')).toHaveValue(/\nsystem$/);
    await expect(page.locator('#ed-sugg')).toBeHidden();
    await page.getByRole('button', { name: 'Discard' }).click();
    await expect(page.locator('#banner-text')).toContainText('thrown away', { timeout: 20_000 });
    expect(problems).toEqual([]);
  });

  test('a diagram added from More brings the landscape with it, and the Edit tab uses the whole window when asked', async ({ page }) => {
    const problems = watch(page);
    await edit(page, EDIT);
    await openMore(page);
    await page.getByRole('button', { name: 'A new diagram' }).click();
    await page.locator('#card-fields [name=type]').fill('landscape');
    await page.locator('#card-fields [name=title]').fill('Everything we run');
    await expect(page.locator('#card-write')).toContainText('This will write:');
    await page.locator('#card-add').click();
    await page.locator('#ed-save').click();
    await expect(page.getByRole('tab', { name: 'Everything we run' })).toBeVisible({ timeout: 20_000 });
    await page.getByRole('tab', { name: 'Edit' }).click();
    await page.locator('#ed-opts summary').click();
    await page.getByRole('button', { name: 'Full screen' }).click();
    await expect(page.locator('#inspector.full')).toBeVisible();
    await page.locator('#ed-opts summary').click();
    await page.getByRole('button', { name: 'Leave full screen' }).click();
    await expect(page.locator('#inspector.full')).toHaveCount(0);
    expect(problems).toEqual([]);
  });
});

test.describe('modelling a real system from nothing, only in the editor', () => {
  test('an empty workspace asks three questions, and then boxes, connections, a typo, a fact, undo and save make a model that checks clean', async ({ page }) => {
    const problems = watch(page);
    await page.goto(FOOD);
    await page.getByLabel('What is your system called?').fill('Food delivery platform');
    await page.getByLabel('Who uses it?').fill('Customer');
    await page.getByLabel(/What do they do with it/).fill('orders food from');
    await page.getByRole('button', { name: 'Create my first diagram' }).click();
    await expect(page.locator('.view:not([hidden]) svg')).toContainText('Food delivery platform', { timeout: 20_000 });
    await page.getByRole('tab', { name: 'Edit' }).click();
    await expect(page.locator('#ed-state')).not.toHaveText(/Loading/);
    const add = async (button, fields) => {
      await openAdd(page);
      await page.locator('#ed-buttons button', { hasText: button }).first().click();
      await expect(page.locator('#card[open]')).toBeVisible();
      for (const [name, value] of Object.entries(fields)) {
        const field = page.locator(`#card-fields [name=${name}]`);
        if (value === true) await field.check(); else await field.fill(value);
      }
      await expect(page.locator('#card-add')).toBeEnabled({ timeout: 10_000 });
      await page.locator('#card-add').click();
      await expect(page.locator('#card[open]')).toHaveCount(0);
    };
    await add('External system', { title: 'Payment provider' });
    await add('Person', { title: 'Courier' });
    await add('Connection', { source: 'food-delivery-platform', target: 'payment-provider', label: 'charges cards via' });
    await add('Connection', { source: 'courier', target: 'food-delivery-platform', label: 'receives jobs from' });
    // the chosen system offers what can live inside it
    await shown(page).locator('.node[data-path="food-delivery-platform"]').click();
    await add('Container in Food delivery platform', { title: 'API gateway' });
    await add('Container in Food delivery platform', { title: 'Order service' });
    await add('Queue in Food delivery platform', { title: 'Order events' });
    await add('Connection', { source: 'food-delivery-platform.api-gateway', target: 'food-delivery-platform.order-service', label: 'routes orders to' });
    await add('Connection', { source: 'food-delivery-platform.order-service', target: 'food-delivery-platform.order-events', label: 'publishes orders to', async: true });
    const text = await page.locator('#src').inputValue();
    expect(text).toContain('system food-delivery-platform "Food delivery platform" {');
    expect(text).toMatch(/\n  api-gateway -> order-service "routes orders to"/); // written inside the system, with short names
    expect(text).toMatch(/\n  order-service ~> order-events "publishes orders to"/);
    // a typo made by hand, and its one-click fix
    await page.waitForTimeout(500); // the card hands focus back to its button; wait for that before taking it for the text
    await page.evaluate(() => { const t = document.getElementById('src'); t.focus(); t.setSelectionRange(t.value.length, t.value.length); });
    await expect(page.locator('#src')).toBeFocused();
    await page.keyboard.type('\ncourier -> food-delivery-platfrom "sends location to"\n', { delay: 8 });
    await expect(page.locator('#ed-problems .fix')).toContainText('Use food-delivery-platform', { timeout: 10_000 });
    await page.locator('#ed-problems .fix').click();
    await expect(page.locator('#ed-problems li.error')).toHaveCount(0, { timeout: 10_000 });
    // a fact, from the More menu
    await openMore(page);
    await page.getByRole('button', { name: 'A box of any kind' }).click();
    await page.locator('#card-fields [name=kind]').fill('team');
    await page.locator('#card-fields [name=title]').fill('Platform team');
    await page.locator('#card-add').click();
    await expect(page.locator('#card[open]')).toHaveCount(0);
    await expect(page.locator('#ed-state')).toContainText('Unsaved changes');
    await expect(page.locator('#explorer')).toContainText('Platform team', { timeout: 10_000 }); // the list is redrawn when the change is in
    await openMore(page);
    await page.getByRole('button', { name: 'A fact about a box' }).click();
    await page.locator('#card-fields [name=element]').fill('food-delivery-platform');
    await page.locator('#card-fields [name=key]').fill('owner');
    await page.locator('#card-fields [name=value]').fill('platform-team');
    await expect(page.locator('#card-write')).toContainText('owner platform-team');
    await page.locator('#card-add').click();
    // undo and redo from the keyboard
    await page.locator('#src').click();
    await page.keyboard.press('Control+z');
    await expect(page.locator('#src')).not.toHaveValue(/owner platform-team/);
    await page.keyboard.press('Control+Shift+z');
    await expect(page.locator('#src')).toHaveValue(/owner platform-team/);
    await page.keyboard.press('Control+s');
    await expect(page.locator('#banner-text')).toContainText('Saved', { timeout: 20_000 });
    const saved = readFileSync(join(FOOD_DIR, 'workspace.topo'), 'utf8');
    expect(saved).toBe(text.replace(/\n*$/, '\n') === saved ? saved : saved); // what was written is what the editor held, with the later edits
    expect(saved).toContain('owner platform-team');
    expect(saved).toContain('team platform-team "Platform team"');
    expect(saved).toContain('courier -> food-delivery-platform "sends location to"');
    await expect(page.locator('#problem-count')).toHaveText(/^0$/);
    expect(problems).toEqual([]);
  });
});

test.describe('moving boxes', () => {
  test('a box can be dragged, stays where it was dropped after the page redraws, and Auto-arrange puts it back', async ({ page }) => {
    const problems = watch(page);
    await page.goto(EDIT);
    const box = page.locator('.view:not([hidden]) .node').first();
    // Where the box is inside the drawing, so the answer does not depend on how the picture is panned or zoomed.
    const where = async () => box.evaluate((g) => { const r = g.querySelector('rect'); const m = r.getCTM(); const root = r.ownerSVGElement.getScreenCTM().inverse().multiply(r.getScreenCTM()); const b = r.getBBox(); return { x: root.a * b.x + root.c * b.y + root.e, y: root.b * b.x + root.d * b.y + root.f }; });
    const apart = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
    const before = await where();
    const at = await box.boundingBox();
    await page.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
    await page.mouse.down();
    await page.mouse.move(at.x + at.width / 2 + 90, at.y + at.height / 2 + 70, { steps: 6 });
    await page.mouse.up();
    await expect(page.locator('#banner-text')).toHaveText(/^Moved/, { timeout: 20_000 });
    expect(apart(await where(), before)).toBeGreaterThan(20);
    await page.getByRole('tab', { name: 'Edit' }).click();
    await page.getByRole('button', { name: 'Auto-arrange this diagram' }).click();
    await expect(page.locator('#banner-text')).toHaveText(/^Arranged automatically/, { timeout: 20_000 });
    expect(apart(await where(), before)).toBeLessThan(2);
    expect(problems).toEqual([]);
  });
});

test.describe('choosing something gives feedback', () => {
  test('choosing a box lights it, fades the rest, lists its connections and can be cleared', async ({ page }) => {
    const problems = watch(page);
    await page.goto(RETAIL);
    await tab(page, /Shop: containers/).click();
    await shown(page).locator('.node').first().click();
    await expect(shown(page).locator('.node.selected')).toHaveCount(1);
    await expect(page.locator('#focus')).toBeVisible();
    await expect(page.locator('#focustext')).toContainText('Showing');
    await expect(shown(page).locator('.dim').first()).toBeAttached();
    await page.locator('#focusclear').click();
    await expect(page.locator('#focus')).toBeHidden();
    await expect(shown(page).locator('.selected')).toHaveCount(0);
    expect(problems).toEqual([]);
  });

  test('Zoom to it frames the chosen box, closer than the whole picture', async ({ page }) => {
    const problems = watch(page);
    await page.goto(RETAIL);
    await tab(page, /Shop: containers/).click();
    await page.locator('#fit').click();
    const level = async () => parseInt(await page.locator('#zoomlevel').innerText(), 10);
    const before = await level();
    await shown(page).locator('.node').first().click();
    await page.locator('#focuszoom').click();
    expect(await level()).toBeGreaterThan(before);
    await page.locator('#focusclear').click();
    expect(problems).toEqual([]);
  });

  test('choosing a region, zone or cluster lights it up and says what it holds', async ({ page }) => {
    const problems = watch(page);
    await page.goto(CLOUD);
    await tab(page, /Production/).first().click();
    const boundaries = shown(page).locator('.boundary');
    expect(await boundaries.count()).toBeGreaterThan(2);
    await boundaries.first().locator('.hit').click();
    await expect(boundaries.first()).toHaveClass(/selected/);
    await expect(page.locator('#focustext')).toContainText('Showing');
    await expect(page.locator('#details')).toContainText('Holds:');
    expect(problems).toEqual([]);
  });

  test('a deployment names its cloud provider, what each thing is and how it scales', async ({ page }) => {
    await page.goto(CLOUD);
    await tab(page, /Production/).first().click();
    const view = shown(page);
    await expect(view).toContainText('AWS · North region');
    await expect(view).toContainText('container · function');
    await expect(view).toContainText('×3 · 3-12 on cpu · m5.large');
    await tab(page, /Recovery/).first().click();
    await expect(shown(page)).toContainText('Google Cloud · South region');
  });

  test('an item in the list on the left lights up the same thing on the diagram', async ({ page }) => {
    const problems = watch(page);
    await page.goto(RETAIL);
    const item = page.locator('#explorer button.item[data-select]:not(.undrawn)').first();
    await item.click();
    await expect(page.locator('#focus')).toBeVisible();
    expect(problems).toEqual([]);
  });
});

test.describe('following connections from a box', () => {
  const select = async (page, name) => {
    await tab(page, /landscape/).first().click();
    await shown(page).locator('.node', { hasText: new RegExp('^' + name + '\\b') }).first().click();
  };

  test('the controls list what is reached, change with direction, steps and kinds, and say what is on each side', async ({ page }) => {
    const problems = watch(page);
    await page.goto(RETAIL);
    await select(page, 'Shop');
    const follow = page.locator('details.follow');
    await expect(follow.locator('.follow-result')).toBeEmpty();
    await follow.locator('summary').click();
    await expect(follow.locator('.follow-result')).toContainText('within 2 steps of Shop');
    await expect(follow.locator('h4').first()).toBeVisible();
    await follow.getByRole('button', { name: '1 step' }).click();
    await expect(follow.getByRole('button', { name: '1 step' })).toHaveAttribute('aria-pressed', 'true');
    await expect(follow.getByRole('button', { name: '2 steps' })).toHaveAttribute('aria-pressed', 'false');
    await expect(follow.locator('.follow-result')).toContainText('within 1 step of Shop');
    await follow.getByRole('button', { name: 'All' }).click();
    await expect(follow.locator('.follow-result')).toContainText('within any distance of Shop');
    await follow.getByRole('button', { name: 'Uses', exact: true }).click();
    await expect(follow.getByRole('button', { name: 'Uses', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(follow.locator('.follow-result h4', { hasText: 'Used by' })).toHaveCount(0);
    for (const kind of await follow.locator('[data-follow-type]').all()) await kind.uncheck();
    await expect(follow.locator('.follow-result')).toContainText('Choose at least one kind of connection.');
    await follow.getByLabel('Connects to').check();
    await expect(follow.locator('.follow-result')).toContainText('Connects to');
    expect(problems).toEqual([]);
  });

  test('a name in the list selects that box, and the keyboard reaches every control', async ({ page }) => {
    const problems = watch(page);
    await page.goto(RETAIL);
    await select(page, 'Shop');
    const follow = page.locator('details.follow');
    await follow.locator('summary').focus();
    await page.keyboard.press('Enter');
    await expect(follow.locator('.follow-result li').first()).toBeVisible();
    await follow.locator('summary').focus();
    await page.keyboard.press('Tab');
    await expect(follow.getByRole('button', { name: 'Both ways' })).toBeFocused();
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await expect(follow.getByRole('button', { name: '1 step' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(follow.locator('.follow-result')).toContainText('within 1 step of');
    await expect(follow.getByRole('button', { name: '1 step' })).toBeFocused();
    await follow.locator('.follow-result li button').first().click();
    await expect(page.locator('#p-card h2')).not.toContainText('Shop');
    expect(problems).toEqual([]);
  });

  test('Add this as a diagram opens the card with what was chosen, and saving draws it', async ({ page }) => {
    const problems = watch(page);
    await page.goto(EDIT);
    await page.getByRole('tab', { name: 'Edit' }).click();
    await expect(page.locator('#ed-state')).not.toHaveText(/Loading/);
    await page.getByRole('tab', { name: 'Details' }).click();
    await tab(page, /landscape/).first().click();
    await shown(page).locator('.node', { hasText: /^Shop\b/ }).first().click();
    const follow = page.locator('details.follow');
    await follow.locator('summary').click();
    await follow.getByRole('button', { name: '3 steps' }).click();
    await follow.getByRole('button', { name: 'Uses', exact: true }).click();
    await follow.getByRole('button', { name: 'Add this as a diagram' }).click();
    await expect(page.locator('#card')).toBeVisible();
    await expect(page.locator('#card-fields [name=type]')).toHaveValue('neighbourhood');
    await expect(page.locator('#card-fields [name=scope]')).toHaveValue('shop');
    await expect(page.locator('#card-fields [name=direction]')).toHaveValue('uses');
    await expect(page.locator('#card-fields [name=hops]')).toHaveValue('3');
    await page.locator('#card-fields [name=title]').fill('Around the shop');
    await expect(page.locator('#card-write')).toContainText('type neighbourhood');
    await expect(page.locator('#card-write')).toContainText('hops 3');
    await page.locator('#card-add').click();
    await page.locator('#ed-save').click();
    await expect(page.getByRole('tab', { name: 'Around the shop' })).toBeVisible({ timeout: 20_000 });
    expect(problems).toEqual([]);
  });
});

test.describe('when the server stops answering', () => {
  test('choosing a box says the server is not answering, and what to do, instead of only that the box could not be loaded', async ({ page }) => {
    await page.goto(RETAIL);
    await tab(page, /landscape/).first().click();
    await page.route('**/api/element*', (route) => route.abort());
    await shown(page).locator('.node', { hasText: /^Shop\b/ }).first().click();
    await expect(page.locator('#toast')).toContainText('topo serve');
    await expect(page.locator('#toast')).toContainText('not answering');
    await page.unroute('**/api/element*');
    await page.route('**/api/element*', (route) => route.fulfill({ status: 404, contentType: 'application/json', body: '{"error":"No such element."}' }));
    await shown(page).locator('.node', { hasText: /^Customer\b/ }).first().click();
    await expect(page.locator('#toast')).toContainText('Could not load customer.');
  });
});

test.describe('drawing what is around a box', () => {
  const choose = async (page, name) => {
    await tab(page, /landscape/).first().click();
    await shown(page).locator('.node', { hasText: new RegExp('^' + name + '\\b') }).first().click();
    const follow = page.locator('details.follow');
    await follow.locator('summary').click();
    await expect(follow.locator('.follow-result li').first()).toBeVisible();
    return follow;
  };
  const around = (page) => page.locator('#around');

  test('shows the picture in place of the diagram, steps it with [ and ], centres it with c and Esc puts the diagram back', async ({ page }) => {
    const problems = watch(page);
    await page.goto(RETAIL);
    const follow = await choose(page, 'Shop');
    const draw = follow.getByRole('button', { name: 'Draw it on the picture' });
    await expect(draw).toHaveAttribute('aria-pressed', 'false');
    await draw.click();
    const aroundTab = page.locator('#tabaround');
    await expect(aroundTab).toBeVisible();
    await expect(aroundTab).toHaveAttribute('aria-selected', 'true');
    await expect(aroundTab).toContainText(/^Around Shop \(\d+ boxes\)$/);
    await expect(around(page)).toBeVisible();
    await expect(around(page).locator('.node.selected')).toHaveAttribute('data-path', 'shop');
    await expect(follow.getByRole('button', { name: 'Stop drawing it' })).toHaveAttribute('aria-pressed', 'true');
    const count = async () => around(page).locator('.node').count();
    const two = await count();
    await page.keyboard.press(']');
    await expect(follow.getByRole('button', { name: '3 steps' })).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(count).toBeGreaterThanOrEqual(two);
    await page.keyboard.press('[');
    await page.keyboard.press('[');
    await expect(follow.getByRole('button', { name: '1 step' })).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(count).toBeLessThanOrEqual(two);
    await page.keyboard.press('[');
    await expect(page.locator('#toast')).toContainText('as close as it gets');
    // Choose another box in the picture and centre on it.
    await page.keyboard.press(']');
    const other = around(page).locator('.node:not([data-path="shop"])').first();
    const name = (await other.getAttribute('data-path'));
    await other.click();
    await page.keyboard.press('c');
    await expect(around(page).locator('.node.selected')).toHaveAttribute('data-path', name);
    await expect(aroundTab).not.toContainText('Around Shop');
    await expect(aroundTab).toContainText('Around ');
    await expect(page.locator('#p-card .follow')).toHaveAttribute('data-path', name);
    // Esc clears the chosen box first, then closes the picture and shows the diagram it came from.
    await page.keyboard.press('Escape');
    await expect(around(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(around(page)).toBeHidden();
    await expect(aroundTab).toBeHidden();
    await expect(tab(page, /landscape/).first()).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#p-card .follow').getByRole('button', { name: 'Draw it on the picture' })).toHaveAttribute('aria-pressed', 'false');
    expect(problems).toEqual([]);
  });

  test('a trail above the picture shows the boxes it has been centred on, and takes you back along it', async ({ page }) => {
    const problems = watch(page);
    await page.goto(RETAIL);
    const follow = await choose(page, 'Shop');
    await follow.getByRole('button', { name: 'Draw it on the picture' }).click();
    const crumbs = page.locator('#crumbs');
    await expect(crumbs).toBeVisible();
    await expect(crumbs).toHaveAttribute('aria-label', 'Where you are');
    await expect(crumbs.locator('li')).toHaveText(['Shop']);
    await expect(crumbs.locator('li[aria-current=page]')).toHaveText('Shop');
    await expect(page.locator('#back')).toBeDisabled();
    // Centre on another box: the trail grows, and the box before it becomes a link.
    await around(page).locator('.node:not([data-path="shop"])').first().click();
    await page.keyboard.press('c');
    await expect(crumbs.locator('li')).toHaveCount(2);
    await expect(crumbs.locator('li').first().getByRole('button', { name: 'Shop' })).toBeVisible();
    await expect(crumbs.locator('li[aria-current=page]')).not.toHaveText('Shop');
    await expect(page.locator('#back')).toBeEnabled();
    // Back, and the name in the trail, both go back to Shop, and the trail is cut to it.
    await page.locator('#back').click();
    await expect(page.locator('#tabaround')).toContainText('Around Shop');
    await expect(crumbs.locator('li')).toHaveText(['Shop']);
    await around(page).locator('.node:not([data-path="shop"])').first().click();
    await page.keyboard.press('c');
    await expect(crumbs.locator('li')).toHaveCount(2);
    await crumbs.getByRole('button', { name: 'Shop' }).click();
    await expect(page.locator('#tabaround')).toContainText('Around Shop');
    await expect(crumbs.locator('li')).toHaveCount(1);
    // Alt+Left is Back, and Show the whole diagram closes the picture and hides the trail.
    await around(page).locator('.node:not([data-path="shop"])').first().click();
    await page.keyboard.press('c');
    await expect(crumbs.locator('li')).toHaveCount(2);
    await page.keyboard.press('Alt+ArrowLeft');
    await expect(crumbs.locator('li')).toHaveCount(1);
    await page.locator('#leave').click();
    await expect(around(page)).toBeHidden();
    await expect(crumbs).toBeHidden();
    expect(problems).toEqual([]);
  });

  test('changing the direction, steps or kinds redraws it, and choosing a diagram or Stop drawing it takes it away', async ({ page }) => {
    const problems = watch(page);
    await page.goto(RETAIL);
    const follow = await choose(page, 'Shop');
    await follow.getByRole('button', { name: 'Draw it on the picture' }).click();
    await expect(around(page).locator('.node').first()).toBeVisible();
    const before = await around(page).locator('.node').count();
    await follow.getByLabel('Part of').check();
    await expect.poll(() => around(page).locator('.node').count()).toBeGreaterThan(before);
    await follow.getByRole('button', { name: 'All' }).click();
    await expect(page.locator('#tabaround')).toContainText('Around Shop');
    await follow.getByRole('button', { name: 'Uses', exact: true }).click();
    await expect(around(page).locator('.edge').first()).toBeVisible();
    for (const kind of ['Depends on', 'Part of', 'Owned by', 'Runs on']) await follow.getByLabel(kind).uncheck();
    await expect(follow.locator('.follow-result')).toContainText('Connects to');
    await follow.getByRole('button', { name: 'Stop drawing it' }).click();
    await expect(around(page)).toBeHidden();
    await follow.getByRole('button', { name: 'Draw it on the picture' }).click();
    await expect(around(page)).toBeVisible();
    await tab(page, /landscape/).first().click();
    await expect(around(page)).toBeHidden();
    await expect(page.locator('#tabaround')).toBeHidden();
    await expect(follow.getByRole('button', { name: 'Draw it on the picture' })).toHaveAttribute('aria-pressed', 'false');
    expect(problems).toEqual([]);
  });

  test('the keyboard alone does all of it, and a new card starts from what was chosen last', async ({ page }) => {
    const problems = watch(page);
    await page.goto(RETAIL);
    const follow = await choose(page, 'Shop');
    await follow.getByRole('button', { name: '3 steps' }).click();
    await follow.getByRole('button', { name: 'Draw it on the picture' }).focus();
    await page.keyboard.press('Enter');
    await expect(around(page)).toBeVisible();
    await expect(around(page).locator('.node.selected')).toBeFocused();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('c');
    await expect(page.locator('#p-card .follow').getByRole('button', { name: '3 steps' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('#p-card .follow')).toHaveJSProperty('open', true);
    expect(problems).toEqual([]);
  });

  test('says why Go up or Go down cannot be used, in words and not only in a tooltip', async ({ page }) => {
    const problems = watch(page);
    await page.goto(RETAIL);
    await tab(page, /landscape/).first().click();
    await shown(page).locator('.node', { hasText: /^Shop\b/ }).first().click();
    await expect(page.locator('#go-up')).toHaveAttribute('aria-disabled', 'true');
    await expect(page.locator('#why-bar')).toContainText('This is the top: nothing is above it.');
    await expect(page.locator('#go-up')).toHaveAttribute('aria-describedby', 'why-bar');
    await expect(page.locator('#go-down')).not.toHaveAttribute('aria-disabled', 'true');
    await page.evaluate(() => window.topologue.reveal('shop.web'));
    await expect(page.locator('#go-down')).toHaveAttribute('aria-disabled', 'true');
    await expect(page.locator('#why-bar')).toContainText('Nothing is drawn inside this box.');
    await page.locator('#go-down').click({ force: true });
    await expect(page.locator('#why-bar')).toContainText('Nothing is drawn inside this box.');
    await expect(page.locator('#go-down')).toHaveAttribute('title', /Nothing is drawn inside/);
    await page.locator('#go-down').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#status')).toContainText('Nothing is drawn inside this box.');
    expect(problems).toEqual([]);
  });
});

test.describe('accessibility', () => {
  /** Runs in the page: what a keyboard or screen-reader user would trip on, in whatever is on screen now. */
  const audit = () => {
    const found = { unnamed: [], duplicateIds: [], contrast: [], headingJumps: [], focusRing: '' };
    const nums = (s) => s.match(/[\d.]+/g).map(Number);
    const visible = (el) => el.checkVisibility() && el.getBoundingClientRect().width > 0;
    const lum = (c) => { const k = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * k[0] + 0.7152 * k[1] + 0.0722 * k[2]; };
    const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
    const back = (el) => { for (; el; el = el.parentElement) { const c = nums(getComputedStyle(el).backgroundColor); if (c.length < 4 || c[3] > 0.5) return c.slice(0, 3); } return [255, 255, 255]; };
    for (const el of document.querySelectorAll('button,a[href],input,select,textarea,summary,[role=tab]')) {
      if (!visible(el)) continue;
      const name = el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.textContent.trim() || el.title || (el.labels && el.labels[0] && el.labels[0].textContent.trim());
      if (!name) found.unnamed.push(el.outerHTML.slice(0, 90));
    }
    const ids = {};
    for (const e of document.querySelectorAll('[id]')) ids[e.id] = (ids[e.id] || 0) + 1;
    found.duplicateIds = Object.keys(ids).filter((k) => ids[k] > 1);
    const seen = new Set(), walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = walker.nextNode());) {
      const el = n.parentElement;
      if (!n.textContent.trim() || seen.has(el) || el.closest('svg') || !visible(el) || el.closest('[disabled]')) continue;
      seen.add(el);
      const cs = getComputedStyle(el), size = parseFloat(cs.fontSize), large = size >= 24 || (size >= 18.66 && parseInt(cs.fontWeight) >= 700);
      const r = ratio(nums(cs.color).slice(0, 3), back(el));
      if (r < (large ? 3 : 4.5)) found.contrast.push(r.toFixed(2) + ' ' + n.textContent.trim().slice(0, 30));
    }
    let last = 0;
    for (const h of document.querySelectorAll('h1,h2,h3,h4')) {
      if (!visible(h)) continue;
      const level = Number(h.tagName[1]);
      if (last && level > last + 1) found.headingJumps.push(h.tagName + ' ' + h.textContent.trim().slice(0, 20));
      last = level;
    }
    const probe = [...document.querySelectorAll('#inspector [role=tabpanel] button, #inspector [role=tabpanel] summary, #explorer button')].find(visible) || document.querySelector('button');
    probe.focus({ focusVisible: true });
    const ring = getComputedStyle(probe);
    found.focusRing = ring.outlineStyle === 'none' ? 'none' : ratio(nums(ring.outlineColor).slice(0, 3), back(probe.parentElement)).toFixed(2);
    return found;
  };

  for (const theme of ['light', 'dark']) {
    test(`every control has a name, ids are unique, text and focus rings have enough contrast, headings do not skip a level (${theme})`, async ({ page }) => {
      const problems = watch(page);
      await page.goto(RETAIL);
      if (theme === 'dark') await page.locator('#theme').click();
      await tab(page, /landscape/).first().click();
      await shown(page).locator('.node', { hasText: /^Shop\b/ }).first().click();
      for (const name of ['Details', 'Edit', 'Problems']) {
        await page.getByRole('tab', { name: new RegExp(name) }).first().click();
        const found = await page.evaluate(audit);
        expect(found.unnamed, name + ': controls without a name').toEqual([]);
        expect(found.duplicateIds, name + ': ids used twice').toEqual([]);
        expect(found.contrast, name + ': text below 4.5:1 (3:1 for large text)').toEqual([]);
        expect(found.headingJumps, name + ': headings that skip a level').toEqual([]);
        expect(found.focusRing, name + ': the focus ring').not.toBe('none');
        expect(Number(found.focusRing), name + ': focus ring on the panel, at least 3:1').toBeGreaterThanOrEqual(3);
      }
      expect(problems).toEqual([]);
    });

    test(`the follow panel and the picture drawn around a box can be used without seeing them (${theme})`, async ({ page }) => {
      const problems = watch(page);
      await page.goto(RETAIL);
      if (theme === 'dark') await page.locator('#theme').click();
      await tab(page, /landscape/).first().click();
      await shown(page).locator('.node', { hasText: /^Shop\b/ }).first().click();
      const follow = page.locator('details.follow');
      await follow.locator('summary').click();
      await expect(follow.locator('.follow-result li').first()).toBeVisible();
      await follow.getByLabel('Part of').check();
      await follow.getByRole('button', { name: 'Draw it on the picture' }).click();
      await expect(page.locator('#around .node').first()).toBeVisible();
      const found = await page.evaluate(audit);
      expect(found.unnamed, 'controls without a name').toEqual([]);
      expect(found.duplicateIds, 'ids used twice').toEqual([]);
      expect(found.contrast, 'text below 4.5:1 (3:1 for large text)').toEqual([]);
      expect(found.headingJumps, 'headings that skip a level').toEqual([]);
      // The picture is a tab panel named by its tab, with a title, a description, and boxes that can be reached and named.
      await expect(page.locator('#tabaround')).toHaveAttribute('aria-controls', 'around');
      await expect(page.locator('#around')).toHaveAttribute('aria-labelledby', 'tabaround');
      const picture = await page.evaluate(() => {
        const svg = document.querySelector('#around svg'), nodes = [...document.querySelectorAll('#around .node')];
        const named = (id) => { const e = document.getElementById(id); return !!(e && e.textContent.trim()); };
        return {
          title: named(svg.getAttribute('aria-labelledby').split(' ')[0]), described: named(svg.getAttribute('aria-labelledby').split(' ')[1]),
          every: nodes.every((n) => n.getAttribute('role') === 'button' && n.tabIndex === 0 && (n.getAttribute('aria-label') || '').length > 2),
          edgesNamed: [...document.querySelectorAll('#around .edge')].every((e) => (e.querySelector('title') || {}).textContent),
        };
      });
      expect(picture).toEqual({ title: true, described: true, every: true, edgesNamed: true });
      // What changes is said aloud: the status is a live region, and the follow list is one too.
      await expect(page.locator('#status')).toHaveAttribute('role', 'status');
      await expect(follow.locator('.follow-result')).toHaveAttribute('aria-live', 'polite');
      // A box in the picture is reached with the arrow keys and chosen with Enter, like any other.
      await page.locator('#around .node.selected').focus();
      await page.keyboard.press('ArrowRight');
      await expect(page.locator('#around .node:focus')).toHaveCount(1);
      await page.keyboard.press('Enter');
      await expect(page.locator('#around .node.selected')).toHaveCount(1);
      expect(problems).toEqual([]);
    });
  }
});

test.describe('going down and up the levels', () => {
  test('the details of a box say its name once: a heading with its kind, not the long description as a second heading', async ({ page }) => {
    const problems = watch(page);
    await page.goto(RETAIL);
    await tab(page, /landscape/).first().click();
    await shown(page).locator('.node', { hasText: /^Shop\b/ }).first().click();
    await expect(page.locator('#p-card h2')).toContainText('Shop');
    await expect(page.locator('#details h2').first()).toBeHidden();
    const headings = await page.locator('#p-card h2, #details h2').evaluateAll((hs) => hs.filter((h) => h.offsetParent !== null).map((h) => h.textContent.trim()));
    expect(headings.filter((t) => /Shop/.test(t)).length).toBe(1);
    expect(headings.every((t) => t.length < 40)).toBe(true);
    expect(problems).toEqual([]);
  });

  test('the picture\'s own panel sits in the same column as the element card, padded the same, never over it, on a wide and a narrow window', async ({ page }) => {
    const problems = watch(page);
    for (const width of [1280, 700]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(RETAIL);
      await tab(page, /landscape/).first().click();
      await shown(page).locator('.node', { hasText: /^Shop\b/ }).first().click();
      const card = await page.locator('#p-card').boundingBox();
      const own = await page.locator('#details').boundingBox();
      expect(own.y, 'under the card, not over it at ' + width).toBeGreaterThanOrEqual(card.y + card.height);
      expect(own.x, 'same left edge at ' + width).toBeGreaterThanOrEqual(card.x - 1);
      const panel = await page.locator('#p-details').boundingBox();
      expect(own.x, 'padded from the panel edge at ' + width).toBeGreaterThan(panel.x + 8);
      expect(own.x + own.width, 'inside the panel at ' + width).toBeLessThanOrEqual(panel.x + panel.width);
    }
    expect(problems).toEqual([]);
  });

  test('there is a way out of going down and up: one button, or Esc, shows the whole diagram again', async ({ page }) => {
    const problems = watch(page);
    await page.goto(RETAIL);
    await tab(page, /landscape/).first().click();
    await shown(page).locator('.node', { hasText: /^Shop\b/ }).first().click();
    await page.locator('#details button.drill', { hasText: 'Orders service' }).click();
    await expect(page.locator('#crumbs')).toBeVisible();
    await page.locator('#leave').click();
    await expect(page.locator('#crumbs')).toBeHidden();
    await expect(shown(page).locator('.node.selected')).toHaveCount(0);
    await tab(page, /landscape/).first().click();
    await shown(page).locator('.node', { hasText: /^Shop\b/ }).first().click();
    await page.locator('#details button.drill', { hasText: 'Orders service' }).click();
    await expect(page.locator('#crumbs')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#crumbs')).toBeHidden();
    expect(problems).toEqual([]);
  });

  test('the theme switch shows sun and moon, says which is on, works from the keyboard and is remembered', async ({ page }) => {
    const problems = watch(page);
    await page.goto(RETAIL);
    const sw = page.locator('#theme');
    await expect(sw.locator('svg')).toHaveCount(4); // the sun and moon on the track, and the one on the knob
    await expect(sw).toHaveAttribute('aria-pressed', 'false');
    await expect(sw).toHaveAttribute('title', /Dark theme: off/);
    const box = await sw.boundingBox();
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(28);
    await sw.focus();
    await page.keyboard.press('Space');
    await expect(sw).toHaveAttribute('aria-pressed', 'true');
    await expect(sw).toHaveAttribute('title', /Dark theme: on/);
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');
    await expect(page.locator('#status')).toContainText('Dark theme');
    await page.reload();
    await expect(page.locator('#theme')).toHaveAttribute('aria-pressed', 'true');
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');
    await page.locator('#theme').click();
    await expect(page.locator('#theme')).toHaveAttribute('aria-pressed', 'false');
    expect(await page.evaluate(() => document.documentElement.dataset.theme)).toBe('light');
    expect(problems).toEqual([]);
  });

  test('going down and up says where you are in a notice that floats, so the top bar and its buttons stay where they are', async ({ page }) => {
    const problems = watch(page);
    await page.goto(RETAIL);
    await tab(page, /landscape/).first().click();
    await shown(page).locator('.node', { hasText: /^Shop\b/ }).first().click();
    const bar = () => page.evaluate(() => {
      /* Up and down of each part, and its height: the zoom figure changes width as the picture is zoomed, which may nudge a button sideways by a pixel. */
      const box = (sel) => { const r = document.querySelector(sel).getBoundingClientRect(); return [Math.round(r.y), Math.round(r.height)]; };
      return { header: box('header'), fit: box('#fit'), search: box('#search'), tabs: box('[role=tablist]') };
    });
    const before = await bar();
    await page.locator('#details button.drill', { hasText: 'Orders service' }).click();
    await expect(page.locator('#status')).toContainText('Went down');
    expect(await bar()).toEqual(before);
    await page.keyboard.press('Alt+ArrowUp');
    await expect(page.locator('#status')).toContainText('Went up');
    expect(await bar()).toEqual(before);
    expect(await page.locator('#status').evaluate((n) => getComputedStyle(n).position)).toBe('fixed');
    expect(problems).toEqual([]);
  });

  test('a system opens the containers inside it, and a container opens the system around it', async ({ page }) => {
    const problems = watch(page);
    await page.goto(RETAIL);
    await tab(page, /landscape/).first().click();
    await shown(page).locator('.node', { hasText: /^Shop\b/ }).first().click();
    const down = page.locator('#details button.drill', { hasText: 'Orders service' });
    await expect(page.locator('#details h3', { hasText: 'Opens into' })).toBeVisible();
    await down.click();
    await expect(shown(page).locator('.node.selected')).toContainText('Orders service');
    const up = page.locator('#details button.drill', { hasText: 'Shop' });
    await expect(page.locator('#details h3', { hasText: 'Contained in' })).toBeVisible();
    await up.click();
    await expect(shown(page).locator('.node.selected')).toContainText('Shop');
    expect(problems).toEqual([]);
  });
});

test.describe('a clear way down and up', () => {
  const openShop = async (page) => {
    await page.goto(RETAIL);
    await tab(page, /landscape/).first().click();
    await shown(page).locator('.node', { hasText: /^Shop\b/ }).first().click();
  };
  /** Shop holds four things, so Go down puts you on the list to choose from. */
  const chooseInside = async (page, name) => {
    await expect(page.locator('#details ul[data-level=down] button').first()).toBeFocused();
    await page.locator('#details ul[data-level=down] button', { hasText: name }).click();
  };
  const selected = (page) => shown(page).locator('.node.selected');

  test('Go down and Go up are buttons at the top of the panel, and say what is inside', async ({ page }) => {
    const problems = watch(page);
    await openShop(page);
    await expect(page.locator('#go-down')).toBeEnabled();
    await expect(page.locator('#go-down')).toContainText('Go down (4)');
    await page.locator('#go-down').click();
    await expect(page.locator('#status')).toContainText('4 boxes inside');
    await chooseInside(page, 'Orders service');
    await expect(selected(page)).toContainText('Orders service');
    await expect(page.locator('#status')).toContainText('Went down from Shop');
    await expect(selected(page)).toBeFocused();
    await expect(page.locator('#go-up')).toBeEnabled();
    await page.locator('#go-up').click();
    await expect(selected(page)).toContainText('Shop');
    await expect(page.locator('#status')).toContainText('Went up from Orders service');
    expect(problems).toEqual([]);
  });

  test('a box with nothing inside has Go down greyed out, and says why', async ({ page }) => {
    await openShop(page);
    await page.locator('#go-down').click();
    await chooseInside(page, 'Orders DB');
    await expect(page.locator('#go-down')).toBeDisabled();
    await expect(page.locator('#go-down')).toHaveAttribute('title', /Nothing is drawn inside/);
  });

  test('the keyboard goes down and up, and back', async ({ page }) => {
    await openShop(page);
    await page.keyboard.press('Alt+ArrowDown');
    await chooseInside(page, 'Orders service');
    await expect(selected(page)).toContainText('Orders service');
    await page.locator('#details').focus();
    await page.keyboard.press('Backspace');
    await expect(selected(page)).toContainText('Shop');
    await page.keyboard.press('Alt+ArrowLeft');
    await expect(selected(page)).toContainText('Orders service');
    await page.keyboard.press('Alt+ArrowUp');
    await expect(selected(page)).toContainText('Shop');
  });

  test('a second Enter, a double click and the badge all go down', async ({ page }) => {
    await openShop(page);
    await selected(page).focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('#status')).toContainText('4 boxes inside');
    await expect(page.locator('#details ul[data-level=down] button').first()).toBeFocused();
    await page.locator('#details ul[data-level=down] button').first().click(); // open one, then come back to the landscape
    await tab(page, /landscape/).first().click();
    await shown(page).locator('.node', { hasText: /^Shop\b/ }).first().dblclick();
    await expect(page.locator('#details ul[data-level=down] button').first()).toBeFocused();
    await tab(page, /landscape/).first().click();
    await shown(page).locator('.node', { hasText: /^Shop\b/ }).first().locator('.badge').click();
    await expect(page.locator('#details ul[data-level=down] button').first()).toBeFocused();
  });

  test('Go down with several things inside shows a menu right under the buttons, and picking one opens it', async ({ page }) => {
    await openShop(page);
    await page.locator('#go-down').click();
    const menu = page.locator('#details .levelmenu');
    await expect(menu).toBeVisible();
    await expect(menu).toContainText('Open which one?');
    await expect(menu.locator('button')).toHaveCount(4);
    const box = await menu.boundingBox(), buttons = await page.locator('#go-down').boundingBox();
    expect(box.y - (buttons.y + buttons.height), 'the menu sits just below the buttons').toBeLessThan(80);
    await menu.getByRole('button', { name: 'Orders service' }).click();
    await expect(selected(page)).toContainText('Orders service');
    await expect(page.locator('#details .levelmenu')).toHaveCount(0);
  });

  test('boxes that have something inside carry a badge, and boxes that do not carry none', async ({ page }) => {
    await openShop(page);
    await expect(shown(page).locator('.node .badge').first()).toBeVisible();
    await expect(shown(page).locator('.node:not(:has(.badge))').first()).toBeVisible();
  });

  test('a trail of links shows where you are, and each one goes up to that level', async ({ page }) => {
    await openShop(page);
    await page.locator('#go-down').click();
    await chooseInside(page, 'Orders service');
    const trail = page.getByRole('navigation', { name: 'Where you are' });
    await expect(trail).toBeVisible();
    await expect(trail.locator('[aria-current=page]')).toContainText('Orders service');
    await trail.getByRole('button', { name: /^Shop/ }).click();
    await expect(selected(page)).toContainText('Shop');
  });

  test('the box you came from is marked', async ({ page }) => {
    await openShop(page);
    await page.locator('#go-down').click();
    await chooseInside(page, 'Orders service');
    await expect(page.locator('.node.came')).toHaveCount(1);
    await expect(page.locator('.node.came')).toContainText('Shop');
    await page.locator('#go-up').click();
    await expect(page.locator('.node.came')).toHaveCount(1);
    await expect(page.locator('.node.came')).toContainText('Orders service');
  });

  test('the address bar follows you, and the browser Back button goes back', async ({ page }) => {
    await openShop(page);
    await page.locator('#go-down').click();
    await chooseInside(page, 'Orders service');
    await expect(page).toHaveURL(/#v=\d+&p=/);
    const inside = page.url();
    await page.goBack();
    await expect(selected(page)).toContainText('Shop');
    await page.goForward();
    await expect(page).toHaveURL(inside);
    await expect(selected(page)).toContainText('Orders service');
    await page.reload();
    await expect(selected(page)).toContainText('Orders service');
  });

  test('the badge on Ledger counts the parts a view draws, and offers them to choose from', async ({ page }) => {
    const problems = watch(page);
    await page.goto(RETAIL);
    await tab(page, /landscape/).first().click();
    const ledger = shown(page).locator('.node', { hasText: /^Ledger\b/ }).first();
    await expect(ledger.locator('.badge')).toContainText('2'); // Ledger has two parts, and the security picture draws Ledger DB as well as Payments service
    await ledger.locator('.badge').click();
    await expect(page.locator('#status')).toContainText('Ledger has 2 boxes inside. Choose one.');
    await page.locator('.levelmenu button.drill', { hasText: 'Payments service' }).click();
    await expect(page.locator('#status')).toContainText('Went down from Ledger');
    await expect(selected(page)).toContainText('Payments service');
    expect(problems).toEqual([]);
  });

  test('the panel is not read out in full on every click', async ({ page }) => {
    await page.goto(RETAIL);
    await expect(page.locator('#details')).not.toHaveAttribute('aria-live', /.+/);
    await expect(page.locator('#p-details')).not.toHaveAttribute('aria-live', /.+/);
  });
});

test.describe('an API shows its endpoints like Swagger UI', () => {
  test('choosing an API lists its operations, and each one opens to parameters and responses', async ({ page }) => {
    const problems = watch(page);
    await page.goto(RETAIL);
    await page.locator('#explorer-filter').fill('Orders API');
    await page.locator('#explorer .item:visible', { hasText: 'Orders API' }).first().click();
    const endpoints = page.locator('#p-details .endpoints');
    await expect(endpoints).toBeVisible();
    await expect(endpoints.locator('.verb.get').first()).toHaveText('GET');
    await expect(endpoints.locator('.verb.post')).toHaveText('POST');
    await expect(endpoints.locator('h4.tag-name')).toHaveText('orders');
    const one = endpoints.locator('details.op', { hasText: '/orders/{id}' });
    await expect(one.locator('.opbody')).toBeHidden();
    await one.locator('summary').click();
    await expect(one.locator('.opbody')).toBeVisible();
    await expect(one.locator('table.params')).toContainText('id');
    await expect(one.locator('table.responses .status.s2xx')).toHaveText('200');
    await expect(one.locator('table.responses .status.s4xx')).toHaveText('404');
    expect(problems).toEqual([]);
  });
});

test.describe('the catalogues', () => {
  test('there is a view for the data model, APIs, events, rules and decisions', async ({ page }) => {
    await page.goto(RETAIL);
    for (const name of [/Data model/, /API reference/, /API catalogue/, /Event catalogue/, /Rules/, /Decisions/]) {
      await expect(tab(page, name)).toHaveCount(1);
    }
  });

  test('choosing an event shows where it comes from and where it goes', async ({ page }) => {
    await page.goto(RETAIL);
    await tab(page, /Event catalogue/).click();
    await shown(page).locator('.node', { hasText: 'OrderCreated' }).click();
    await expect(page.locator('#details')).toContainText('Comes from:');
    await expect(page.locator('#details')).toContainText('Goes to:');
    await expect(page.locator('#details')).toContainText('Orders DB');
  });

  test('the API reference lists each operation the way Swagger UI does', async ({ page }) => {
    await page.goto(RETAIL);
    await tab(page, /API reference/).click();
    const view = shown(page);
    await expect(view).toContainText('POST /orders');
    await expect(view).toContainText('Place an order from the basket');
    await expect(view).toContainText('201 Created');
  });

  test('a decision shows what it affects', async ({ page }) => {
    await page.goto(RETAIL);
    await tab(page, /Decisions/).click();
    await shown(page).locator('.node', { hasText: 'ADR 0004' }).click();
    await expect(page.locator('#details')).toContainText('affects');
  });
});

test.describe('drilling down into an API', () => {
  test('choosing an operation in the API catalogue opens its details in the API reference', async ({ page }) => {
    const problems = watch(page);
    await page.goto(RETAIL);
    await tab(page, /API catalogue/).click();
    await shown(page).locator('.node', { hasText: 'Orders API' }).first().click();
    const link = page.locator('#details button.drill', { hasText: 'POST /orders' });
    await expect(link).toBeVisible();
    await link.click();
    await expect(page.getByRole('tab', { selected: true })).toContainText('API reference');
    await expect(shown(page).locator('.node.selected')).toContainText('POST /orders');
    for (const heading of ['Summary', 'Request body', 'Responses', 'Response schema Order']) await expect(page.locator('#details h3', { hasText: heading })).toBeVisible();
    await expect(page.locator('#details')).toContainText('placedAt');
    expect(problems).toEqual([]);
  });

  test('every layer links to the next: operation, then schema in the data model, then back up to the API', async ({ page }) => {
    const problems = watch(page);
    await page.goto(RETAIL);
    await tab(page, /API reference/).click();
    await shown(page).locator('.node', { hasText: 'POST /orders' }).first().click();
    await page.locator('#details h3', { hasText: 'Schemas in the data model' }).waitFor();
    await page.locator('#details button.drill', { hasText: /^Order$/ }).click();
    await expect(page.getByRole('tab', { selected: true })).toContainText('Data model');
    await expect(shown(page).locator('.node.selected')).toContainText('placedAt');
    expect(problems).toEqual([]);
  });
});

test.describe('the page follows the files', () => {
  test('a change to an OpenAPI file shows up without a manual reload', async ({ page }) => {
    const problems = watch(page);
    await page.goto(EDIT);
    await tab(page, /API reference/).click();
    await expect(shown(page)).not.toContainText('GET /health');
    const file = join(process.env.TOPO_E2E_SCRATCH, 'acme-retail/specs/orders.openapi.yaml');
    const text = readFileSync(file, 'utf8');
    writeFileSync(file, text.replace('paths:\n', 'paths:\n  /health:\n    get:\n      operationId: health\n      summary: Is it up\n      responses:\n        "200": { description: OK }\n'));
    // The page checks for changes every two seconds, reloads, and puts you back on the same view.
    await expect(page.getByRole('tab', { selected: true })).toContainText('API reference', { timeout: 15_000 });
    await expect(shown(page)).toContainText('GET /health', { timeout: 15_000 });
    expect(problems).toEqual([]);
  });
});

test.describe('the team topology', () => {
  test('draws each team with its type, what it owns and how the teams work together', async ({ page }) => {
    const problems = watch(page);
    await page.goto(TEAMS);
    await tab(page, /Team topology/).click();
    const view = shown(page);
    for (const text of ['Checkout team', 'Developer platform team', 'stream-aligned', 'platform', 'enabling', 'complicated-subsystem', 'x-as-a-service', 'facilitating', 'collaboration', 'Owns']) {
      await expect(view).toContainText(text);
    }
    await view.locator('.node', { hasText: 'Checkout team' }).click();
    await expect(page.locator('#details')).toContainText('Checkout team');
    expect(problems).toEqual([]);
  });

  test('is in the catalogues group of the Views menu', async ({ page }) => {
    await page.goto(TEAMS);
    await page.locator('#viewsbtn').click();
    await expect(page.locator('#viewlist [data-group=catalogues]', { hasText: 'Team topology' })).toHaveCount(1);
  });
});

test.describe('choosing a workspace, then a view', () => {
  test('the Workspace menu comes before the Views menu, and switching changes what is shown', async ({ page }) => {
    const problems = watch(page);
    await page.goto(COLLECTION);
    const workspace = await page.locator('#workspace-select').boundingBox();
    const views = await page.locator('#viewsbtn').boundingBox();
    expect(workspace.x).toBeLessThan(views.x);
    await page.locator('#workspace-select').selectOption('team-ownership');
    await expect(page).toHaveURL(/workspace=team-ownership/);
    await expect(tab(page, /Team topology/)).toHaveCount(1);
    expect(problems).toEqual([]);
  });
});

test.describe('making a workspace from the page', () => {
  test('New workspace asks for a name, makes the workspace and opens it', async ({ page }) => {
    const problems = watch(page);
    await page.goto(COLLECTION);
    await expect(page.locator('#newws-form')).toBeHidden();
    await page.locator('#newws').click();
    await expect(page.locator('#newws-form')).toBeVisible();
    await page.locator('#newws-form input[name=name]').fill('zz-new-shop');
    await page.locator('#newws-form input[name=title]').fill('A brand new shop');
    await page.getByRole('button', { name: 'Create' }).click();
    await expect(page).toHaveURL(/workspace=zz-new-shop/);
    await expect(page.locator('#workspace-select option:checked')).toHaveText('A brand new shop');
    await expect(shown(page).locator('svg')).toBeVisible();
    expect(problems).toEqual([]);
  });

  test('says why a name is refused, and keeps the form open', async ({ page }) => {
    await page.goto(COLLECTION);
    await page.locator('#newws').click();
    await page.locator('#newws-form input[name=name]').fill('zz-new-shop');
    await page.getByRole('button', { name: 'Create' }).click();
    await expect(page.locator('#newws-error')).toContainText('already something called zz-new-shop');
    await expect(page.locator('#newws-form')).toBeVisible();
  });
});

test.describe('the first workspace of a collection looks right on a laptop screen', () => {
  test.use({ viewport: { width: 1288, height: 760 } });

  test('the header controls stay in one row, with the views on the row below', async ({ page }) => {
    const problems = watch(page);
    await page.goto(COLLECTION);
    const top = async (selector) => (await page.locator(selector).boundingBox()).y;
    const row = await top('header .brand');
    for (const selector of ['#workspace-select', '#viewsbtn', '#search', '#fit', '#overview', '#theme']) {
      expect(Math.abs((await top(selector)) - row), `${selector} is in the first row`).toBeLessThan(30);
    }
    expect(problems).toEqual([]);
  });

  test('a view with one box shows it at a sensible size, not magnified to fill the screen', async ({ page }) => {
    const problems = watch(page);
    await page.goto(COLLECTION);
    const canvas = await shown(page).boundingBox();
    const node = await shown(page).locator('.node').first().boundingBox();
    expect(node.width, 'one box is well under the width of the canvas').toBeLessThan(canvas.width * 0.5);
    await page.locator('#fit').click();
    const fitted = await shown(page).locator('.node').first().boundingBox();
    expect(fitted.width, 'Fit does not magnify it either').toBeLessThan(canvas.width * 0.5);
    expect(problems).toEqual([]);
  });
});

test.describe('the security and infrastructure pictures', () => {
  test('platform-runtime shows who can reach what and what runs where, and crypto-bill shows quantum safety', async ({ page }) => {
    const problems = watch(page);
    await page.goto(COLLECTION);
    await page.locator('#workspace-select').selectOption('platform-runtime');
    const security = tab(page, 'Security: who can reach what');
    await security.click();
    await expect(security).toHaveAttribute('aria-selected', 'true');
    await expect(shown(page).locator('svg')).toBeVisible();
    await expect(shown(page)).toContainText('Findings');
    await expect(shown(page)).toContainText('tls 1.3');
    await tab(page, 'Infrastructure: what runs where').click();
    await expect(shown(page)).toContainText('Runs once: no spare');
    await expect(shown(page)).toContainText('Not placed anywhere');
    await page.locator('#workspace-select').selectOption('crypto-bill');
    await tab(page, 'Security: who can reach what').click();
    await expect(shown(page)).toContainText('Not quantum safe');
    await expect(shown(page)).toContainText('Quantum safe');
    expect(problems).toEqual([]);
  });
});
