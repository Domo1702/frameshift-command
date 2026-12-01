import { test, expect, type Page } from '@playwright/test';
import { fixtureReport, installFixtureBridge } from '../dashboard-fixture.mjs';
import { navigationSnapshot, navigationBridgeScript } from '../navigation-fixture.mjs';
async function setup(page: Page, hud = false) {
  await page.addInitScript(installFixtureBridge, {
    snapshot: navigationSnapshot(),
    reportFunction: fixtureReport.toString(),
  });
  await page.addInitScript({ content: navigationBridgeScript() });
  await page.goto(hud ? '/?view=navigation-overlay' : '/');
  if (!hud)
    await page.locator('.sidebar').getByRole('button', { name: 'Navigation', exact: true }).click();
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
])
  test(`simple route tracker ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await setup(page);
    await expect(page.locator('.nav-route-hero')).toContainText('SYNTHETIC LONG SYSTEM 2');
    await expect(page.getByRole('complementary', { name: 'Saved routes' })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Navigation sections' })).toHaveCount(0);
    for (const settings of [false, true]) {
      if (settings)
        await page.getByRole('button', { name: 'Route overlay settings', exact: true }).click();
      expect(
        await page.locator('.nav-workspace').evaluate((el) => ({
          overflow: document.documentElement.scrollWidth > innerWidth,
          clipped: [...el.querySelectorAll('button,input:not([hidden]),select')].some((e) => {
            const r = e.getBoundingClientRect();
            return r.width > 0 && (r.left < 0 || r.right > innerWidth + 1);
          }),
        })),
      ).toEqual({ overflow: false, clipped: false });
    }
    await page.getByRole('button', { name: 'Close overlay settings', exact: true }).click();
    await expect(page.locator('.nav-index').filter({ hasText: /^11$/ })).toHaveCSS(
      'white-space',
      'nowrap',
    );
    if ((width === 1080 && height === 960) || width === 1920 || width === 560)
      await page.screenshot({
        path: `test-results/screenshots/navigation-simple/tracker-${width}x${height}.png`,
      });
  });
test('pause, resume, rename and manual correction preserve the selected itinerary', async ({
  page,
}) => {
  await setup(page);
  await page.getByRole('button', { name: 'Mark reached', exact: true }).click();
  await expect(page.locator('.nav-simple-progress')).toContainText('1 / 14');
  await page.getByText('Route actions', { exact: true }).click();
  await page.getByRole('button', { name: 'Previous stop', exact: true }).click();
  await expect(page.locator('.nav-simple-progress')).toContainText('0 / 14');
  await page.getByLabel('Saved route name', { exact: true }).fill('Renamed test route');
  await page.getByRole('button', { name: 'Rename', exact: true }).click();
  await expect(page.locator('.nav-route-hero')).toContainText('Renamed test route');
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await expect(page.locator('.nav-route-hero')).toContainText('Paused');
  await page.getByRole('button', { name: 'Resume route', exact: true }).click();
  await expect(page.locator('.nav-route-hero')).toContainText('Tracking');
  await page.getByLabel('Correct next stop', { exact: true }).selectOption('3');
  await page.getByRole('button', { name: 'Set next stop', exact: true }).click();
  await expect(page.locator('.nav-next-system')).toContainText('SYNTHETIC LONG SYSTEM 4');
});
test('a finished route offers Restart route, which tracks it again from the start', async ({
  page,
}) => {
  await setup(page);
  await page.getByText('Route actions', { exact: true }).click();
  await page.getByLabel('Correct next stop', { exact: true }).selectOption('14');
  await page.getByRole('button', { name: 'Set next stop', exact: true }).click();
  await page.getByRole('button', { name: 'Mark reached', exact: true }).click();
  await expect(page.locator('.nav-next-system')).toContainText('DESTINATION REACHED');
  await expect(page.getByRole('button', { name: 'Mark reached', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Restart route', exact: true }).click();
  await expect(page.locator('.nav-next-system')).toContainText('SYNTHETIC LONG SYSTEM 2');
  await expect(page.getByRole('button', { name: 'Mark reached', exact: true })).toBeEnabled();
});
test('portable JSON remains exportable and the saved library does not switch tracking on selection', async ({
  page,
}) => {
  await setup(page);
  const plan = navigationSnapshot().state.commanders['QA:Live'].navigation.routes[0];
  plan.name = 'Portable test route';
  await page.getByLabel('Navigation route file', { exact: true }).setInputFiles({
    name: 'portable.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({ format: 'frameshift-navigation', version: 1, route: plan }),
    ),
  });
  await page.getByRole('button', { name: 'Save for later', exact: true }).click();
  await expect(page.locator('.nav-route-hero')).toContainText('portable');
  await page.getByText('Route actions', { exact: true }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export', exact: true }).click();
  const stream = await (await download).createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream!) chunks.push(chunk);
  const exported = JSON.parse(Buffer.concat(chunks).toString());
  expect(exported.format).toBe('frameshift-navigation');
  expect(exported.route.reviewed).toBe(false);
  expect(
    await page.evaluate(
      () =>
        (window as any).__dashboardFixture.snapshot().state.commanders['QA:Live'].navigation.active,
    ),
  ).toBe('test');
  await page.getByRole('button', { name: 'Track route', exact: true }).click();
  await expect(page.locator('.nav-route-hero')).toContainText('Tracking');
});
test('HUD modes and independent visibility/settings', async ({ page }) => {
  await page.setViewportSize({ width: 420, height: 300 });
  await setup(page, true);
  await expect(page.locator('.navigation-hud')).toContainText('SYNTHETIC LONG SYSTEM 2');
  await expect(page.locator('.navigation-hud')).toContainText('Tritium estimate');
  await expect(page.locator('.navigation-hud>section')).toHaveCSS('overflow-y', 'auto');
  expect(
    await page.locator('.navigation-hud').evaluate((el) => {
      const body = el.querySelector('section')!.getBoundingClientRect(),
        footer = el.querySelector('footer')!.getBoundingClientRect();
      return body.bottom <= footer.top + 1;
    }),
  ).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/screenshots/navigation/hud-carrier.png' });
});
