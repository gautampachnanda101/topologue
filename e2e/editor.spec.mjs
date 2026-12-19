// What a person does in the browser. Each test guards a bug that scripted stand-ins for the page could not see.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';

const url = (port) => `http://127.0.0.1:${port}/`;
const RETAIL = url(4411), CLOUD = url(4412), EDIT = url(4413);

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
