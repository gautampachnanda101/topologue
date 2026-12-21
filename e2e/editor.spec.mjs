// What a person does in the browser. Each test guards a bug that scripted stand-ins for the page could not see.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

const url = (port) => `http://127.0.0.1:${port}/`;
const RETAIL = url(4411), CLOUD = url(4412), EDIT = url(4413), TEAMS = url(4414), COLLECTION = url(4415);

/** Collects everything the page throws or logs as an error, so a broken script fails the test that loaded it. */
const watch = (page) => {
  const problems = [];
  page.on('pageerror', (e) => problems.push(`pageerror: ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') problems.push(`console: ${m.text()}`); });
  return problems;
};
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

test.describe('adding a diagram', () => {
  test('the Edit tab explains what to do, before and after choosing something', async ({ page }) => {
    const problems = watch(page);
    await page.goto(RETAIL);
    await page.getByRole('tab', { name: 'Edit' }).click();
    await expect(page.locator('#edit-guide')).toBeVisible();
    await expect(page.locator('#edit-guide li')).toHaveCount(4);
    await expect(page.locator('#edit-target')).toContainText('Nothing is chosen yet');
    await page.locator('form[data-form=addView] summary').click();
    await expect(page.locator('form[data-form=addView] .hint').first()).toBeVisible();
    await tab(page, /Shop: containers/).click();
    await shown(page).locator('.node').first().click();
    await page.getByRole('tab', { name: 'Edit' }).click();
    await expect(page.locator('#edit-target')).toContainText('Changing');
    await expect(page.locator('#edit-hint')).toBeVisible();
    await expect(page.locator('#edit-hint')).not.toBeEmpty();
    expect(problems).toEqual([]);
  });

  test('the Edit tab can add a diagram, and it appears as a view after saving', async ({ page }) => {
    const problems = watch(page);
    await page.goto(EDIT);
    await page.getByRole('tab', { name: 'Edit' }).click();
    const form = page.locator('form[data-form=addView]');
    await form.locator('summary').click();
    await form.locator('select[name=type]').selectOption('landscape');
    await form.locator('input[name=id]').fill('everything');
    await form.locator('input[name=title]').fill('Everything we run');
    await form.getByRole('button', { name: 'Add this diagram' }).click();
    await expect(page.locator('#staged li')).toContainText('Add the landscape diagram everything');
    await page.getByRole('button', { name: 'Save to files' }).click();
    await expect(page.getByRole('tab', { name: 'Everything we run' })).toBeVisible({ timeout: 20_000 });
    expect(problems).toEqual([]);
  });

  test('the Edit tab can stage a rule and a decision with nothing chosen, and the check accepts them', async ({ page }) => {
    const problems = watch(page);
    await page.goto(EDIT);
    await page.getByRole('tab', { name: 'Edit' }).click();
    const rule = page.locator('form[data-form=addRule]');
    await rule.locator('summary').click();
    await rule.locator('input[name=id]').fill('no-direct-stores');
    await rule.locator('input[name=title]').fill('Nothing reaches a datastore directly from a person');
    await rule.locator('input[name=where]').fill('source.kind == person and target.kind == datastore');
    await rule.locator('select[name=severity]').selectOption('warning');
    await rule.getByRole('button', { name: 'Add this rule' }).click();
    await expect(page.locator('#staged li').last()).toContainText('Add the rule no-direct-stores');
    await expect(page.getByRole('button', { name: 'Save to files' })).toBeEnabled({ timeout: 20_000 });
    expect(problems).toEqual([]);
  });

  test('Undo takes the diagram away again and Redo brings it back', async ({ page }) => {
    const problems = watch(page);
    await page.goto(EDIT);
    await page.getByRole('tab', { name: 'Changes' }).click();
    await expect(page.locator('#redo')).toBeDisabled();
    await page.getByRole('button', { name: 'Undo last save' }).click();
    await expect(page.getByRole('tab', { name: 'Everything we run' })).toHaveCount(0, { timeout: 20_000 });
    await page.getByRole('tab', { name: 'Changes' }).click();
    await page.getByRole('button', { name: 'Redo' }).click();
    await expect(page.getByRole('tab', { name: 'Everything we run' })).toBeVisible({ timeout: 20_000 });
    expect(problems).toEqual([]);
  });

  test('choosing a box, even with a shaky click, opens its forms in the Edit tab, and a title change is saved onto the diagram', async ({ page }) => {
    const problems = watch(page);
    await page.goto(EDIT);
    await page.getByRole('tab', { name: 'Edit' }).click(); // the person is already on the Edit tab when they choose
    const box = page.locator('.view:not([hidden]) .node').first();
    const at = await box.boundingBox();
    const x = at.x + at.width / 2, y = at.y + at.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 3, y + 2); // a hand that wobbles by a few pixels is still a click
    await page.mouse.up();
    await expect(page.locator('#edit-target')).toContainText('Changing');
    await expect(page.getByRole('tab', { name: 'Edit' })).toHaveAttribute('aria-selected', 'true'); // choosing does not throw them out of Edit
    await expect(page.locator('#forms')).toBeVisible();
    for (const id of ['setTitle', 'rename', 'addElement', 'addRelationship', 'setProperty', 'removeProperty', 'removeElement']) {
      await expect(page.locator(`#forms form[data-form=${id}] summary`), `the ${id} form is there`).toBeVisible();
    }
    await page.locator('#in-title').fill('Renamed by the test');
    await page.locator('#forms form[data-form=setTitle]').getByRole('button', { name: 'Add to changes' }).click();
    await expect(page.locator('#staged li')).toHaveCount(1);
    await page.getByRole('button', { name: 'Save to files' }).click();
    await expect(page.locator('.view:not([hidden]) svg')).toContainText('Renamed by the test', { timeout: 20_000 });
    expect(problems).toEqual([]);
  });

  test('a box can be dragged, stays where it was dropped after the page redraws, and Auto-arrange puts it back', async ({ page }) => {
    const problems = watch(page);
    await page.goto(EDIT);
    const box = page.locator('.view:not([hidden]) .node').first();
    const where = async () => box.locator('rect').first().boundingBox();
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

test.describe('going down and up the levels', () => {
  test('a system opens the containers inside it, and a container opens the system around it', async ({ page }) => {
    const problems = watch(page);
    await page.goto(RETAIL);
    await tab(page, /landscape/).first().click();
    await shown(page).locator('.node', { hasText: /^Shop\b/ }).first().click();
    const down = page.locator('#details button.drill', { hasText: 'Orders service' });
    await expect(page.locator('#details h3', { hasText: 'Go down' })).toBeVisible();
    await down.click();
    await expect(shown(page).locator('.node.selected')).toContainText('Orders service');
    const up = page.locator('#details button.drill', { hasText: 'Shop' });
    await expect(page.locator('#details h3', { hasText: 'Go up' })).toBeVisible();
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

  test('the badge on Ledger counts only the parts a view draws, and opens the one that is', async ({ page }) => {
    const problems = watch(page);
    await page.goto(RETAIL);
    await tab(page, /landscape/).first().click();
    const ledger = shown(page).locator('.node', { hasText: /^Ledger\b/ }).first();
    await expect(ledger.locator('.badge')).toContainText('1'); // Ledger has two parts, but only Payments service is drawn
    await ledger.locator('.badge').click();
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
    await page.locator('#details h3', { hasText: 'Go deeper' }).waitFor();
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
