import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { explorerSnapshot, installExplorerBridge } from '../explorer-fixture.mjs';
import { installBridge } from '../fixture-bridge';

test('Explorer opens one history page and exports the entire filtered selection on demand', async ({
  page,
}) => {
  const snapshot = Object.assign(explorerSnapshot(), {
    explorerHistory: Array.from({ length: 75 }, (_, index) => ({
      id: String(index),
      event: index % 2 === 0 ? 'FSDJump' : 'ScanOrganic',
      timestamp: '2026-12-09T12:00:00Z',
      system: `${index % 2 === 0 ? 'ÉLITE' : 'Other'} ${index}`,
      body: '',
      species: '',
      name: '',
      region: '',
    })),
  });
  await installBridge(page, snapshot);
  await page.addInitScript(installExplorerBridge);
  await page.goto('/');
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'Explorer', exact: true })
    .click();
  await page.getByRole('button', { name: 'History & Discoveries', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Exploration History & Discoveries' });
  await expect(dialog.getByRole('row')).toHaveCount(31);
  await expect(dialog.getByText('75 observations')).toBeVisible();
  await expect(dialog.getByText('ÉLITE 0', { exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Next', exact: true }).click();
  await expect(dialog.getByText('ÉLITE 30', { exact: true })).toBeVisible();
  await expect(dialog.getByText('ÉLITE 0', { exact: true })).toHaveCount(0);

  await dialog.getByRole('textbox', { name: /search exploration history/i }).fill('élite');
  await expect(dialog.getByText('38 observations')).toBeVisible();
  await expect(dialog.getByRole('row')).toHaveCount(31);
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          window.__dashboardFixture.calls.filter((call) => call.name === 'explorer_history').length,
      ),
    )
    .toBe(0);

  const downloaded = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Export filtered CSV' }).click();
  const file = await downloaded;
  expect(file.suggestedFilename()).toBe('frameshift-explorer-history.csv');
  const csv = await readFile(await file.path(), 'utf8');
  expect(csv).toContain('ÉLITE 74');
  expect(csv).not.toContain('Other 73');
  expect(csv.trim().split(/\r?\n/)).toHaveLength(39);
});
