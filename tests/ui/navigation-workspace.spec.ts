import { test, expect, type Page } from '@playwright/test';
import { fixtureReport, installFixtureBridge } from '../dashboard-fixture.mjs';
import { navigationSnapshot, installNavigationBridge } from '../navigation-fixture.mjs';
test('portable import requires review and export preserves documented fields', async ({ page }) => {
  await setup(page);
  const plan = navigationSnapshot().state.commanders['QA:Live'].navigation.routes[0];
  plan.name = 'Imported synthetic route';
  await page.locator('input[type=file]').setInputFiles({
    name: 'fixture.navigation.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({ format: 'frameshift-navigation', version: 1, route: plan }),
    ),
  });
  await expect(page.getByRole('region', { name: 'Imported route preview' })).toBeVisible();
  await page.getByRole('button', { name: 'Save imported route', exact: true }).click();
  await expect(page.getByLabel('Name for Imported synthetic route', { exact: true })).toBeVisible();
  const card = page
    .locator('.nav-saved')
    .filter({ has: page.getByLabel('Name for Imported synthetic route', { exact: true }) });
  await expect(card.getByRole('button', { name: 'Resume', exact: true })).toBeDisabled();
  const download = page.waitForEvent('download');
  await card.getByRole('button', { name: 'Export', exact: true }).click();
  const file = await download;
  expect(file.suggestedFilename()).toContain('.navigation.json');
  const stream = await file.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream!) chunks.push(chunk);
  const exported = JSON.parse(Buffer.concat(chunks).toString());
  expect(exported.format).toBe('frameshift-navigation');
  expect(exported.route.name).toBe('Imported synthetic route');
  expect(exported.route.next).toBe(1);
  expect(exported.route.reviewed).toBe(false);
});
async function setup(page: Page, hud = false) {
  await page.addInitScript(installFixtureBridge, {
    snapshot: navigationSnapshot(),
    reportFunction: fixtureReport.toString(),
  });
  await page.addInitScript(installNavigationBridge);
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
  test(`navigation ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await setup(page);
    await expect(page.locator('.nav-route-hero')).toContainText('SYNTHETIC LONG SYSTEM 2');
    for (const title of [
      'Active route',
      'Fleet Carrier planner',
      'Neutron / Galaxy planner',
      'Saved routes',
      'Route history',
      'Settings',
    ]) {
      await page
        .getByRole('navigation', { name: 'Navigation sections' })
        .getByRole('button', { name: title, exact: true })
        .click();
      const issues = await page.locator('.nav-workspace').evaluate((el) => ({
        overflow: document.documentElement.scrollWidth > innerWidth,
        clipped: [...el.querySelectorAll('button,input:not([hidden]),select,textarea')]
          .filter((n) => {
            const r = n.getBoundingClientRect();
            return r.width > 0 && (r.left < 0 || r.right > innerWidth + 1);
          })
          .map((n) => n.getAttribute('aria-label') ?? n.textContent),
      }));
      expect(issues, `${title} viewport bounds`).toEqual({ overflow: false, clipped: [] });
    }
    await page
      .getByRole('navigation', { name: 'Navigation sections' })
      .getByRole('button', { name: 'Active route', exact: true })
      .click();
    await page.screenshot({
      path: `docs/screenshots/navigation/navigation-${width}x${height}.png`,
    });
    const index = page.locator('.nav-index').filter({ hasText: /^11$/ });
    await expect(index).toHaveCSS('white-space', 'nowrap');
  });
test('manual progress, pause/resume, save/rename and honest offline planning', async ({ page }) => {
  await setup(page);
  await page.getByRole('button', { name: 'Manually confirm next' }).click();
  await expect(page.locator('.nav-route-hero')).toContainText('Manual 1');
  await page.getByRole('button', { name: 'Previous', exact: true }).click();
  await page.getByRole('button', { name: 'Pause', exact: true }).click();
  await expect(page.locator('.nav-workspace')).toContainText('No active route');
  await page
    .getByRole('navigation', { name: 'Navigation sections' })
    .getByRole('button', { name: 'Saved routes', exact: true })
    .click();
  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  await page
    .getByRole('navigation', { name: 'Navigation sections' })
    .getByRole('button', { name: 'Fleet Carrier planner', exact: true })
    .click();
  await expect(page.locator('.nav-workspace')).toContainText(
    'Automatic route calculation is unavailable',
  );
  await page.getByLabel('Route name', { exact: true }).fill('QA carrier plan');
  await page.getByLabel('Destination', { exact: true }).fill('SYNTHETIC DESTINATION');
  await page.getByRole('button', { name: 'Review ordered plan', exact: true }).click();
  await page.getByText('I reviewed range, fuel/load').click();
  await page.getByRole('button', { name: 'Save route', exact: true }).click();
  await page
    .getByRole('navigation', { name: 'Navigation sections' })
    .getByRole('button', { name: 'Saved routes', exact: true })
    .click();
  await expect(page.getByLabel('Name for QA carrier plan', { exact: true })).toBeVisible();
  await page.getByLabel('Name for QA carrier plan', { exact: true }).fill('QA renamed');
  await page
    .locator('.nav-saved')
    .filter({ has: page.getByLabel('Name for QA carrier plan', { exact: true }) })
    .getByRole('button', { name: 'Rename', exact: true })
    .click();
  await expect(page.getByLabel('Name for QA renamed', { exact: true })).toBeVisible();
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
  await page.screenshot({ path: 'docs/screenshots/navigation/hud-carrier.png' });
});
