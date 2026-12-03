import { test, expect } from '@playwright/test';

test('components use module type/size filters and keep portrait overflow inside the table', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Live Galaxy', exact: true })
    .click();
  await page.getByLabel('System Search workflow').selectOption('Outfitting');
  await page.getByLabel('Component category').selectOption('Frame shift drives (FSD)');
  await page.getByLabel('Component module size').selectOption('5');
  const rows = page.locator('tbody tr');
  expect(await rows.count()).toBeGreaterThan(0);
  for (const text of await rows.locator('td:first-child strong').allTextContents())
    expect(text).toMatch(/^5[A-I] Frame Shift Drive/);
  await expect(page.getByRole('columnheader', { name: 'Category', exact: true })).toHaveCount(0);
  await expect(
    page.getByRole('columnheader', { name: 'Nearest reported seller', exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText('Seller searches are disabled during simulated replay.'),
  ).toBeVisible();
  for (const button of await page.getByRole('button', { name: 'Find nearest', exact: true }).all())
    await expect(button).toBeDisabled();
  await page.getByRole('textbox', { name: 'Search modules…' }).fill('overcharge');
  await expect(rows.first().locator('td:first-child strong')).toContainText('(SCO)');
  for (const row of await rows.all())
    await expect(row.locator('td:first-child strong')).toContainText('(SCO)');
  for (const width of [560, 760, 1440]) {
    await page.setViewportSize({ width, height: 1100 });
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      .toBe(true);
    if (width <= 1100)
      await expect
        .poll(() =>
          rows
            .first()
            .locator('.component-seller')
            .evaluate((el) => el.getBoundingClientRect().right <= innerWidth),
        )
        .toBe(true);
  }
  await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
  await expect(page.getByLabel('Component category')).toHaveValue('All types');
  await expect(page.getByLabel('Component module size')).toHaveValue('all');
});
