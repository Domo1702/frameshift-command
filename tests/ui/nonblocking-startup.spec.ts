import { expect, test, type Page } from '@playwright/test';
import { fixtureReport, fixtureSnapshot, installFixtureBridge } from '../dashboard-fixture.mjs';
import type { StartupPhase } from '../../src/lib/generated/StartupPhase';

async function installStartup(page: Page, phase: StartupPhase) {
  const snapshot = fixtureSnapshot();
  const options = { snapshot, reportFunction: fixtureReport.toString() };
  await page.addInitScript({
    content: `
    (${installFixtureBridge.toString()})(${JSON.stringify(options)});
    (${((initial: StartupPhase) => {
      const api = window.__TAURI_INTERNALS__;
      const original = api.invoke;
      api.invoke = async (name, args) => {
        if (name === 'get_startup_phase') return initial;
        if (name === 'get_snapshot') return new Promise(() => {});
        return original(name, args);
      };
    }).toString()})(${JSON.stringify(phase)});
  `,
  });
}

test('navigation and settings work while storage and the archive snapshot are pending', async ({
  page,
}) => {
  await installStartup(page, 'opening_storage');
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  const settings = nav.getByRole('button', { name: 'Settings', exact: true });
  await expect(settings).toBeVisible({ timeout: 5000 });
  await settings.click();
  await expect(settings).toHaveAttribute('aria-current', 'page');
  const navigationCommitMs = await page.evaluate(() => performance.now());
  await expect(page.getByRole('heading', { name: 'Settings' })).toHaveCount(0);

  await page.evaluate(() => window.__dashboardFixture.startup('loading_cache'));
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();
  await page.getByRole('button', { name: 'Display & Replay', exact: true }).click();
  await page.getByRole('button', { name: /^Interface/ }).click();
  await page.getByRole('combobox', { name: 'Interface text size' }).selectOption('large');
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('qa:preference:ui:frameshift-ui-v1')))
    .toContain('"textSize":"large"');

  await page.evaluate(() => window.__dashboardFixture.startup('ready'));
  await nav.getByRole('button', { name: 'Explorer', exact: true }).click();
  await expect(nav.getByRole('button', { name: 'Explorer', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await settings.click();
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible();

  const paints = await page.evaluate(() =>
    performance.getEntriesByType('paint').map(({ name, startTime }) => ({ name, startTime })),
  );
  await test.info().attach('browser-startup-timings', {
    body: JSON.stringify({ navigationCommitMs, paints }),
    contentType: 'application/json',
  });
});

test('a failed database initialization gives a recovery message and keeps navigation available', async ({
  page,
}) => {
  await installStartup(page, 'error');
  await page.goto('/');
  await expect(
    page.getByRole('alert').filter({ hasText: 'Could not open local data' }),
  ).toBeVisible();
  const settings = page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'Settings', exact: true });
  await settings.click();
  await expect(settings).toHaveAttribute('aria-current', 'page');
});

test('live readiness is shown independently from journal archive progress and errors', async ({
  page,
}) => {
  const snapshot = fixtureSnapshot();
  snapshot.connection = {
    status: 'Watching',
    archive: {
      phase: 'Indexing',
      job: 1,
      scope: 'All',
      discovered: 34,
      examined: 7,
      committed_bytes: 4096,
      bytes_per_second: 1024,
      failed_files: 0,
      targeted: false,
      projected: false,
    },
  };
  await page.addInitScript({
    content: `(${installFixtureBridge.toString()})(${JSON.stringify({
      snapshot,
      reportFunction: fixtureReport.toString(),
    })});`,
  });
  await page.goto('/');
  await expect(page.getByText('Live connected', { exact: true })).toBeVisible();
  await expect(page.getByText('Importing archive', { exact: true })).toBeVisible();
  await page.evaluate(() => {
    const snapshot = window.__dashboardFixture.snapshot();
    snapshot.connection.archive = {
      ...snapshot.connection.archive!,
      phase: 'Degraded',
      examined: 34,
      failed_files: 1,
      projected: true,
      error: 'Synthetic archive read error',
    };
    window.__dashboardFixture.update(snapshot);
  });
  await expect(page.getByText('Archive partial', { exact: true })).toBeVisible();
  await expect(page.getByText('Live connected', { exact: true })).toBeVisible();
});
