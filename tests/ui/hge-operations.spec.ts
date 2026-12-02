import type { ProviderResult } from '../../src/lib/types';
import { openSettingsGroup } from './settings-fixture';
import { installBridge } from '../fixture-bridge';
import { test, expect, type Page } from '@playwright/test';
import { hgeSnapshot, hgeReport } from '../hge-fixture.mjs';

const nav = (page: Page, name: string) =>
  page.getByRole('navigation').getByRole('button', { name, exact: true });
async function open(page: Page, options: { replay?: boolean; empty?: boolean } = {}) {
  const snapshot = hgeSnapshot();
  snapshot.demo = !!options.replay;
  if (options.empty) snapshot.state.commanders[snapshot.state.active!].signals = {};
  await installBridge(page, snapshot, hgeReport);
  await page.goto('/');
  await nav(page, 'HGE Finder').click();
  await expect(page.getByRole('heading', { name: 'HGE Finder', exact: true })).toBeVisible();
}
async function search(page: Page) {
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.locator('.hge-candidate')).toHaveCount(4);
}
test('current visit signals, original expiry across navigation/restart and jump clearing', async ({
  page,
}) => {
  await open(page);
  await expect(page.locator('.hge-signal')).toHaveCount(2);
  await expect(page.locator('.hge-confirmed')).toContainText('Lifetime unknown');
  await expect(page.locator('.hge-confirmed')).not.toContainText('Expired');
  await page.getByLabel('Include expired observations').check();
  await expect(page.locator('.hge-signal')).toHaveCount(3);
  await expect(page.locator('.hge-confirmed')).toContainText('Expired');
  await page.getByRole('button', { name: 'Details for HGE signal 1' }).click();
  const expiry = await page.getByRole('dialog').locator('dd').nth(5).innerText();
  await page.keyboard.press('Escape');
  await nav(page, 'Materials').click();
  await nav(page, 'HGE Finder').click();
  await page.getByRole('button', { name: 'Details for HGE signal 1' }).click();
  await expect(page.getByRole('dialog').locator('dd').nth(5)).toHaveText(expiry);
  await page.reload();
  await nav(page, 'HGE Finder').click();
  await page.getByRole('button', { name: 'Details for HGE signal 1' }).click();
  await expect(page.getByRole('dialog').locator('dd').nth(5)).toHaveText(expiry);
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    const f = window.__dashboardFixture,
      s = f.snapshot();
    s.state.commanders[s.state.active!].system!.StarSystem = 'New visit';
    f.update(s);
  });
  await expect(page.locator('.hge-signal')).toHaveCount(0);
  await expect(page.locator('.hge-confirmed')).toContainText('No confirmed HGE recorded');
  expect(
    await page.evaluate(
      () =>
        Object.keys(window.__dashboardFixture.snapshot().state.commanders['QA:Live'].signals)
          .length,
    ),
  ).toBe(5);
});
test('candidate evidence, copy, local/provider pagination, honest sorts and contextual details', async ({
  page,
}) => {
  await open(page);
  await search(page);
  const first = page.locator('.hge-candidate').first();
  await expect(first).toContainText('Predicted');
  await expect(first).toContainText('Synthetic Independent Faction');
  await first
    .getByRole('button', { name: 'Copy system Synthetic Candidate 1', exact: true })
    .click();
  await expect(first).toContainText('Copied');
  expect(await page.evaluate(() => window.__dashboardFixture.copied())).toBe(
    'Synthetic Candidate 1',
  );
  await page.getByLabel('Sort HGE candidates').selectOption('distance');
  await expect(page.locator('.hge-candidate').nth(3)).toContainText('Observation age unknown');
  await page.getByRole('button', { name: 'Next HGE cards' }).click();
  await expect(page.locator('.hge-candidate').first()).toContainText('Synthetic Candidate 5');
  await page.getByRole('button', { name: 'Next provider page', exact: true }).click();
  await expect(page.locator('.hge-candidate').first()).toContainText('Synthetic Candidate 51');
  await page.getByLabel('Sort HGE candidates').selectOption('age');
  await page
    .locator('.hge-candidate')
    .first()
    .getByRole('button', { name: 'View details for Synthetic Candidate 51' })
    .click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Matching faction conditions');
  await expect(dialog).toContainText('Retrieved');
  await expect(dialog).toContainText('Observed');
  await page.keyboard.press('Tab');
  expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(
    page.getByRole('button', { name: 'View details for Synthetic Candidate 51' }),
  ).toBeFocused();
  await page.getByRole('button', { name: 'View details for Synthetic Candidate 51' }).click();
  await dialog.getByRole('button', { name: 'Open System Search' }).click();
  await expect(page.getByRole('heading', { name: 'System Search', exact: true })).toBeVisible();
  await expect(page.getByLabel('Search systems')).toHaveValue('Synthetic Candidate 51');
});
test('radius/manual reference persistence, provider errors and obsolete search protection', async ({
  page,
}) => {
  await open(page);
  await page.getByLabel('Predicted HGE Candidates radius').selectOption('500');
  await page.getByLabel('Predicted HGE Candidates reference system').fill('Sol');
  await search(page);
  await page.reload();
  await nav(page, 'HGE Finder').click();
  await expect(page.getByLabel('Predicted HGE Candidates radius')).toHaveValue('500');
  await expect(page.getByLabel('Predicted HGE Candidates reference system')).toHaveValue('Sol');
  await expect(page.locator('.hge-candidate')).toHaveCount(4);
  await page.evaluate(() => (window.__dashboardFixture.failSearch = true));
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Synthetic provider error');
  await expect(page.locator('.hge-candidate')).toHaveCount(4);
  await page.evaluate(() => {
    window.__dashboardFixture.failSearch = false;
    const original = window.__TAURI_INTERNALS__.invoke;
    window.__TAURI_INTERNALS__.invoke = async (
      name: string,
      args: Record<string, unknown> = {},
    ) => {
      const everything = (args.search as { category?: string } | undefined)?.category === 'All';
      if (name === 'query_spansh' && everything) await new Promise((r) => setTimeout(r, 900));
      const report = (await original(name, args)) as ProviderResult;
      return name === 'query_spansh' && everything
        ? {
            ...report,
            data: {
              ...report.data,
              results: (report.data.results as Record<string, unknown>[]).map((r) => ({
                ...r,
                name: 'Obsolete request result',
              })),
            },
          }
        : report;
    };
  });
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await page.getByLabel('Predicted HGE Candidates reference system').fill('Deciat');
  await page.getByLabel('Predicted HGE Candidates reference system').fill('Sol');
  await page.waitForTimeout(1100);
  // Returning to the old context must not revive an abandoned request.
  await expect(
    page.getByRole('region', { name: 'Predicted HGE Candidates', exact: true }),
  ).toHaveAttribute('aria-busy', 'false');
  await expect(page.locator('.hge-result-context')).toContainText('Sol');
  await expect(page.locator('.hge-results')).not.toContainText('Obsolete request result');
  await page.getByRole('button', { name: 'Use current HGE system' }).click();
  await expect(page.locator('.hge-search')).toContainText('Following journal: Karama');
});
test('replay disables external search and avoids live confirmation styling', async ({ page }) => {
  await open(page, { replay: true });
  await expect(page.locator('.hge-hero')).toContainText('Simulated replay');
  await expect(page.getByRole('button', { name: 'Search', exact: true })).toBeDisabled();
  await expect(page.locator('.hge-signal.is-confirmed')).toHaveCount(0);
  expect(
    await page.evaluate(
      () => window.__dashboardFixture.calls.filter((c: any) => c.name === 'query_spansh').length,
    ),
  ).toBe(0);
});

test('Commander sessions and consent remain isolated; clipboard failures are visible', async ({
  page,
}) => {
  await open(page);
  await search(page);
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async () => {
          throw Error('denied');
        },
      },
    });
  });
  await page
    .locator('.hge-candidate')
    .first()
    .getByRole('button', { name: 'Copy system Synthetic Candidate 1', exact: true })
    .click();
  await expect(page.locator('.hge-candidate').first()).toContainText('Clipboard unavailable');
  await page.evaluate(() => {
    const f = window.__dashboardFixture,
      s = f.snapshot();
    s.state.commanders['QA:Other'] = {
      ...structuredClone(s.state.commanders[s.state.active!]),
      id: 'QA:Other',
      name: 'OTHER SYNTHETIC CMDR',
      signals: {},
    };
    f.update(s);
  });
  await page.getByLabel('Commander profile').selectOption('QA:Other');
  await expect(page.locator('.hge-candidate')).toHaveCount(0);
  await expect(page.locator('.hge-signal')).toHaveCount(0);
  await page.getByLabel('Commander profile').selectOption('QA:Live');
  await expect(page.locator('.hge-candidate')).toHaveCount(4);
  await nav(page, 'Settings').click();
  // The actual Settings consent switch is covered here, rather than just mocking an enabled prop.
  await openSettingsGroup(page, 'Providers & Privacy', 'Spansh');
  await page.getByLabel('Allow Spansh nearby searches').uncheck();
  await nav(page, 'HGE Finder').click();
  await expect(page.getByRole('button', { name: 'Search', exact: true })).toBeDisabled();
  await expect(page.locator('.hge-search')).toContainText('Spansh searches are off');
  await expect(page.locator('.hge-candidate')).toHaveCount(4);
});
test('empty signals and empty provider coverage remain distinct', async ({ page }) => {
  await open(page, { empty: true });
  await expect(page.locator('.hge-confirmed')).toContainText('Unrecorded signals may still exist');
  await page.evaluate(() => {
    const invoke = window.__TAURI_INTERNALS__.invoke;
    window.__TAURI_INTERNALS__.invoke = async (n: string, a: Record<string, unknown> = {}) => {
      const r = (await invoke(n, a)) as ProviderResult;
      return n === 'query_spansh' &&
        (a.search as { category?: string } | undefined)?.category === 'All'
        ? { ...r, data: { count: 0, results: [] } }
        : r;
    };
  });
  await page.getByRole('button', { name: 'Search', exact: true }).click();
  await expect(page.locator('.hge-results')).toContainText('No matching reported candidates');
});
test('eight supported layouts keep controls and centered dialogs within the viewport', async ({
  page,
}) => {
  await open(page);
  await search(page);
  for (const [width, height] of [
    [1200, 960],
    [1080, 960],
    [1920, 1080],
    [1600, 900],
    [1366, 768],
    [900, 900],
    [760, 1000],
    [560, 600],
  ]) {
    await page.setViewportSize({ width, height });
    await page.locator('main').evaluate((el) => (el.scrollTop = 0));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(
      await page.locator('.hge-operations').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    ).toBe(true);
    const clipped = await page.locator('.hge-operations').evaluate((el) =>
      Array.from(el.querySelectorAll('button,input,select'))
        .filter((e) => {
          const r = e.getBoundingClientRect();
          return (
            r.width > 0 &&
            (r.left < 0 ||
              r.right > document.documentElement.clientWidth + 1 ||
              e.scrollWidth > e.clientWidth + 2)
          );
        })
        .map((e) => e.getAttribute('aria-label') || e.textContent),
    );
    expect(clipped).toEqual([]);
    await page.screenshot({
      path: `test-results/screenshots/hge-operations/browser-${width}x${height}.png`,
    });
    await page.getByRole('button', { name: 'View details for Synthetic Candidate 1' }).click();
    const box = await page.getByRole('dialog').boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    expect(box!.y + box!.height).toBeLessThanOrEqual(height);
    expect(
      await page.getByRole('dialog').evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    ).toBe(true);
    await page.screenshot({
      path: `test-results/screenshots/hge-operations/browser-details-${width}x${height}.png`,
    });
    await page.keyboard.press('Escape');
  }
});
