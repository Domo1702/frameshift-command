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
        path: `${process.env.OPERATIONS_BROWSER_SCREENSHOTS || 'test-results/screenshots/operations'}/${kind}-${width}x${height}.png`,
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

test('combat session shows a running timer, keeps totals on navigation and exposes completed sessions', async ({
  page,
}) => {
  await setup(page, true);
  const summary = page.getByRole('region', { name: 'Combat Session', exact: true });
  await expect(summary).toContainText('230,000 Cr');
  await expect(page.getByRole('button', { name: 'Session running', exact: true })).toBeDisabled();
  const time = summary.locator('header time'),
    before = await time.innerText();
  expect(before).not.toBe('00:00:00');
  await expect.poll(() => time.innerText()).not.toBe(before);
  await page.getByRole('button', { name: 'Bounties', exact: true }).click();
  await expect(summary).toContainText('230,000 Cr');
  await page.evaluate(() => {
    const f = window.__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active];
    c.operations.sessions = [
      {
        kind: 'combat',
        system: 'Synthetic:20',
        session: {
          ...c.operations.combat,
          started: '2026-11-01T12:00:00Z',
          ended: '2026-11-01T12:05:00Z',
          counts: { bounty_credits: 120000, bounty_redeemed: 100000 },
        },
      },
    ];
    f.update(s);
  });
  await page.getByRole('button', { name: 'History', exact: true }).click();
  const history = page.getByRole('region', { name: 'Completed Combat Sessions', exact: true });
  await expect(history).toContainText('Bounties awarded 120,000 Cr');
  await expect(history).toContainText('Bounties redeemed 100,000 Cr');
  for (const width of [1064, 544]) {
    await page.setViewportSize({ width, height: 921 });
    expect(
      await history.evaluate((el) => ({
        pageOverflow: document.documentElement.scrollWidth > innerWidth,
        cardOverflow: el.scrollWidth > el.clientWidth,
      })),
    ).toEqual({ pageOverflow: false, cardOverflow: false });
    if (width === 1064)
      await page.screenshot({
        path: 'test-results/screenshots/combat-session/completed-history.png',
      });
  }
  await page.getByRole('button', { name: 'Live Combat', exact: true }).click();
  await page.getByRole('button', { name: 'Reset session', exact: true }).click();
  await expect(summary).toContainText('Bounties awarded0 Cr');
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
    // The backend decides alerts (alert_rules.rs); the fixture plays the backend's decision.
    c.operations.alerts = [
      {
        id: 'new-live-attack:attack',
        timestamp: new Date().toISOString(),
        system: c.system.StarSystem,
        kind: 'attack',
        category: 'combat',
        severity: 'critical',
        title: 'Under attack',
        detail: 'Incoming attack reported',
        popup: true,
        speech: false,
      },
      ...(c.operations.alerts ?? []),
    ];
    window.__dashboardFixture.update(s);
  });
  await expect(page.locator('.unified-notice')).toContainText('Under attack');
  await page.locator('.sidebar').getByRole('button', { name: 'Dashboard', exact: true }).click();
  await expect(page.locator('.discovery-panel')).toHaveCount(3);
});
