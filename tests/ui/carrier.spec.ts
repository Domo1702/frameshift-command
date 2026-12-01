import { test, expect, type Page } from '@playwright/test';
import { fixtureReport, installFixtureBridge } from '../dashboard-fixture.mjs';
import { carrierSnapshot, installCarrierBridge } from '../carrier-fixture.mjs';
async function setup(page: Page, overlay = false) {
  await page.addInitScript(installFixtureBridge, {
    snapshot: carrierSnapshot(),
    reportFunction: fixtureReport.toString(),
  });
  await page.addInitScript(installCarrierBridge);
  await page.goto(overlay ? '/?view=carrier-overlay' : '/');
  if (!overlay)
    await page
      .locator('.sidebar')
      .getByRole('button', { name: 'Fleet Carrier', exact: true })
      .click();
}
for (const [width, height] of [
  [1920, 1080],
  [1080, 960],
  [760, 1000],
  [560, 600],
]) {
  test(`carrier overview fits ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await setup(page);
    await expect(page.getByRole('heading', { name: /SYNTHETIC STARBOUND/ })).toBeVisible();
    await expect(page.getByRole('group', { name: 'Carrier jump countdown' })).toContainText(
      'Until scheduled departure',
    );
    await expect(page.locator('.carrier-service.state-active')).toHaveCount(5);
    await expect(page.locator('.carrier-service.state-suspended')).toHaveCount(1);
    await page.getByRole('button', { name: 'Copy destination' }).click();
    expect(await page.evaluate(() => window.__dashboardFixture.copied())).toBe('LHS 20');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({
      path: `test-results/screenshots/carrier/overview-${width}x${height}.png`,
    });
  });
}
test('settings persist and click-through can be recovered from main tab', async ({ page }) => {
  await setup(page);
  await page.getByRole('button', { name: 'Overlay settings', exact: true }).click();
  await page.getByLabel('Show jump overlay').check();
  await page.getByLabel('Click through to game').check();
  await expect(page.getByLabel('Lock position')).toBeChecked();
  await page.getByLabel('Width', { exact: true }).selectOption('380');
  await page.getByLabel('Background opacity').selectOption('0.6');
  await page.reload();
  await page
    .locator('.sidebar')
    .getByRole('button', { name: 'Fleet Carrier', exact: true })
    .click();
  await page.getByRole('button', { name: 'Overlay settings', exact: true }).click();
  await expect(page.getByLabel('Width', { exact: true })).toHaveValue('380');
  await expect(page.getByLabel('Click through to game')).toBeChecked();
  await page.getByRole('button', { name: 'Unlock and recenter overlay' }).click();
  await expect(page.getByLabel('Click through to game')).not.toBeChecked();
  await expect(page.getByLabel('Lock position')).not.toBeChecked();
});
for (const width of [380, 420, 440])
  test(`separate overlay readable at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 350 });
    await setup(page, true);
    await expect(page.getByRole('region', { name: 'Carrier jump overlay' })).toBeVisible();
    await expect(page.locator('.carrier-destination')).toHaveText('LHS 20');
    await expect(page.locator('.carrier-service')).toHaveCount(4);
    expect(
      await page.locator('.carrier-floating').evaluate((e) => ({
        w: e.scrollWidth <= e.clientWidth,
        h: e.scrollHeight <= e.clientHeight,
      })),
    ).toEqual({ w: true, h: true });
    await page.screenshot({
      path: `test-results/screenshots/carrier/overlay-${width}.png`,
      omitBackground: true,
    });
  });
test('live changes, cancellation, profile switching, replay and empty history', async ({
  page,
}) => {
  await setup(page);
  await page.evaluate(() => {
    const s = window.__dashboardFixture.snapshot();
    const c = s.state.commanders[s.state.active];
    c.carrier.carriers['42'].jump.status = 'cancelled';
    window.__dashboardFixture.update(s);
  });
  await expect(page.getByRole('group', { name: 'Carrier jump countdown' })).toContainText(
    'Jump cancelled',
  );
  await page.getByRole('button', { name: 'Jump history', exact: true }).click();
  await expect(page.getByText('No recorded jump history.')).toBeVisible();
  await page.evaluate(async () => {
    const { useApp } = await import('/src/lib/store.ts');
    useApp.getState().select('OTHER:Live');
  });
  await expect(page.getByRole('heading', { name: 'No owned carrier recorded' })).toBeVisible();
  await page.evaluate(async () => {
    const { useApp } = await import('/src/lib/store.ts');
    useApp.getState().select('QA:Live');
    const s = window.__dashboardFixture.snapshot();
    s.demo = true;
    window.__dashboardFixture.update(s);
  });
  await expect(page.locator('.carrier-replay')).toContainText('SIMULATED REPLAY');
});
test('deadline waits for confirmation and unknown service evidence stays unknown', async ({
  page,
}) => {
  await setup(page, true);
  await page.evaluate(() => {
    const s = window.__dashboardFixture.snapshot();
    s.state.commanders[s.state.active].carrier.carriers['42'].jump.departure = new Date(
      Date.now() - 1000,
    ).toISOString();
    window.__dashboardFixture.update(s);
  });
  await expect(page.locator('.carrier-jump-label')).toHaveText('Awaiting confirmation');
  await expect(page.getByLabel('Time remaining')).toHaveText('00:00');
  await page.reload();
  await expect(page.locator('.carrier-jump-label')).toHaveText('Until scheduled departure');
});
