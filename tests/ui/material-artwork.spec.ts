import { expect, test, type Page } from '@playwright/test';

async function open(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Materials', exact: true })
    .click();
  await expect(page.locator('.material-card').first()).toBeVisible();
}
async function loaded(page: Page) {
  // Exercise every bundled image, including rows outside the scroll viewport.
  await page
    .locator('.material-artwork img')
    .evaluateAll((imgs) => imgs.forEach((img) => ((img as HTMLImageElement).loading = 'eager')));
  await expect
    .poll(() =>
      page.locator('.material-card .material-artwork img').evaluateAll((imgs) => {
        // Category updates may replace offscreen lazy images after the click.
        imgs.forEach((img) => ((img as HTMLImageElement).loading = 'eager'));
        return (
          imgs.length > 0 &&
          imgs.every(
            (img) =>
              (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth === 256,
          )
        );
      }),
    )
    .toBe(true);
}
test('all 137 material illustrations load across the three inventory categories', async ({
  page,
}) => {
  await open(page);
  let total = 0;
  for (const [category, count] of [
    ['RAW', 28],
    ['MANUFACTURED', 64],
    ['ENCODED', 45],
  ] as const) {
    await page.getByRole('tab', { name: category, exact: true }).click();
    await expect(page.locator('.material-card')).toHaveCount(count);
    await loaded(page);
    await expect(page.locator('.material-card .material-artwork img')).toHaveCount(count);
    total += count;
  }
  expect(total).toBe(137);
});
test('manufactured items use individual industrial parts in both tiles and details', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1064, height: 921 });
  await open(page);
  await page.getByRole('tab', { name: 'MANUFACTURED', exact: true }).click();
  await loaded(page);
  const sources = await page
    .locator('.material-card .material-artwork img')
    .evaluateAll((imgs) => imgs.map((img) => img.getAttribute('src')!));
  const individual = sources.filter((src) => src.includes('/manufactured-'));
  expect(individual).toHaveLength(50);
  expect(new Set(individual).size).toBe(50);
  await page
    .getByRole('combobox', { name: 'Material family', exact: true })
    .selectOption('Chemical');
  await expect(page.locator('.material-card')).toHaveCount(5);
  const tile = page.getByRole('article', { name: 'Pharmaceutical Isolators', exact: true });
  await expect(tile.locator('.material-artwork img')).toHaveAttribute(
    'src',
    '/materials/artwork/manufactured-pharmaceuticalisolators.webp',
  );
  await page.screenshot({
    path: 'test-results/artwork-previews/materials/manufactured-chemical-family.png',
  });
  await tile
    .getByRole('button', { name: 'Details for Pharmaceutical Isolators', exact: true })
    .click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('.material-artwork img')).toHaveAttribute(
    'src',
    '/materials/artwork/manufactured-pharmaceuticalisolators.webp',
  );
  await expect
    .poll(() =>
      dialog
        .locator('.material-artwork img')
        .evaluate((img) => (img as HTMLImageElement).naturalWidth),
    )
    .toBe(256);
  await page.screenshot({
    path: 'test-results/artwork-previews/materials/pharmaceutical-isolators-details.png',
  });
});
for (const [width, height] of [
  [1064, 921],
  [1584, 861],
  [560, 600],
]) {
  test(`artwork stays readable and bounded at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    for (const category of ['RAW', 'MANUFACTURED', 'ENCODED']) {
      await page.getByRole('tab', { name: category, exact: true }).click();
      await loaded(page);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
        true,
      );
      const clipped = await page.locator('.material-card').evaluateAll((cards) =>
        cards
          .filter((card) => {
            const text = card
              .querySelector('.material-tile-content strong')!
              .getBoundingClientRect();
            const art = card.querySelector('.material-artwork')!.getBoundingClientRect();
            const box = card.getBoundingClientRect();
            return (
              (text.left < art.right - 1 &&
                text.right > art.left + 1 &&
                text.top < art.bottom - 1 &&
                text.bottom > art.top + 1) ||
              text.left < box.left - 1 ||
              text.right > box.right + 1 ||
              art.left < box.left - 1 ||
              text.bottom > box.bottom + 1
            );
          })
          .map((card) => card.getAttribute('aria-label')),
      );
      expect(clipped).toEqual([]);
      if (width === 1064)
        await page.screenshot({
          path: `test-results/artwork-previews/materials/inventory-${category.toLowerCase()}-${width}x${height}.png`,
        });
    }
    await page.getByRole('tab', { name: 'RAW', exact: true }).click();
    await page.getByRole('button', { name: 'Details for Polonium', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.locator('.material-artwork img')).toHaveAttribute(
      'src',
      '/materials/artwork/raw-gold.webp',
    );
    await expect
      .poll(() =>
        dialog
          .locator('.material-artwork img')
          .evaluate((img) => (img as HTMLImageElement).naturalWidth),
      )
      .toBe(256);
    const r = await dialog.boundingBox();
    expect(r!.x).toBeGreaterThanOrEqual(0);
    expect(r!.x + r!.width).toBeLessThanOrEqual(width);
    if (width === 1064)
      await page.screenshot({
        path: 'test-results/artwork-previews/materials/polonium-details-1064x921.png',
      });
    await dialog.getByRole('button', { name: 'Track Location', exact: true }).click();
    await expect(dialog.getByRole('status')).toContainText('Target saved');
    await page.keyboard.press('Escape');
    await page.getByText('Surface Tracker browser preview (simulated)', { exact: true }).click();
    const tracker = page.locator('.material-tracker-preview .surface-tracker');
    await expect(tracker.locator('.material-artwork img')).toHaveAttribute(
      'src',
      '/materials/artwork/raw-gold.webp',
    );
    if (width === 1064)
      await tracker.screenshot({
        path: 'test-results/artwork-previews/materials/tracker-illustration.png',
      });
  });
}
test('failed artwork retains a usable material tile and details popup', async ({ page }) => {
  await page.route('**/materials/artwork/raw-gold.webp', (route) => route.abort());
  await open(page);
  const tile = page.getByRole('article', { name: 'Polonium', exact: true });
  await tile.scrollIntoViewIfNeeded();
  await expect(tile.locator('.material-artwork svg')).toBeVisible();
  await expect(tile.locator('.material-artwork img')).toHaveCount(0);
  await tile.getByRole('button', { name: 'Details for Polonium', exact: true }).click();
  await expect(
    page.getByRole('dialog').getByRole('heading', { name: 'Polonium', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('dialog').locator('.material-artwork svg')).toBeVisible();
});
