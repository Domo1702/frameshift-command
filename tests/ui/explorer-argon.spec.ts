import { test, expect } from '@playwright/test';
import { fixtureReport, installFixtureBridge } from '../dashboard-fixture.mjs';
import { explorerSnapshot, installExplorerBridge } from '../explorer-fixture.mjs';
import cases from '../../fixtures/exobiology-prediction-cases.json' with { type: 'json' };
test('DSS rocky-ice argon scan resolves four species and the OD comparison value without claiming samples', async ({
  page,
}) => {
  const s = explorerSnapshot(),
    c = s.state.commanders[s.state.active];
  const example = cases.find((c) => c.name.startsWith('Rocky ice argon DSS'))!;
  const planet = { ...c.surface_bodies['1:Synthetic Alpha 2'], ...example.body };
  c.surface_bodies = {
    '1:Synthetic Alpha 2': planet,
    star: { ...example.context![0], explorer_system_key: '1', system_address: 1 },
  };
  c.explorer.organics = {};
  c.explorer.sales = {};
  await page.setViewportSize({ width: 1064, height: 921 });
  await page.addInitScript(installFixtureBridge, {
    snapshot: s,
    reportFunction: fixtureReport.toString(),
  });
  await page.addInitScript(installExplorerBridge);
  await page.goto('/');
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'Explorer', exact: true })
    .click();
  const group = page.getByRole('rowgroup', { name: 'Findings on Synthetic Alpha 2', exact: true });
  for (const name of [
    'Bacterium Vesicula',
    'Fungoida Bullarum',
    'Osseus Pumice',
    'Tussock Capillum',
  ])
    await expect(group).toContainText(name);
  await expect(group.getByText('Species inferred', { exact: true })).toHaveCount(4);
  await expect(group).toContainText('14.89 M Cr');
  await expect(group).not.toContainText('species unknown');
  await expect(group.getByText('Identified', { exact: true })).toHaveCount(0);
  await expect(group.locator('.ex-summary-samples')).toHaveText(['—', '—', '—', '—']);
  await page.screenshot({ path: '.tools/argon-species-corrected.png' });
});

test('HMC DSS resolves Caputus instead of an unknown Tussock genus', async ({ page }) => {
  const s = explorerSnapshot(),
    c = s.state.commanders[s.state.active];
  const example = cases.find((c) => c.name.startsWith('HMC carbon dioxide DSS'))!;
  c.surface_bodies = {
    '1:Synthetic Alpha 2': { ...c.surface_bodies['1:Synthetic Alpha 2'], ...example.body },
    ...Object.fromEntries(
      example.context!.map((star, i) => [
        `star${i}`,
        { ...star, explorer_system_key: '1', system_address: 1 },
      ]),
    ),
  };
  c.explorer.organics = {};
  c.explorer.sales = {};
  await page.setViewportSize({ width: 1064, height: 921 });
  await page.addInitScript(installFixtureBridge, {
    snapshot: s,
    reportFunction: fixtureReport.toString(),
  });
  await page.addInitScript(installExplorerBridge);
  await page.goto('/');
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'Explorer', exact: true })
    .click();
  const group = page.getByRole('rowgroup', { name: 'Findings on Synthetic Alpha 2', exact: true });
  await expect(group).toContainText('Tussock Caputus');
  await expect(group.getByText('Species inferred', { exact: true })).toHaveCount(3);
  await expect(group).not.toContainText('species unknown');
  await expect(group.getByText('Identified', { exact: true })).toHaveCount(0);
  await expect(group.locator('.ex-summary-samples')).toHaveText(['—', '—', '—']);
  await page.screenshot({ path: '.tools/tussock-corrected.png' });
});
