import { test, expect, type Page } from '@playwright/test';
import { installBridge } from '../fixture-bridge';
import { navigationRoute } from '../../src/test/arrival-fixtures';
import { explorerSnapshot, installExplorerBridge } from '../explorer-fixture.mjs';

async function setup(
  page: Page,
  { consent = true, fail = false, delayed = false, replay = false } = {},
) {
  const snapshot = explorerSnapshot();
  snapshot.demo = replay;
  const c = snapshot.state.commanders[snapshot.state.active!];
  c.explorer!.route = navigationRoute([
    {
      StarSystem: 'Synthetic Alpha',
      SystemAddress: 1,
      StarPos: [0, 0, 0],
      StarClass: 'F',
      current: true,
    },
    { StarSystem: 'Synthetic Known', SystemAddress: 2, StarPos: [10, 0, 0], StarClass: 'G' },
    { StarSystem: 'Synthetic Missing', SystemAddress: 3, StarPos: [20, 0, 0], StarClass: 'K' },
    {
      StarSystem: 'Synthetic Known Long Sector AB-C b123-456789',
      SystemAddress: 4,
      StarPos: [30, 0, 0],
      StarClass: 'M',
    },
  ]);
  await installBridge(page, snapshot);
  await page.addInitScript(installExplorerBridge);
  await page.addInitScript(
    ({ consent, fail, delayed }: { consent: boolean; fail: boolean; delayed: boolean }) => {
      const w = window as any,
        original = w.__TAURI_INTERNALS__.invoke;
      w.__routeQa = { fail, delayed, calls: [], release: null };
      w.__TAURI_INTERNALS__.invoke = async (name: string, args: Record<string, unknown> = {}) => {
        if (name === 'get_preference' && args.key === 'external_opt_in') return consent;
        if (name === 'query_route_systems') {
          w.__routeQa.calls.push(args);
          if (w.__routeQa.delayed)
            await new Promise((resolve) => {
              w.__routeQa.release = resolve;
            });
          if (w.__routeQa.fail) throw Error('Synthetic EDSM unavailable');
          return {
            provider: 'EDSM',
            classification: 'COMMUNITY_REPORTED',
            source_id: 'synthetic route',
            retrieved_at: new Date().toISOString(),
            expires_at: new Date(Date.now() + 3600000).toISOString(),
            data: {
              systems: (args.systems as string[]).map((system) => ({
                name: system,
                known: system !== 'Synthetic Missing',
                address: system === 'Synthetic Known' ? '2' : null,
              })),
            },
          };
        }
        return original(name, args);
      };
    },
    { consent, fail, delayed },
  );
  await page.goto('/');
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'Explorer', exact: true })
    .click();
}
test('route names use muted coverage colours without changing journal discovery or copy', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1064, height: 921 });
  await setup(page);
  const route = page.getByRole('region', { name: 'Upcoming route systems' });
  await expect(route.locator('[data-edsm=known]')).toHaveCount(2);
  await expect(route.locator('[data-edsm=unreported]')).toHaveCount(1);
  await expect(
    route.getByLabel('Arrival star: Prior discovery unknown', { exact: true }),
  ).toHaveCount(3);
  const grey = await route
    .locator('[data-edsm=known] .ex-summary-system-link')
    .first()
    .evaluate((e) => getComputedStyle(e).color);
  const red = await route
    .locator('[data-edsm=unreported] .ex-summary-system-link')
    .evaluate((e) => getComputedStyle(e).color);
  expect(grey).not.toBe(red);
  await route.getByRole('button', { name: 'Copy system Synthetic Missing', exact: true }).click();
  expect(await page.evaluate(() => window.__dashboardFixture.copied())).toBe('Synthetic Missing');
  await page.screenshot({ path: 'test-results/screenshots/route-knowledge/overview-1080x960.png' });
  await page
    .getByRole('navigation', { name: 'Explorer workspace views' })
    .getByRole('button', { name: 'Active Route', exact: true })
    .click();
  await expect(page.locator('.ex-route-stops [data-edsm=unreported]')).toHaveCount(1);
  expect(await page.evaluate(() => (window as any).__routeQa.calls.length)).toBe(1);
});
test('lookup pending and failures remain neutral and can be retried', async ({ page }) => {
  await setup(page, { delayed: true, fail: true });
  const route = page.getByRole('region', { name: 'Upcoming route systems' });
  await expect(route.locator('[data-edsm=pending]')).toHaveCount(3);
  await page.evaluate(() => {
    const q = (window as any).__routeQa;
    q.delayed = false;
    q.release();
  });
  await expect(route.locator('[data-edsm=unavailable]')).toHaveCount(3);
  await expect(route.locator('[data-edsm=unreported]')).toHaveCount(0);
  await page.evaluate(() => {
    (window as any).__routeQa.fail = false;
  });
  await page.getByRole('button', { name: 'Retry EDSM route checks' }).click();
  await expect(route.locator('[data-edsm=known]')).toHaveCount(2);
});
for (const option of ['consent', 'replay'])
  test(`route lookups stay off with ${option} disabled or isolated`, async ({ page }) => {
    await setup(page, option === 'consent' ? { consent: false } : { replay: true });
    await expect(page.locator('.ex-summary-route [data-edsm=off]')).toHaveCount(3);
    expect(await page.evaluate(() => (window as any).__routeQa.calls.length)).toBe(0);
  });

test('a late lookup cannot restore destinations removed by a newly plotted route', async ({
  page,
}) => {
  await setup(page, { delayed: true });
  await expect(page.locator('.ex-summary-route [data-edsm=pending]')).toHaveCount(3);
  await page.evaluate(() => {
    const w = window as any,
      snapshot = w.__dashboardFixture.snapshot();
    const c = snapshot.state.commanders[snapshot.state.active!];
    c.explorer.route.Route = [
      c.explorer.route.Route[0],
      { StarSystem: 'Replacement Target', SystemAddress: 5, StarPos: [50, 0, 0] },
    ];
    c.explorer.revision += 1;
    w.__dashboardFixture.update(snapshot);
    w.__routeQa.delayed = false;
    w.__routeQa.release();
  });
  const route = page.getByRole('region', { name: 'Upcoming route systems' });
  await expect(route.locator('[data-edsm=known]')).toHaveCount(1);
  await expect(route).toContainText('Replacement Target');
  await expect(route).not.toContainText('Synthetic Missing');
});
for (const width of [544, 744, 1064, 1904])
  test(`route colours keep names and controls readable at ${width}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 921 });
    await setup(page);
    await expect(page.locator('.ex-summary-route [data-edsm=known]')).toHaveCount(2);
    const bounds = await page.locator('.ex-summary-route').evaluate((panel) => ({
      overflow: panel.scrollWidth > panel.clientWidth + 1,
      buttons: [...panel.querySelectorAll('button')]
        .filter((e) => e.getBoundingClientRect().width > 0)
        .every((e) => {
          const r = e.getBoundingClientRect(),
            p = panel.getBoundingClientRect();
          return r.left >= p.left - 1 && r.right <= p.right + 1;
        }),
    }));
    expect(bounds.overflow).toBe(false);
    expect(bounds.buttons).toBe(true);
  });
