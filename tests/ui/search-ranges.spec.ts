import { test, expect } from '@playwright/test';

test('HGE and mining use saved 100 LY defaults and identical preset choices', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  const hge = page.getByLabel('Dashboard HGE search radius');
  await expect(hge).toHaveValue('100');
  expect(
    await hge.locator('option').evaluateAll((o) => o.map((e) => (e as HTMLOptionElement).value)),
  ).toEqual(['100', '250', '500', '1000', '5000']);
  await hge.selectOption('500');
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'HGE Finder', exact: true })
    .click();
  await page.getByRole('button', { name: 'Candidate systems', exact: true }).click();
  await expect(page.getByLabel('Predicted HGE Candidates radius')).toHaveValue('500');
  await page.getByRole('navigation').getByRole('button', { name: 'Mining', exact: true }).click();
  const hotspots = page.getByLabel('Nearby Reported Hotspots radius'),
    markets = page.getByLabel('Nearby Selling Markets radius');
  await expect(hotspots).toHaveValue('100');
  await expect(markets).toHaveValue('100');
  await hotspots.selectOption('1000');
  await expect(markets).toHaveValue('1000');
  await page.reload();
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  await expect(page.getByLabel('Dashboard HGE search radius')).toHaveValue('500');
  await page.getByRole('navigation').getByRole('button', { name: 'Mining', exact: true }).click();
  await expect(page.getByLabel('Nearby Reported Hotspots radius')).toHaveValue('1000');
  await page.setViewportSize({ width: 760, height: 1400 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
