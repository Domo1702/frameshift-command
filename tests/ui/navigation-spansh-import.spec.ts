import { test, expect, type Page } from '@playwright/test';
import { fixtureReport, installFixtureBridge } from '../dashboard-fixture.mjs';
import { navigationSnapshot, installNavigationBridge } from '../navigation-fixture.mjs';
async function setup(page: Page) {
  await page.addInitScript(installFixtureBridge, {
    snapshot: navigationSnapshot(),
    reportFunction: fixtureReport.toString(),
  });
  await page.addInitScript(installNavigationBridge);
  await page.goto('/');
  await page.locator('.sidebar').getByRole('button', { name: 'Navigation', exact: true }).click();
}
for (const kind of ['neutron', 'carrier'])
  for (const extension of ['json', 'csv']) {
    test(`${kind} ${extension} previews without saving, then persists and exports a normal route`, async ({
      page,
    }) => {
      await setup(page);
      await page
        .getByRole('navigation', { name: 'Navigation sections' })
        .getByRole('button', {
          name: kind === 'carrier' ? 'Fleet Carrier planner' : 'Neutron / Galaxy planner',
          exact: true,
        })
        .click();
      await expect(
        page.getByRole('button', { name: 'Import Spansh JSON / CSV', exact: true }),
      ).toBeVisible();
      await page
        .getByLabel('Navigation route file', { exact: true })
        .setInputFiles(`tests/fixtures/navigation/spansh-${kind}.${extension}`);
      const preview = page.getByRole('region', { name: 'Imported route preview', exact: true });
      await expect(preview).toContainText(kind === 'carrier' ? '70 t' : 'Neutron stop');
      expect(
        await page.evaluate(
          () =>
            (window as any).__dashboardFixture.snapshot().state.commanders['QA:Live'].navigation
              .routes.length,
        ),
      ).toBe(1);
      await preview
        .getByLabel('Imported route name', { exact: true })
        .fill(`Imported ${kind} ${extension}`);
      for (const width of [1064, 544]) {
        await page.setViewportSize({ width, height: 921 });
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        ).toBe(true);
        expect(
          await preview.evaluate((e) =>
            [...e.querySelectorAll('button,input,select')].every(
              (n) => n.getBoundingClientRect().right <= innerWidth + 1,
            ),
          ),
        ).toBe(true);
        if (extension === 'json')
          await page.screenshot({
            path: `docs/screenshots/navigation/spansh-${kind}-import-${width}.png`,
          });
      }
      await preview.getByRole('button', { name: 'Save imported route', exact: true }).click();
      const saved = page
        .locator('.nav-saved')
        .filter({
          has: page.getByLabel(`Name for Imported ${kind} ${extension}`, { exact: true }),
        });
      await expect(saved.getByRole('button', { name: 'Resume', exact: true })).toBeDisabled();
      const routes = await page.evaluate(
        () =>
          (window as any).__dashboardFixture.snapshot().state.commanders['QA:Live'].navigation
            .routes,
      );
      expect(routes[0]).toMatchObject({
        kind,
        reviewed: false,
        next: 1,
        granularity: kind === 'carrier' ? 'jumps' : 'waypoints',
      });
      expect(routes[0].waypoints[1].system).toBe(
        kind === 'carrier' ? 'SYNTHETIC CARRIER STOP' : 'SYNTHETIC NEUTRON',
      );
      const download = page.waitForEvent('download');
      await saved.getByRole('button', { name: 'Export', exact: true }).click();
      expect((await download).suggestedFilename()).toContain('.navigation.json');
      await saved
        .getByRole('button', { name: 'Reviewed safety · enable guidance', exact: true })
        .click();
      await saved.getByRole('button', { name: 'Resume', exact: true }).click();
      await page
        .getByRole('navigation', { name: 'Navigation sections' })
        .getByRole('button', { name: 'Active route', exact: true })
        .click();
      await expect(page.locator('.nav-route-hero')).toContainText(
        kind === 'carrier' ? 'SYNTHETIC CARRIER STOP' : 'SYNTHETIC NEUTRON',
      );
    });
  }
test('cancel, malformed files and Commander changes cannot save a stale import', async ({
  page,
}) => {
  await setup(page);
  const input = page.getByLabel('Navigation route file', { exact: true });
  await input.setInputFiles('tests/fixtures/navigation/spansh-neutron.json');
  await page.getByRole('button', { name: 'Cancel import', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Imported route preview' })).toHaveCount(0);
  await input.setInputFiles({
    name: 'bad.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('System Name,Distance\nA,0\nB,NaN'),
  });
  await expect(page.getByRole('alert')).toContainText('invalid leg distance');
  await page.evaluate(() => {
    const original = File.prototype.text;
    File.prototype.text = function () {
      return new Promise<string>((resolve) => {
        (window as any).releaseImport = async () => resolve(await original.call(this));
      });
    };
  });
  await input.setInputFiles('tests/fixtures/navigation/spansh-carrier.json');
  await page.evaluate(() => {
    const f = (window as any).__dashboardFixture,
      s = f.snapshot(),
      c = structuredClone(s.state.commanders[s.state.active]);
    c.id = 'SECOND:Live';
    c.name = 'Second Synthetic Commander';
    c.navigation.routes = [];
    c.navigation.active = null;
    s.state.commanders[c.id] = c;
    s.state.active = c.id;
    f.update(s);
  });
  await expect(page.locator('.nav-workspace')).toContainText('No active route');
  await page.evaluate(() => (window as any).releaseImport());
  await expect(page.getByRole('region', { name: 'Imported route preview' })).toHaveCount(0);
  expect(
    await page.evaluate(
      () =>
        (window as any).__dashboardFixture.snapshot().state.commanders['SECOND:Live'].navigation
          .routes.length,
    ),
  ).toBe(0);
});
