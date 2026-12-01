import { test, expect, type Page } from '@playwright/test';
import { fixtureReport, installFixtureBridge } from '../dashboard-fixture.mjs';
import { navigationSnapshot, navigationBridgeScript } from '../navigation-fixture.mjs';
async function setup(page: Page) {
  await page.addInitScript(installFixtureBridge, {
    snapshot: navigationSnapshot(),
    reportFunction: fixtureReport.toString(),
  });
  await page.addInitScript({ content: navigationBridgeScript() });
  await page.goto('/');
  await page.locator('.sidebar').getByRole('button', { name: 'Navigation', exact: true }).click();
}
for (const kind of ['neutron', 'carrier'])
  for (const extension of ['json', 'csv']) {
    test(`${kind} ${extension}: preview, save and track without mode selection`, async ({
      page,
    }) => {
      await setup(page);
      await page
        .getByLabel('Navigation route file', { exact: true })
        .setInputFiles(`tests/fixtures/navigation/spansh-${kind}.${extension}`);
      const preview = page.getByRole('region', { name: 'Imported route preview', exact: true });
      await expect(preview).toContainText(
        kind === 'carrier' ? 'Fleet Carrier jumps' : 'Ship waypoints',
      );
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
          await preview.evaluate(
            (el) =>
              document.documentElement.scrollWidth <= innerWidth + 1 &&
              [...el.querySelectorAll('button,input,select')].every(
                (e) => e.getBoundingClientRect().right <= innerWidth + 1,
              ),
          ),
        ).toBe(true);
      }
      await page.getByRole('button', { name: 'Save & track', exact: true }).click();
      await expect(page.locator('.nav-route-hero')).toContainText(`Imported ${kind} ${extension}`);
      await expect(page.locator('.nav-route-hero')).toContainText('Tracking');
      const n = await page.evaluate(
        () => (window as any).__dashboardFixture.snapshot().state.commanders['QA:Live'].navigation,
      );
      const r = n.routes.find((r: any) => r.id === n.active);
      expect(r).toMatchObject({
        kind,
        reviewed: true,
        next: 1,
        granularity: kind === 'carrier' ? 'jumps' : 'waypoints',
      });
      expect(r.waypoints[1].system).toBe(
        kind === 'carrier' ? 'SYNTHETIC CARRIER STOP' : 'SYNTHETIC NEUTRON',
      );
      if (kind === 'carrier') expect(r.waypoints[1].fuel).toBe(70);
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
  await expect(page.locator('.nav-workspace')).toContainText('Import a route to begin');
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

test('ambiguous CSV requests JSON without guessing vehicle or changing saved routes', async ({
  page,
}) => {
  await setup(page);
  await page.getByLabel('Navigation route file', { exact: true }).setInputFiles({
    name: 'ambiguous.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('System Name,Distance\nA,0\nB,20'),
  });
  await expect(page.getByRole('alert')).toContainText('Download the Spansh JSON file');
  expect(
    await page.evaluate(
      () =>
        (window as any).__dashboardFixture.snapshot().state.commanders['QA:Live'].navigation.routes
          .length,
    ),
  ).toBe(1);
});

test('switching Commander while saving cannot start tracking in the abandoned profile', async ({
  page,
}) => {
  await setup(page);
  await page.evaluate(() => {
    const api = (window as any).__TAURI_INTERNALS__,
      base = api.invoke;
    (window as any).__routeActions = [];
    api.invoke = async (name: string, args: any) => {
      if (name === 'navigation_action') {
        (window as any).__routeActions.push(args.request.action);
        if (args.request.action === 'save')
          await new Promise<void>((resolve) => ((window as any).__releaseSave = resolve));
      }
      return base(name, args);
    };
  });
  await page
    .getByLabel('Navigation route file', { exact: true })
    .setInputFiles('tests/fixtures/navigation/spansh-neutron.json');
  await page.getByRole('button', { name: 'Save & track', exact: true }).click();
  await page.evaluate(() => {
    const f = (window as any).__dashboardFixture,
      s = f.snapshot(),
      c = structuredClone(s.state.commanders[s.state.active]);
    c.id = 'SECOND:Live';
    c.name = 'Synthetic second';
    c.navigation.routes = [];
    c.navigation.active = null;
    s.state.commanders[c.id] = c;
    s.state.active = c.id;
    f.update(s);
  });
  await expect(page.locator('.nav-workspace')).toContainText('Import a route to begin');
  await page.evaluate(() => (window as any).__releaseSave());
  await expect.poll(() => page.evaluate(() => (window as any).__routeActions)).toEqual(['save']);
  expect(
    await page.evaluate(
      () =>
        (window as any).__dashboardFixture.snapshot().state.commanders['SECOND:Live'].navigation
          .active,
    ),
  ).toBeNull();
});
