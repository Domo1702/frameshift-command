import { test, expect, type Page } from '@playwright/test';
import type { Snapshot } from '../../src/lib/types';
import { installBridge } from '../fixture-bridge';
import { explorerSnapshot, installExplorerBridge } from '../explorer-fixture.mjs';

async function open(page: Page, empty = false) {
  await installBridge(page, explorerSnapshot(empty));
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
  await expect(strip(page)).toContainText('1 completed analysis');
  await tab(page, 'Exobiology').click();
  await expect(value(page, 'Estimated Cartographics')).toHaveText(before);
  await page.evaluate(() => {
    const f = window.__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active!];
    c.explorer!.organics['organic-0'].complete = true;
    c.explorer!.organics['organic-0'].completed_at = new Date().toISOString();
    c.explorer!.revision++;
    f.update(s);
  });
  await expect(strip(page)).toContainText('2 completed analyses');
  const total = await value(page, 'Estimated Exobiology').innerText();
  expect(total).not.toBe('0 Cr');
  await page.evaluate(() => {
    const f = window.__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active!];
    c.explorer!.current_system = '2';
    c.system = { ...c.system, StarSystem: 'Synthetic Beta', SystemAddress: 2 };
    c.explorer!.revision++;
    f.update(s);
  });
  await expect(value(page, 'Estimated Exobiology')).toHaveText(total);
  await expect(value(page, 'Estimated Cartographics')).toHaveText(before);
  await strip(page).getByText('Awaiting sale · estimates', { exact: false }).click();
  await expect(strip(page)).toContainText('Partial sales or missing journals');
  await page.evaluate(async () => {
    // The typed record builders, served to the page by the dev server.
    const { sale } = await import('/src/test/arrival-fixtures.ts');
    const f = window.__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active!];
    c.explorer!.sales.test = sale({
      event: 'SellOrganicData',
      timestamp: new Date(Date.now() + 1000).toISOString(),
      total: 99999999,
    });
    c.explorer!.revision++;
    f.update(s);
  });
  await expect(value(page, 'Estimated Exobiology')).toHaveText('0 Cr');
  await expect(strip(page).locator('.ex-earnings-bonus-total')).toHaveText('0 Cr');
  await expect(value(page, 'Estimated Cartographics')).toHaveText(before);
  // The fixture backend is in memory; restore its persisted projection on reload.
  const afterSale = await page.evaluate(() => window.__dashboardFixture.snapshot());
  await page.reload();
  // WHY: the saved state goes back into the page as plain data (Playwright cannot type the whole Snapshot).
  await page.evaluate((s) => window.__dashboardFixture.update(s as Snapshot), afterSale as unknown);
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'Explorer', exact: true })
    .click();
  await expect(value(page, 'Estimated Exobiology')).toHaveText('0 Cr');
  await expect(value(page, 'Estimated Cartographics')).toHaveText(before);
  await page.evaluate(() => {
    const f = window.__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active!];
    c.explorer!.last_death = new Date(Date.now() + 2000).toISOString();
    c.explorer!.revision++;
    f.update(s);
  });
  await expect(value(page, 'Estimated Cartographics')).toHaveText('0 Cr');
});

test('unknown values, Commander/replay isolation and compact layout remain readable', async ({
  page,
}) => {
  await open(page, true);
  await expect(value(page, 'Estimated Exobiology')).toHaveText('0 Cr');
  await page.evaluate(async () => {
    // The typed record builders, served to the page by the dev server.
    const { organic } = await import('/src/test/arrival-fixtures.ts');
    const f = window.__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active!];
    c.explorer!.organics.unsupported = organic({
      system_key: '1',
      body_id: 1,
      Species: '$unknown;',
      complete: true,
      completed_at: new Date().toISOString(),
    });
    c.explorer!.revision++;
    f.update(s);
  });
  await expect(value(page, 'Estimated Exobiology')).toHaveText('Unknown');
  await expect(strip(page).locator('.ex-earnings-bonus-total')).toHaveText('Unknown');
  await expect(strip(page).locator('.ex-earnings-dual [title]')).toHaveAttribute(
    'title',
    /^Potential additional bonus: Unknown\./,
  );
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
    const f = window.__dashboardFixture,
      s = f.snapshot();
    const c = structuredClone(s.state.commanders[s.state.active!]);
    c.id = 'SECOND:Live';
    c.name = 'Synthetic second commander';
    c.explorer!.organics = {};
    s.state.commanders[c.id] = c;
    s.state.active = c.id;
    f.update(s);
  });
  await page.getByRole('combobox', { name: 'Commander profile' }).selectOption('SECOND:Live');
  await expect(value(page, 'Estimated Exobiology')).toHaveText('0 Cr');
  await page.evaluate(() => {
    const f = window.__dashboardFixture,
      s = f.snapshot();
    s.demo = true;
    f.update(s);
  });
  await expect(strip(page)).toContainText('Replay estimates');
});

test('base and conditional first-bonus total are distinct and readable at the primary and narrow sizes', async ({
  page,
}) => {
  await open(page);
  const exo = strip(page).getByRole('group', { name: 'Estimated Exobiology' });
  await expect(exo.locator('strong')).toHaveText('7,025,800 Cr');
  await expect(exo.locator('.ex-earnings-bonus-total')).toHaveText('35,129,000 Cr');
  await strip(page).locator('.ex-earnings-basis summary').click();
  await expect(strip(page)).toContainText('additional 4× bonus (5× total)');
  await expect(strip(page)).toContainText('assuming every included analysis qualifies');
  await strip(page).locator('.ex-earnings-basis summary').click();
  await page.evaluate(async () => {
    // The typed record builders, served to the page by the dev server.
    const { organic } = await import('/src/test/arrival-fixtures.ts');
    const f = window.__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active!];
    c.explorer!.organics = Object.fromEntries(
      Array.from({ length: 200 }, (_, i) => [
        String(i),
        organic({
          id: String(i),
          system_key: '1',
          body_id: i,
          Species: '$Codex_Ent_Stratum_07_Name;',
          complete: true,
          completed_at: new Date().toISOString(),
        }),
      ]),
    );
    c.explorer!.revision++;
    f.update(s);
  });
  for (const [width, height] of [
    [1064, 921],
    [744, 961],
    [544, 561],
  ]) {
    await page.setViewportSize({ width, height });
    await strip(page).scrollIntoViewIfNeeded();
    const fits = await exo.evaluate((el) => {
      const b = el.getBoundingClientRect();
      return [...el.querySelectorAll('strong,.ex-earnings-bonus-total')].every((v) => {
        const r = v.getBoundingClientRect();
        return r.right <= b.right + 1 && r.bottom <= b.bottom + 1;
      });
    });
    expect(fits, `${width}px large-credit layout`).toBe(true);
  }
  await page.setViewportSize({ width: 1064, height: 921 });
  await strip(page).screenshot({ path: '.tools/explorer-bonus/bonus-strip-1064.png' });
});
