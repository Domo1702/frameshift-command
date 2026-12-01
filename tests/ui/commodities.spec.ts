import { test, expect } from '@playwright/test';
import { installFixtureBridge, fixtureReport } from '../dashboard-fixture.mjs';
import { marketSnapshot, installMarketOptions } from '../market-fixture.mjs';
async function setup(page: import('@playwright/test').Page) {
  await page.addInitScript(installFixtureBridge, {
    snapshot: marketSnapshot(),
    reportFunction: fixtureReport.toString(),
  });
  await page.addInitScript(installMarketOptions);
  await page.goto('/');
  await page.getByRole('button', { name: 'Commodities', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Search Markets', exact: true })).toBeEnabled();
}
test('provider failure remains explicit without invented quotes or disabled navigation', async ({
  page,
}) => {
  await setup(page);
  await page.evaluate(() => {
    const f = (window as any).__dashboardFixture,
      s = f.snapshot();
    s.demo = false;
    f.update(s);
    const original = (window as any).__TAURI_INTERNALS__.invoke;
    (window as any).__TAURI_INTERNALS__.invoke = async (name: string, args: unknown) => {
      if (name === 'query_markets') throw Error('Synthetic provider unavailable (503)');
      return original(name, args);
    };
  });
  await page.getByRole('button', { name: 'Search Markets', exact: true }).click();
  await expect(page.locator('.market-message')).toContainText('provider unavailable');
  await expect(page.getByRole('button', { name: 'Search Markets', exact: true })).toBeEnabled();
  await expect(page.locator('.market-results')).toContainText('No matching reports');
});
test('reference market composition and all four trading views operate with clearly simulated quotes', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.setViewportSize({ width: 1448, height: 1086 });
  await setup(page);
  await page.getByRole('button', { name: 'Search Markets', exact: true }).click();
  await expect(page.locator('.market-results tbody tr')).toHaveCount(8);
  await expect(page.locator('.market-results th').first()).toContainText('Station');
  await page.screenshot({
    path: 'test-results/screenshots/commodities/browser/buy-reference.png',
    fullPage: true,
  });
  await page.getByRole('tab', { name: 'Sell', exact: true }).click();
  await page.getByRole('button', { name: 'Search Markets', exact: true }).click();
  await expect(page.locator('.market-results')).toContainText('Demand');
  await expect(page.locator('.market-results')).toContainText('289,445');
  await page.screenshot({
    path: 'test-results/screenshots/commodities/browser/sell.png',
    fullPage: true,
  });
  await page.getByRole('tab', { name: 'Trade Routes', exact: true }).click();
  await page.getByRole('button', { name: 'Search Routes', exact: true }).click();
  await expect(page.locator('.market-routes tbody tr').first()).toContainText('→');
  await page.locator('.market-routes tbody tr').first().click();
  await page.getByRole('button', { name: 'Add to Route Planner', exact: true }).click();
  await expect(page.locator('.market-routes summary')).toContainText('(1)');
  await page.screenshot({
    path: 'test-results/screenshots/commodities/browser/routes.png',
    fullPage: true,
  });
  await page.getByRole('tab', { name: 'My Cargo', exact: true }).click();
  await expect(page.locator('.market-cargo')).toContainText('120 t');
  await expect(page.locator('.market-cargo')).toContainText('Unknown Cr');
  await page.screenshot({
    path: 'test-results/screenshots/commodities/browser/cargo.png',
    fullPage: true,
  });
  expect(errors).toEqual([]);
});
test('clipboard, docked market handoffs, factual assistant and saved alerts work and persist', async ({
  page,
}) => {
  await setup(page);
  await page
    .locator('.docked-market')
    .getByRole('button', { name: 'Find Buyers', exact: true })
    .click();
  await expect(page.getByRole('tab', { name: 'Sell', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByLabel('Search commodities')).toHaveValue('Gold');
  await page
    .locator('.market-results')
    .getByRole('button', { name: 'Copy System', exact: true })
    .first()
    .click();
  expect(await page.evaluate(() => (window as any).__dashboardFixture.copied())).toBeTruthy();
  await page.getByLabel('Market question').fill('Where can I sell 120t of Platinum within 100 LY?');
  await page.getByRole('button', { name: 'Search commodity question' }).click();
  await expect(page.locator('.market-answer')).toContainText('Reported buyers');
  await expect(page.locator('.market-answer')).toContainText('Bresnik Port');
  await page.locator('.market-answer button').first().click();
  await expect(page.getByRole('dialog', { name: 'Market details' })).toContainText('Observed');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog', { name: 'Market details' })).toHaveCount(0);
  await page.screenshot({
    path: 'test-results/screenshots/commodities/browser/assistant.png',
    fullPage: true,
  });
  await page.locator('.market-provider-options summary').click();
  await page.getByRole('button', { name: 'Save search alert' }).click();
  await page.getByRole('button', { name: 'Market Alerts', exact: true }).click();
  await page.getByLabel('Price Cr/t').fill('200000');
  await page.getByRole('button', { name: 'Check now', exact: true }).click();
  await expect(page.locator('.market-alert-editor')).toContainText('matching reported markets');
  await page.screenshot({
    path: 'test-results/screenshots/commodities/browser/alerts.png',
    fullPage: true,
  });
  await page.reload();
  await page.getByRole('button', { name: 'Market Alerts', exact: true }).click();
  await expect(page.getByLabel('Price Cr/t')).toHaveValue('200000');
});
test('market workspace fits supported sizes without body overflow and keeps lower panels grouped', async ({
  page,
}) => {
  await setup(page);
  await page.getByRole('button', { name: 'Search Markets', exact: true }).click();
  for (const [width, height] of [
    [1920, 1080],
    [1600, 900],
    [1448, 1086],
    [1366, 768],
    [1200, 960],
    [1080, 960],
    [900, 900],
    [760, 1000],
    [560, 600],
  ]) {
    await page.setViewportSize({ width, height });
    const geometry = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth > innerWidth,
      aiAfter:
        document.querySelector('.market-assistant')!.getBoundingClientRect().top >=
        document.querySelector('.trade-route-card')!.getBoundingClientRect().top,
      columns: getComputedStyle(document.querySelector('.market-lower-grid')!).gridTemplateColumns,
    }));
    expect(geometry.overflow, `${width}`).toBe(false);
    expect(geometry.aiAfter).toBe(true);
    await page.screenshot({
      path: `test-results/screenshots/commodities/browser/workspace-${width}x${height}.png`,
      fullPage: true,
    });
  }
});
test('undocking clears local station quotes and a second profile does not inherit saved routes', async ({
  page,
}) => {
  await setup(page);
  await expect(page.locator('.docked-market')).toContainText('Synthetic Dock');
  await page.evaluate(() => {
    const f = (window as any).__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active];
    delete c.companion.StationLocation;
    c.system.Docked = false;
    f.update(s);
  });
  await expect(page.locator('.docked-market')).toContainText('No current docked station');
  await page.locator('.market-provider-options summary').click();
  await page.getByLabel('Market provider').selectOption('local');
  await page.getByRole('button', { name: 'Search Markets', exact: true }).click();
  await expect(page.locator('.market-results')).toContainText('No matching reports');
  await page.evaluate(() => {
    const f = (window as any).__dashboardFixture,
      s = f.snapshot(),
      old = s.state.commanders[s.state.active],
      next = { ...structuredClone(old), id: 'SECOND:Live', name: 'SECOND SYNTHETIC QA' };
    s.state.commanders[next.id] = next;
    s.state.active = next.id;
    f.update(s);
  });
  await page.getByRole('button', { name: 'Market Alerts', exact: true }).click();
  await expect(page.locator('.commodities-page')).toContainText(
    'No saved alerts for this Commander',
  );
});
