import { expect, test } from '@playwright/test';
import { installBridge } from '../fixture-bridge';
import { installOperationsBridge, operationsSnapshot } from '../operations-fixture.mjs';

test('Copperhead journal data resolves bundled art in Commander, Fleet, builds and Combat', async ({
  page,
}, testInfo) => {
  const snapshot = operationsSnapshot();
  const commander = snapshot.state.commanders[snapshot.state.active!];
  const ship = commander.ships['20'];
  const operations = commander.operations!;
  ship.Ship = 'MediumSmuggler01';
  ship.ShipName = 'Synthetic Copperhead';
  operations.target!.Ship = ship.Ship;
  operations.targets[0].Ship = ship.Ship;
  await installBridge(page, snapshot);
  await page.addInitScript(installOperationsBridge);
  await page.route('**/*', (route) =>
    new URL(route.request().url()).hostname === '127.0.0.1' ? route.continue() : route.abort(),
  );
  const banner = '/ships/artwork/mediumsmuggler01.webp';
  await page.setViewportSize({ width: 1904, height: 1041 });
  await page.goto('/');
  const currentShip = page.getByRole('figure', { name: 'Current ship' });
  await expect(currentShip).toContainText('Synthetic Copperhead');
  await expect(currentShip.locator('.commander-artwork')).toHaveAttribute('src', banner);
  await currentShip.locator('.commander-artwork').evaluate((img: HTMLImageElement) => img.decode());
  await page.screenshot({ path: testInfo.outputPath('dashboard-1904.png') });

  const sidebar = page.locator('.sidebar');
  await sidebar.getByRole('button', { name: 'Ships & Builds', exact: true }).click();
  const views = page.getByRole('navigation', { name: 'Ships & Builds views' });
  await views.getByRole('button', { name: 'My Fleet', exact: true }).click();
  const fleetRow = page.getByRole('button', { name: /Copperhead Synthetic Copperhead/ });
  await expect(fleetRow.locator('img')).toHaveAttribute('src', banner);
  await page.screenshot({ path: testInfo.outputPath('fleet-1904.png') });
  await page.getByRole('button', { name: 'View Ship Model' }).click();
  const photo = page.getByAltText('Copperhead ship photo');
  await expect(photo).toBeVisible();
  await photo.evaluate((img: HTMLImageElement) => img.decode());
  await page.screenshot({ path: testInfo.outputPath('ship-details-1904.png') });
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^Close/ })
    .click();

  await views.getByRole('button', { name: 'Build Planner', exact: true }).click();
  await page.getByLabel('Build hull', { exact: true }).selectOption('mediumsmuggler01');
  const plannerArt = page.locator('.studio-build-toolbar img');
  await expect(plannerArt).toHaveAttribute('src', banner);
  await plannerArt.evaluate((img: HTMLImageElement) => img.decode());
  await page.screenshot({ path: testInfo.outputPath('build-planner-1904.png') });

  await sidebar.getByRole('button', { name: 'Combat Operations', exact: true }).click();
  const own = page.getByRole('region', { name: /My Ship .* Combat Status/ });
  const loadout = page.getByRole('region', { name: 'Weapon & Utility Loadout' });
  const cutout = own.getByRole('img', { name: 'Copperhead hull illustration' });
  const schematic = loadout.getByRole('img', { name: 'Copperhead hull schematic' });
  await expect(
    page.getByRole('region', { name: /Current Scanned Target/i }).locator('img'),
  ).toHaveAttribute('src', banner);
  await expect(page.getByRole('region', { name: /Recent Scans/i }).locator('img')).toHaveAttribute(
    'src',
    '/ships/combat/mediumsmuggler01-cutout.webp',
  );
  for (const width of [1904, 1064, 744]) {
    await page.setViewportSize({ width, height: 921 });
    for (const [image, name, naturalHeight] of [
      [cutout, 'cutout', 600],
      [schematic, 'schematic', 1000],
    ] as const) {
      await expect(image).toBeVisible();
      expect(
        await image.evaluate(async (img: HTMLImageElement) => {
          await img.decode();
          const canvas = Object.assign(document.createElement('canvas'), { width: 1, height: 1 });
          const ctx = canvas.getContext('2d')!;
          ctx.drawImage(img, 0, 0);
          const frame = img.closest('.ops-ship-visual')!.getBoundingClientRect();
          const bounds = img.getBoundingClientRect();
          return {
            width: img.naturalWidth,
            height: img.naturalHeight,
            alpha: ctx.getImageData(0, 0, 1, 1).data[3],
            fits: bounds.width <= frame.width + 1 && bounds.height <= frame.height + 1,
            objectFit: getComputedStyle(img).objectFit,
          };
        }),
      ).toEqual({ width: 1000, height: naturalHeight, alpha: 0, fits: true, objectFit: 'contain' });
      if (width !== 744)
        await (name === 'cutout' ? own : loadout).screenshot({
          path: testInfo.outputPath(`${name}-${width}.png`),
        });
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
});
