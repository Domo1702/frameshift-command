import { test, expect } from '@playwright/test';
import { fixtureReport, installFixtureBridge } from '../dashboard-fixture.mjs';
import { explorerSnapshot, installExplorerBridge } from '../explorer-fixture.mjs';

test('route targets and biological bodies distinguish prior discovery, new and unknown without guessing from visits', async ({
  page,
}) => {
  const snapshot = explorerSnapshot(),
    c = snapshot.state.commanders[snapshot.state.active];
  c.surface_bodies['1:Synthetic Alpha 1'].WasDiscovered = true;
  c.surface_bodies['1:Synthetic Alpha 2'].WasDiscovered = false;
  delete c.surface_bodies['1:Synthetic Alpha 3'].WasDiscovered;
  await page.setViewportSize({ width: 1064, height: 921 });
  await page.addInitScript(installFixtureBridge, {
    snapshot,
    reportFunction: fixtureReport.toString(),
  });
  await page.addInitScript(installExplorerBridge);
  await page.goto('/');
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'Explorer', exact: true })
    .click();
  const bodies = page.getByRole('region', { name: 'Current system body list' });
  await expect(bodies.getByLabel('Previously discovered', { exact: true })).toHaveCount(1);
  await expect(bodies.getByLabel('Not previously discovered', { exact: true })).toHaveCount(1);
  await expect(
    page
      .getByRole('rowgroup', { name: 'Findings on Synthetic Alpha 2', exact: true })
      .getByLabel('Not previously discovered', { exact: true }),
  ).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Explorer workspace views' })
    .getByRole('button', { name: 'Active Route', exact: true })
    .click();
  await page.getByLabel('Import Spansh CSV').setInputFiles({
    name: 'discovery-route.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from(
      'System Name,System Address,Body Name\nSynthetic Alpha,1,Synthetic Alpha 1\nSynthetic Alpha,1,Synthetic Alpha 2\nSynthetic Alpha,1,Synthetic Alpha 999\n',
    ),
  });
  const stops = page.locator('.ex-route-stops tbody tr');
  await expect(stops).toHaveCount(3);
  await expect(stops.nth(0).getByLabel('Previously discovered', { exact: true })).toBeVisible();
  await expect(stops.nth(1).getByLabel('Not previously discovered', { exact: true })).toBeVisible();
  await expect(stops.nth(2).getByLabel('Prior discovery unknown', { exact: true })).toBeVisible();
  await stops.nth(1).locator('.ex-text-button').click();
  await expect(page.locator('.ex-fact').filter({ hasText: 'Prior discovery' })).toContainText(
    'Not previously discovered',
  );
  await page
    .getByRole('navigation', { name: 'Explorer workspace views' })
    .getByRole('button', { name: 'Overview', exact: true })
    .click();
  const route = page.getByRole('region', { name: 'Upcoming route systems' });
  await expect(route.getByLabel('Not previously discovered', { exact: true })).toBeVisible();
  await expect(route.getByLabel('Prior discovery unknown', { exact: true })).toBeVisible();
  await expect(
    route.getByRole('row').filter({ has: page.getByText('999', { exact: true }) }),
  ).toContainText('Awaiting scan');
  await page.screenshot({ path: '.tools/explorer-speed/discovery-markers-1064x921.png' });
});

test('overview keeps long system/body text inside its cells and clearly labels planet discovery', async ({
  page,
}) => {
  const snapshot = explorerSnapshot(),
    c = snapshot.state.commanders[snapshot.state.active];
  const name = 'Synthetic Long Sector AB-C b12-3456789';
  c.system.StarSystem = name;
  c.explorer.systems['1'].name = name;
  for (const b of Object.values(c.surface_bodies) as any[]) {
    b.body = b.body.replace('Synthetic Alpha', name);
    b.system = name;
  }
  const body1 = c.surface_bodies['1:Synthetic Alpha 1'],
    body2 = c.surface_bodies['1:Synthetic Alpha 2'],
    body3 = c.surface_bodies['1:Synthetic Alpha 3'];
  body1.body = name + ' AB 1234 b';
  body2.body = name + ' C 15';
  body3.body = name + ' D 2';
  body2.WasDiscovered = true;
  body3.WasDiscovered = false;
  body3.PlanetClass = 'Rocky ice body';
  await page.setViewportSize({ width: 1064, height: 921 });
  await page.addInitScript(installFixtureBridge, {
    snapshot,
    reportFunction: fixtureReport.toString(),
  });
  await page.addInitScript(installExplorerBridge);
  await page.goto('/');
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'Explorer', exact: true })
    .click();
  await page
    .getByRole('navigation', { name: 'Explorer workspace views' })
    .getByRole('button', { name: 'Active Route', exact: true })
    .click();
  await page
    .getByLabel('Import Spansh CSV')
    .setInputFiles({
      name: 'planets.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(
        'System Name,System Address,Body Name\n' +
          ['AB 1234 b', 'C 15', 'D 2', '999'].map((body) => `${name},1,${name} ${body}`).join('\n'),
      ),
    });
  await page
    .getByRole('navigation', { name: 'Explorer workspace views' })
    .getByRole('button', { name: 'Overview', exact: true })
    .click();
  const route = page.getByRole('region', { name: 'Upcoming route systems' });
  for (const [body, state] of [
    ['C 15', 'Known'],
    ['D 2', 'New'],
    ['999', 'Unknown'],
  ]) {
    const row = route.getByRole('row').filter({ has: page.getByText(body, { exact: true }) });
    await expect(row.locator('.ex-summary-discovery')).toHaveText(state + 'Planet');
  }
  for (const [width, height] of [
    [1904, 1041],
    [1064, 1881],
    [1064, 921],
    [884, 861],
    [744, 961],
    [544, 561],
  ]) {
    await page.setViewportSize({ width, height });
    const result = await page.locator('.ex-simple-overview').evaluate((el) => {
      const inside = (inner: DOMRect, outer: DOMRect) =>
        inner.left >= outer.left - 1 &&
        inner.right <= outer.right + 1 &&
        inner.top >= outer.top - 1 &&
        inner.bottom <= outer.bottom + 1;
      const textFits = [
        ...el.querySelectorAll('.ex-summary-bodies td:nth-child(2),.ex-summary-body-label'),
      ].every((cell) => {
        const range = document.createRange();
        range.selectNodeContents(cell);
        return [...range.getClientRects()].every((r) =>
          inside(r, cell.closest('td')!.getBoundingClientRect()),
        );
      });
      const heading = el.querySelector('.ex-summary-system-name h3') as HTMLElement;
      return {
        textFits,
        headingFits: heading.scrollWidth <= heading.clientWidth + 1,
        overflow: document.documentElement.scrollWidth > innerWidth,
        tableOverflow: [...el.querySelectorAll('.ex-summary-scroll')].some(
          (p) => p.scrollWidth > p.clientWidth + 1,
        ),
      };
    });
    expect(result, `${width}x${height}`).toEqual({
      textFits: true,
      headingFits: true,
      overflow: false,
      tableOverflow: false,
    });
    if (width === 1064 && height === 921)
      await page.screenshot({ path: '.tools/explorer-overview-tidy.png' });
  }
});
for (const width of [1904, 1064, 884, 744, 544]) {
  test(`system route discovery markers and horizontal multi-digit positions at ${width}px`, async ({
    page,
  }) => {
    const snapshot = explorerSnapshot(),
      c = snapshot.state.commanders[snapshot.state.active];
    for (const [id, discovered] of [
      [2, true],
      [3, false],
    ]) {
      const name = `Synthetic Waypoint ${id - 1}`;
      c.explorer.systems[String(id)] = { name, address: id };
      c.surface_bodies[`${id}:${name} A`] = {
        body: `${name} A`,
        system: name,
        system_address: id,
        explorer_system_key: String(id),
        StarType: 'M',
        DistanceFromArrivalLS: 0,
        WasDiscovered: discovered,
        scanned_at: new Date().toISOString(),
      };
    }
    await page.setViewportSize({ width, height: 921 });
    await page.addInitScript(installFixtureBridge, {
      snapshot,
      reportFunction: fixtureReport.toString(),
    });
    await page.addInitScript(installExplorerBridge);
    await page.goto('/');
    await page
      .getByRole('navigation', { name: 'Main navigation' })
      .getByRole('button', { name: 'Explorer', exact: true })
      .click();
    const route = page.getByRole('region', { name: 'Upcoming route systems' });
    await expect(
      route.getByLabel('Arrival star: Previously discovered', { exact: true }),
    ).toHaveCount(1);
    await expect(
      route.getByLabel('Arrival star: Not previously discovered', { exact: true }),
    ).toHaveCount(1);
    await expect(
      route.getByLabel('Arrival star: Prior discovery unknown', { exact: true }),
    ).toHaveCount(32);
    for (const number of ['10', '11', '35']) {
      const step = route.locator('.ex-summary-step').filter({ hasText: new RegExp(`^${number}$`) });
      await step.scrollIntoViewIfNeeded();
      expect(
        await step.evaluate((el) => {
          const text = el.firstChild,
            tops = [];
          for (let i = 0; i < text.textContent.length; i++) {
            const r = document.createRange();
            r.setStart(text, i);
            r.setEnd(text, i + 1);
            tops.push(r.getBoundingClientRect().top);
          }
          const cell = el.closest('td').getBoundingClientRect(),
            b = el.getBoundingClientRect();
          return new Set(tops).size === 1 && b.left >= cell.left && b.right <= cell.right;
        }),
      ).toBe(true);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page
      .getByRole('navigation', { name: 'Explorer workspace views' })
      .getByRole('button', { name: 'Active Route', exact: true })
      .click();
    const stops = page.locator('.ex-route-stops');
    await expect(
      stops.getByLabel('Arrival star: Previously discovered', { exact: true }),
    ).toBeVisible();
    await expect(
      stops.getByLabel('Arrival star: Not previously discovered', { exact: true }),
    ).toBeVisible();
    for (const number of ['10', '11']) {
      const cell = stops
        .locator('tbody tr td:first-child')
        .filter({ hasText: new RegExp(`^${number}$`) });
      expect(await cell.evaluate((el) => getComputedStyle(el).whiteSpace)).toBe('nowrap');
    }
  });
}
