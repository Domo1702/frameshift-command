import { test, expect } from '@playwright/test';

test('dashboard materials switches type, flags low stock and remembers replenishment settings', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  const widget = page.locator('.widget-materials');
  await expect(widget.getByRole('button', { name: 'Raw', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(
    widget.getByRole('spinbutton', { name: 'Replenishment threshold percent' }),
  ).toHaveValue('25');
  await expect(widget.locator('tbody')).toContainText('Polonium');
  await expect(widget.locator('tbody')).not.toContainText('Iron');
  await widget.getByRole('button', { name: 'Manufactured', exact: true }).click();
  await expect(widget.locator('tbody')).toContainText('Pharmaceutical Isolators');
  await expect(widget.locator('tbody')).toContainText('Get 22');
  await widget.getByRole('spinbutton', { name: 'Replenishment threshold percent' }).fill('50');
  await expect(widget.locator('tbody')).toContainText('Get 47');
  await page.reload();
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  await expect(widget.getByRole('button', { name: 'Manufactured', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await expect(
    widget.getByRole('spinbutton', { name: 'Replenishment threshold percent' }),
  ).toHaveValue('50');
  await widget.getByRole('button', { name: 'Encoded', exact: true }).click();
  await expect(widget.locator('tbody')).toContainText('Datamined Wake Exceptions');
  await expect(widget.locator('tbody')).toContainText('Get 38');
  await widget.getByRole('button', { name: 'Raw', exact: true }).click();
  await widget.getByRole('spinbutton', { name: 'Replenishment threshold percent' }).fill('25');
  await widget.getByRole('checkbox', { name: 'Low stock only' }).uncheck();
  await expect(widget.locator('tbody')).toContainText('Iron');
  await expect(widget.locator('tbody')).toContainText('Stocked');
  await widget.getByRole('checkbox', { name: 'Low stock only' }).check();
  await widget.screenshot({ path: 'docs/screenshots/dashboard-materials-low-stock.png' });
  for (const width of [560, 760, 1440]) {
    await page.setViewportSize({ width, height: 1100 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
});
