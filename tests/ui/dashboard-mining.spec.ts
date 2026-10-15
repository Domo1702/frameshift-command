import { test, expect } from '@playwright/test';
test('mining observations and filters remain in the Mining tab after dashboard summaries retire', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  await expect(page.locator('.widget-opportunities')).toHaveCount(0);
  await page.getByRole('navigation').getByRole('button', { name: 'Mining', exact: true }).click();
  const panel = page
    .locator('.panel')
    .filter({ has: page.getByRole('heading', { name: 'Recorded Mining Hotspots', exact: true }) });
  await expect(panel).toContainText('Sol 6 A Ring');
  await page.getByLabel('Mining target', { exact: true }).selectOption('Platinum');
  await expect(panel.locator('tbody')).toContainText('Platinum');
  await page.getByLabel('Nearby Reported Hotspots radius').selectOption('5000');
  await expect(page.getByLabel('Nearby Selling Markets radius')).toHaveValue('5000');
  for (const width of [560, 760, 1440]) {
    await page.setViewportSize({ width, height: 1100 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
});
