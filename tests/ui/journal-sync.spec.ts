import { expect, test, type Page } from '@playwright/test';
import { fixtureReport, fixtureSnapshot, installFixtureBridge } from '../dashboard-fixture.mjs';
import type { Snapshot } from '../../src/lib/types';
import type { ArchiveProgress } from '../../src/lib/generated/ArchiveProgress';
import type { JournalSettings } from '../../src/lib/generated/JournalSettings';
import type { JournalSettingsChange } from '../../src/lib/generated/JournalSettingsChange';
import type { LocalizationSnapshot } from '../../src/lib/generated/LocalizationSnapshot';

const initialArchive: ArchiveProgress = {
  phase: 'Discovering',
  scope: 'All',
  job: 1,
  discovered: 12,
  examined: 0,
  committed_bytes: 0,
  bytes_per_second: 0,
  failed_files: 0,
  targeted: false,
  projected: false,
};

async function install(page: Page, locale = 'en-GB') {
  const snapshot: Snapshot = fixtureSnapshot();
  snapshot.connection = {
    status: 'Importing',
    directory: 'C:\\Synthetic\\Journals',
    archive: initialArchive,
  };
  await page.addInitScript({
    content: `
      (${installFixtureBridge.toString()})(${JSON.stringify({
        snapshot,
        reportFunction: fixtureReport.toString(),
      })});
      (${((localization: LocalizationSnapshot) => {
        const key = 'qa:journal-archive';
        const stored = JSON.parse(localStorage.getItem(key) ?? 'null') as JournalSettings | null;
        const current = stored ?? {
          profile: 'Balanced',
          scope: 'All',
          auto_resume: true,
          paused: false,
        };
        const fixture = window.__dashboardFixture;
        const loaded = fixture.snapshot();
        if (loaded.connection.archive) {
          loaded.connection.archive.scope = current.scope;
          if (current.paused || !current.auto_resume) loaded.connection.archive.phase = 'Paused';
        }
        fixture.update(loaded);
        const api = window.__TAURI_INTERNALS__;
        const invoke = api.invoke;
        api.invoke = async (name, args) => {
          if (name === 'get_localization') return localization;
          if (name === 'get_journal_settings') return { ...current };
          if (name !== 'update_journal_settings') return invoke(name, args);
          const change = args?.change as JournalSettingsChange;
          fixture.calls.push({ name, args: { change } });
          if (sessionStorage.getItem('fail-journal-save'))
            throw new Error('Synthetic save failure');
          const value = fixture.snapshot();
          const archive = value.connection.archive;
          if (!archive) throw new Error('No synthetic archive');
          switch (change.action) {
            case 'Configure': {
              const { profile, scope, auto_resume } = change;
              if (archive.scope !== scope) {
                archive.job++;
                archive.scope = scope;
                archive.phase = 'Discovering';
              }
              Object.assign(current, { profile, scope, auto_resume });
              break;
            }
            case 'Pause':
              current.paused = true;
              archive.phase = 'Paused';
              break;
            case 'Resume':
              current.paused = false;
              archive.phase = 'Indexing';
              break;
            case 'Retry':
              archive.phase = 'Retrying';
              break;
          }
          localStorage.setItem(key, JSON.stringify(current));
          // Keep the command acknowledgement and the worker publication separate.
          setTimeout(() => fixture.update(value), 80);
          return { ...current };
        };
      }).toString()})(${JSON.stringify({
        revision: 1,
        preferences: {
          applicationMode: 'manual',
          applicationLocale: locale,
          speechMode: 'application',
          speechLocale: 'en-GB',
        },
        preferredLocale: locale,
        applicationLocale: locale,
        speechLocale: 'en-GB',
        supertonicCode: 'en',
        speechImplemented: true,
        preview: false,
      } satisfies LocalizationSnapshot)});
    `,
  });
  await page.goto('/');
}

async function publish(
  page: Page,
  patch: Partial<ArchiveProgress>,
  live: Partial<Snapshot['connection']> = {},
) {
  await page.evaluate(
    ({ patch, live }) => {
      const snapshot = window.__dashboardFixture.snapshot();
      Object.assign(snapshot.connection, live);
      if (snapshot.connection.archive) Object.assign(snapshot.connection.archive, patch);
      window.__dashboardFixture.update(snapshot);
    },
    { patch, live },
  );
}

test('discloses scoped coverage and live status without taking over navigation', async ({
  page,
}) => {
  await install(page);
  const journal = page.locator('.journal-sync');
  const summary = journal.locator('summary');
  await expect(summary).toContainText('Live initializing');
  await expect(summary).toContainText('Discovering journals');
  await summary.focus();
  await page.keyboard.press('Enter');
  await expect(journal).toHaveAttribute('open', '');
  await expect(journal.getByText('Journal files discovered')).toBeVisible();
  await expect(journal.getByText('12', { exact: true })).toBeVisible();
  await expect(journal.getByText('Cached data').first()).toBeVisible();
  await expect(journal.getByRole('progressbar')).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await publish(
    page,
    {
      phase: 'Indexing',
      discovered: 43,
      examined: 7,
      committed_bytes: 4096,
      bytes_per_second: 1024,
    },
    { status: 'Watching', live_idle: false, last_sync: '2026-12-09T12:15:00Z' },
  );
  await expect(summary).toContainText('Live connected');
  await expect(summary).toContainText('Importing archive');
  await expect(journal.getByText('43', { exact: true })).toBeVisible();
  await expect(journal.getByText('4,096', { exact: true })).toBeVisible();
  await expect(journal.getByText('1,024', { exact: true })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath('j4-sync-details.png') });

  await page.evaluate(() => {
    let index = 0;
    const timer = window.setInterval(() => {
      const fixture = window.__dashboardFixture;
      const snapshot = fixture.snapshot();
      const archive = snapshot.connection.archive;
      if (archive) archive.discovered = 40_000 + index;
      fixture.update(snapshot);
      if (++index === 36) window.clearInterval(timer);
    }, 24);
  });
  await expect(journal.getByText(/^40,0\d\d$/)).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  const settings = nav.getByRole('button', { name: 'Settings', exact: true });
  await settings.focus();
  await page.keyboard.press('Enter');
  await expect(settings).toHaveAttribute('aria-current', 'page');
  await expect(journal.getByText('40,035', { exact: true })).toBeVisible();
  await publish(page, { phase: 'Reconciling' }, { live_idle: true });
  await expect(summary).toContainText('Applying archive history');
  await expect(summary).toContainText('Live idle');
  await publish(page, { phase: 'Ready', projected: true, last_success: '2026-12-09T12:18:00Z' });
  await expect(journal.getByText('Selected scope indexed').first()).toBeVisible();
  await publish(
    page,
    { phase: 'Failed', projected: false, error: 'Synthetic directory error' },
    { status: 'Error' },
  );
  await expect(summary).toContainText('Live unavailable');
  await expect(summary).toContainText('Archive failed');
  await expect(journal.getByText('Synthetic directory error')).toBeVisible();
  await page.evaluate(() => {
    const fixture = window.__dashboardFixture;
    const snapshot = fixture.snapshot();
    snapshot.connection = { status: 'Disconnected' };
    snapshot.state.commanders = {};
    snapshot.state.active = null;
    fixture.update(snapshot);
  });
  await expect(journal.getByText('Unavailable', { exact: true }).first()).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('saves controls only after acknowledgement and resumes across reloads', async ({ page }) => {
  await install(page);
  await publish(
    page,
    { phase: 'Indexing', examined: 2, committed_bytes: 4096 },
    { status: 'Watching' },
  );
  const openSettings = async () => {
    await page
      .getByRole('navigation', { name: 'Main navigation' })
      .getByRole('button', { name: 'Settings', exact: true })
      .click();
    await page.getByRole('button', { name: 'Journal & Performance' }).click();
  };
  await openSettings();
  const panel = page.getByRole('region', { name: 'Journal & Performance' });
  const profile = panel.getByRole('combobox', { name: 'Archive resource profile' });
  const scope = panel.getByRole('combobox', { name: 'History to import' });
  await expect(profile).toHaveValue('Balanced');
  await expect(scope).toHaveValue('All');

  await page.evaluate(() => sessionStorage.setItem('fail-journal-save', '1'));
  await profile.selectOption('Performance');
  await expect(panel.getByRole('alert')).toContainText('Synthetic save failure');
  await expect(profile).toHaveValue('Balanced');
  await page.evaluate(() => sessionStorage.removeItem('fail-journal-save'));
  await profile.selectOption('Eco');
  await expect(profile).toHaveValue('Eco');
  await scope.selectOption('Last30Days');
  await expect(scope).toHaveValue('Last30Days');
  const autoResume = panel.getByRole('checkbox', { name: 'Resume archive automatically' });
  await autoResume.click();
  await expect(autoResume).not.toBeChecked();
  await expect(scope).toHaveValue('Last30Days');
  await panel.getByRole('button', { name: 'Pause archive' }).click();
  await expect(panel.getByRole('status')).toHaveText('Archive paused');
  await expect(panel.getByRole('button', { name: 'Resume archive' })).toBeEnabled();
  await page.screenshot({ path: test.info().outputPath('j4-performance-settings.png') });
  await publish(page, {}, { status: 'Watching', live_idle: false });
  await expect(page.locator('.journal-sync summary')).toContainText('Live connected');
  await expect(page.locator('.journal-sync summary')).toContainText('Archive paused');
  await page.reload();
  await openSettings();
  await expect(profile).toHaveValue('Eco');
  await expect(scope).toHaveValue('Last30Days');
  await expect(autoResume).not.toBeChecked();
  await panel.getByRole('button', { name: 'Resume archive' }).click();
  await expect(panel.getByRole('status')).toHaveText('Importing archive');

  await publish(page, {
    phase: 'Degraded',
    projected: true,
    failed_files: 1,
    error: 'Synthetic archive read error',
  });
  await expect(panel.getByText('Synthetic archive read error')).toBeVisible();
  await page.locator('.journal-sync summary').click();
  await expect(page.locator('.journal-sync').getByText('Partial coverage').first()).toBeVisible();
  await panel.getByRole('button', { name: 'Retry archive errors' }).click();
  await expect(panel.getByRole('status')).toHaveText('Retrying archive');
  await expect(panel.getByText('Synthetic archive read error')).toBeVisible();
  const commands = await page.evaluate(() =>
    window.__dashboardFixture.calls
      .filter((call) => call.name === 'update_journal_settings')
      .map((call) => call.args.change),
  );
  expect(commands).toEqual([{ action: 'Resume' }, { action: 'Retry' }]);
});

test('localizes journal status and coverage at a narrower desktop width', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 900 });
  await install(page, 'de-DE');
  const journal = page.locator('.journal-sync');
  await expect(journal.locator('summary')).toContainText('Journaldateien werden gesucht');
  await journal.locator('summary').click();
  await publish(
    page,
    { phase: 'Indexing', discovered: 40_012, scope: 'Last30Days', from_utc: '2026-11-10' },
    { status: 'Watching' },
  );
  await expect(journal.getByText('40.012', { exact: true })).toBeVisible();
  await expect(journal.getByText(/Letzte 30 Tage/)).toContainText('UTC');
  const bounds = await journal.boundingBox();
  expect(bounds && bounds.x + bounds.width).toBeLessThanOrEqual(820);
});
