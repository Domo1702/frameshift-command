import { test, expect } from '@playwright/test';
test('all sidebar navigation works and missing telemetry is explicit', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('/');
  await expect(page.locator('.demo-banner')).toContainText('BROWSER PREVIEW');
  for (const name of [
    'Materials',
    'Ships & Builds',
    'Engineers',
    'Live Galaxy',
    'HGE Finder',
    'Mining',
    'Missions',
    'AI Search',
    'Settings',
  ]) {
    await page
      .getByRole('navigation')
      .getByRole('button', { name, exact: name !== 'AI Search' })
      .click();
    await expect(page.locator('h1')).toContainText(
      name === 'Live Galaxy' ? 'System Search' : name === 'Mining' ? 'Mining Operations' : name,
    );
  }
  expect(errors).toEqual([]);
});
test('replay changes system and material balances; layout and favorites persist', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  await expect(page.getByRole('heading', { name: 'Sol', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Advance replay' }).click();
  await expect(page.getByRole('heading', { name: 'Shinrarta Dezhra', exact: true })).toBeVisible();
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Materials', exact: true })
    .click();
  await page.getByRole('textbox', { name: 'Search materials' }).fill('iron');
  await expect(page.locator('.material-card')).toHaveCount(1);
  await expect(page.locator('.material-card')).toContainText('131');
  await page.getByRole('button', { name: 'Favorite Iron' }).click();
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Dashboard', exact: true })
    .click();
  await page.getByRole('button', { name: 'Customize' }).click();
  await page.getByLabel('Dashboard spacing').selectOption('comfortable');
  await page.getByRole('button', { name: 'Save layout' }).click();
  await page.reload();
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  await expect(page.locator('.ship-console')).toHaveClass(/density-comfortable/);
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Materials', exact: true })
    .click();
  await expect(page.getByRole('button', { name: 'Favorite Iron' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
});
test('build preset saves, reloads, and compares without console errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Ships & Builds', exact: true })
    .click();
  await page.getByRole('button', { name: 'Build Planner', exact: true }).click();
  await page.getByLabel('Build preset').selectOption('Trading');
  await page.getByLabel('Build name', { exact: true }).fill('Trader test');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Build saved' })).toBeVisible();
  await page.getByRole('button', { name: 'Duplicate', exact: true }).click();
  await page.getByLabel('Build name', { exact: true }).fill('Trader comparison');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Build saved' })).toBeVisible();
  await page.getByRole('button', { name: 'Saved Builds', exact: true }).click();
  await page.getByLabel('Compare build').selectOption({ label: 'Trader test' });
  await expect(page.locator('main')).toContainText('Cargo Capacity');
  expect(errors).toEqual([]);
});
