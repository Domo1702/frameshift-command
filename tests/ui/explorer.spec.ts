import { openSettingsGroup } from './settings-fixture';
import type { Observation } from '../../src/lib/types';
import { installBridge } from '../fixture-bridge';
import { test, expect, type Page } from '@playwright/test';
import { explorerSnapshot, installExplorerBridge } from '../explorer-fixture.mjs';
const nav = (page: Page, name: string) =>
  page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name, exact: true });
async function open(page: Page, empty = false) {
  await installBridge(page, explorerSnapshot(empty));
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
  expect(await page.evaluate(() => window.__dashboardFixture.copied())).toBe('Synthetic Alpha');
  await page.locator('.ex-pagination').getByRole('button', { name: 'Next', exact: true }).click();
  await expect(page.locator('tbody')).toContainText('Synthetic Waypoint 14');
  await page.evaluate(() => {
    const f = window.__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active!];
    c.system!.StarSystem = 'Synthetic Waypoint 3';
    c.system!.SystemAddress = 4;
    c.explorer!.current_system = '4';
    c.explorer!.revision++;
    c.explorer!.route!.current_index = 3;
    c.explorer!.route!.Route[0].current = false;
    c.explorer!.route!.Route[3].current = true;
    c.explorer!.route!.Route[3].visited_at = new Date().toISOString();
    f.update(s);
  });
  await expect(page.locator('.ex-route-grid')).toContainText('Synthetic Waypoint 4');
  await page.evaluate(() => {
    const f = window.__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active!];
    c.explorer!.route = null;
    c.explorer!.revision++;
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
  await expect(page.getByRole('region', { name: 'Current system body list' })).toContainText(
    'No body observations',
  );
  await tab(page, 'Active Route').click();
  await page.getByLabel('Manual destination system').fill('Local Destination');
  await page.getByRole('button', { name: 'Add destination', exact: true }).click();
  await expect(page.getByLabel('Route mode')).toHaveValue('Saved Destinations');
  await page.evaluate(() => {
    const f = window.__dashboardFixture,
      s = f.snapshot();
    s.demo = true;
    f.update(s);
  });
  await expect(tab(page, 'Overview')).toHaveAttribute('aria-pressed', 'true');
  await tab(page, 'Active Route').click();
  await expect(page.getByLabel('Route mode')).toHaveValue('In-game Route');
  await expect(page.locator('tbody')).not.toContainText('Local Destination');
});
test('route updates stay silent while findings and potential-world alerts remain enabled', async ({
  page,
}) => {
  await open(page);
  const emit = async (event: string, id: string, extra: Partial<Observation> = {}) =>
    page.evaluate(
      async ({ event, id, extra }) => {
        // The typed record builders, served to the page by the dev server.
        const { observation } = await import('/src/test/arrival-fixtures.ts');
        const f = window.__dashboardFixture,
          s = f.snapshot(),
          c = s.state.commanders[s.state.active!];
        c.explorer!.recent = [
          observation({
            event,
            id,
            timestamp: new Date().toISOString(),
            system: 'Synthetic Alpha',
            system_key: '1',
            evidence: {
              provider: 'Journal',
              source_id: 'Synthetic observation',
              retrieved_at: new Date().toISOString(),
              observed_at: new Date().toISOString(),
              classification: 'LIVE_CONFIRMED',
            },
            ...extra,
          }),
        ];
        c.explorer!.revision++;
        f.update(s);
      },
      { event, id, extra },
    );
  await emit('NavRoute', 'quiet-route-1');
  await page.waitForTimeout(350);
  await expect(page.locator('.unified-notice-layer')).toHaveCount(0);
  await emit('Route', 'quiet-route-2');
  await page.waitForTimeout(350);
  await expect(page.locator('.unified-notice-layer')).toHaveCount(0);
  await page.getByRole('button', { name: 'Explorer notification settings' }).click();
  await expect(page.getByRole('checkbox', { name: 'Route detected or replaced' })).toHaveCount(0);
  await expect(page.getByRole('checkbox', { name: 'Route destination reached' })).toHaveCount(0);
  await expect(page.getByRole('checkbox', { name: 'Confirmed biological signals' })).toBeChecked();
  await page.keyboard.press('Escape');
  await emit('Scan', 'world-finding', {
    body: 'Synthetic Alpha 1',
    exobiology: {
      species_id: '$Codex_Ent_Stratum_07_Name;',
      signature: 'quiet-route-world',
      body: 'Synthetic Alpha 1',
      species: 'Stratum Tectonicas',
      confirmed: false,
      value: 19010800,
    },
  });
  await expect(page.locator('.unified-notice-layer')).toContainText('Valuable candidate');
  await expect(page.locator('.unified-notice-layer')).toContainText('Synthetic Alpha 1');
  await expect(page.locator('.unified-notice-layer')).toContainText('Predicted');
});
test('discovery alerts show base estimates without inferring values from biological counts', async ({
  page,
}) => {
  await open(page);
  const emit = async (row: Partial<Observation>) =>
    page.evaluate(async (row) => {
      // The typed record builders, served to the page by the dev server.
      const { observation } = await import('/src/test/arrival-fixtures.ts');
      const f = window.__dashboardFixture,
        s = f.snapshot(),
        c = s.state.commanders[s.state.active!];
      c.explorer!.recent = [
        observation({
          ...row,
          timestamp: new Date().toISOString(),
          system: 'Synthetic Alpha',
          evidence: {
            provider: 'Journal',
            source_id: 'Synthetic observation',
            retrieved_at: new Date().toISOString(),
            observed_at: new Date().toISOString(),
            classification: 'LIVE_CONFIRMED',
          },
        }),
      ];
      c.explorer!.revision++;
      f.update(s);
    }, row);
  await emit({
    id: 'new-organic',
    event: 'ScanOrganic',
    scan_type: 'Log',
    species_id: '$Codex_Ent_Stratum_07_Name;',
    species: 'Stratum Tectonicas',
  });
  const popup = page.locator('.unified-notice-layer');
  await expect(popup).toContainText('Stratum Tectonicas');
  await expect(popup).toContainText('19,010,800 Cr');
  await expect(popup).toContainText('With first-logged bonus');
  await expect(popup).toContainText('eligibility unverified');
  await page.getByRole('button', { name: 'Dismiss popup' }).click();
  await emit({
    id: 'new-biology',
    event: 'SAASignalsFound',
    biological_confirmed: true,
    body: 'Synthetic Alpha 1',
  });
  await expect(popup).not.toContainText('Estimated base value');
  await expect(popup).not.toContainText('19,010,800');
});

test('unified notification delivery settings persist across Explorer and Settings', async ({
  page,
}) => {
  await open(page);
  await page.getByRole('button', { name: 'Explorer notification settings' }).click();
  await expect(page.getByLabel('Notification destination')).toHaveValue('app');
  await page.getByLabel('Notification destination').selectOption('both');
  await page.getByLabel('Overlay position', { exact: true }).selectOption('bottom-left');
  await page.getByLabel('Overlay size', { exact: true }).selectOption('large');
  await page.getByLabel('Popup duration', { exact: true }).selectOption('5');
  await expect(page.getByRole('button', { name: 'Test overlay', exact: true })).toBeDisabled();
  await page.keyboard.press('Escape');
  await nav(page, 'Settings').click();
  await openSettingsGroup(page, 'Notifications & Overlay', 'Popup Delivery');
  await expect(page.getByLabel('Notification destination')).toHaveValue('both');
  await openSettingsGroup(page, 'Notifications & Overlay', 'Game Overlay');
  await expect(page.getByLabel('Overlay position', { exact: true })).toHaveValue('bottom-left');
  await page.reload();
  await nav(page, 'Settings').click();
  await openSettingsGroup(page, 'Notifications & Overlay', 'Popup Delivery');
  await expect(page.getByLabel('Popup duration', { exact: true })).toHaveValue('5');
  await openSettingsGroup(page, 'Notifications & Overlay', 'Game Overlay');
  await expect(page.getByLabel('Overlay size', { exact: true })).toHaveValue('large');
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
