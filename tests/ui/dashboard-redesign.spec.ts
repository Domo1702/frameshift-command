import { savedUi } from './saved-state';
import { test, expect } from '@playwright/test';
import artwork from '../../data/ship-artwork-index.json' with { type: 'json' };

test('all cinematic ship backgrounds load locally and preserve banner readings across hull changes', async ({
  page,
}) => {
  test.setTimeout(90000);
  const externalRequests: string[] = [];
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.hostname === '127.0.0.1' || url.hostname === 'localhost') return route.continue();
    externalRequests.push(url.hostname);
    return route.abort();
  });
  await page.setViewportSize({ width: 1200, height: 960 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  await expect(page.getByText('CMDR Replay Commander', { exact: true })).toBeVisible();
  const banner = page.locator('.widget-banner');
  const credits = await banner.getByLabel('Commander credits').textContent();
  for (const entry of artwork) {
    await page.evaluate(async (symbol) => {
      const { useApp } = await import('/src/lib/store.ts');
      const snapshot = structuredClone(useApp.getState().snapshot);
      const c = snapshot!.state.commanders[snapshot!.state.active!];
      c.current_ship = 'ARTWORK:TEST';
      c.ships['ARTWORK:TEST'] = { Ship: symbol, ShipName: 'Simulated artwork check' };
      useApp.setState({ snapshot });
    }, entry.symbols[0]);
    const image = banner.locator('img.cinematic');
    await expect(image).toHaveAttribute('src', entry.local);
    await image.evaluate((img: HTMLImageElement) => img.decode());
    await expect(image).toHaveJSProperty('naturalWidth', entry.width);
    await expect(banner.getByLabel('Commander credits')).toHaveText(credits!);
    await expect(banner.getByText('AI artwork · Frontier ship design')).toBeVisible();
    expect(await image.evaluate((img) => getComputedStyle(img).objectFit)).toBe('contain');
    if (['Federal Corvette', 'Anaconda', 'Mandalay'].includes(entry.name)) {
      await banner.screenshot({
        path: `test-results/screenshots/panel-reference/cinematic-${entry.local.split('/').pop()!.replace('.webp', '')}-banner.png`,
      });
    }
  }
  for (const width of [1440, 1080, 760, 560]) {
    await page.setViewportSize({ width, height: width > 1100 ? 1000 : 1920 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await expect(banner.locator('.banner-ship-stats')).toBeVisible();
    await banner.screenshot({
      path: `test-results/screenshots/panel-reference/cinematic-banner-${width}.png`,
    });
  }
  expect(externalRequests).toEqual([]);
});

test('commander and system cards follow profile snapshots, ship identity and recorded services', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    let copied = '';
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: (value: string) => {
          copied = value;
          return Promise.resolve();
        },
        readText: () => Promise.resolve(copied),
      },
    });
  });
  await page.setViewportSize({ width: 1200, height: 1920 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  await expect(page.getByText('CMDR Replay Commander', { exact: true })).toBeVisible();
  const banner = page.locator('.widget-banner');
  await expect(banner.getByAltText('Python cinematic artwork')).toBeVisible();
  await page.evaluate(async () => {
    const { useApp } = await import('/src/lib/store.ts');
    const snapshot = structuredClone(useApp.getState().snapshot);
    const current = snapshot!.state.commanders[snapshot!.state.active!];
    const second = structuredClone(current);
    second.id = 'SECOND:Live';
    second.name = 'Second Test Commander';
    second.credits = 0;
    second.current_ship = '99';
    second.ships = { '99': { Ship: 'anaconda', ShipName: 'Recorded Explorer' } };
    second.system = {
      StarSystem: 'Sirius',
      StarPos: [8, -2, 3],
      SystemFaction: { Name: 'Recorded faction' },
      SystemGovernment: '$government_Democracy;',
      SystemEconomy_Localised: 'Industrial',
      Population: 1234,
      StationName: 'Recorded Station',
      StationType: 'Coriolis',
      StationServices: ['Refuel', 'Repair'],
      station_services_name: 'Recorded Station',
      station_evidence: {
        provider: 'Simulated',
        source_id: 'Synthetic dock',
        retrieved_at: new Date().toISOString(),
        observed_at: new Date().toISOString(),
        classification: 'LIVE_CONFIRMED',
      },
    };
    second.companion.StationLocation = {
      ...second.system,
      Docked: true,
      evidence: second.system.station_evidence,
    };
    second.hotspots = {};
    second.signals = {};
    snapshot!.state.commanders[second.id] = second;
    useApp.setState({ snapshot });
    useApp.getState().setNavigation('expanded');
  });
  await page.getByLabel('Commander profile').selectOption('SECOND:Live');
  await expect(banner).toContainText('CMDR Second Test Commander');
  await expect(banner.getByLabel('Commander credits')).toContainText('0 Cr');
  const photo = banner.getByAltText('Anaconda cinematic artwork');
  await expect(photo).toHaveAttribute('src', '/ships/artwork/anaconda.webp');
  await photo.evaluate((img: HTMLImageElement) => img.decode());
  await expect(banner).toContainText('Anaconda · Recorded Explorer');
  await expect(banner.getByText('Unavailable', { exact: true })).toHaveCount(6);
  const system = page.locator('.widget-system');
  await expect(system).toContainText('Recorded faction');
  await expect(system).toContainText('Democracy');
  const station = page.locator('.widget-station');
  await expect(station).toContainText('Recorded Station');
  await expect(station).toContainText('Refuel');
  await system.getByRole('button', { name: 'Copy system Sirius' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('Sirius');
  await page.screenshot({
    path: 'test-results/screenshots/panel-reference/dashboard-expanded-1200.png',
    fullPage: true,
  });
  await page.evaluate(async () => {
    const { useApp } = await import('/src/lib/store.ts');
    const snapshot = structuredClone(useApp.getState().snapshot);
    snapshot!.state.commanders['SECOND:Live'].credits = 500;
    snapshot!.state.commanders['SECOND:Live'].system!.StationName = 'Another Station';
    snapshot!.state.commanders['SECOND:Live'].companion.StationLocation!.StationName =
      'Another Station';
    delete snapshot!.state.commanders['SECOND:Live'].companion.StationLocation!.StationServices;
    useApp.setState({ snapshot });
  });
  await expect(banner.getByLabel('Commander credits')).toContainText('500 Cr');
  await expect(station).toContainText('No verified service list available');
  await expect(station.getByText('Refuel', { exact: true })).toHaveCount(0);
  await page.getByLabel('Commander profile').selectOption('DEMO:Live');
  await expect(banner.getByAltText('Python cinematic artwork')).toBeVisible();
  await expect(banner).toContainText('CMDR Replay Commander');
  expect(errors).toEqual([]);
});

test('artwork failure falls back to the matching hull and unsupported ships stay explicit', async ({
  page,
}) => {
  await page.route('**/ships/artwork/python.webp', (route) => route.abort());
  await page.route('**/ships/photos/python.webp', (route) => route.abort());
  await page.goto('/');
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  await expect(page.getByText('CMDR Replay Commander', { exact: true })).toBeVisible();
  const banner = page.locator('.widget-banner');
  const hull = banner.getByAltText('Python hull illustration');
  await expect(hull).toBeVisible();
  await hull.evaluate((img: HTMLImageElement) => img.decode());
  await page.evaluate(async () => {
    const { useApp } = await import('/src/lib/store.ts');
    const snapshot = structuredClone(useApp.getState().snapshot);
    const c = snapshot!.state.commanders[snapshot!.state.active!];
    c.current_ship = '987';
    c.ships['987'] = { Ship: 'unknown_hull', ShipName: 'Recorded new hull' };
    useApp.setState({ snapshot });
  });
  await expect(banner.getByText('Ship artwork unavailable')).toBeVisible();
  await expect(banner.getByRole('img')).toHaveCount(0);
  await page.setViewportSize({ width: 560, height: 1000 });
  await expect(banner.getByText('Ship artwork unavailable')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('version 3 layouts retain their archived preferences while the console remains complete', async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('frameshift-ui-v1'))
      localStorage.setItem(
        'frameshift-ui-v1',
        JSON.stringify({
          version: 3,
          state: {
            layout: {
              order: ['materials', 'system', 'ai'],
              hidden: ['system', 'ai'],
              sizes: { materials: 'wide' },
            },
            savedLayout: { order: ['system', 'materials'], hidden: [], sizes: {} },
            searchRadii: { hge: 250, mining: 500 },
            arrivalAlerts: false,
          },
        }),
      );
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  const saved = await savedUi(page);
  expect(saved.version).toBe(5);
  expect(saved.state.layout.order).toEqual(['banner', 'system', 'station', 'ai']);
  expect(saved.state.previousDashboardLayout.hidden).toEqual(['system', 'ai']);
  expect(saved.state.previousSavedDashboardLayout?.order).toEqual(['system', 'materials']);
  expect(saved.state.searchRadii).toEqual({ hge: 250, mining: 500 });
  expect(saved.state.arrivalAlerts).toBe(false);
  await expect(page.locator('.widget-banner')).toBeVisible();
  await expect(page.locator('.widget-system')).toBeVisible();
  await page.getByRole('button', { name: 'Customize' }).click();
  await expect(page.getByRole('button', { name: 'Export previous layout' })).toBeVisible();
});
