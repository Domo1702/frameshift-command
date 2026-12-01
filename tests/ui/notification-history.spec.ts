import { test, expect } from '@playwright/test';
import { fixtureReport, installFixtureBridge } from '../dashboard-fixture.mjs';
import { consoleSnapshot, installConsoleOptions } from '../console-fixture.mjs';

test('discoveries appear in the centre, move below AI after three seconds, survive same-system navigation and clear on the next jump', async ({
  page,
}) => {
  await page.addInitScript(installFixtureBridge, {
    snapshot: consoleSnapshot(),
    reportFunction: fixtureReport.toString(),
  });
  await page.addInitScript(installConsoleOptions, {});
  await page.clock.install();
  await page.setViewportSize({ width: 1184, height: 921 });
  await page.goto('/');
  await expect(page.locator('.widget-banner')).toContainText('CMDR Preview Test Commander');
  await page.clock.pauseAt(new Date(Date.now() + 60000));
  await page.evaluate(() => {
    const f = (window as any).__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active];
    c.system = {
      event: 'FSDJump',
      StarSystem: 'Notification Test System',
      SystemAddress: 7,
      StarPos: [1, 2, 3],
      Factions: [{ Name: 'Test Faction', Allegiance: 'Independent', FactionState: 'Outbreak' }],
      evidence: {
        provider: 'Journal',
        classification: 'LIVE_CONFIRMED',
        source_id: 'Synthetic jump',
        observed_at: new Date().toISOString(),
      },
    };
    delete c.companion.StationLocation;
    f.update(s);
  });
  const popup = page.locator('.unified-notice-layer');
  const history = page.getByRole('region', { name: 'Current system discoveries' });
  await expect(popup).toBeVisible();
  expect(
    await popup.evaluate((e) => {
      const r = e.getBoundingClientRect();
      return (
        Math.abs(r.x + r.width / 2 - innerWidth / 2) < 2 &&
        Math.abs(r.y + r.height / 2 - innerHeight / 2) < 2
      );
    }),
  ).toBe(true);
  await page.clock.runFor(1000);
  await page.screenshot({ path: 'test-results/screenshots/notification-history/centre-popup.png' });
  await page.clock.runFor(1999);
  await expect(popup).toBeVisible();
  await expect(history.getByRole('article')).toHaveCount(0);
  await page.clock.runFor(251);
  await expect(popup).toHaveCount(0);
  await expect(history.getByRole('article')).toHaveCount(1);
  await page.clock.runFor(250);
  expect(
    await history.evaluate(
      (e) =>
        e.getBoundingClientRect().top >=
        document.querySelector('.widget-ai')!.getBoundingClientRect().bottom,
    ),
  ).toBe(true);
  await history.scrollIntoViewIfNeeded();
  await expect(history).toBeInViewport();
  await page.screenshot({
    path: 'test-results/screenshots/notification-history/below-ai.png',
    fullPage: true,
  });
  await history.locator('.notification-history-open').first().click();
  await expect(page.getByRole('heading', { name: 'HGE Finder', exact: true })).toBeVisible();
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Dashboard', exact: true })
    .click();
  await expect(history.getByRole('article')).toHaveCount(1);
  await page.evaluate(() => {
    const f = (window as any).__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active];
    c.system = {
      ...c.system,
      event: 'Location',
      evidence: { ...c.system.evidence, observed_at: new Date(Date.now() + 1).toISOString() },
    };
    f.update(s);
  });
  await page.clock.runFor(60000);
  await expect(history.getByRole('article')).toHaveCount(1);
  await expect(popup).toHaveCount(0);
  for (const width of [1064, 744, 560]) {
    await page.setViewportSize({ width, height: 921 });
    await history.scrollIntoViewIfNeeded();
    await expect(history).toBeInViewport();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
  await page.evaluate(() => {
    const f = (window as any).__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active];
    c.system = {
      ...c.system,
      event: 'FSDJump',
      StarSystem: 'Next Test System',
      SystemAddress: 8,
      Factions: [],
      evidence: { ...c.system.evidence, observed_at: new Date().toISOString() },
    };
    f.update(s);
  });
  await expect(history.getByRole('article')).toHaveCount(0);
  await expect(popup).toHaveCount(0);
});
