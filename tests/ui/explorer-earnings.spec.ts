import { test, expect, type Page } from '@playwright/test';
import { installFixtureBridge, fixtureReport } from '../dashboard-fixture.mjs';
import { explorerSnapshot, installExplorerBridge } from '../explorer-fixture.mjs';

async function open(page: Page, empty = false) {
  await page.addInitScript(installFixtureBridge, {
    snapshot: explorerSnapshot(empty),
    reportFunction: fixtureReport.toString(),
  });
  await page.addInitScript(installExplorerBridge);
  await page.goto('/');
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'Explorer', exact: true })
    .click();
}
const strip = (page: Page) => page.getByRole('region', { name: 'Unsold exploration estimates' });
const value = (page: Page, name: string) =>
  strip(page).getByRole('group', { name }).locator('strong');
const tab = (page: Page, name: string) =>
  page
    .getByRole('navigation', { name: 'Explorer workspace views' })
    .getByRole('button', { name, exact: true });

test('collected estimates update across systems and views; sales, loss and reload keep each total honest', async ({
  page,
}) => {
  await open(page);
  const before = await value(page, 'Estimated Cartographics').innerText();
  await expect(strip(page)).toContainText('1 completed analyses');
  await tab(page, 'Exobiology').click();
  await expect(value(page, 'Estimated Cartographics')).toHaveText(before);
  await page.evaluate(() => {
    const f = (window as any).__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active];
    c.explorer.organics['organic-0'].complete = true;
    c.explorer.organics['organic-0'].completed_at = new Date().toISOString();
    c.explorer.revision++;
    f.update(s);
  });
  await expect(strip(page)).toContainText('2 completed analyses');
  const total = await value(page, 'Estimated Exobiology').innerText();
  expect(total).not.toBe('0 Cr');
  await page.evaluate(() => {
    const f = (window as any).__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active];
    c.explorer.current_system = '2';
    c.system = { ...c.system, StarSystem: 'Synthetic Beta', SystemAddress: 2 };
    c.explorer.revision++;
    f.update(s);
  });
  await expect(value(page, 'Estimated Exobiology')).toHaveText(total);
  await expect(value(page, 'Estimated Cartographics')).toHaveText(before);
  await strip(page).getByText('Awaiting sale · estimates', { exact: false }).click();
  await expect(strip(page)).toContainText('Partial sales or missing journals');
  await page.evaluate(() => {
    const f = (window as any).__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active];
    c.explorer.sales.test = {
      event: 'SellOrganicData',
      timestamp: new Date(Date.now() + 1000).toISOString(),
      total: 99999999,
    };
    c.explorer.revision++;
    f.update(s);
  });
  await expect(value(page, 'Estimated Exobiology')).toHaveText('0 Cr');
  await expect(value(page, 'Estimated Cartographics')).toHaveText(before);
  // The fixture backend is in memory; restore its persisted projection on reload.
  const afterSale = await page.evaluate(() => (window as any).__dashboardFixture.snapshot());
  await page.reload();
  await page.evaluate((s) => (window as any).__dashboardFixture.update(s), afterSale);
  await page.getByRole('navigation', { name: 'Main navigation' }).getByRole('button', { name: 'Explorer', exact: true }).click();
  await expect(value(page, 'Estimated Exobiology')).toHaveText('0 Cr');
  await expect(value(page, 'Estimated Cartographics')).toHaveText(before);
  await page.evaluate(() => {
    const f = (window as any).__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active];
    c.explorer.history.loss = {
      event: 'Died',
      timestamp: new Date(Date.now() + 2000).toISOString(),
    };
    c.explorer.revision++;
    f.update(s);
  });
  await expect(value(page, 'Estimated Cartographics')).toHaveText('0 Cr');
});

test('unknown values, Commander/replay isolation and compact layout remain readable', async ({
  page,
}) => {
  await open(page, true);
  await expect(value(page, 'Estimated Exobiology')).toHaveText('0 Cr');
  await page.evaluate(() => {
    const f = (window as any).__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active];
    c.explorer.organics.unsupported = {
      system_key: '1',
      body_id: 1,
      Species: '$unknown;',
      complete: true,
      completed_at: new Date().toISOString(),
    };
    c.explorer.revision++;
    f.update(s);
  });
  await expect(value(page, 'Estimated Exobiology')).toHaveText('Unknown');
  await expect(strip(page)).toContainText('1 unvalued');
  for (const [width, height] of [
    [1920, 1080],
    [1080, 960],
    [760, 1000],
    [544, 561],
  ]) {
    await page.setViewportSize({ width, height });
    await strip(page).scrollIntoViewIfNeeded();
    expect(await strip(page).evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    const groups = await strip(page)
      .locator('.ex-earnings-value')
      .evaluateAll((els) =>
        els.map((el) => {
          const b = el.getBoundingClientRect(),
            v = el.querySelector('strong')!.getBoundingClientRect();
          return v.left >= b.left && v.right <= b.right + 1;
        }),
      );
    expect(groups).toEqual([true, true]);
  }
  await page.setViewportSize({ width: 1064, height: 921 });
  await strip(page).screenshot({ path: '.tools/explorer-earnings/earnings-1064.png' });
  await page.evaluate(() => {
    const f = (window as any).__dashboardFixture,
      s = f.snapshot();
    const c = structuredClone(s.state.commanders[s.state.active]);
    c.id = 'SECOND:Live';
    c.name = 'Synthetic second commander';
    c.explorer.organics = {};
    s.state.commanders[c.id] = c;
    s.state.active = c.id;
    f.update(s);
  });
  await page.getByRole('combobox', { name: 'Commander profile' }).selectOption('SECOND:Live');
  await expect(value(page, 'Estimated Exobiology')).toHaveText('0 Cr');
  await page.evaluate(() => {
    const f = (window as any).__dashboardFixture,
      s = f.snapshot();
    s.demo = true;
    f.update(s);
  });
  await expect(strip(page)).toContainText('Replay estimates');
});
