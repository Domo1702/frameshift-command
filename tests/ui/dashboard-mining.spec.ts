import { test, expect } from '@playwright/test';

test('dashboard mining mirrors HGE controls and keeps mapped rings usable in portrait mode', async ({
  page,
}) => {
  await page.addInitScript(() => {
    let copied = '';
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          copied = text;
        },
        readText: async () => copied,
      },
    });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  const panel = page.locator('.widget-opportunities');
  const region = panel.getByRole('region', { name: 'Nearby Mining Hotspots' });
  await expect(region.locator('.mining-candidate-row')).toHaveCount(30);
  const platinum = region
    .locator('.mining-candidate-row')
    .filter({ has: page.locator('strong', { hasText: /^Platinum$/ }) });
  await expect(platinum.getByText('Sol', { exact: true })).toBeVisible();
  await expect(platinum.getByText('0 LY', { exact: true })).toBeVisible();
  await platinum.getByRole('button', { name: 'Copy system Sol' }).click();
  await expect(platinum.getByRole('button', { name: 'Copy system Sol' })).toHaveText('Copied');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('Sol');
  const range = panel.getByRole('combobox', { name: 'Dashboard mining search radius' });
  for (const radius of [100, 250, 500, 1000, 5000]) {
    await range.selectOption(String(radius));
    await expect(range).toHaveValue(String(radius));
  }
  await expect(page.getByRole('combobox', { name: 'Dashboard HGE search radius' })).toHaveValue(
    '100',
  );
  await page.reload();
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  await expect(range).toHaveValue('5000');
  for (const [width, height] of [
    [1080, 1920],
    [760, 1400],
    [560, 1000],
    [1440, 1000],
  ]) {
    await page.setViewportSize({ width, height });
    const geometry = await panel.evaluate((el) => {
      const bounds = el.getBoundingClientRect();
      const select = el.querySelector('select')!.getBoundingClientRect();
      const list = el.querySelector('.mining-candidates-list')!;
      return {
        overflow: document.documentElement.scrollWidth > innerWidth,
        rangeFits: select.left >= bounds.left && select.right <= bounds.right,
        scrollable: list.scrollHeight > list.clientHeight,
        copyFits: Array.from(el.querySelectorAll('.mining-candidate-row button')).every((b) => {
          const row = b.closest('.mining-candidate-row')!.getBoundingClientRect(),
            r = b.getBoundingClientRect();
          return r.right <= row.right && r.left >= row.left;
        }),
      };
    });
    expect(geometry).toEqual({
      overflow: false,
      rangeFits: true,
      scrollable: true,
      copyFits: true,
    });
    if (width === 1080 || width === 1440)
      await panel.screenshot({ path: `docs/screenshots/dashboard-nearby-mining-${width}.png` });
  }
  await expect(panel.getByRole('button', { name: 'Refresh mining hotspots' })).toBeDisabled();
});
