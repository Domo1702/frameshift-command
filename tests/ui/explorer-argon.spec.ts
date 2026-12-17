import { test, expect } from '@playwright/test';
import { installBridge } from '../fixture-bridge';
import { explorerSnapshot, installExplorerBridge } from '../explorer-fixture.mjs';
import predictionCases from '../../fixtures/exobiology-prediction-cases.json' with { type: 'json' };
import type { PredictionCase } from '../../src/test/prediction-cases';
// WHY: some cases carry deliberately malformed input (see prediction-cases.ts); Node needs the JSON imported here.
const cases = predictionCases as unknown as PredictionCase[];
import { surfaceBody } from '../../src/test/arrival-fixtures';
test('DSS rocky-ice argon scan resolves four species and the OD comparison value without claiming samples', async ({
  page,
}) => {
  const s = explorerSnapshot(),
    c = s.state.commanders[s.state.active!];
  const example = cases.find((c) => c.name.startsWith('Rocky ice argon DSS'))!;
  const planet = surfaceBody({ ...c.surface_bodies!['1:Synthetic Alpha 2'], ...example.body });
  c.surface_bodies = {
    '1:Synthetic Alpha 2': planet,
    star: surfaceBody({ ...example.context[0], explorer_system_key: '1', system_address: 1 }),
  };
  c.explorer!.organics = {};
  c.explorer!.sales = {};
  await page.setViewportSize({ width: 1064, height: 921 });
  await installBridge(page, s);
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
    c = s.state.commanders[s.state.active!];
  const example = cases.find((c) => c.name.startsWith('HMC carbon dioxide DSS'))!;
  c.surface_bodies = {
    '1:Synthetic Alpha 2': surfaceBody({
      ...c.surface_bodies!['1:Synthetic Alpha 2'],
      ...example.body,
    }),
    ...Object.fromEntries(
      example.context.map((star, i) => [
        `star${i}`,
        surfaceBody({ ...star, explorer_system_key: '1', system_address: 1 }),
      ]),
    ),
  };
  c.explorer!.organics = {};
  c.explorer!.sales = {};
  await page.setViewportSize({ width: 1064, height: 921 });
  await installBridge(page, s);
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
