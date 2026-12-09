import { test, expect, type Page } from '@playwright/test';
import { installBridge } from '../fixture-bridge';
import { mkdirSync } from 'node:fs';
import { powerplaySnapshot, installPowerplayBridge } from '../powerplay-fixture.mjs';
import { installVaultBridge } from '../powerplay-intelligence-fixture.mjs';
async function open(page: Page) {
  await installBridge(page, powerplaySnapshot());
  await page.addInitScript(installPowerplayBridge);
  await page.addInitScript(installVaultBridge);
  await page.goto('/');
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'Powerplay', exact: true })
    .click();
  await page
    .getByRole('navigation', { name: 'Powerplay workspace views' })
    .getByRole('button', { name: 'Intelligence', exact: true })
    .click();
}
async function enable(page: Page) {
  await page.locator('.pp-intelligence-preferences summary').click();
  await page.getByRole('checkbox', { name: 'Enable EliteHub community data' }).check();
  await expect(
    page.getByRole('button', { name: 'Inspect community Synthetic Anchor' }),
  ).toBeVisible();
}
test('consent, real-data structure, contradictions, selection, copy, filters and pagination', async ({
  page,
}) => {
  await open(page);
  expect(await page.evaluate(() => window.__vaultFixture.calls.length)).toBe(0);
  await enable(page);
  await expect(page.locator('.pp-note')).toContainText('25 reports per page');
  await expect(page.locator('.pp-vault-layout')).toContainText('Sources disagree');
  await page
    .locator('.pp-vault-layout')
    .getByRole('button', { name: 'Copy system Synthetic Anchor' })
    .first()
    .click();
  expect(await page.evaluate(() => window.__dashboardFixture.copied())).toBe('Synthetic Anchor');
  await page.getByRole('button', { name: 'Inspect community Synthetic Other' }).click();
  await expect(page.locator('.pp-vault-layout')).toContainText('24.0 LY');
  await page.getByRole('button', { name: 'Copy coordinates 24, 0, 0' }).click();
  expect(await page.evaluate(() => window.__dashboardFixture.copied())).toBe('24, 0, 0');
  await page.getByRole('button', { name: 'Refresh system data', exact: true }).click();
  await expect
    .poll(() =>
      page.evaluate(() =>
        window.__vaultFixture.calls.some(
          (c) => c.args?.search.system === 'Synthetic Other' && c.args.refresh,
        ),
      ),
    )
    .toBe(true);
  await page.getByRole('button', { name: 'Next provider page' }).click();
  await expect(
    page.getByRole('button', { name: 'Inspect community Synthetic Next Page' }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'First page', exact: true }).click();
  await page.getByLabel('Controlling Power', { exact: true }).selectOption('Jerome Archer');
  await page.getByRole('button', { name: 'Search community systems' }).click();
  await expect(
    page.getByRole('button', { name: 'Inspect community Synthetic Anchor' }),
  ).toHaveCount(0);
  await expect(
    page.getByRole('button', { name: 'Inspect community Synthetic Other' }),
  ).toBeVisible();
  await expect(page.getByLabel('Vulnerability', { exact: true })).toBeDisabled();
});
test('provider schema/auth/rate/offline errors, cache labels, cache clear and settings restart', async ({
  page,
}) => {
  await open(page);
  await enable(page);
  for (const [mode, message] of [
    ['schema', 'schema changed'],
    ['auth', 'optional API key'],
    ['limited', 'usage limit'],
    ['offline', 'offline or timed out'],
  ]) {
    await page.evaluate((m) => {
      window.__vaultFixture.mode = m;
    }, mode);
    await page.getByRole('button', { name: 'Refresh reports', exact: true }).click();
    await expect(page.locator('.pp-intelligence').getByRole('alert')).toContainText(message);
    await expect(page.locator('.pp-note')).toContainText(
      'Refresh failed; previously retrieved reports retained.',
    );
    await expect(page.locator('.pp-note')).toContainText(message);
  }
  await page.evaluate(() => {
    window.__vaultFixture.mode = 'cached';
  });
  await page.getByRole('button', { name: 'Refresh reports', exact: true }).click();
  await expect(page.locator('.pp-intelligence')).toContainText('Cached community reports');
  await expect(page.locator('.pp-note')).toContainText('Previously retrieved EliteHub reports');
  await page.getByRole('checkbox', { name: 'Automatic Powerplay refresh' }).uncheck();
  await page.getByLabel('Powerplay search radius', { exact: true }).selectOption('500');
  await page.reload();
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'Powerplay', exact: true })
    .click();
  await expect(page.getByRole('heading', { name: 'Commander Powerplay status' })).toBeVisible();
  await page.locator('.pp-intelligence-preferences summary').click();
  await expect(
    page.getByRole('checkbox', { name: 'Automatic Powerplay refresh' }),
  ).not.toBeChecked();
  await expect(page.getByLabel('Powerplay search radius', { exact: true })).toHaveValue('500');
  await page.getByRole('button', { name: 'Clear Powerplay community cache' }).click();
  await expect(page.locator('.pp-intelligence')).toContainText('2 cached searches cleared');
  await page.getByRole('checkbox', { name: 'Enable EliteHub community data' }).uncheck();
  await expect(page.locator('.pp-coverage')).toContainText('Community data disabled');
});
test('obsolete search, system changes and replay cannot display another context', async ({
  page,
}) => {
  await open(page);
  await enable(page);
  await page.evaluate(() => {
    window.__vaultFixture.delay = 800;
  });
  await page.getByRole('button', { name: 'Refresh reports', exact: true }).click();
  await page.evaluate(() => {
    const f = window.__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active!];
    c.system = { StarSystem: 'Synthetic Beta', SystemAddress: 9, StarPos: [100, 0, 0] };
    c.powerplay!.revision++;
    f.update(s);
  });
  await expect(
    page.getByRole('button', { name: 'Inspect community Synthetic Beta' }),
  ).toBeVisible();
  await expect(
    page.getByRole('button', { name: 'Inspect community Synthetic Anchor' }),
  ).toHaveCount(0);
  await page.evaluate(() => {
    const f = window.__dashboardFixture,
      s = f.snapshot();
    s.demo = true;
    f.update(s);
  });
  await page
    .getByRole('navigation', { name: 'Powerplay workspace views' })
    .getByRole('button', { name: 'Intelligence', exact: true })
    .click();
  await expect(page.locator('.pp-coverage')).toContainText('Replay');
  await expect(page.getByRole('button', { name: 'Inspect community Synthetic Beta' })).toHaveCount(
    0,
  );
});
test('merit updates stay silent while significant Powerplay changes still notify', async ({
  page,
}) => {
  await open(page);
  const notice = page.locator('.unified-notice-layer [data-category=powerplay]');
  await expect(notice).toHaveCount(0);
  await page.evaluate(() => {
    const f = window.__dashboardFixture,
      s = f.snapshot(),
      p = s.state.commanders[s.state.active!].powerplay;
    const t = new Date().toISOString();
    p!.revision++;
    p!.merits = (p!.merits ?? 0) + 50;
    p!.recent.push({
      id: 'fresh-1',
      timestamp: t,
      session: 'synthetic',
      event: 'PowerplayMerits',
      delta: 50,
      total: p!.merits,
      detail: { code: 'reconciled' },
      evidence: {
        classification: 'LIVE_CONFIRMED' as const,
        provider: 'Journal',
        source_id: 'fresh-1',
        observed_at: t,
        retrieved_at: t,
      },
    });
    f.update(s);
  });
  await page.waitForTimeout(400);
  await expect(notice).toHaveCount(0);
  await expect(page.getByText('Powerplay merits updated', { exact: true })).toHaveCount(0);
  await page.evaluate(() => {
    const f = window.__dashboardFixture,
      s = f.snapshot();
    f.update(s);
  });
  await expect(notice).toHaveCount(0);
  await page.evaluate(() => {
    const f = window.__dashboardFixture,
      s = f.snapshot(),
      p = s.state.commanders[s.state.active!].powerplay;
    p!.revision++;
    const row = Object.values(p!.systems).find((r) => r.name === 'Synthetic Anchor')!;
    row.state = 'Fortified';
    row.observed_at = new Date().toISOString();
    row.evidence.classification = 'LIVE_CONFIRMED';
    f.update(s);
  });
  await expect(notice).toContainText('Powerplay system change observed');
  await expect(notice).toHaveClass(/severity-high/);
  await expect(notice).toHaveCount(0, { timeout: 4500 });
});
test('all requested viewports fit without page overflow and retain readable controls', async ({
  page,
}) => {
  await open(page);
  await enable(page);
  await page.locator('.pp-intelligence-preferences summary').click();
  mkdirSync('test-results/screenshots/powerplay-intelligence', { recursive: true });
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
    await expect(page.getByRole('heading', { name: 'Commander Powerplay status' })).toBeVisible();
    const result = await page.locator('.pp-intelligence').evaluate((el) => ({
      overflow: document.documentElement.scrollWidth > innerWidth,
      clipped: [
        ...el.querySelectorAll(
          '.pp-vault-search input,.pp-vault-search select,.pp-vault-search button',
        ),
      ].some((e) => {
        const r = e.getBoundingClientRect();
        return r.left < 0 || r.right > innerWidth + 1;
      }),
      font: parseFloat(getComputedStyle(el.querySelector('td')!).fontSize),
    }));
    expect(result.overflow).toBe(false);
    expect(result.clipped).toBe(false);
    expect(result.font).toBeGreaterThanOrEqual(13);
    await page.screenshot({
      path: `test-results/screenshots/powerplay-intelligence/client-${width}x${height}.png`,
      fullPage: true,
    });
  }
});
