import { test, expect } from '@playwright/test';

test('materials group by type, combine grade filters and search, and fit portrait widths', async ({
  page,
}) => {
  await page.setViewportSize({ width: 760, height: 1100 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Materials', exact: true })
    .click();
  await expect(page.locator('.metrics-row')).toHaveCount(0);
  for (const name of ['Raw materials', 'Manufactured materials', 'Encoded materials'])
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  await expect(page.getByRole('article', { name: 'Iron', exact: true })).toContainText('128');
  await page.getByRole('button', { name: 'Grade 5', exact: true }).click();
  await expect(
    page.getByRole('article', { name: 'Pharmaceutical Isolators', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('article', { name: 'Iron', exact: true })).toHaveCount(0);
  await expect(page.locator('.material-card:not([data-grade="5"])')).toHaveCount(0);
  await page.getByRole('button', { name: 'Raw', exact: true }).click();
  await expect(page.getByText('No matching material records', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
  await page.getByRole('button', { name: 'Grade 1', exact: true }).click();
  await page.getByRole('textbox', { name: 'Search materials…' }).fill('iron');
  await expect(page.locator('.material-card')).toHaveCount(1);
  await expect(page.locator('.material-card')).toHaveAttribute('data-grade', '1');
  await page.getByRole('button', { name: 'Favorite iron', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Favorites only', exact: true }).check();
  await expect(page.locator('.material-card')).toHaveCount(1);
  await page.getByRole('button', { name: 'Grade 2', exact: true }).click();
  await expect(page.getByText('No matching material records', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
  await page.screenshot({ path: 'docs/screenshots/materials-portrait.png', fullPage: true });
  for (const width of [560, 760, 1440]) {
    await page.setViewportSize({ width, height: 1100 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
  await page.screenshot({ path: 'docs/screenshots/materials-wide.png', fullPage: true });
});
