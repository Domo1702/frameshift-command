import { test, expect } from '@playwright/test';
import { fixtureReport, installFixtureBridge } from '../dashboard-fixture.mjs';
import { consoleSnapshot, installConsoleOptions } from '../console-fixture.mjs';

test('console retains exactly four ordered sections, fits primary windows and keeps copy/assistant actions', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(installFixtureBridge, {
    snapshot: consoleSnapshot(),
    reportFunction: fixtureReport.toString(),
  });
  await page.addInitScript(installConsoleOptions, {});
  await page.setViewportSize({ width: 1184, height: 921 });
  await page.goto('/');
  await expect(page.locator('.docked-location-content')).toHaveAttribute(
    'data-station',
    'i Sola Ring',
  );
  await page.locator('.commander-artwork').evaluate((img: HTMLImageElement) => img.decode());
  await page.locator('.docked-location-art').evaluate((img: HTMLImageElement) => img.decode());
  expect(
    await page
      .locator('.commander-system-background')
      .evaluate((e) =>
        Math.abs(
          e.getBoundingClientRect().width - e.closest('figure')!.getBoundingClientRect().width,
        ),
      ),
  ).toBeLessThan(1);
  expect(
    await page
      .locator('.console-grid > .widget')
      .evaluateAll((els) => els.map((el) => el.className.match(/widget-(\w+)/)?.[1])),
  ).toEqual(['banner', 'system', 'station', 'ai']);
  await page.screenshot({
    path: 'test-results/screenshots/panel-reference/browser-1200x960.png',
    fullPage: true,
  });
  const geometry = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth > innerWidth,
    aiBottom: document.querySelector('.widget-ai')!.getBoundingClientRect().bottom,
    height: innerHeight,
    contentHeight: document.querySelector('.ship-console')!.getBoundingClientRect().height,
  }));
  expect(geometry.overflow).toBe(false);
  await page.getByRole('textbox', { name: 'AI quick search' }).scrollIntoViewIfNeeded();
  await expect(page.getByRole('textbox', { name: 'AI quick search' })).toBeInViewport();
  await page.getByRole('button', { name: 'Star system Karama' }).click();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Unstar system Karama' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const artwork = await page.locator('.commander-system-background').getAttribute('src');
  await page.getByRole('button', { name: 'Refresh system journal snapshot' }).click();
  await expect(page.locator('.commander-system-background')).toHaveAttribute('src', artwork!);
  await page.getByRole('button', { name: 'Star station i Sola Ring' }).click();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Unstar station i Sola Ring' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('button', { name: 'Copy system Karama' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('Karama');
  await page
    .getByRole('textbox', { name: 'AI quick search' })
    .fill('What services are available here?');
  await page.getByRole('button', { name: 'Open AI search', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'AI Search', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('station services use scoped community subtypes and clear on departure or mismatched surface records', async ({
  page,
}) => {
  await page.addInitScript(installFixtureBridge, {
    snapshot: consoleSnapshot(),
    reportFunction: fixtureReport.toString(),
  });
  await page.addInitScript(installConsoleOptions, { external: true });
  await page.goto('/');
  const panel = page.locator('.widget-station');
  await expect(panel).toContainText('Raw Material Trader');
  await expect(panel).toContainText('Guardian Technology Broker');
  await expect(panel).toContainText('Community Reported');
  await page.evaluate(() => {
    const fixture = (window as any).__dashboardFixture,
      snapshot = fixture.snapshot(),
      c = snapshot.state.commanders[snapshot.state.active];
    c.companion.StationLocation = {
      ...c.companion.StationLocation,
      StationName: 'Synthetic Surface Facility',
      StationType: 'OnFootSettlement',
      MarketID: 99,
      OnFoot: true,
      Docked: false,
      StationServices: ['refuel', 'materialtrader'],
    };
    c.companion.DashboardArtwork.stationIndex = 1;
    fixture.update(snapshot);
  });
  await expect(panel).toContainText('CURRENT LOCATION — ON FOOT');
  await expect(panel).toContainText('Material Trader — type unknown');
  await expect(panel.locator('.docked-location-art')).toHaveAttribute('src', /\/surface-/);
  await expect(panel).not.toContainText('Guardian Technology Broker');
  await page.evaluate(() => {
    const fixture = (window as any).__dashboardFixture,
      snapshot = fixture.snapshot(),
      c = snapshot.state.commanders[snapshot.state.active];
    delete c.companion.StationLocation;
    c.system.Docked = false;
    fixture.update(snapshot);
  });
  await expect(panel).toContainText('CURRENT LOCATION — NOT DOCKED');
  await expect(panel.locator('.docked-location-content')).toHaveCount(0);
});

test('alert banners overlay the dashboard without shifting it and predictions navigate to candidates', async ({
  page,
}) => {
  await page.addInitScript(installFixtureBridge, {
    snapshot: consoleSnapshot(),
    reportFunction: fixtureReport.toString(),
  });
  await page.addInitScript(installConsoleOptions, {});
  await page.clock.install();
  await page.goto('/');
  await expect(page.locator('.widget-banner')).toContainText('CMDR Preview Test Commander');
  const top = await page.locator('.console-grid').evaluate((e) => e.getBoundingClientRect().top);
  await page.evaluate(() => {
    const f = (window as any).__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active];
    c.system = {
      event: 'FSDJump',
      StarSystem: 'Synthetic HGE Destination',
      SystemAddress: 7,
      StarPos: [1, 2, 3],
      Factions: [
        { Name: 'Synthetic faction', Allegiance: 'Independent', FactionState: 'Outbreak' },
      ],
      evidence: {
        provider: 'Journal',
        classification: 'LIVE_CONFIRMED',
        source_id: 'Synthetic live jump',
        observed_at: new Date().toISOString(),
      },
    };
    delete c.companion.StationLocation;
    c.companion.DashboardArtwork.systemIndex = 1;
    f.update(s);
  });
  const notice = page.locator('.unified-notice[data-category="hge"]');
  await expect(notice).toBeVisible();
  expect(await page.locator('.console-grid').evaluate((e) => e.getBoundingClientRect().top)).toBe(
    top,
  );
  await expect(notice).toHaveClass(/severity-potential/);
  await notice.locator('.notification-open').click();
  await expect(page.getByRole('heading', { name: 'HGE Finder', exact: true })).toBeVisible();
  await expect(
    page.getByRole('region', { name: 'Find candidate systems', exact: true }),
  ).toBeFocused();
  await expect(page.getByLabel('HGE desired material')).toHaveValue('Pharmaceutical Isolators');
});
