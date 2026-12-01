import { openSettingsGroup } from './settings-fixture';
import { test, expect, type Page } from '@playwright/test';
import { installFixtureBridge } from '../dashboard-fixture.mjs';
import { installConsoleOptions } from '../console-fixture.mjs';
import { installMarketOptions } from '../market-fixture.mjs';
import { miningSnapshot, miningReport } from '../mining-fixture.mjs';
async function start(page: Page) {
  await page.addInitScript(installFixtureBridge, {
    snapshot: miningSnapshot(),
    reportFunction: miningReport.toString(),
  });
  await page.addInitScript(installConsoleOptions, { spansh: true });
  await page.addInitScript(installMarketOptions);
  await page.goto('/');
  await page.getByRole('navigation').getByRole('button', { name: 'Mining', exact: true }).click();
}
test('compact mining has one dataset, truthful evidence and accessible modal actions', async ({
  page,
}) => {
  await start(page);
  await expect(page.getByRole('tablist', { name: 'Mining mode' }).getByRole('tab')).toHaveCount(2);
  await expect(
    page.getByRole('tablist', { name: 'Mining search type' }).getByRole('tab'),
  ).toHaveCount(2);
  await expect(page.locator('.mining-operations form')).toHaveCount(1);
  await expect(page.locator('.mining-table')).toHaveCount(1);
  await expect(page.getByText('Planetary raw materials', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Nearby Selling Markets' })).toHaveCount(0);
  await expect(page.locator('.mining-table tbody')).toContainText('JOURNAL CONFIRMED');
  await page.getByRole('button', { name: 'Search Locations', exact: true }).click();
  await expect(page.locator('.mining-table tbody')).toContainText('COMMUNITY REPORTED');
  await page.getByRole('button', { name: 'View details Sol Sol A 1 A Ring', exact: true }).click();
  const modal = page.getByRole('dialog');
  await expect(modal).toBeVisible();
  await modal.getByRole('button', { name: 'Copy System', exact: true }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('Sol');
  await modal.getByRole('button', { name: 'Add to Favorites', exact: true }).click();
  await expect(
    modal.getByRole('button', { name: 'Remove from Favorites', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(modal).toHaveCount(0);
  await page.getByRole('tab', { name: /Prospect Locations/ }).click();
  await page.getByLabel('Mining resource', { exact: true }).selectOption('Osmium');
  await expect(page.locator('.mining-table tbody')).toContainText('SURVEY REQUIRED');
  await expect(page.locator('.mining-table tbody')).not.toContainText('JOURNAL CONFIRMED');
  await page.getByRole('tab', { name: /Rhino Surface Mining/ }).click();
  await expect(
    page.getByText('NO VERIFIED PROSPECT CANDIDATES AVAILABLE', { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Search Locations', exact: true })).toBeDisabled();
  await page.getByRole('tab', { name: /Reported Sites/ }).click();
  await expect(page.locator('.mining-table tbody')).toContainText('Site commodities unknown');
  await expect(page.getByLabel('Mining resource', { exact: true }).locator('option')).toHaveCount(
    1,
  );
  await page.getByRole('button', { name: 'View details Sol Sol B 2', exact: true }).click();
  await expect(modal).toContainText('SITE COMMODITIES UNKNOWN');
  await expect(modal.getByRole('button', { name: /Track/ })).toHaveCount(0);
  await page.keyboard.press('Escape');
});
test('mining preserves per-mode choices, radius and cargo-aware Sell handoff', async ({ page }) => {
  await start(page);
  await page.getByLabel('Mining search radius').selectOption('500');
  await page.getByLabel('Mining reference system').fill('Manual Origin');
  await page.getByRole('tab', { name: /Prospect Locations/ }).click();
  await page.getByLabel('Mining resource', { exact: true }).selectOption('Gold');
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: 'Mining', exact: true }).click();
  await expect(page.getByLabel('Mining resource', { exact: true })).toHaveValue('Gold');
  await expect(page.getByLabel('Mining search radius')).toHaveValue('500');
  await page.getByRole('tab', { name: /Reported Sites/ }).click();
  await expect(page.getByLabel('Mining reference system')).toHaveValue('Manual Origin');
  await page.getByRole('button', { name: 'Use current mining system' }).click();
  await page.getByRole('button', { name: 'Open Commodities → Sell', exact: true }).click();
  await expect(page.locator('.market-trading-tabs button[aria-selected=true]')).toContainText(
    'Sell',
  );
  await expect(page.getByLabel('Search commodities', { exact: true })).toHaveValue('Platinum');
  await expect(page.getByLabel('Reference System', { exact: true })).toHaveValue('Sol');
  await expect(page.getByLabel('Market cargo amount', { exact: true })).toHaveValue('37');
  await page.getByRole('navigation').getByRole('button', { name: 'Mining', exact: true }).click();
  await page.getByLabel('Mining resource', { exact: true }).selectOption('Osmium');
  await page.getByRole('button', { name: 'Open Commodities → Sell', exact: true }).click();
  await expect(page.getByLabel('Market cargo amount', { exact: true })).toHaveValue('0');
  await page.getByRole('navigation').getByRole('button', { name: 'Mining', exact: true }).click();
  await page.getByRole('button', { name: 'Engineering Materials', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Materials', exact: true })).toBeVisible();
});
test('mining fits supported viewports and dialog focus returns to its results action', async ({
  page,
}) => {
  await start(page);
  for (const [width, height] of [
    [1184, 921],
    [1064, 921],
    [1904, 1041],
    [1584, 861],
    [1350, 729],
    [884, 861],
    [744, 961],
    [560, 600],
  ]) {
    await page.setViewportSize({ width, height });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    const open = page.getByRole('button', { name: 'View details Sol Sol A 1 A Ring', exact: true });
    await open.click();
    const modal = page.getByRole('dialog');
    await expect(modal).toBeVisible();
    expect(
      await modal.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return (
          r.left >= 0 &&
          r.right <= innerWidth &&
          r.top >= 0 &&
          r.bottom <= innerHeight &&
          Math.abs(r.left + r.width / 2 - document.documentElement.clientWidth / 2) < 2 &&
          Math.abs(r.top + r.height / 2 - innerHeight / 2) < 2
        );
      }),
    ).toBe(true);
    await page.keyboard.press('Escape');
    await expect(open).toBeFocused();
  }
  await page.screenshot({ path: 'test-results/screenshots/mining-compact/browser-minimum.png' });
});

test('filters, paging, provider errors, abandoned requests and replay keep their own context', async ({
  page,
}) => {
  await start(page);
  await page.getByRole('button', { name: 'Search Locations', exact: true }).click();
  await expect(page.locator('.mining-table tbody tr')).toHaveCount(2);
  await page.getByLabel('Minimum mining sites').fill('3');
  await expect(page.locator('.mining-table tbody tr')).toHaveCount(1);
  await page.getByLabel('Minimum mining sites').fill('0');
  await page.getByLabel('Mining reserve filter').selectOption('Major');
  await expect(page.locator('.mining-table tbody')).toContainText('Synthetic Nearby');
  await expect(page.locator('.mining-table tbody')).not.toContainText('JOURNAL CONFIRMED');
  await page.getByLabel('Mining reserve filter').selectOption('All');
  await page.getByRole('button', { name: 'Next community mining page' }).click();
  await expect(page.locator('.mining-pagination')).toContainText('Community page 2');
  await page.getByRole('button', { name: 'Refresh mining locations' }).click();
  await expect(page.locator('.mining-pagination')).toContainText('Community page 2');
  await page.evaluate(() => {
    (window as any).__dashboardFixture.failSearch = true;
  });
  await page.getByRole('button', { name: 'Search Locations', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Synthetic provider error');
  await expect(page.locator('.mining-table tbody')).toContainText('JOURNAL CONFIRMED');
  await page.evaluate(() => {
    const scope = window as any;
    scope.__dashboardFixture.failSearch = false;
    const original = scope.__TAURI_INTERNALS__.invoke;
    scope.__TAURI_INTERNALS__.invoke = (name, args) => {
      if (name === 'query_spansh' && args.refresh === false) {
        return new Promise((resolve) => {
          scope.__finishMining = async () => {
            resolve(await original(name, args));
            scope.__miningFinished = true;
          };
        });
      }
      return original(name, args);
    };
  });
  await page.getByRole('button', { name: 'Search Locations', exact: true }).click();
  await page.getByLabel('Mining resource', { exact: true }).selectOption('Painite');
  await page.evaluate(() => (window as any).__finishMining());
  await expect.poll(() => page.evaluate(() => (window as any).__miningFinished)).toBe(true);
  await expect(page.locator('.mining-table tbody tr')).toHaveCount(0);
  await expect(page.locator('.mining-operations')).not.toContainText('Synthetic Nearby');
  await page.getByLabel('Mining reference system').fill('Manual Origin');
  await page.evaluate(() => {
    const bridge = (window as any).__dashboardFixture,
      next = bridge.snapshot();
    next.state.commanders[next.state.active].system.StarSystem = 'Jumped System';
    bridge.update(next);
  });
  await expect(page.getByLabel('Mining reference system')).toHaveValue('Manual Origin');
  await page.evaluate(() => {
    const bridge = (window as any).__dashboardFixture,
      next = bridge.snapshot();
    next.demo = true;
    bridge.update(next);
  });
  await expect(page.getByLabel('Mining resource', { exact: true })).toHaveValue('Platinum');
  await expect(page.getByLabel('Mining reference system')).toHaveValue('Jumped System');
  await expect(page.locator('.mining-context-note')).toContainText(
    'External searches are disabled in replay',
  );
  await expect(page.locator('.mining-table tbody tr')).toHaveCount(0);
});

test('Commander preferences and Favorites stay separate and consent-off never starts a mining search', async ({
  page,
}) => {
  await start(page);
  await page.getByRole('tab', { name: /Rhino Surface Mining/ }).click();
  await page.evaluate(() => {
    const bridge = (window as any).__dashboardFixture,
      next = bridge.snapshot(),
      old = next.state.commanders[next.state.active];
    next.state.commanders['SECOND:Live'] = {
      ...structuredClone(old),
      id: 'SECOND:Live',
      name: 'SECOND SYNTHETIC',
      system: { StarSystem: 'Other System' },
      hotspots: {},
      surface_bodies: {},
      companion: {},
    };
    next.state.active = 'SECOND:Live';
    bridge.update(next);
  });
  await expect(page.getByRole('tab', { name: /Asteroid Mining/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByLabel('Mining reference system')).toHaveValue('Other System');
  await expect(page.locator('.mining-table tbody tr')).toHaveCount(0);
  await page.getByRole('navigation').getByRole('button', { name: 'Settings', exact: true }).click();
  await openSettingsGroup(page, 'Providers & Privacy', 'Spansh');
  await page.getByLabel('Allow Spansh nearby searches', { exact: true }).uncheck();
  await page.getByRole('navigation').getByRole('button', { name: 'Mining', exact: true }).click();
  await expect(page.locator('.mining-context-note')).toContainText('Spansh is off');
  const requests = () =>
    page.evaluate(
      () =>
        (window as any).__dashboardFixture.calls.filter(
          (c) => c.name === 'query_spansh' && c.args.refresh === false,
        ).length,
    );
  const before = await requests();
  await page.getByRole('button', { name: 'Search Locations', exact: true }).click();
  expect(await requests()).toBe(before);
  await page.evaluate(() => {
    const bridge = (window as any).__dashboardFixture,
      next = bridge.snapshot();
    next.state.active = 'QA:Live';
    bridge.update(next);
  });
  await expect(page.getByRole('tab', { name: /Rhino Surface Mining/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
});
