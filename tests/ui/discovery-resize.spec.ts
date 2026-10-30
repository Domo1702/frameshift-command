import { test, expect, type Page } from '@playwright/test';
import { fixtureSnapshot, fixtureReport, installFixtureBridge } from '../dashboard-fixture.mjs';
async function setup(page: Page) {
  await page.addInitScript(installFixtureBridge, {
    snapshot: fixtureSnapshot(),
    reportFunction: fixtureReport.toString(),
  });
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Current system discoveries' })).toBeAttached();
}
test('dragging vertically resizes all three discovery panels and persists after reload', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1080, height: 960 });
  await setup(page);
  const panel = page.getByRole('region', { name: 'Current system discoveries' }),
    handle = page.getByRole('separator', { name: 'Resize Current System Discoveries' });
  await handle.scrollIntoViewIfNeeded();
  const before = (await panel.boundingBox())!.height;
  const box = (await handle.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 150, { steps: 10 });
  await page.mouse.up();
  await expect(panel).toHaveAttribute('data-resized', 'true');
  const after = (await panel.boundingBox())!.height;
  expect(after).toBeGreaterThan(before + 100);
  const heights = await page
    .locator('.discovery-panel')
    .evaluateAll((es) => es.map((e) => e.getBoundingClientRect().height));
  expect(Math.max(...heights) - Math.min(...heights)).toBeLessThan(2);
  await page.reload();
  await expect(panel).toHaveAttribute('data-resized', 'true');
  expect((await panel.boundingBox())!.height).toBeCloseTo(after, 0);
  await page
    .getByRole('separator', { name: 'Resize Current System Discoveries' })
    .scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'docs/screenshots/discovery-resize/expanded-1080x960.png' });
  await page.getByRole('button', { name: 'Reset discoveries height' }).click();
  await expect(panel).not.toHaveAttribute('data-resized', 'true');
});
test('keyboard resizing respects minimums, saved layout and narrow-window scrolling', async ({
  page,
}) => {
  await page.setViewportSize({ width: 760, height: 1000 });
  await setup(page);
  const handle = page.getByRole('separator', { name: 'Resize Current System Discoveries' }),
    panel = page.getByRole('region', { name: 'Current system discoveries' });
  await handle.focus();
  await handle.press('Home');
  await expect(handle).toHaveAttribute('aria-valuenow', '800');
  await handle.press('Shift+ArrowDown');
  await expect(handle).toHaveAttribute('aria-valuenow', '900');
  await page.getByRole('button', { name: 'Customize', exact: true }).click();
  await page.getByRole('button', { name: 'Save layout', exact: true }).click();
  await handle.focus();
  await handle.press('ArrowDown');
  await expect(handle).toHaveAttribute('aria-valuenow', '925');
  await page.getByRole('button', { name: 'Load saved', exact: true }).click();
  await expect(handle).toHaveAttribute('aria-valuenow', '900');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const rows = await page
    .locator('.discovery-panel')
    .evaluateAll((es) =>
      es.map((e) => ({
        h: e.getBoundingClientRect().height,
        scroll: e.querySelector('.current-system-history')?.clientHeight,
      })),
    );
  expect(rows.every((r) => r.h > 220 && r.scroll! > 0)).toBe(true);
  await page.getByRole('button', { name: 'Reset default', exact: true }).click();
  await expect(panel).not.toHaveAttribute('data-resized', 'true');
});
