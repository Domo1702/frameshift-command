import { openSettingsGroup } from './settings-fixture';
import { test, expect } from '@playwright/test';
import { testGlb } from '../model-fixture.mjs';

// A small synthetic tetrahedron exercises the loader. This is not a ship asset.
const stl = `solid loader_test
facet normal 0 0 -1
outer loop
vertex 0 0 0
vertex 0 1 0
vertex 1 0 0
endloop
endfacet
facet normal 0 -1 0
outer loop
vertex 0 0 0
vertex 1 0 0
vertex 0 0 1
endloop
endfacet
facet normal -1 0 0
outer loop
vertex 0 0 0
vertex 0 0 1
vertex 0 1 0
endloop
endfacet
facet normal 1 1 1
outer loop
vertex 1 0 0
vertex 0 1 0
vertex 0 0 1
endloop
endfacet
endsolid loader_test`;

test('portrait dashboard is readable without horizontal overflow and preferences persist', async ({
  page,
}) => {
  await page.setViewportSize({ width: 760, height: 1280 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  await expect(page.locator('.app-shell')).toHaveClass(/nav-rail/);
  await expect(page.getByRole('figure', { name: 'Current ship' })).toBeVisible();
  await expect(page.getByAltText('Python cinematic artwork')).toBeVisible();
  await expect(page.getByAltText('Python cinematic artwork')).toHaveJSProperty('complete', true);
  expect(
    await page
      .getByAltText('Python cinematic artwork')
      .evaluate((img: HTMLImageElement) => img.naturalWidth),
  ).toBeGreaterThan(0);
  await page
    .getByAltText('Python cinematic artwork')
    .evaluate((image: HTMLImageElement) => image.decode());
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(
    await page
      .locator('.system-facts dd')
      .first()
      .evaluate((el) => parseFloat(getComputedStyle(el).fontSize)),
  ).toBeGreaterThanOrEqual(16);
  await page.screenshot({
    path: 'test-results/screenshots/portrait-dashboard.png',
    fullPage: true,
  });
  await page.getByRole('navigation').getByRole('button', { name: 'Settings', exact: true }).click();
  await openSettingsGroup(page, 'Display & Replay', 'Interface');
  await page.getByLabel('Interface text size').selectOption('extra-large');
  await page.getByLabel('Navigation layout').selectOption('rail');
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: 'Settings', exact: true }).click();
  await openSettingsGroup(page, 'Display & Replay', 'Interface');
  await expect(page.getByLabel('Interface text size')).toHaveValue('extra-large');
  await expect(page.getByLabel('Navigation layout')).toHaveValue('rail');
  expect(
    await page
      .locator('.topbar')
      .evaluate(
        (header) =>
          document.querySelector('.top-telemetry')!.getBoundingClientRect().bottom <=
          header.getBoundingClientRect().bottom,
      ),
  ).toBe(true);
  for (const name of ['Materials', 'Ships & Builds', 'Engineers', 'Dashboard']) {
    await page.getByRole('navigation').getByRole('button', { name, exact: true }).click();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
      name,
    ).toBe(true);
  }
});

test('3D model import renders, rotates, survives reload, and rejects invalid replacements', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Ships & Builds', exact: true })
    .click();
  await page.getByRole('button', { name: 'My Fleet', exact: true }).click();
  await page.getByRole('button', { name: 'View Ship Model', exact: true }).click();
  const input = page.getByLabel('Import 3D model for Python', { exact: true });
  await input.setInputFiles({
    name: 'synthetic-loader-test.stl',
    mimeType: 'application/octet-stream',
    buffer: Buffer.from(stl),
  });
  await expect(page.locator('[data-model-status="ready"]')).toBeVisible();
  await expect(page.locator('.ship-visual').getByRole('status')).toContainText(
    'Saved for this hull',
  );
  const canvas = page.locator('.ship-model-canvas canvas');
  const before = await canvas.screenshot();
  await page.getByRole('button', { name: 'Auto rotate', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Pause rotation' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.waitForTimeout(500);
  const after = await canvas.screenshot();
  expect(before.equals(after)).toBe(false);
  await page.getByRole('button', { name: 'Pause rotation' }).click();
  await page.getByRole('button', { name: 'Zoom in on ship' }).click();
  await page.getByRole('button', { name: 'Reset view', exact: true }).click();
  await page.locator('.ship-model-canvas').focus();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Home');
  await page.reload();
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Ships & Builds', exact: true })
    .click();
  await page.getByRole('button', { name: 'My Fleet', exact: true }).click();
  await page.getByRole('button', { name: 'View Ship Model', exact: true }).click();
  await expect(page.locator('[data-model-status="ready"]')).toBeVisible();
  await page.getByLabel('Import 3D model for Python', { exact: true }).setInputFiles({
    name: 'bad.glb',
    mimeType: 'model/gltf-binary',
    buffer: Buffer.from('invalid'),
  });
  await expect(page.locator('.ship-visual').getByRole('status')).toContainText('not a valid GLB');
  await expect(page.locator('[data-model-status="ready"]')).toBeVisible();
  await page.getByRole('button', { name: 'Remove mesh', exact: true }).click();
  await expect(page.getByAltText('Python hull illustration')).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Ships & Builds', exact: true })
    .click();
  await page.getByRole('button', { name: 'My Fleet', exact: true }).click();
  await page.getByRole('button', { name: 'View Ship Model', exact: true }).click();
  await expect(page.locator('.ship-model-canvas')).toHaveCount(0);
  await page.getByLabel('Import 3D model for Python', { exact: true }).setInputFiles({
    name: 'synthetic-loader-test.glb',
    mimeType: 'model/gltf-binary',
    buffer: testGlb(),
  });
  await expect(page.locator('[data-model-status="ready"]')).toBeVisible();
  await expect(page.locator('.ship-visual').getByRole('status')).toContainText(
    'Saved for this hull',
  );
  await page
    .getByLabel('Import 3D model for Python', { exact: true })
    .setInputFiles({ name: 'external.glb', mimeType: 'model/gltf-binary', buffer: testGlb(true) });
  await expect(page.locator('.ship-visual').getByRole('status')).toContainText(
    'self-contained GLB',
  );
  await expect(page.locator('[data-model-status="ready"]')).toBeVisible();
  expect(errors).toEqual([]);
});
