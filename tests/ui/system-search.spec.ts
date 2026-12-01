import { test, expect, type Page } from '@playwright/test';
import { fixtureReport, installFixtureBridge } from '../dashboard-fixture.mjs';
import {
  systemSnapshot,
  systemReport,
  systemSpanshReport,
  installSystemFixture,
} from '../system-fixture.mjs';
import { mkdir } from 'node:fs/promises';
async function start(page: Page, options = { spansh: false, external: true }, historySize = 0) {
  const snapshot = systemSnapshot();
  const commander = snapshot.state.commanders[snapshot.state.active];
  for (let i = 0; i < historySize; i++)
    commander.known_systems[`Visited ${i}`] = {
      name: `Visited ${i}`,
      coords: [i % 50, Math.floor(i / 50), 0],
    };
  await page.addInitScript(installFixtureBridge, {
    snapshot,
    reportFunction: fixtureReport.toString(),
  });
  await page.addInitScript(installSystemFixture, {
    reports: Object.fromEntries(
      ['Karama', 'Sirius'].map((name) => [
        name,
        Object.fromEntries(
          ['system', 'stations', 'bodies', 'factions'].map((kind) => [
            kind,
            systemReport(kind, name),
          ]),
        ),
      ]),
    ),
    spanshReport: systemSpanshReport.toString(),
    ...options,
  });
  await page.setViewportSize({ width: 1184, height: 921 });
  await page.goto('/');
  await page.locator('.sidebar').getByRole('button', { name: 'Live Galaxy', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'System Search', exact: true })).toBeVisible();
  if (options.external) await expect(page.locator('.sys-body-list')).toContainText('Karama 1');
}
test('exact lookup renders source-aware intelligence, scoped station/body/faction dialogs and functional clipboard/handoffs', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await start(page);
  await page.getByLabel('Search systems', { exact: true }).fill('Karama');
  await page.getByRole('button', { name: 'Search Systems', exact: true }).click();
  await expect(page.locator('.sys-selected-banner')).toContainText('Karama');
  await expect(page.locator('.sys-stations')).not.toContainText('Wrong-System Station');
  await page
    .getByRole('button', { name: 'Details for Synthetic Galaxy Port', exact: true })
    .click();
  const modal = page.getByRole('dialog', { name: 'Station Details', exact: true });
  await expect(modal).toContainText('422 Ls');
  await expect(modal).toContainText('Observed');
  await modal.getByRole('button', { name: 'Copy system Karama', exact: true }).click();
  expect(await page.evaluate(() => (window as any).__dashboardFixture.copied())).toBe('Karama');
  const center = await modal.evaluate((e) => {
    const r = e.getBoundingClientRect();
    return {
      x: Math.abs(r.x + r.width / 2 - innerWidth / 2),
      y: Math.abs(r.y + r.height / 2 - innerHeight / 2),
    };
  });
  expect(center.x).toBeLessThan(2);
  expect(center.y).toBeLessThan(2);
  await page.keyboard.press('Escape');
  await expect(modal).toHaveCount(0);
  await page.getByRole('button', { name: 'Synthetic Karama Holdings', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Faction Details' })).toContainText('Boom');
  await page.getByRole('button', { name: 'Check HGE Potential' }).click();
  await expect(page.getByLabel('Predicted HGE Candidates reference system')).toHaveValue('Karama');
  await page.locator('.sidebar').getByRole('button', { name: 'Live Galaxy', exact: true }).click();
  await page
    .locator('.sys-body-list')
    .getByRole('button')
    .filter({ hasText: 'Karama 1' })
    .first()
    .click();
  await page.getByRole('button', { name: 'Open in Mining', exact: true }).click();
  await expect(page.getByLabel('Mining reference system')).toHaveValue('Karama');
  await expect(page.getByRole('tab', { name: /^Prospect Locations/ })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.locator('.mining-operations .info-banner')).toContainText(
    'Requested body: Karama 1',
  );
  expect(errors).toEqual([]);
});

test('large visited-system histories keep repeated tab switches responsive and still accept live updates', async ({
  page,
}) => {
  await start(page, { spansh: false, external: true }, 1000);
  for (const destination of ['Dashboard', 'Materials', 'Ships & Builds']) {
    await page.locator('.sidebar').getByRole('button', { name: destination, exact: true }).click();
    const elapsed = await page.evaluate(
      () =>
        new Promise<number>((resolve) => {
          const start = performance.now();
          (
            document.querySelector('.sidebar button[aria-label="Live Galaxy"]') as HTMLButtonElement
          ).click();
          requestAnimationFrame(() =>
            requestAnimationFrame(() => resolve(performance.now() - start)),
          );
        }),
    );
    expect(elapsed, `${destination} → System Search with 1,000 visited systems`).toBeLessThan(1000);
    await expect(page.locator('.sys-selected-banner')).toContainText('Karama');
  }
  await page.evaluate(() => {
    const fixture = (window as any).__dashboardFixture;
    const snapshot = structuredClone(fixture.snapshot());
    snapshot.state.commanders[snapshot.state.active].system.Population = 999999;
    fixture.update(snapshot);
  });
  await expect(page.locator('.sys-selected-banner')).toContainText('999,999');
});
test('advanced filters are sent to the supported backend and newer journal facts cannot pass an older report filter', async ({
  page,
}) => {
  await start(page, { spansh: true, external: true });
  await page.getByRole('button', { name: 'Advanced Filters', exact: true }).click();
  await page.getByLabel('System Power presence').selectOption('Aisling Duval');
  await page.getByLabel('Maximum population', { exact: true }).fill('10000');
  await page.getByRole('button', { name: 'Apply Filters', exact: true }).click();
  await page.getByRole('button', { name: 'Search Systems', exact: true }).click();
  await expect(page.locator('.sys-result')).toHaveCount(20);
  await expect(
    page.getByRole('button', { name: 'Inspect system Karama', exact: true }),
  ).toHaveCount(0);
  const q = await page.evaluate(
    () =>
      (window as any).__systemFixture.calls
        .filter((c: any) => c.name === 'query_spansh' && c.args.search.kind === 'intelligence')
        .at(-1).args.search,
  );
  expect(q.power).toBe('Aisling Duval');
  expect(q.population_max).toBe(10000);
  await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
  await page.getByRole('button', { name: 'Advanced Filters', exact: true }).click();
  await expect(page.getByLabel('System Power presence')).toHaveValue('Any');
  await expect(page.getByLabel('Maximum population', { exact: true })).toHaveValue('');
});
test('nearby pages, service ALL/ANY filters, pad compatibility and missing-data labels remain truthful', async ({
  page,
}) => {
  await start(page, { spansh: true, external: true });
  await page.getByRole('button', { name: 'Search Systems', exact: true }).click();
  await expect(page.locator('.sys-result')).toHaveCount(20);
  await page.getByRole('button', { name: 'Next result rows' }).click();
  await expect(page.locator('.sys-results')).toContainText('Synthetic Sector 20');
  await page.getByRole('button', { name: 'Next 50', exact: true }).click();
  await expect(page.locator('.sys-results')).toContainText('Synthetic Sector 50');
  await page.getByLabel('System Search workflow').selectOption('Stations & Services');
  await page.locator('.sys-services-menu summary').click();
  await page.getByLabel('Raw Material Trader', { exact: true }).check();
  await page.getByLabel('Repair', { exact: true }).check();
  await page.locator('.sys-services-menu summary').click();
  await page.getByRole('button', { name: 'Search Stations', exact: true }).click();
  await expect(page.locator('.sys-result')).toHaveCount(1);
  await expect(page.locator('.sys-result')).toContainText('Karama');
  expect(
    await page.evaluate(
      () =>
        (window as any).__systemFixture.calls
          .filter((c: any) => c.name === 'query_spansh' && c.args.search.kind === 'services')
          .at(-1).args.search.services,
    ),
  ).toEqual(['raw', 'repair']);
  await page.locator('.sys-services-menu summary').click();
  await page.getByLabel('Service matching').selectOption('any');
  await page.locator('.sys-services-menu summary').click();
  await page.getByRole('button', { name: 'Search Stations', exact: true }).click();
  await expect(page.locator('.sys-result')).toHaveCount(2);
  await expect(page.locator('.sys-search-coverage')).toContainText('ANY');
});
test('bookmarks, local notes and itinerary survive reload and isolate another Commander and replay', async ({
  page,
}) => {
  await start(page);
  await page.getByRole('button', { name: 'Bookmark System', exact: true }).click();
  await page.getByLabel('System Search workflow').selectOption('Saved Destinations');
  await page.getByLabel('Note for Karama').fill('Return for engineering');
  await page.reload();
  await page.locator('.sidebar').getByRole('button', { name: 'Live Galaxy', exact: true }).click();
  await expect(page.getByLabel('Note for Karama')).toHaveValue('Return for engineering');
  await page
    .locator('.sys-saved-row')
    .getByRole('button', { name: 'Add to Route', exact: true })
    .click();
  await expect(page.getByRole('dialog', { name: 'Local Destination Itinerary' })).toContainText(
    'Karama',
  );
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    const f = (window as any).__dashboardFixture,
      s = f.snapshot();
    const c = structuredClone(s.state.commanders[s.state.active]);
    c.id = 'OTHER:Live';
    s.state.commanders[c.id] = c;
    s.state.active = c.id;
    f.update(s);
  });
  await page.getByLabel('System Search workflow').selectOption('Saved Destinations');
  await expect(page.locator('.sys-saved-row')).toHaveCount(0);
  await page.evaluate(() => {
    const f = (window as any).__dashboardFixture,
      s = f.snapshot();
    s.demo = true;
    f.update(s);
  });
  await expect(page.locator('.sys-console')).toContainText('external searches are disabled');
  await expect(page.locator('.sys-saved-row')).toHaveCount(0);
});
test('offline cache and consent remain usable and abandoned searches cannot replace a new context', async ({
  page,
}) => {
  await start(page);
  await page.getByLabel('Search systems', { exact: true }).fill('Karama');
  await page.getByRole('button', { name: 'Search Systems', exact: true }).click();
  await expect(page.locator('.sys-result')).toHaveCount(1);
  await page.evaluate(() => {
    (window as any).__systemFixture.fail = true;
  });
  await page.getByRole('button', { name: 'Refresh', exact: true }).first().click();
  await expect(page.locator('.sys-console')).toContainText('Synthetic provider unavailable');
  await expect(page.locator('.sys-selected-banner')).toContainText('Karama');
  const before = await page.evaluate(() => (window as any).__systemFixture.calls.length);
  await page.getByLabel('Local / saved records only', { exact: true }).check();
  await page.getByRole('button', { name: 'Search Systems', exact: true }).click();
  expect(await page.evaluate(() => (window as any).__systemFixture.calls.length)).toBe(before);
  await page.getByLabel('Local / saved records only', { exact: true }).uncheck();
  await page.evaluate(() => {
    const f = (window as any).__systemFixture;
    f.fail = false;
    f.delay = 500;
  });
  await page.getByLabel('Search systems', { exact: true }).fill('Sirius');
  await page.getByRole('button', { name: 'Search Systems', exact: true }).click();
  await page.getByLabel('Search systems', { exact: true }).fill('Karama');
  await page.waitForTimeout(700);
  await expect(page.locator('.sys-selected-banner')).not.toContainText('Sirius');
});
test('all reference layouts and station dialog stay centered, scrollable and free of page overflow', async ({
  page,
}) => {
  await start(page);
  await mkdir('test-results/screenshots/system-search/browser', { recursive: true });
  for (const [width, height] of [
    [1184, 921],
    [1064, 921],
    [1904, 1041],
    [1584, 861],
    [1350, 729],
    [884, 861],
    [744, 961],
    [544, 561],
  ]) {
    await page.setViewportSize({ width, height });
    await page.evaluate(async () => {
      await Promise.all(
        Array.from(document.querySelectorAll('.sys-console img')).map((e) =>
          (e as HTMLImageElement).decode().catch(() => {}),
        ),
      );
      await new Promise(requestAnimationFrame);
    });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    if ([1184, 1064, 1904].includes(width))
      await page.screenshot({
        path: `test-results/screenshots/system-search/browser/main-${width}x${height}.png`,
      });
    await page
      .getByRole('button', { name: 'Details for Synthetic Galaxy Port', exact: true })
      .click();
    const modal = page.getByRole('dialog', { name: 'Station Details', exact: true });
    expect(
      await modal.evaluate((e) => {
        const r = e.getBoundingClientRect(),
          footer = e.querySelector('footer')!.getBoundingClientRect();
        return (
          r.left >= 0 &&
          r.right <= innerWidth &&
          footer.bottom <= innerHeight &&
          Math.abs(r.x + r.width / 2 - innerWidth / 2) < 2 &&
          Math.abs(r.y + r.height / 2 - innerHeight / 2) < 2
        );
      }),
    ).toBe(true);
    if ([1184, 1064, 1904].includes(width))
      await page.screenshot({
        path: `test-results/screenshots/system-search/browser/station-${width}x${height}.png`,
      });
    await page.keyboard.press('Escape');
  }
});
test('Ships Studio exact module handoff opens integrated Outfitting and retains the pending build', async ({
  page,
}) => {
  await start(page);
  await page
    .locator('.sidebar')
    .getByRole('button', { name: 'Ships & Builds', exact: true })
    .click();
  await page.getByRole('button', { name: 'Build Planner', exact: true }).click();
  await page.getByLabel('Build preset').selectOption('Trading');
  await page.getByLabel('Build name', { exact: true }).fill('Synthetic retained draft');
  await page.getByRole('button', { name: 'Configure Frame shift drive', exact: true }).click();
  await page.getByRole('button', { name: 'Find Where To Buy', exact: false }).click();
  await expect(page.getByLabel('System Search workflow')).toHaveValue('Outfitting');
  await expect(page.locator('.component-table tbody tr')).toHaveCount(1);
  await expect(page.getByLabel('System Search landing pad')).not.toHaveValue('Any');
  await page.getByRole('button', { name: 'Return to Ships & Builds', exact: true }).click();
  await expect(page.getByLabel('Build name', { exact: true })).toHaveValue(
    'Synthetic retained draft',
  );
  await expect(
    page.getByRole('dialog', { name: 'Module Configuration', exact: true }),
  ).toBeVisible();
});
