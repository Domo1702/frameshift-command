import { test, expect } from '@playwright/test';
test('materials remains available in its specialist tab with persistent type, watchlist and stock filters', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  await expect(page.locator('.widget-materials')).toHaveCount(0);
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Materials', exact: true })
    .click();
  await page.getByRole('tab', { name: 'MANUFACTURED', exact: true }).click();
  await expect(
    page.getByRole('article', { name: 'Pharmaceutical Isolators', exact: true }),
  ).toContainText('3 / 100');
  await page
    .getByRole('button', { name: 'Favorite Pharmaceutical Isolators', exact: true })
    .click();
  await page.getByRole('checkbox', { name: 'Watchlist only', exact: true }).check();
  await expect(page.locator('.material-card')).toHaveCount(1);
  await page.reload();
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Materials', exact: true })
    .click();
  await expect(page.getByRole('tab', { name: 'MANUFACTURED', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('checkbox', { name: 'Watchlist only', exact: true })).toBeChecked();
  await expect(page.locator('.material-card')).toHaveCount(1);
});
