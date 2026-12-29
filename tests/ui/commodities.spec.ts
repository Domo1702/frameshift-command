import { text as readText } from 'node:stream/consumers';
import { test, expect } from '@playwright/test';
import { installBridge } from '../fixture-bridge';
import { marketSnapshot, installMarketOptions } from '../market-fixture.mjs';
async function setup(page: import('@playwright/test').Page) {
  await installBridge(page, marketSnapshot());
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
    const f = window.__dashboardFixture,
      s = f.snapshot();
    s.demo = false;
    f.update(s);
    const original = window.__TAURI_INTERNALS__.invoke;
    window.__TAURI_INTERNALS__.invoke = async (
      name: string,
      args: Record<string, unknown> = {},
    ) => {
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
  expect(await page.evaluate(() => window.__dashboardFixture.copied())).toBeTruthy();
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
    const f = window.__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active!];
    delete c.companion.StationLocation;
    c.system!.Docked = false;
    f.update(s);
  });
  await expect(page.locator('.docked-market')).toContainText('No current docked station');
  await page.locator('.market-provider-options summary').click();
  await page.getByLabel('Market provider').selectOption('local');
  await page.getByRole('button', { name: 'Search Markets', exact: true }).click();
  await expect(page.locator('.market-results')).toContainText('No matching reports');
  await page.evaluate(() => {
    const f = window.__dashboardFixture,
      s = f.snapshot(),
      old = s.state.commanders[s.state.active!],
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

test('late Platinum cannot overwrite Gold or clear its loading state', async ({ page }) => {
  await setup(page);
  await page.evaluate(() => {
    const fixture = window.__dashboardFixture,
      s = fixture.snapshot();
    s.demo = false;
    fixture.update(s);
    const original = window.__TAURI_INTERNALS__.invoke;
    window.__TAURI_INTERNALS__.invoke = async (
      name: string,
      args: Record<string, unknown> = {},
    ) => {
      if (name !== 'query_markets') return original(name, args);
      const { commodity } = args.search as { commodity: string };
      return new Promise((resolve) =>
        window.addEventListener(
          commodity,
          () =>
            resolve({
              provider: 'Spansh',
              retrieved_at: new Date().toISOString(),
              data: { results: [], page: 0, hasMore: false },
            }),
          { once: true },
        ),
      );
    };
  });
  const field = page.getByLabel('Search commodities', { exact: true }),
    button = page.getByRole('button', { name: 'Search Markets', exact: true });
  await field.fill('Platinum');
  await button.click();
  await field.fill('Gold');
  await button.click();
  await page.evaluate(() => window.dispatchEvent(new Event('Platinum')));
  await expect(page.locator('.market-search-button')).toBeDisabled();
  await page.evaluate(() => window.dispatchEvent(new Event('Gold')));
  await expect(button).toBeEnabled();
  await expect(field).toHaveValue('Gold');
  await field.fill('Silver');
  await expect(page.locator('.market-message')).toContainText('Search again');
});
test('local only clears remote recommendations and pages immediately', async ({ page }) => {
  await setup(page);
  await page.getByRole('tab', { name: 'Sell', exact: true }).click();
  await page.getByRole('button', { name: 'Search Markets', exact: true }).click();
  await expect(page.locator('.market-results')).toContainText('Bresnik Port');
  await page.locator('.market-provider-options summary').click();
  await page.locator('.market-provider-options select').first().selectOption('local');
  await expect(page.locator('.market-results')).not.toContainText('Bresnik Port');
  await expect(page.locator('.mining-buyers')).not.toContainText('Bresnik Port');
});

test('reference change clears the active search and saved routes require fresh endpoints', async ({
  page,
}) => {
  await setup(page);
  await page.getByRole('tab', { name: 'Trade Routes', exact: true }).click();
  await page.getByRole('button', { name: 'Search Routes', exact: true }).click();
  await page.getByRole('button', { name: 'Add to Route Planner', exact: true }).click();
  await page.locator('.market-routes summary').click();
  const saved = page.locator('.market-routes details button').first();
  await expect(saved).toBeEnabled();
  await page.getByLabel('Reference System', { exact: true }).fill('Achenar');
  await expect(saved).toBeDisabled();
  await expect(page.locator('.market-routes tbody')).not.toContainText('→');
});
test('provider pagination keeps compatible recommendations, recovers from timeout and resets on provider change', async ({
  page,
}) => {
  await setup(page);
  await page.evaluate(() => {
    const f = window.__dashboardFixture,
      s = f.snapshot();
    s.demo = false;
    f.update(s);
    const original = window.__TAURI_INTERNALS__.invoke;
    let first = true;
    window.__TAURI_INTERNALS__.invoke = async (
      name: string,
      args: Record<string, unknown> = {},
    ) => {
      if (name !== 'query_markets') return original(name, args);
      if (first) {
        first = false;
        throw Error('Synthetic provider timeout');
      }
      const { page, commodity } = args.search as { page: number; commodity: string };
      const stamp = new Date().toISOString();
      return {
        provider: 'Spansh',
        retrieved_at: stamp,
        classification: 'PUBLIC',
        data: {
          page,
          hasMore: page === 0,
          results:
            page === 0
              ? [
                  {
                    station: 'Alpha Port',
                    system: 'Sol',
                    commodity,
                    pad: 'L',
                    planetary: false,
                    distance: 0,
                    sell: 300000,
                    demand: 500,
                    observedAt: stamp,
                    retrievedAt: stamp,
                    source: 'Spansh',
                  },
                ]
              : [],
        },
      };
    };
  });
  await page.getByRole('tab', { name: 'Sell', exact: true }).click();
  const search = page.getByRole('button', { name: 'Search Markets', exact: true });
  await search.click();
  await expect(page.locator('.market-message')).toContainText('timeout');
  await search.click();
  const results = page.locator('.market-results');
  await expect(results).toContainText('Alpha Port');
  await expect(page.locator('.market-progress')).toContainText('Pages 2');
  await expect(results).toContainText('Alpha Port');
  await expect(page.locator('.market-income')).toContainText('Alpha Port');
  await page.locator('.market-provider-options summary').click();
  await page.locator('.market-provider-options select').first().selectOption('EDData');
  await expect(results).not.toContainText('Alpha Port');
  await expect(page.locator('.market-income')).not.toContainText('Alpha Port');
});

test('depth, saved age and independent valuation survive changing the active commodity', async ({
  page,
}) => {
  await setup(page);
  const age = page.getByLabel('Max market age', { exact: true });
  await expect(age).toHaveValue('6');
  await age.selectOption('24');
  await page.getByLabel('Depth', { exact: false }).first().selectOption('quick');
  await page.getByLabel('Search commodities', { exact: true }).fill('Silver');
  await page.getByRole('tab', { name: 'My Cargo', exact: true }).click();
  await page.getByRole('button', { name: 'Value all cargo', exact: true }).click();
  await expect(page.locator('.market-cargo')).toContainText('Bresnik Port');
  await expect(page.locator('.market-progress')).toContainText('Finished within limits');
  await page.getByRole('tab', { name: 'Sell', exact: true }).click();
  await expect(age).toHaveValue('24');
  await page.reload();
  await page.getByRole('button', { name: 'Commodities', exact: true }).click();
  await expect(age).toHaveValue('24');
  await expect(page.locator('.market-progress select').first()).toHaveValue('quick');
  await expect(page.getByLabel('Search commodities', { exact: true })).toHaveValue('Silver');
});
test('routes rank more than 4096 pairs in the worker and keep the best cross-page pair', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await setup(page);
  await page.evaluate(() => {
    const f = window.__dashboardFixture,
      s = f.snapshot();
    s.demo = false;
    f.update(s);
    const original = window.__TAURI_INTERNALS__.invoke;
    window.__TAURI_INTERNALS__.invoke = async (
      name: string,
      args: Record<string, unknown> = {},
    ) => {
      if (name !== 'query_markets') return original(name, args);
      const { page, side, commodity } = args.search as {
        page: number;
        side: string;
        commodity: string;
      };
      const stamp = new Date().toISOString();
      return {
        provider: 'Spansh',
        retrieved_at: stamp,
        classification: 'PUBLIC',
        data: {
          page,
          hasMore: page < 3,
          results: Array.from({ length: 20 }, (_, i) => {
            const id = 1000 + (side === 'sell' ? 100 : 0) + page * 20 + i;
            return {
              marketId: id,
              station: 'Port ' + id,
              system: 'System ' + id,
              commodity,
              pad: 'L',
              planetary: false,
              distance: 5,
              coordinates: [i, page, 1],
              buy: id === 1020 ? 10 : 100,
              supply: 500,
              sell: id === 1160 ? 300 : 200,
              demand: 500,
              observedAt: stamp,
              retrievedAt: stamp,
              source: 'Spansh',
            };
          }),
        },
      };
    };
  });
  await page.getByRole('tab', { name: 'Trade Routes', exact: true }).click();
  await page.getByRole('button', { name: 'Search Routes', exact: true }).click();
  await expect(page.locator('.market-progress')).toContainText('Pages 8');
  await expect(page.locator('.market-routes tbody tr').first()).toContainText(
    'Port 1020 → Port 1160',
  );
  expect(errors).toEqual([]);
});
test('cancel keeps completed pages, ignores late rows and exports only search evidence', async ({
  page,
}) => {
  await setup(page);
  await page.evaluate(() => {
    const f = window.__dashboardFixture,
      s = f.snapshot();
    s.demo = false;
    f.update(s);
    const original = window.__TAURI_INTERNALS__.invoke;
    window.__TAURI_INTERNALS__.invoke = async (
      name: string,
      args: Record<string, unknown> = {},
    ) => {
      if (name !== 'query_markets') return original(name, args);
      const { page, commodity } = args.search as { page: number; commodity: string };
      if (page === 1)
        await new Promise<void>((resolve) =>
          window.addEventListener('qa-release', () => resolve(), { once: true }),
        );
      const stamp = new Date().toISOString();
      return {
        provider: 'Spansh',
        retrieved_at: stamp,
        source_id: 'secret-source',
        warning: 'private-error',
        classification: 'PUBLIC',
        data: {
          page,
          hasMore: true,
          results: [
            {
              marketId: 500 + page,
              station: 'QA market ' + page,
              system: 'Sol',
              commodity,
              pad: 'L',
              planetary: false,
              distance: 5,
              buy: 100,
              supply: 500,
              observedAt: stamp,
              retrievedAt: stamp,
              source: 'Spansh',
            },
          ],
        },
      };
    };
  });
  await page.getByRole('button', { name: 'Search Markets', exact: true }).click();
  await expect(page.locator('.market-results')).toContainText('QA market 0');
  await page.getByRole('button', { name: 'Cancel search', exact: true }).click();
  await page.evaluate(() => window.dispatchEvent(new Event('qa-release')));
  const status = page.locator('.market-progress');
  await expect(status).toContainText('Cancelled');
  await status.locator('summary').click();
  const download = page.waitForEvent('download');
  await status.getByRole('button', { name: 'Export JSON' }).click();
  const file = await download;
  const json = await readText(await file.createReadStream());
  expect(JSON.parse(json)).toMatchObject({ status: 'cancelled', depth: 'balanced' });
  expect(json).toContain('QA market 0');
  expect(json).not.toMatch(/QA market 1|secret-source|private-error|market-workspace|SYNTHETIC QA/);
  await expect(page.locator('.market-results')).not.toContainText('QA market 1');
});

test('intelligence is collapsible, keeps simulated quotes separate and never plots missing history', async ({
  page,
}) => {
  await setup(page);
  await page.getByRole('tab', { name: 'Sell', exact: true }).click();
  await page.getByRole('button', { name: 'Search Markets', exact: true }).click();
  await expect(page.locator('.market-results')).toContainText('289,445');
  const panel = page.locator('.market-intel');
  const summary = panel.locator(':scope > summary');
  await summary.focus();
  await page.keyboard.press('Enter');
  await expect(panel).toContainText('Insufficient market history.');
  await expect(panel.locator('.market-chart')).toHaveCount(0);
  await expect(panel.locator('.market-picks')).toContainText('Lowest exposure');
  await expect(panel).toContainText('History off');
  await expect(panel.getByRole('button', { name: 'CSV', exact: true })).toBeEnabled();
  for (const width of [1024, 1440]) {
    await page.setViewportSize({ width, height: 800 });
    expect(await panel.evaluate((e) => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
  }
  await summary.click();
  await expect(panel.locator('.market-picks')).not.toBeVisible();
});
