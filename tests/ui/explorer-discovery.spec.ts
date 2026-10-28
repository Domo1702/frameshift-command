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
  await expect(route.getByRole('row').filter({ hasText: 'Synthetic Alpha 999' })).toContainText(
    'Awaiting scan',
  );
  await page.screenshot({ path: '.tools/explorer-speed/discovery-markers-1064x921.png' });
});
