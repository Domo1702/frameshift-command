import { test, expect } from '@playwright/test';
import { fixtureReport, installFixtureBridge } from '../dashboard-fixture.mjs';
import { consoleSnapshot, installConsoleOptions } from '../console-fixture.mjs';
import { mkdir } from 'node:fs/promises';

test('Anaconda Mk II uses its own artwork, live shield calculation and complete fitting choices', async ({
  page,
}) => {
  const snapshot = consoleSnapshot(),
    c = snapshot.state.commanders[snapshot.state.active];
  c.ships['21'] = {
    Ship: 'AnacondaMkII',
    ShipName: 'Synthetic Mk II',
    MaxJumpRange: 39.2384,
    CargoCapacity: 96,
    FuelCapacity: { Main: 64, Reserve: 1.08 },
    Modules: [
      { Slot: 'Armour', Item: 'anacondamkii_armour_grade1_default' },
      { Slot: 'Slot03_Size7', Item: 'int_shieldgenerator_size7_class1', On: true },
      { Slot: 'Cargo01', Item: 'int_largecargorack_size6_class1' },
    ],
  };
  c.current_ship = '21';
  await page.addInitScript(installFixtureBridge, {
    snapshot,
    reportFunction: fixtureReport.toString(),
  });
  await page.addInitScript(installConsoleOptions, {});
  await page.setViewportSize({ width: 1184, height: 921 });
  await page.goto('/');
  const banner = page.getByRole('figure', { name: 'Current ship' });
  await expect(banner).toContainText('Anaconda Mk II');
  await expect(banner.locator('.commander-artwork')).toHaveAttribute(
    'src',
    '/ships/artwork/anacondamkii.webp',
  );
  await expect(
    banner
      .locator('.reference-ship-stats > div')
      .filter({ hasText: 'Shield Strength' })
      .locator('dd'),
  ).toContainText('403');
  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll('.commander-artwork')).every(
      (i) => (i as HTMLImageElement).complete && (i as HTMLImageElement).naturalWidth > 0,
    ),
  );
  await mkdir('.tools/anaconda-mkii/screenshots', { recursive: true });
  await page.screenshot({ path: '.tools/anaconda-mkii/screenshots/dashboard-1200x960-client.png' });
  for (const [width, height] of [
    [1064, 921],
    [1904, 1041],
  ]) {
    await page.setViewportSize({ width, height });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await expect(banner.locator('.commander-artwork')).toBeVisible();
    await page.screenshot({
      path: `.tools/anaconda-mkii/screenshots/dashboard-client-${width}x${height}.png`,
    });
  }
  await page.setViewportSize({ width: 1184, height: 921 });
  // A real-time ship change must replace the asset without retaining the Mk II.
  await page.evaluate(() => {
    const b = (window as any).__dashboardFixture,
      s = b.snapshot();
    s.state.commanders[s.state.active].current_ship = '20';
    b.update(s);
  });
  await expect(banner.locator('.commander-artwork')).toHaveAttribute(
    'src',
    '/ships/artwork/federalcorvette.webp',
  );
  await page.evaluate(() => {
    const b = (window as any).__dashboardFixture,
      s = b.snapshot();
    s.state.commanders[s.state.active].current_ship = '21';
    b.update(s);
  });
  await expect(banner.locator('.commander-artwork')).toHaveAttribute(
    'src',
    '/ships/artwork/anacondamkii.webp',
  );
  await page
    .locator('.sidebar')
    .getByRole('button', { name: 'Ships & Builds', exact: true })
    .click();
  await page
    .getByRole('navigation', { name: 'Ships & Builds views' })
    .getByRole('button', { name: 'Build Planner', exact: true })
    .click();
  await page.getByLabel('Build hull', { exact: true }).selectOption('anacondamkii');
  await expect(page.getByLabel('Build bulkheads')).toHaveValue('0');
  await expect(page.getByLabel('Build bulkheads').locator('option')).toHaveCount(6);
  await page.getByLabel('Build preset').selectOption('Trading');
  await page
    .getByRole('dialog', { name: 'Replace Unsaved Draft?' })
    .getByRole('button', { name: 'Confirm', exact: true })
    .click();
  await expect(
    page.locator('.studio-slot-row').filter({ hasText: 'Cargo compartment' }),
  ).toContainText('Mk II Cargo Rack');
  await expect(page.locator('.studio-build-toolbar img')).toHaveAttribute(
    'src',
    '/ships/artwork/anacondamkii.webp',
  );
  await page.screenshot({ path: '.tools/anaconda-mkii/screenshots/build-planner.png' });
});
