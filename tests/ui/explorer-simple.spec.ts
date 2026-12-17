import { test, expect, type Page } from '@playwright/test';
import { installBridge } from '../fixture-bridge';
import { explorerSnapshot, installExplorerBridge } from '../explorer-fixture.mjs';
async function open(page: Page, empty = false) {
  await installBridge(page, explorerSnapshot(empty));
  await page.addInitScript(installExplorerBridge);
  await page.goto('/');
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'Explorer', exact: true })
    .click();
  await expect(page.getByLabel('Simple Explorer overview')).toBeVisible();
}
const back = (page: Page) =>
  page
    .getByRole('navigation', { name: 'Explorer workspace views' })
    .getByRole('button', { name: 'Overview', exact: true });
test('approved three-panel overview scrolls independently and opens existing details, copying and route planning', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1064, height: 921 });
  await open(page);
  const bodies = page.getByRole('region', { name: 'Current system body list', exact: true });
  const route = page.getByRole('region', { name: 'Upcoming route systems', exact: true });
  const bio = page.getByRole('region', { name: 'Exobiology finding list', exact: true });
  await expect(bodies.getByRole('row')).toHaveCount(11);
  await expect(route).toContainText('NEXT');
  await expect(route).toContainText('Awaiting scan');
  await expect(
    route.getByRole('button', { name: 'Synthetic Waypoint 1 NEXT', exact: true }),
  ).toHaveAttribute('title', /Base Cartographics Unknown/);
  for (const region of [bodies, route, bio]) {
    expect(await region.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
    await region.focus();
    await page.keyboard.press('End');
    await expect.poll(() => region.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    await region.evaluate((el) => (el.scrollTop = 0));
  }
  await page.getByRole('button', { name: 'Copy system Synthetic Alpha', exact: true }).click();
  expect(await page.evaluate(() => window.__dashboardFixture.copied())).toBe('Synthetic Alpha');
  await route
    .getByRole('button', { name: 'Copy system Synthetic Waypoint 1', exact: true })
    .click();
  expect(await page.evaluate(() => window.__dashboardFixture.copied())).toBe(
    'Synthetic Waypoint 1',
  );
  await bodies
    .getByRole('button', { name: 'Open body details Synthetic Alpha 1', exact: true })
    .click();
  await expect(page.getByRole('dialog')).toContainText('Synthetic Alpha 1');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'View all bodies', exact: true }).click();
  await expect(page.locator('.ex-body-table')).toBeVisible();
  await back(page).click();
  await route.getByRole('button', { name: 'Synthetic Waypoint 1 NEXT', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Route Stops (35)' })).toBeVisible();
  await back(page).click();
  await bio
    .getByRole('button', { name: /^Open sampling Synthetic Alpha 1/ })
    .first()
    .click();
  await expect(page.locator('.ex-biology-grid')).toContainText('Synthetic Alpha 1');
  await page.reload();
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'Explorer', exact: true })
    .click();
  await expect(page.locator('.ex-biology-grid')).toBeVisible();
  await back(page).click();
  await expect(page.getByLabel('Simple Explorer overview')).toBeVisible();
});
test('simple overview fits the approved half-screen layout and wraps safely at supported client sizes', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await open(page);
  for (const [width, height] of [
    [1904, 1041],
    [1584, 861],
    [1350, 729],
    [1064, 1881],
    [1064, 921],
    [884, 861],
    [744, 961],
    [544, 561],
  ]) {
    await page.setViewportSize({ width, height });
    // The workspace height is refitted in an animation frame after the resize; measure after it.
    await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
    );
    await page.evaluate(() => window.scrollTo(0, 0));
    const layout = await page.getByLabel('Simple Explorer overview').evaluate((el) => ({
      overflow: document.documentElement.scrollWidth > innerWidth,
      tableOverflow: [...el.querySelectorAll('.ex-summary-scroll')].some(
        (p) => p.scrollWidth > p.clientWidth + 1,
      ),
      panels: [...el.querySelectorAll('.ex-summary-panel')].map((p) => {
        const b = p.getBoundingClientRect();
        return { height: b.height, bottom: b.bottom };
      }),
      clipped: [...el.querySelectorAll('button')]
        .filter((b) => b.scrollWidth > b.clientWidth + 2)
        .map((b) => b.getAttribute('aria-label') || b.textContent),
    }));
    expect(layout.overflow, `${width} overflow`).toBe(false);
    expect(layout.tableOverflow, `${width} tables`).toBe(false);
    expect(layout.clipped, `${width} buttons`).toEqual([]);
    expect(layout.panels).toHaveLength(3);
    if (width === 1064 && height === 921)
      expect(layout.panels.at(-1)!.bottom).toBeLessThanOrEqual(height);
    await page.screenshot({ path: `.tools/explorer-simple/overview-${width}x${height}.png` });
  }
  expect(errors).toEqual([]);
});
test('empty, incomplete and new-system data stays honest; live findings replace the overview without old rows', async ({
  page,
}) => {
  await open(page, true);
  await expect(page.getByLabel('Simple Explorer overview')).toContainText('No active route');
  await expect(page.getByLabel('Simple Explorer overview')).toContainText(
    'No biological findings yet',
  );
  await page.evaluate(async () => {
    // The typed record builders, served to the page by the dev server.
    const { surfaceBody } = await import('/src/test/arrival-fixtures.ts');
    const f = window.__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active!];
    const key = '1:one';
    const b = surfaceBody({
      body: 'Synthetic Alpha 1',
      BodyID: 1,
      system_address: 1,
      explorer_system_key: '1',
      Landable: true,
      signals: [{ Type: 'biological', Count: 1 }],
    });
    c.surface_bodies![key] = b;
    c.explorer!.revision++;
    f.update(s);
  });
  const findings = page.getByRole('region', { name: 'Exobiology finding list' });
  await expect(findings).toContainText('Signals only');
  await expect(findings).toContainText('Scan needed');
  await page.evaluate(() => {
    const f = window.__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active!];
    c.explorer!.current_system = '2';
    c.system = { StarSystem: 'Synthetic Beta', SystemAddress: 2 };
    c.explorer!.revision++;
    f.update(s);
  });
  await expect(findings).not.toContainText('Synthetic Alpha');
  await expect(findings).toContainText('No biological findings yet');
});
