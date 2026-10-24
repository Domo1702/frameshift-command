import { test, expect, type Page } from '@playwright/test';
import { installFixtureBridge, fixtureReport } from '../dashboard-fixture.mjs';
import { explorerSnapshot, installExplorerBridge } from '../explorer-fixture.mjs';
const nav = (page: Page, name: string) =>
  page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name, exact: true });
async function open(page: Page, empty = false) {
  await page.addInitScript(installFixtureBridge, {
    snapshot: explorerSnapshot(empty),
    reportFunction: fixtureReport.toString(),
  });
  await page.addInitScript(installExplorerBridge);
  await page.goto('/');
  await nav(page, 'Explorer').click();
  await expect(
    page.getByRole('heading', { name: 'Explorer & Exobiology', exact: true }),
  ).toBeVisible();
}
const tab = (page: Page, name: string) =>
  page
    .getByRole('navigation', { name: 'Explorer workspace views' })
    .getByRole('button', { name, exact: true });
test('automatic route, copying, pagination and live jump/recalculation/clearing', async ({
  page,
}) => {
  await open(page);
  await tab(page, 'Active Route').click();
  await expect(page.locator('.ex-route-grid')).toContainText('Elite Dangerous plotted route');
  await expect(page.getByRole('heading', { name: 'Route Stops (35)' })).toBeVisible();
  await page
    .locator('.ex-route-grid')
    .getByRole('button', { name: 'Copy system Synthetic Alpha' })
    .click();
  expect(await page.evaluate(() => (window as any).__dashboardFixture.copied())).toBe(
    'Synthetic Alpha',
  );
  await page.locator('.ex-pagination').getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.locator('tbody')).toContainText('Synthetic Waypoint 14');
  await page.evaluate(() => {
    const f = (window as any).__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active];
    c.system.StarSystem = 'Synthetic Waypoint 3';
    c.system.SystemAddress = 4;
    c.explorer.current_system = '4';
    c.explorer.revision++;
    c.explorer.route.current_index = 3;
    c.explorer.route.Route[0].current = false;
    c.explorer.route.Route[3].current = true;
    c.explorer.route.Route[3].visited_at = new Date().toISOString();
    f.update(s);
  });
  await expect(page.locator('.ex-route-grid')).toContainText('Synthetic Waypoint 4');
  await page.evaluate(() => {
    const f = (window as any).__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active];
    c.explorer.route = null;
    c.explorer.revision++;
    f.update(s);
  });
  await expect(page.getByRole('heading', { name: 'Route Stops (0)' })).toBeVisible();
  await expect(page.locator('.ex-route-grid')).toContainText('No active in-game route detected');
});
test('CSV import remains separate, validates errors, persists and exports', async ({ page }) => {
  await open(page);
  await tab(page, 'Active Route').click();
  await page.getByLabel('Import Spansh CSV').setInputFiles({
    name: 'synthetic.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      '\uFEFFSystem Name,X,Y,Z\r\nImported Alpha,1,2,3\r\n"Imported, Beta",-1,4,6',
    ),
  });
  await expect(page.getByLabel('Route mode')).toHaveValue('Imported CSV');
  await expect(page.locator('tbody')).toContainText('Imported, Beta');
  await page.reload();
  await nav(page, 'Explorer').click();
  await expect(page.getByLabel('Route mode')).toHaveValue('Imported CSV');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export route', exact: true }).click();
  expect((await download).suggestedFilename()).toBe('frameshift-exploration-route.csv');
  await page.getByLabel('Route mode').selectOption('In-game Route');
  await expect(page.getByRole('heading', { name: 'Route Stops (35)' })).toBeVisible();
  await page
    .getByLabel('Import Spansh CSV')
    .setInputFiles({ name: 'bad.csv', mimeType: 'text/csv', buffer: Buffer.from('X,Y\n1,2') });
  await expect(page.getByRole('alert')).toContainText('Missing System Name');
});
test('body details, evidence, history, sampling and pop-out action work', async ({ page }) => {
  await open(page);
  await tab(page, 'System & Bodies').click();
  await page.getByRole('button', { name: 'Details', exact: true }).first().click();
  const modal = page.getByRole('dialog');
  await expect(modal).toContainText('First footfall');
  await modal.getByRole('button', { name: 'Composition', exact: true }).click();
  await expect(modal).toContainText('No composition recorded');
  await modal.getByRole('button', { name: 'Open Exobiology', exact: true }).click();
  await expect(tab(page, 'Exobiology')).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Surface Tracker', exact: true }).click();
  await expect(page.getByRole('img', { name: /Surface sampling compass/ })).toBeVisible();
  await expect(page.locator('.ex-sampling')).toContainText('500 m');
  await page.getByRole('button', { name: 'Pop-out tracker' }).click();
  await page.getByRole('button', { name: 'History & Discoveries' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Checklist', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('Stratum Tectonicas');
  await page.keyboard.press('Escape');
  await nav(page, 'Materials').click();
  await expect(page.getByRole('tab', { name: 'RAW', exact: true })).toBeVisible();
  await nav(page, 'Explorer').click();
  await expect(tab(page, 'Exobiology')).toHaveAttribute('aria-pressed', 'true');
});
test('empty data stays Unknown and profile/replay sessions stay isolated', async ({ page }) => {
  await open(page, true);
  await expect(page.locator('.ex-overview-v2')).toContainText('No landable body observations');
  await tab(page, 'Active Route').click();
  await page.getByLabel('Manual destination system').fill('Local Destination');
  await page.getByRole('button', { name: 'Add destination', exact: true }).click();
  await expect(page.getByLabel('Route mode')).toHaveValue('Saved Destinations');
  await page.evaluate(() => {
    const f = (window as any).__dashboardFixture,
      s = f.snapshot();
    s.demo = true;
    f.update(s);
  });
  await expect(tab(page, 'Overview')).toHaveAttribute('aria-pressed', 'true');
  await tab(page, 'Active Route').click();
  await expect(page.getByLabel('Route mode')).toHaveValue('In-game Route');
  await expect(page.locator('tbody')).not.toContainText('Local Destination');
});
test('live Explorer notifications respect toggles and do not repeat historical evidence', async ({
  page,
}) => {
  await open(page);
  const emit = async (id: string) =>
    page.evaluate((id) => {
      const f = (window as any).__dashboardFixture,
        s = f.snapshot(),
        c = s.state.commanders[s.state.active],
        stamp = new Date().toISOString();
      c.explorer.recent = [
        {
          id,
          event: 'NavRoute',
          timestamp: stamp,
          system: 'Synthetic Alpha',
          evidence: { classification: 'LIVE_CONFIRMED' },
        },
      ];
      c.explorer.revision++;
      f.update(s);
    }, id);
  await emit('new-route-1');
  await expect(page.getByLabel('Explorer notifications')).toContainText(
    'Exploration route updated',
  );
  await page.getByRole('button', { name: 'Dismiss Explorer alert' }).click();
  await emit('new-route-1');
  await expect(page.getByLabel('Explorer notifications')).toHaveCount(0);
  await page.getByRole('button', { name: 'Explorer notification settings' }).click();
  await page.getByRole('checkbox', { name: 'Route detected or replaced' }).uncheck();
  await page.keyboard.press('Escape');
  await emit('new-route-2');
  await expect(page.getByLabel('Explorer notifications')).toHaveCount(0);
});
test('discovery alerts show base estimates without inferring values from biological counts', async ({
  page,
}) => {
  await open(page);
  const emit = async (row: Record<string, unknown>) =>
    page.evaluate((row) => {
      const f = (window as any).__dashboardFixture,
        s = f.snapshot(),
        c = s.state.commanders[s.state.active];
      c.explorer.recent = [
        {
          ...row,
          timestamp: new Date().toISOString(),
          system: 'Synthetic Alpha',
          evidence: { classification: 'LIVE_CONFIRMED' },
        },
      ];
      c.explorer.revision++;
      f.update(s);
    }, row);
  await emit({
    id: 'new-organic',
    event: 'ScanOrganic',
    scan_type: 'Log',
    species_id: '$Codex_Ent_Stratum_07_Name;',
    species: 'Stratum Tectonicas',
  });
  const popup = page.getByLabel('Explorer notifications');
  await expect(popup).toContainText('Stratum Tectonicas');
  await expect(popup).toContainText('19,010,800 Cr');
  await expect(popup).toContainText('bonuses excluded');
  await page.getByRole('button', { name: 'Dismiss Explorer alert' }).click();
  await emit({
    id: 'new-biology',
    event: 'SAASignalsFound',
    biological_confirmed: true,
    body: 'Synthetic Alpha 1',
  });
  await expect(popup).toContainText('Estimated value: Unknown');
  await expect(popup).not.toContainText('19,010,800');
});

test('native popup renderer keeps discovery values visible in every notification size', async ({
  page,
}) => {
  await page.addInitScript(() => {
    (window as any).isTauri = true;
    (window as any).__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener: () => {} };
    (window as any).__TAURI_INTERNALS__ = {
      transformCallback: () => 1,
      invoke: async (cmd: string) =>
        cmd === 'get_explorer_overlay_state'
          ? {
              durationSeconds: 3,
              settings: { size: new URLSearchParams(location.search).get('size') },
              notice: {
                id: 'native-value',
                kind: 'analysis',
                title: 'Genetic analysis complete',
                detail: 'Stratum Tectonicas · Synthetic Alpha 1',
                test: false,
                estimatedValue: { credits: 19010800, basis: 'organic' },
              },
            }
          : 1,
    };
  });
  for (const [size, width, height] of [
    ['small', 340, 150],
    ['medium', 440, 176],
    ['large', 540, 200],
  ] as const) {
    await page.setViewportSize({ width, height });
    await page.goto(`/?view=explorer-notification&size=${size}`);
    const popup = page.getByLabel('Explorer game notification');
    await expect(popup).toContainText('19,010,800 Cr');
    await expect(popup).toContainText('bonuses excluded');
    expect(
      await popup.evaluate((el) => {
        const box = el.getBoundingClientRect();
        return ['.ex-discovery-value', 'footer'].every((selector) => {
          const rect = el.querySelector(selector)!.getBoundingClientRect();
          return rect.bottom <= box.bottom && rect.right <= box.right && rect.top >= box.top;
        });
      }),
    ).toBe(true);
    await page.screenshot({ path: `.tools/explorer-overlays/discovery-value-${size}.png` });
  }
});

test('game notification settings provide top/bottom positions, size, offsets and persistent delivery mode', async ({
  page,
}) => {
  await open(page);
  await page.getByRole('button', { name: 'Explorer notification settings' }).click();
  const settings = page.getByLabel('Explorer game notification settings');
  await expect(settings).toContainText('3 seconds');
  await page.getByRole('button', { name: 'Notify bottom left', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Notify bottom left', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.getByLabel('Explorer notification size').selectOption('large');
  await page.getByLabel('Explorer notification delivery').selectOption('both');
  await page.getByLabel('Explorer notification horizontal inset').fill('70');
  await expect(
    page.getByRole('button', { name: 'Test game notification · 3 seconds' }),
  ).toBeDisabled();
  await page.keyboard.press('Escape');
  await nav(page, 'Settings').click();
  await expect(page.getByLabel('Explorer notification size')).toHaveValue('large');
  await expect(
    page.getByRole('button', { name: 'Notify bottom left', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await nav(page, 'Explorer').click();
  await page.getByRole('button', { name: 'Explorer notification settings' }).click();
  await expect(page.getByLabel('Explorer notification delivery')).toHaveValue('both');
  await expect(page.getByLabel('Explorer notification horizontal inset')).toHaveValue('70');
  await page.setViewportSize({ width: 560, height: 600 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
for (const [width, height] of [
  [1920, 1080],
  [1600, 900],
  [1366, 768],
  [1200, 960],
  [1080, 960],
  [900, 900],
  [760, 1000],
  [560, 600],
])
  test(`Explorer four views fit ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await open(page);
    for (const view of ['Overview', 'Active Route', 'System & Bodies', 'Exobiology']) {
      await tab(page, view).click();
      await expect(page.locator('.explorer-operations').first()).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
        view,
      ).toBe(true);
      await page.screenshot({
        path: `.tools/explorer/browser/${view.replaceAll(' ', '-')}-${width}x${height}.png`,
      });
    }
    expect(errors).toEqual([]);
  });
