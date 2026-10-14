import { test, expect } from '@playwright/test';
import { fixtureSnapshot, fixtureReport, installFixtureBridge } from '../dashboard-fixture.mjs';

test('responsive populated dashboard preserves readable cards and actions at all target client sizes', async ({
  page,
}) => {
  test.setTimeout(120000);
  await page.addInitScript(installFixtureBridge, {
    snapshot: fixtureSnapshot(),
    reportFunction: fixtureReport.toString(),
  });
  await page.clock.install();
  await page.goto('/');
  await expect(page.locator('.widget-banner')).toContainText('CMDR Preview Test Commander');
  await page.clock.runFor(65000);
  await expect(page.locator('.hge-candidate-location')).toHaveCount(8);
  await expect(page.locator('.mining-candidate-location')).toHaveCount(30);
  for (const [width, height] of [
    [1920, 1080],
    [1600, 900],
    [1366, 768],
    [1080, 1920],
    [1080, 960],
    [900, 900],
    [760, 1000],
    [560, 600],
  ]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => window.scrollTo(0, 0));
    const geometry = await page.evaluate(() => {
      const widgets = [...document.querySelectorAll('.command-grid > .widget')].map((el) =>
        el.getBoundingClientRect(),
      );
      const clipped = [...document.querySelectorAll('.command-grid button,.command-grid select')]
        .filter((el) => {
          const r = el.getBoundingClientRect(),
            panel = el.closest('.widget')!.getBoundingClientRect();
          return (
            r.width &&
            (r.left < panel.left - 1 ||
              r.right > panel.right + 1 ||
              el.scrollWidth > el.clientWidth + 2)
          );
        })
        .map((el) => el.getAttribute('aria-label') || el.textContent);
      const overlaps = widgets.some((a, i) =>
        widgets
          .slice(i + 1)
          .some(
            (b) =>
              Math.min(a.right, b.right) > Math.max(a.left, b.left) + 1 &&
              Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top) + 1,
          ),
      );
      const rowOverflow = [...document.querySelectorAll('.opportunity-row')].some(
        (el) => el.scrollWidth > el.clientWidth + 2,
      );
      const identity = document
        .querySelector('.commander-banner-information')!
        .getBoundingClientRect();
      const telemetry = document.querySelector('.banner-ship-stats')!.getBoundingClientRect();
      return {
        overflow: document.documentElement.scrollWidth > innerWidth,
        overlaps,
        clipped,
        rowOverflow,
        hgeFont: parseFloat(
          getComputedStyle(document.querySelector('.hge-candidate-location')!).fontSize,
        ),
        miningFont: parseFloat(
          getComputedStyle(document.querySelector('.mining-candidate-location')!).fontSize,
        ),
        intelligence: widgets[2].y === widgets[3].y,
        bannerHeight: widgets[0].height,
        identityCovered: identity.bottom > telemetry.top,
      };
    });
    expect(geometry, `${width}×${height}`).toMatchObject({
      overflow: false,
      overlaps: false,
      clipped: [],
      rowOverflow: false,
      identityCovered: false,
    });
    expect(geometry.hgeFont).toBeGreaterThanOrEqual(14);
    expect(geometry.miningFont).toBeGreaterThanOrEqual(14);
    if (width === 1080 && height === 960) {
      expect(geometry.intelligence).toBe(true);
      expect(geometry.bannerHeight).toBeLessThan(220);
    }
    await page.screenshot({ path: `docs/screenshots/phase2-browser-${width}x${height}.png` });
  }
  await page.setViewportSize({ width: 1080, height: 960 });
  const hge = page.locator('.widget-candidates'),
    mining = page.locator('.widget-opportunities');
  await hge.getByRole('button', { name: 'Copy system Shui Wei Sector UJ-Q b5-5' }).first().click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    'Shui Wei Sector UJ-Q b5-5',
  );
  await mining.getByLabel('Dashboard mining commodity').selectOption('Platinum');
  await expect(mining.locator('.mining-candidate-row')).toHaveCount(1);
  await mining.getByRole('button', { name: 'Copy system Col 285 Sector CC-K a38-2' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    'Col 285 Sector CC-K a38-2',
  );
  await hge.getByLabel('Dashboard HGE search radius').selectOption('250');
  await mining.getByLabel('Dashboard mining search radius').selectOption('500');
  await page.clock.runFor(65000);
  await expect(hge.getByRole('button', { name: 'Refresh HGE candidates' })).toBeEnabled();
  await hge.getByRole('button', { name: 'Refresh HGE candidates' }).click();
  await page.clock.runFor(65000);
  await mining.getByRole('button', { name: 'Refresh mining hotspots' }).click();
  await page.clock.runFor(65000);
  await page.getByRole('button', { name: 'Customize', exact: true }).click();
  await page.getByRole('button', { name: 'Hide Engineers', exact: true }).click();
  await page.getByRole('button', { name: 'Resize Predicted HGE Candidates', exact: true }).click();
  await expect(hge).toHaveClass(/size-wide/);
  const widths = await page.evaluate(() =>
    [document.querySelector('.widget-banner')!, document.querySelector('.widget-candidates')!].map(
      (el) => el.getBoundingClientRect().width,
    ),
  );
  expect(widths[0]).toBeCloseTo(widths[1], 0);
  await page.getByRole('button', { name: 'Save layout', exact: true }).click();
  await page.reload();
  await expect(page.locator('.widget-engineers')).toHaveCount(0);
  await expect(hge).toHaveClass(/size-wide/);
  await expect(page.getByLabel('Dashboard HGE search radius')).toHaveValue('250');
  await expect(page.getByLabel('Dashboard mining search radius')).toHaveValue('500');
  await page.getByRole('button', { name: 'View All HGE Systems' }).click();
  await expect(page.getByRole('heading', { name: 'HGE Finder', exact: true })).toBeVisible();
});

test('long identities, large text, unknown data and provider failure keep controls inside cards', async ({
  page,
}) => {
  test.setTimeout(120000);
  const snapshot = fixtureSnapshot();
  const c = snapshot.state.commanders[snapshot.state.active];
  c.name = 'Commander With A Long Recorded Name';
  c.system.StarSystem = 'Blu Thua AI-A c14-10';
  c.system.SystemFaction.Name = 'The Long Named Independent Expeditionary Coalition';
  delete c.system.StationServices;
  delete c.system.Population;
  c.ships['20'].ShipName = 'A ship with a particularly long custom name';
  await page.addInitScript(installFixtureBridge, {
    snapshot,
    reportFunction: fixtureReport.toString(),
  });
  await page.setViewportSize({ width: 560, height: 600 });
  await page.goto('/');
  await page.evaluate(async () => {
    const path = '/src/lib/store.ts';
    const { useApp } = await import(path);
    useApp.getState().setTextSize('extra-large');
  });
  await expect(page.locator('.widget-system')).toContainText('Services not recorded');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const overlap = await page.locator('.commander-banner').evaluate((el) => {
    const identity = el.querySelector('.commander-banner-information')!.getBoundingClientRect();
    const stats = el.querySelector('.banner-ship-stats')!.getBoundingClientRect();
    return identity.bottom > stats.top;
  });
  expect(overlap).toBe(false);
  await expect(page.locator('.hge-candidates-list')).toContainText('Searching…');
  await page.evaluate(() => {
    (window as any).__dashboardFixture.failSearch = true;
  });
  await expect(page.locator('.hge-candidates-list')).toContainText('Search unavailable', {
    timeout: 20000,
  });
});
