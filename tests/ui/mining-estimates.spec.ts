import { test, expect, type Page } from '@playwright/test';
import { installBridge } from '../fixture-bridge';
import { operationsSnapshot, installOperationsBridge } from '../operations-fixture.mjs';
async function setup(page: Page) {
  const snapshot = operationsSnapshot(),
    c = snapshot.state.commanders[snapshot.state.active!];
  c.operations!.mining_settings.estimates = true;
  c.operations!.mining.refined = { '$tritium_name;': 2 };
  c.cargo!.Inventory = [
    { Name: 'tritium', Count: 4 },
    { Name: 'drones', Count: 8 },
  ];
  c.ships['20'].Modules = [
    { Slot: 'LimpetController01', Item: 'int_multidronecontrol_miningv2_size5_class5', On: true },
  ];
  c.operations!.collector_launches = [
    {
      id: 'fixture',
      timestamp: new Date(Date.now() - 10000).toISOString(),
      ship: '20',
      system: 'Karama',
    },
  ];
  await installBridge(page, snapshot);
  await page.addInitScript(installOperationsBridge);
  await page.goto('/');
  await page.locator('.sidebar').getByRole('button', { name: 'Mining', exact: true }).click();
  await expect(page.locator('.operations-cockpit')).toBeVisible();
}
test('manual estimates, historical dollar-symbol prices and launch timers are readable', async ({
  page,
}) => {
  await setup(page);
  await expect(page.getByRole('region', { name: 'Limpets', exact: true })).toContainText('~1 / 14');
  await page.getByText('Price estimates · sources and manual prices', { exact: true }).click();
  await page.getByLabel('Tritium · Cr/t', { exact: false }).fill('100');
  await page.getByRole('button', { name: 'Save manual prices', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Mining Session', exact: true })).toContainText(
    '200 Cr',
  );
  await expect(
    page.getByRole('region', { name: 'Refined Units & Cargo', exact: true }),
  ).toContainText('400 Cr');
  await page.evaluate(() => {
    const s = window.__dashboardFixture.snapshot(),
      c = s.state.commanders[s.state.active!];
    c.operations!.mining_settings.price_quotes = {};
    c.companion.Market = {
      timestamp: new Date(Date.now() - 7 * 86400000).toISOString(),
      StationName: 'SYNTHETIC OLD MARKET',
      Items: [{ Name: '$tritium_name;', SellPrice: 50 }],
    };
    c.operations!.collector_launches![0].timestamp = new Date(Date.now() - 800000).toISOString();
    window.__dashboardFixture.update(s);
  });
  await expect(page.getByRole('region', { name: 'Mining Session', exact: true })).toContainText(
    '100 Cr',
  );
  await expect(page.getByRole('region', { name: 'Mining Session', exact: true })).toContainText(
    'Historical',
  );
  await expect(page.getByRole('region', { name: 'Limpets', exact: true })).toContainText('~0 / 14');
  for (const [width, height] of [
    [1080, 960],
    [760, 1000],
    [560, 600],
  ]) {
    await page.setViewportSize({ width, height });
    if (!(await page.getByLabel('Total collector capacity override').isVisible()))
      await page.getByRole('button', { name: 'Cockpit settings', exact: true }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
  await page.screenshot({
    path: 'test-results/screenshots/operations/mining-price-settings-560x600.png',
  });
});
test('explicit nearby price lookup uses dated buyer quotes and existing settings', async ({
  page,
}) => {
  await setup(page);
  await page.evaluate(() => {
    const base = window.__TAURI_INTERNALS__,
      invoke = base.invoke;
    base.invoke = async (name, args) =>
      name === 'query_markets'
        ? {
            data: {
              results: [
                {
                  commodity: 'Tritium',
                  system: 'Karama',
                  station: 'Small Port',
                  distance: 1,
                  pad: 'S',
                  sell: 999,
                  demand: 100,
                  observedAt: new Date().toISOString(),
                  source: 'Synthetic QA',
                },
                {
                  commodity: 'Tritium',
                  system: 'Karama',
                  station: 'Partial Port',
                  distance: 2,
                  pad: 'L',
                  sell: 999,
                  demand: 1,
                  observedAt: new Date().toISOString(),
                  source: 'Synthetic QA',
                },
                {
                  system: 'Karama',
                  distance: 3,
                  pad: 'L',
                  commodity: 'Tritium',
                  sell: 150,
                  demand: 100,
                  observedAt: new Date().toISOString(),
                  station: 'SYNTHETIC QUOTE',
                  source: 'Synthetic QA',
                },
              ],
            },
          }
        : invoke(name, args);
  });
  await page.getByText('Price estimates · sources and manual prices', { exact: true }).click();
  await page.getByRole('button', { name: 'Fetch nearby sell prices', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Mining Session', exact: true })).toContainText(
    '300 Cr',
  );
  await expect(page.getByRole('region', { name: 'Mining Session', exact: true })).toContainText(
    'SYNTHETIC QUOTE',
  );
});
