import { test, expect, type Page } from '@playwright/test';
async function open(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Materials', exact: true })
    .click();
  await expect(page.getByRole('tab', { name: 'RAW', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
}
test('real stock, trader families, grade limits and persistent filters', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('article', { name: 'Iron', exact: true })).toContainText('128 / 300');
  await expect(page.getByRole('article', { name: 'Carbon', exact: true })).toContainText('0 / 300');
  await expect(page.getByRole('button', { name: 'Grade 5', exact: true })).toHaveCount(0);
  await page.getByRole('checkbox', { name: 'Owned only', exact: true }).check();
  await expect(page.getByRole('article', { name: 'Carbon', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Reset filters' }).click();
  await page.getByRole('button', { name: 'Grade 4', exact: true }).click();
  await expect(page.locator('.material-card:not([data-grade="4"])')).toHaveCount(0);
  await page.getByRole('textbox', { name: 'Search materials', exact: true }).fill('polonium');
  await expect(page.locator('.material-card')).toHaveCount(1);
  await page.getByRole('button', { name: 'Reset filters' }).click();
  await page.getByRole('tab', { name: 'MANUFACTURED', exact: true }).click();
  await page.getByRole('button', { name: 'Grade 5', exact: true }).click();
  await expect(
    page.getByRole('article', { name: 'Pharmaceutical Isolators', exact: true }),
  ).toBeVisible();
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Dashboard', exact: true })
    .click();
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Materials', exact: true })
    .click();
  await expect(page.getByRole('tab', { name: 'MANUFACTURED', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('button', { name: 'Grade 5', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  await page.getByRole('tab', { name: 'RAW', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Grade 5', exact: true })).toHaveCount(0);
  await expect(page.getByRole('article', { name: 'Iron', exact: true })).toBeVisible();
});
test('modal preserves grid width, copies exact fields, tracks and restores focus', async ({
  page,
}) => {
  await open(page);
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (value: string) => {
          (window as any).__copied = value;
        },
      },
    }),
  );
  const tile = page.getByRole('button', { name: 'Details for Polonium', exact: true }),
    width = await page
      .locator('.material-trader-grid')
      .evaluate((el) => el.getBoundingClientRect().width);
  await tile.click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  expect(
    await page.locator('.material-trader-grid').evaluate((el) => el.getBoundingClientRect().width),
  ).toBe(width);
  await expect(dialog.locator('.material-location')).toHaveCount(2);
  await dialog.getByRole('button', { name: 'Copy system HIP 36601', exact: true }).first().click();
  expect(await page.evaluate(() => (window as any).__copied)).toBe('HIP 36601');
  await expect(dialog.getByRole('status')).toContainText('System copied');
  await dialog
    .getByRole('button', { name: 'Copy coordinates -57.4599, 126.9543', exact: true })
    .click();
  expect(await page.evaluate(() => (window as any).__copied)).toBe('-57.4599, 126.9543');
  await expect(dialog.locator('.location-body').first()).toHaveText('C 1 A');
  await expect(dialog.locator('.location-body button')).toHaveCount(0);
  await dialog.getByRole('radio').nth(1).check();
  await dialog.getByRole('button', { name: 'Track Location', exact: true }).click();
  await expect(dialog.getByRole('status')).toContainText('Target saved');
  const target = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('preview:surface_target:simulated:DEMO:Live') ?? 'null'),
  );
  expect(target.latitude).toBe(-28.25);
  expect(target.longitude).toBe(-2.54);
  await dialog.getByRole('button', { name: 'Add to Watchlist' }).click();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(tile).toBeFocused();
  await expect(
    page.getByRole('button', { name: 'Favorite polonium', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
});
test('HGE sources have no planetary tracking and link to the correct material', async ({
  page,
}) => {
  await open(page);
  await page.getByRole('tab', { name: 'MANUFACTURED', exact: true }).click();
  await page.getByRole('button', { name: 'Details for Imperial Shielding', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('button', { name: 'Copy System', exact: true })).toBeDisabled();
  await expect(dialog.getByRole('button', { name: 'Track Location', exact: true })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Find HGE Candidates', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'HGE Finder', exact: true })).toBeVisible();
  await expect(
    page.getByRole('combobox', { name: 'HGE desired material', exact: true }),
  ).toHaveValue('Imperial Shielding');
});
test('personal sites persist separately and clipboard failures remain readable', async ({
  page,
}) => {
  await open(page);
  await page.getByRole('button', { name: 'Details for Iron', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Personal location', exact: true }).click();
  await dialog.getByLabel('System', { exact: true }).fill('Synthetic Test System');
  await dialog.getByLabel('Planet / body').fill('1 A');
  await dialog.getByLabel('Site name').fill('Personal test site');
  await dialog.getByLabel('Latitude', { exact: true }).fill('12.3456');
  await dialog.getByLabel('Longitude', { exact: true }).fill('-179.99');
  await dialog
    .getByRole('checkbox', { name: 'I personally verified this material at these coordinates.' })
    .check();
  await dialog.getByRole('button', { name: 'Save personal location', exact: true }).click();
  await expect(
    dialog.getByText('Personal location saved separately from reference sites.'),
  ).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Details for Iron', exact: true }).click();
  await expect(dialog.getByText('Personal test site', { exact: true })).toBeVisible();
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async () => {
          throw new Error('Denied');
        },
      },
    }),
  );
  await dialog
    .getByRole('button', { name: 'Copy system Synthetic Test System', exact: true })
    .click();
  await expect(dialog.getByRole('alert')).toContainText('Clipboard unavailable');
});
test('grid and popup fit every supported viewport', async ({ page }) => {
  await open(page);
  for (const [width, height] of [
    [1920, 1080],
    [1600, 900],
    [1366, 768],
    [1080, 1920],
    [1080, 960],
    [900, 900],
    [760, 1000],
    [560, 600],
  ]) {
    await page.setViewportSize({ width, height });
    for (const category of ['RAW', 'MANUFACTURED', 'ENCODED']) {
      await page.getByRole('tab', { name: category, exact: true }).click();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      expect(
        await page
          .locator('.material-toolbar')
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      ).toBe(true);
    }
    await page.getByRole('tab', { name: 'RAW', exact: true }).click();
    await page.getByRole('button', { name: 'Details for Polonium', exact: true }).click();
    const bounds = await page.getByRole('dialog').evaluate((el) => {
      const r = el.getBoundingClientRect();
      return {
        left: r.left,
        right: r.right,
        top: r.top,
        bottom: r.bottom,
        overflow: el.scrollWidth > el.clientWidth + 1,
      };
    });
    expect(bounds.left).toBeGreaterThanOrEqual(0);
    expect(bounds.top).toBeGreaterThanOrEqual(0);
    expect(bounds.right).toBeLessThanOrEqual(width);
    expect(bounds.bottom).toBeLessThanOrEqual(height);
    expect(bounds.overflow).toBe(false);
    if ((width === 1080 && height === 960) || (width === 1600 && height === 900))
      await page.screenshot({
        path: `test-results/screenshots/materials-surface-dialog-${width}x${height}.png`,
      });
    await page.keyboard.press('Escape');
    await page.locator('main').evaluate((el) => (el.scrollTop = 0));
    if ((width === 1080 && height === 960) || (width === 1600 && height === 900))
      await page.screenshot({
        path: `test-results/screenshots/materials-trader-${width}x${height}.png`,
      });
  }
});
