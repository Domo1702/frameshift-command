import { test, expect } from '@playwright/test';

test('mining covers ring resources, raw grades and Rhino commodities with shared ranges and explicit evidence', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  await page.getByRole('navigation').getByRole('button', { name: 'Mining', exact: true }).click();
  const rings = page.getByLabel('Nearby Mining Ring Candidates target');
  await rings.selectOption('Gold');
  const ringPanel = page
    .locator('.panel')
    .filter({
      has: page.getByRole('heading', { name: 'Nearby Mining Ring Candidates', exact: true }),
    });
  await expect(ringPanel).toContainText('Prospect asteroids');
  await expect(
    ringPanel.getByRole('button', { name: 'Search nearby', exact: true }),
  ).toBeDisabled();
  const sell = page
    .locator('.panel')
    .filter({ has: page.getByRole('heading', { name: 'Nearby Selling Markets', exact: true }) });
  await sell.getByLabel('Commodity').selectOption('Iridium');
  await page.getByRole('button', { name: 'Planetary raw materials', exact: true }).click();
  const raw = page.getByLabel('Nearby Planetary Raw Materials target');
  expect(await raw.locator('option').count()).toBe(28);
  await raw.selectOption('Lead');
  await expect(
    page
      .locator('.panel')
      .filter({
        has: page.getByRole('heading', { name: 'Nearby Planetary Raw Materials', exact: true }),
      }),
  ).toContainText('no planetary composition index');
  await raw.selectOption('Polonium');
  await page.getByLabel('Nearby Planetary Raw Materials radius').selectOption('250');
  await expect(page.getByLabel('Nearby Selling Markets radius')).toHaveValue('250');
  await page.getByRole('button', { name: 'Rhino surface mining', exact: true }).click();
  await expect(page.getByLabel('Nearby Rhino Mining Locations radius')).toHaveValue('250');
  await expect(
    page
      .locator('.panel')
      .filter({
        has: page.getByRole('heading', { name: 'Nearby Rhino Mining Locations', exact: true }),
      }),
  ).toContainText('Site-specific commodities and deposit coordinates are not supplied');
  await expect(page.getByRole('heading', { name: 'Recorded Planetary Scans' })).toBeVisible();
  await page.setViewportSize({ width: 760, height: 1400 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
