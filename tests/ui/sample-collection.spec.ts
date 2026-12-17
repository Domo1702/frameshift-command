import { openSettingsGroup } from './settings-fixture';
import { installBridge } from '../fixture-bridge';
import { test, expect, type Page } from '@playwright/test';
import { explorerSnapshot, installExplorerBridge } from '../explorer-fixture.mjs';
async function setup(page: Page) {
  await installBridge(page, explorerSnapshot());
  await page.addInitScript(installExplorerBridge);
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Current system discoveries' })).toBeAttached();
}
async function collect(page: Page, stage = 'Log', progress: number | null = 1) {
  await page.evaluate(
    async ({ stage, progress }) => {
      // The typed record builders, served to the page by the dev server.
      const { observation } = await import('/src/test/arrival-fixtures.ts');
      const f = window.__dashboardFixture,
        s = f.snapshot(),
        c = s.state.commanders[s.state.active!];
      c.explorer!.revision++;
      c.explorer!.recent!.push(
        observation({
          id: 'sample-' + c.explorer!.revision,
          event: 'ScanOrganic',
          scan_type: stage,
          species: 'Stratum Tectonicas',
          species_id: '$Codex_Ent_Stratum_07_Name;',
          system: 'Synthetic Alpha',
          system_key: '1',
          body: 'Synthetic Alpha 1',
          body_id: 1,
          timestamp: new Date().toISOString(),
          evidence: {
            provider: 'Journal',
            source_id: 'Synthetic observation',
            retrieved_at: new Date().toISOString(),
            observed_at: new Date().toISOString(),
            classification: 'LIVE_CONFIRMED',
          },
          collection: { progress, complete: stage === 'Analyse', variant: null, variant_id: null },
          exobiology: {
            species_id: '$Codex_Ent_Stratum_07_Name;',
            body: 'Synthetic Alpha 1',
            signature: 'duplicate-opportunity',
            confirmed: true,
            species: 'Stratum Tectonicas',
            value: 19010800,
          },
        }),
      );
      f.update(s);
    },
    { stage, progress },
  );
}
test('collection shows name, progress and both estimates immediately over an older popup', async ({
  page,
}) => {
  await setup(page);
  await page.evaluate(async () => {
    const n = await import('/src/lib/notifications.ts');
    await n.emitNotification({
      scope: 'live:QA:Live',
      category: 'hge',
      severity: 'high',
      title: 'Older confirmed discovery',
      description: 'Synthetic',
      systemKey: '1',
      source: 'Journal',
      sourceId: 'older',
      verification: 'journal',
      timestamp: new Date().toISOString(),
      dedupKey: 'older',
    });
  });
  await expect(page.locator('.unified-notice')).toContainText('Older confirmed discovery');
  const start = Date.now();
  await collect(page);
  await expect(page.locator('.collection-notice')).toBeVisible();
  expect(Date.now() - start).toBeLessThan(1000);
  const card = page.locator('.collection-notice');
  await expect(card).toContainText('Stratum Tectonicas');
  await expect(card).toContainText('1 / 3');
  await expect(card).toContainText('19,010,800 Cr');
  await expect(card).toContainText('95,054,000 Cr');
  await expect(card).toContainText('eligibility unverified');
  await card.evaluate(async (e) => {
    await Promise.all(e.getAnimations().map((a) => a.finished));
  });
  await page.screenshot({ path: 'test-results/screenshots/notification-reference/sample-app.png' });
  await collect(page, 'Sample', 2);
  await expect(card).toContainText('2 / 3');
  await collect(page, 'Analyse', 3);
  await expect(card).toContainText('ANALYSIS COMPLETE');
  await expect(card).toContainText('3 / 3');
});
test('collection switch persists and does not disable discovery categories', async ({ page }) => {
  await setup(page);
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'Settings', exact: true })
    .click();
  await openSettingsGroup(page, 'Notifications & Overlay', 'Discovery Alerts');
  await page.getByLabel('Show sample collection cards').uncheck();
  await page.reload();
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'Settings', exact: true })
    .click();
  await openSettingsGroup(page, 'Notifications & Overlay', 'Discovery Alerts');
  await expect(page.getByLabel('Show sample collection cards')).not.toBeChecked();
  await collect(page);
  await expect(page.locator('.collection-notice')).toHaveCount(0);
  await expect(page.getByRole('checkbox', { name: 'Exobiology', exact: true })).toBeChecked();
});
for (const [width, height] of [
  [360, 196],
  [440, 208],
  [520, 232],
])
  test(`game collection card fits ${width} by ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await setup(page);
    await page.evaluate(
      async ({ width }) => {
        const { renderSample } = await import('/tests/sample-collection-render.tsx');
        renderSample(width);
      },
      { width },
    );
    await expect(page.locator('.collection-notice')).toBeVisible();
    const bounds = await page.locator('.collection-notice').evaluate((e) => ({
      height: e.getBoundingClientRect().height,
      scroll: e.scrollHeight,
      client: e.clientHeight,
      width: e.scrollWidth,
      clientWidth: e.clientWidth,
    }));
    expect(bounds.height).toBeLessThanOrEqual(height);
    expect(bounds.scroll).toBeLessThanOrEqual(bounds.client + 1);
    expect(bounds.width).toBeLessThanOrEqual(bounds.clientWidth + 1);
    await page.locator('.collection-notice').evaluate(async (e) => {
      await Promise.all(e.getAnimations().map((a) => a.finished));
    });
    await page.screenshot({
      path: `test-results/screenshots/notification-reference/sample-game-${width}.png`,
    });
  });
