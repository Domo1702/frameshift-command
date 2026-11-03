import { test, expect, type Page } from '@playwright/test';
import { fixtureReport, installFixtureBridge } from '../dashboard-fixture.mjs';
import { operationsSnapshot, installOperationsBridge } from '../operations-fixture.mjs';
async function setup(page: Page, combat = false) {
  await page.addInitScript(installFixtureBridge, {
    snapshot: operationsSnapshot(),
    reportFunction: fixtureReport.toString(),
  });
  await page.addInitScript(installOperationsBridge);
  await page.goto('/');
  await page
    .locator('.sidebar')
    .getByRole('button', { name: combat ? 'Combat Operations' : 'Mining', exact: true })
    .click();
  await expect(page.locator('.operations-cockpit')).toBeVisible();
}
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
  test(`operations layout ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await setup(page);
    for (const kind of ['mining', 'combat']) {
      if (kind === 'combat')
        await page
          .locator('.sidebar')
          .getByRole('button', { name: 'Combat Operations', exact: true })
          .click();
      await expect(
        page.getByRole('region', {
          name: kind === 'mining' ? 'Prospector Readout' : 'Current Scanned Target',
        }),
      ).toBeVisible();
      await expect(page.locator('.operations-cockpit')).toContainText(
        kind === 'mining' ? '28%' : 'SYNTHETIC Rogue Seven',
      );
      const issues = await page.locator('.operations-cockpit').evaluate((el) => ({
        overflow: document.documentElement.scrollWidth > innerWidth,
        clipped: [...el.querySelectorAll('button,select')]
          .filter((n) => {
            const r = n.getBoundingClientRect();
            return r.width > 0 && (r.left < 0 || r.right > innerWidth + 1);
          })
          .map((n) => n.textContent),
      }));
      expect(issues).toEqual({ overflow: false, clipped: [] });
      await page.screenshot({
        path: `${process.env.OPERATIONS_BROWSER_SCREENSHOTS || 'docs/screenshots/operations'}/${kind}-${width}x${height}.png`,
      });
    }
  });
}
test('prospector replaces whole snapshot, reset, unknown prices and existing searches', async ({
  page,
}) => {
  await setup(page);
  await expect(page.locator('.operations-cockpit')).toContainText('Core not reported');
  await page.evaluate(() => {
    const s = window.__dashboardFixture.snapshot(),
      c = s.state.commanders[s.state.active];
    c.operations.prospector = {
      timestamp: new Date().toISOString(),
      Materials: [{ Name: 'gold', Proportion: 9 }],
      MotherlodeMaterial: 'voidopals',
    };
    window.__dashboardFixture.update(s);
  });
  await expect(page.getByRole('region', { name: 'Prospector Readout' })).toContainText('9%');
  await expect(page.getByRole('region', { name: 'Prospector Readout' })).not.toContainText(
    'Platinum',
  );
  await expect(page.getByRole('region', { name: 'Current Prospected Asteroid' })).toContainText(
    'Void Opal',
  );
  await page.getByRole('button', { name: 'Cockpit settings' }).click();
  await page.getByLabel('Show value estimates', { exact: true }).check();
  await expect(page.getByRole('region', { name: 'Mining Session' })).toContainText(
    'Value unavailable',
  );
  await page.getByRole('button', { name: 'Reset session', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Current Prospected Asteroid' })).toContainText(
    'Awaiting a prospector',
  );
  await page.getByRole('button', { name: 'Locations & Searches', exact: true }).click();
  await expect(page.locator('.mining-operations')).toBeVisible();
  await page.getByRole('button', { name: 'Live Mining', exact: true }).click();
  await expect(page.locator('.operations-cockpit')).toBeVisible();
});
test('scan stages, target loss, warning expiry and replay isolation', async ({ page }) => {
  await setup(page, true);
  await page.evaluate(() => {
    const s = window.__dashboardFixture.snapshot(),
      c = s.state.commanders[s.state.active];
    c.operations.target = {
      TargetLocked: true,
      Ship: 'anaconda',
      ScanStage: 0,
      timestamp: new Date().toISOString(),
    };
    window.__dashboardFixture.update(s);
  });
  await expect(page.getByRole('region', { name: 'Current Scanned Target' })).not.toContainText(
    'SYNTHETIC Rogue Seven',
  );
  await expect(page.getByRole('region', { name: 'Current Scanned Target' })).toContainText(
    'Unscanned',
  );
  await page.evaluate(() => {
    const s = window.__dashboardFixture.snapshot(),
      c = s.state.commanders[s.state.active];
    c.operations.target = null;
    c.operations.warning = {
      event: 'UnderAttack',
      timestamp: new Date().toISOString(),
      expires: Date.now() + 1500,
    };
    window.__dashboardFixture.update(s);
  });
  await expect(page.getByRole('region', { name: 'Current Scanned Target' })).toContainText(
    'No current target lock',
  );
  await expect(page.locator('.ops-warning')).toContainText('UNDER ATTACK');
  await expect(page.locator('.ops-warning')).toHaveCount(0, { timeout: 5000 });
  await page.getByLabel('Commander profile').selectOption('OTHER:Live');
  await expect(page.locator('.ops-connection')).toContainText('Disconnected');
  await expect(page.getByRole('region', { name: 'Current Scanned Target' })).toContainText(
    'No current target lock',
  );
  await page.getByLabel('Commander profile').selectOption('QA:Live');
  await page.evaluate(() => {
    const s = window.__dashboardFixture.snapshot();
    s.demo = true;
    window.__dashboardFixture.update(s);
  });
  await expect(page.locator('.ops-connection')).toContainText('Simulated replay');
  await expect(page.locator('.operations-cockpit')).toContainText('Unavailable');
});
test('optional alerts ignore baseline and imports and do not create another dashboard panel', async ({
  page,
}) => {
  await setup(page, true);
  await page.getByRole('button', { name: 'Cockpit settings' }).click();
  await page.getByLabel('Live notifications', { exact: true }).check();
  await page.evaluate(() => {
    const s = window.__dashboardFixture.snapshot(),
      c = s.state.commanders[s.state.active];
    c.operations.recent.unshift({
      id: 'new-live-attack',
      event: 'UnderAttack',
      kind: 'combat',
      timestamp: new Date().toISOString(),
      system: c.system.StarSystem,
      ship: c.current_ship,
      historical: false,
      data: {},
    });
    window.__dashboardFixture.update(s);
  });
  await expect(page.locator('.unified-notice')).toContainText('Under attack');
  await page.locator('.sidebar').getByRole('button', { name: 'Dashboard', exact: true }).click();
  await expect(page.locator('.discovery-panel')).toHaveCount(3);
});
