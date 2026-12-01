import { test, expect } from '@playwright/test';
import { fixtureReport, installFixtureBridge } from '../dashboard-fixture.mjs';
import { consoleSnapshot, installConsoleOptions } from '../console-fixture.mjs';

test('reference console stays readable at all supported client sizes with accessible vertical scrolling', async ({
  page,
}) => {
  await page.addInitScript(installFixtureBridge, {
    snapshot: consoleSnapshot(),
    reportFunction: fixtureReport.toString(),
  });
  await page.addInitScript(installConsoleOptions, {});
  await page.goto('/');
  await expect(page.getByRole('list', { name: 'Station services', exact: true })).toBeVisible();
  for (const [width, height] of [
    [1904, 1041],
    [1584, 861],
    [1350, 729],
    [1184, 921],
    [1064, 921],
    [884, 861],
    [744, 961],
    [1064, 1881],
    [560, 600],
  ]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(() => window.scrollTo(0, 0));
    const geometry = await page.evaluate(() => {
      const panels = [...document.querySelectorAll('.console-grid > .widget')].map((e) =>
        e.getBoundingClientRect(),
      );
      const controls = [...document.querySelectorAll('.console-grid button,.console-grid input')]
        .filter((e) => {
          const r = e.getBoundingClientRect(),
            p = e.closest('.widget')!.getBoundingClientRect();
          return (
            r.width &&
            (r.left < p.left - 1 || r.right > p.right + 1 || e.scrollWidth > e.clientWidth + 2)
          );
        })
        .map((e) => e.getAttribute('aria-label') || e.textContent);
      const telemetry = [...document.querySelectorAll('.banner-ship-stats dd')].map((e) =>
        e.getBoundingClientRect(),
      );
      const identity = document
        .querySelector('.commander-banner-identity')!
        .getBoundingClientRect();
      const ai = document.querySelector('.widget-ai')!.getBoundingClientRect();
      return {
        overflow: document.documentElement.scrollWidth > innerWidth,
        controls,
        ordered: panels.every((r, i) => !i || r.top >= panels[i - 1].bottom),
        telemetrySeparate: telemetry.every(
          (r) => r.left >= identity.right || r.top >= identity.bottom,
        ),
        aiBottom: ai.bottom,
        font: parseFloat(getComputedStyle(document.querySelector('.system-facts dd')!).fontSize),
      };
    });
    expect(geometry.overflow, width + 'px').toBe(false);
    expect(geometry.controls, width + 'px').toEqual([]);
    expect(geometry.ordered).toBe(true);
    expect(geometry.telemetrySeparate).toBe(true);
    expect(geometry.font).toBeGreaterThanOrEqual(15);
    await page.getByRole('textbox', { name: 'AI quick search' }).scrollIntoViewIfNeeded();
    await expect(page.getByRole('textbox', { name: 'AI quick search' })).toBeInViewport();
    await page.evaluate(() => {
      let n: HTMLElement | null = document.querySelector('.widget-banner');
      while (n) {
        n.scrollTop = 0;
        n = n.parentElement;
      }
      window.scrollTo(0, 0);
    });
    await page.screenshot({
      path:
        'test-results/screenshots/panel-reference/browser-client-' + width + 'x' + height + '.png',
      fullPage: true,
    });
  }
});

test('long identities, missing data, failed artwork and optional provider errors keep the four-section console usable', async ({
  page,
}) => {
  const snapshot = consoleSnapshot(),
    c = snapshot.state.commanders[snapshot.state.active];
  c.name = 'Synthetic long Commander identity for responsive verification';
  c.system.SystemFaction = {
    Name: 'A very long controlling faction identity with spaces and descriptive information',
  };
  c.companion.StationLocation.StationName =
    'Synthetic Extremely Long Settlement Name for Responsive Verification';
  c.companion.StationLocation.StationServices = undefined;
  c.companion.StationLocation.StationType = 'OnFootSettlement';
  c.ships[20] = { Ship: 'unsupported_test_hull' };
  await page.addInitScript(installFixtureBridge, {
    snapshot,
    reportFunction: fixtureReport.toString(),
  });
  await page.addInitScript(installConsoleOptions, { external: true });
  await page.addInitScript(() => {
    (window as any).__dashboardFixture.failStationReport = true;
  });
  await page.setViewportSize({ width: 560, height: 600 });
  await page.goto('/');
  await expect(page.locator('.docked-location-panel')).toContainText('Community data unavailable');
  await expect(page.locator('.docked-location-panel')).toContainText(
    'No verified service list available',
  );
  await expect(page.locator('.widget-banner')).toContainText('Ship artwork unavailable');
  await expect(page.locator('.commander-artwork')).toHaveCount(0);
  await page.evaluate(async () => {
    const p = '/src/lib/store.ts';
    const { useApp } = await import(p);
    useApp.getState().setTextSize('extra-large');
  });
  for (const width of [560, 744, 1064]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await expect(page.getByRole('textbox', { name: 'AI quick search' })).toBeVisible();
  }
});
