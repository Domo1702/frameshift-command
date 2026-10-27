import { test, expect, type Page } from '@playwright/test';
import { fixtureReport, installFixtureBridge } from '../dashboard-fixture.mjs';
import { explorerSnapshot, installExplorerBridge } from '../explorer-fixture.mjs';
import { installExobiologyBridge } from '../exobiology-fixture.mjs';
async function open(page: Page) {
  await page.addInitScript(installFixtureBridge, {
    snapshot: explorerSnapshot(),
    reportFunction: fixtureReport.toString(),
  });
  await page.addInitScript(installExplorerBridge);
  await page.addInitScript(installExobiologyBridge);
  await page.goto('/');
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'Explorer', exact: true })
    .click();
  await page.getByRole('button', { name: 'Detailed analysis', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Exobiology Intelligence', exact: true }),
  ).toBeVisible();
}
const panel = (page: Page) => page.locator('.ex-intelligence-analysis');
async function consent(page: Page) {
  await page.getByRole('button', { name: 'Explorer notification settings' }).click();
  await page.getByRole('checkbox', { name: 'Allow Canonn read-only system lookups' }).check();
  await page.keyboard.press('Escape');
  await expect(page.locator('.ex-intelligence-source-status')).toContainText('reports loaded');
}
test('body analysis, classification, copy and in-app target stay inside Explorer and survive restart', async ({
  page,
}) => {
  await open(page);
  expect(await page.evaluate(() => (window as any).__biologyFixture.calls.length)).toBe(0);
  await page.getByRole('button', { name: 'Analyse Synthetic Alpha 2', exact: true }).click();
  await expect(panel(page)).toContainText('Synthetic Alpha 2');
  await expect(panel(page)).toContainText('First footfall · Unverified');
  await expect(panel(page)).toContainText('Potential first-logged bonus');
  await expect(panel(page)).not.toContainText('First Footfall Likely');
  await page
    .getByRole('group', { name: 'Exobiology evidence filters' })
    .getByRole('button', { name: /^Predicted/ })
    .click();
  await expect(page.locator('.ex-intelligence-table')).toContainText('Predicted');
  const recommendation = page.locator('.ex-intelligence-recommendation');
  await recommendation.getByRole('button', { name: 'Copy body Synthetic Alpha 1' }).click();
  expect(await page.evaluate(() => (window as any).__dashboardFixture.copied())).toBe(
    'Synthetic Alpha 1',
  );
  await recommendation.getByRole('button', { name: 'Set as Next Target' }).click();
  await expect(recommendation).toContainText('Selected In-App Target');
  await page.reload();
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'Explorer', exact: true })
    .click();
  await expect(recommendation).toContainText('In-app target: Synthetic Alpha 1');
  await expect(
    page
      .getByRole('group', { name: 'Exobiology evidence filters' })
      .getByRole('button', { name: /^Predicted/ }),
  ).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Switch / Manage Route' }).click();
  await expect(page.getByRole('heading', { name: 'Route Stops (35)' })).toBeVisible();
});
test('provider consent, community provenance, timeouts, stale cache and cache clearing are honest', async ({
  page,
}) => {
  await open(page);
  await consent(page);
  await page
    .getByRole('group', { name: 'Exobiology evidence filters' })
    .getByRole('button', { name: /^Known/ })
    .click();
  const table = page.locator('.ex-intelligence-table');
  await expect(table).toContainText('Known from Community');
  await page.getByRole('button', { name: 'Analyse Synthetic Alpha 2', exact: true }).click();
  await expect(panel(page)).toContainText('190 K'); // Journal temperature wins over provider 350 K.
  await expect(panel(page)).toContainText('Unverified');
  await page.locator('.ex-data-sources summary').click();
  await page.evaluate(() => {
    (window as any).__biologyFixture.mode = 'offline';
  });
  await page.getByRole('button', { name: 'Refresh community data' }).click();
  await expect(page.locator('.ex-data-sources')).toContainText('timed out');
  await expect(table).toContainText('Known from Community'); // Existing report retained on failure.
  await page.evaluate(() => {
    (window as any).__biologyFixture.mode = 'cached';
  });
  await page.getByRole('button', { name: 'Refresh community data' }).click();
  await expect(page.locator('.ex-data-sources')).toContainText('stale community cache');
  await page.getByRole('button', { name: 'Explorer notification settings' }).click();
  await page
    .getByRole('checkbox', { name: 'Automatically refresh community data on arrival' })
    .uncheck();
  await page.getByRole('button', { name: 'Clear exobiology community cache' }).click();
  await expect(page.getByRole('dialog')).toContainText('Canonn cache cleared');
  await page.keyboard.press('Escape');
  await expect(table).not.toContainText('Known from Community');
  await page.getByRole('button', { name: 'Explorer notification settings' }).click();
  await page.getByRole('checkbox', { name: 'Allow Canonn read-only system lookups' }).uncheck();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Refresh community data' })).toBeDisabled();
});
test('live samples promote species evidence and system changes remove old bodies and recommendations', async ({
  page,
}) => {
  await open(page);
  await page.getByRole('button', { name: 'Analyse Synthetic Alpha 2', exact: true }).click();
  await page.evaluate(() => {
    const f = (window as any).__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active];
    c.explorer.organics.new = {
      id: 'new',
      system_key: '1',
      body_id: 2,
      Species: '$Codex_Ent_Stratum_07_Name;',
      Genus: '$Codex_Ent_Stratum_Genus_Name;',
      complete: false,
    };
    c.explorer.revision++;
    f.update(s);
  });
  await expect(panel(page)).toContainText('Species Confirmed');
  await page.evaluate(() => {
    const f = (window as any).__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active];
    c.explorer.current_system = '2';
    c.explorer.revision++;
    c.system = { StarSystem: 'Synthetic Beta', SystemAddress: 2 };
    f.update(s);
  });
  await expect(page.locator('.ex-intelligence-layout')).not.toContainText('Synthetic Alpha 2');
  await expect(page.locator('.ex-intelligence-table')).not.toContainText('Species Confirmed');
  await expect(page.locator('.ex-intelligence-recommendation')).toContainText(
    'No outstanding biological target',
  );
});
test('intelligence remains accessible at every required client size with no clipped controls', async ({
  page,
}) => {
  await open(page);
  await consent(page);
  await page.getByRole('button', { name: 'Analyse Synthetic Alpha 2', exact: true }).click();
  for (const [width, height] of [
    [1064, 921],
    [884, 861],
    [744, 961],
    [1350, 729],
    [1584, 861],
    [1904, 1041],
    [1064, 1881],
    [544, 561],
  ]) {
    await page.setViewportSize({ width, height });
    await page.locator('.ex-overview-v2').scrollIntoViewIfNeeded();
    const geometry = await page.locator('.ex-overview-v2').evaluate((el) => ({
      overflow: document.documentElement.scrollWidth > innerWidth,
      tableOverflow:
        el.querySelector('.ex-intelligence-scroll')!.scrollWidth >
        el.querySelector('.ex-intelligence-scroll')!.clientWidth + 1,
      clipped: [...el.querySelectorAll('button,select')]
        .filter((e) => e.scrollWidth > e.clientWidth + 2)
        .map((e) => e.textContent),
    }));
    expect(geometry, `${width}×${height}`).toEqual({
      overflow: false,
      tableOverflow: false,
      clipped: [],
    });
    await expect(page.getByRole('heading', { name: 'Route Progress' })).toBeAttached();
    await panel(page)
      .getByRole('heading', { name: 'Synthetic Alpha 2', exact: true })
      .scrollIntoViewIfNeeded();
    await expect(
      panel(page).getByRole('heading', { name: 'Synthetic Alpha 2', exact: true }),
    ).toBeInViewport();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({
      path: `docs/screenshots/exobiology-intelligence/client-${width}x${height}.png`,
      fullPage: true,
    });
  }
});
