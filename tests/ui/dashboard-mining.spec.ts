import { test, expect } from '@playwright/test';
test('mining observations remain in the specialist console with one persisted radius', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  await expect(page.locator('.widget-opportunities')).toHaveCount(0);
  await page.getByRole('navigation').getByRole('button', { name: 'Mining', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Mining Operations', exact: true })).toBeVisible();
  await page.getByLabel('Mining search radius').selectOption('5000');
  await page.getByRole('tab', { name: /Rhino Surface Mining/ }).click();
  await expect(page.getByLabel('Mining search radius')).toHaveValue('5000');
});
