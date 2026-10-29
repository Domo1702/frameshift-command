import { test, expect, type Page } from '@playwright/test';
import { fixtureReport, installFixtureBridge } from '../dashboard-fixture.mjs';
import { explorerSnapshot, installExplorerBridge } from '../explorer-fixture.mjs';
async function setup(page: Page) {
  await page.addInitScript(installFixtureBridge, {
    snapshot: explorerSnapshot(),
    reportFunction: fixtureReport.toString(),
  });
  await page.addInitScript(installExplorerBridge);
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Current system discoveries' })).toBeAttached();
}
for (const [width, count, height] of [
  [360, 1, 84],
  [360, 6, 214],
  [440, 6, 214],
  [520, 16, 410],
])
  test(`species-only overlay fits ${width}px and ${count} names`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await setup(page);
    await page.evaluate(
      async ({ width, count }) => {
        (await import('/tests/scan-species-render.tsx')).renderScan(width, count);
      },
      { width, count },
    );
    const card = page.getByRole('status', { name: 'Body AB 1 e' });
    await expect(card).toBeVisible();
    await expect(card.locator('h2')).toHaveText('AB 1 e');
    await expect(card.getByRole('listitem')).toHaveCount(count);
    await expect(card).not.toContainText(
      /journal|FSS|DSS|technical|Predicted|Cr|Synthetic Alpha|FRAMESHIFT|Valuable candidate/,
    );
    const bounds = await card.evaluate((e) => ({
      h: e.scrollHeight,
      ch: e.clientHeight,
      w: e.scrollWidth,
      cw: e.clientWidth,
      body: document.documentElement.scrollWidth,
      inner: innerWidth,
    }));
    expect(bounds.h).toBeLessThanOrEqual(bounds.ch + 1);
    expect(bounds.w).toBeLessThanOrEqual(bounds.cw + 1);
    expect(bounds.body).toBeLessThanOrEqual(bounds.inner);
    await card.evaluate(async (e) => {
      await Promise.all(e.getAnimations().map((a) => a.finished));
    });
    await page.screenshot({ path: `docs/screenshots/scan-species/game-${width}-${count}.png` });
  });
test('overlay leaves unidentified species unknown', async ({ page }) => {
  await setup(page);
  await page.evaluate(async () => {
    (await import('/tests/scan-species-render.tsx')).renderScan(440, 0);
  });
  await expect(page.getByRole('status')).toHaveText('AB 1 eSpecies unknown');
});
test('duration selector offers only 3, 5 and 10 seconds and persists ten', async ({ page }) => {
  await setup(page);
  const settings = () =>
    page
      .getByRole('navigation', { name: 'Main navigation' })
      .getByRole('button', { name: 'Settings', exact: true })
      .click();
  await settings();
  const select = page.getByLabel('Popup duration');
  await expect(select.locator('option')).toHaveText(['3 seconds', '5 seconds', '10 seconds']);
  await select.selectOption('10');
  await page.reload();
  await settings();
  await expect(select).toHaveValue('10');
});
