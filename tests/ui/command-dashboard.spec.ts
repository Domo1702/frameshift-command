import { test, expect } from '@playwright/test';

test('reference command dashboard retains live controls in separate widgets', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  const grid = page.locator('.command-grid');
  const classes = await grid
    .locator(':scope > .widget')
    .evaluateAll((els) => els.map((el) => el.className.match(/widget-(\w+)/)?.[1]));
  expect(classes).toEqual([
    'banner',
    'system',
    'candidates',
    'opportunities',
    'missions',
    'materials',
    'engineers',
  ]);
  await expect(page.locator('.widget-banner .commander-banner')).toBeVisible();
  await expect(page.locator('.widget-system .current-ship-banner')).toHaveCount(0);
  await expect(page.locator('.widget-system .hge-candidates-list')).toHaveCount(0);
  await expect(page.locator('.widget-system .mining-candidates-list')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Sol', exact: true })).toBeVisible();
  await expect(page.locator('.command-faction')).toHaveCount(3);
  await expect(page.getByRole('heading', { name: 'Active Missions', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /Track|View in Galaxy Map/i })).toHaveCount(0);
  const geometry = await grid.locator(':scope > .widget').evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, right: r.right, bottom: r.bottom };
    }),
  );
  for (const index of [1, 3, 6]) expect(geometry[index].right).toBeCloseTo(geometry[0].right, 0);
  expect(geometry[2].y).toBe(geometry[3].y);
  expect(geometry[3].x).toBeGreaterThanOrEqual(geometry[2].right);
  expect(geometry[4].y).toBe(geometry[5].y);
  expect(geometry[5].x).toBeGreaterThanOrEqual(geometry[4].right);
  expect(geometry[6].y).toBeGreaterThanOrEqual(Math.max(geometry[4].bottom, geometry[5].bottom));
  await page.screenshot({ path: 'docs/screenshots/dashboard-redesign-1440.png', fullPage: true });
  await page
    .locator('.widget-missions')
    .getByRole('button', { name: 'Open Missions', exact: true })
    .last()
    .click();
  await expect(page.getByRole('heading', { name: 'Missions', exact: true })).toBeVisible();
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Dashboard', exact: true })
    .click();
  await page.getByRole('button', { name: 'Customize', exact: true }).click();
  await page.getByRole('button', { name: 'Show Traders', exact: true }).click();
  await page.getByRole('button', { name: 'Show AI Search', exact: true }).click();
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.locator('.command-trader-tabs')).toBeVisible();
  await expect(
    page.locator('.widget-traders').getByRole('button', { name: 'Find Nearest', exact: true }),
  ).toBeDisabled();
  await page
    .locator('.widget-ai')
    .getByRole('button', { name: 'Need Selenium', exact: true })
    .click();
  await expect(page.getByRole('heading', { name: 'AI Search', exact: true })).toBeVisible();
});

test('portrait dashboard keeps details and controls readable at full and half-screen heights', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1200, height: 1920 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  const details = page.getByRole('region', { name: 'System details' });
  await expect(details).toBeVisible();
  await expect(details).toContainText('High Tech');
  await expect(page.locator('details.command-system-details')).toHaveCount(0);
  const banner = page.locator('.commander-banner');
  const image = banner.getByAltText('Python cinematic artwork');
  await expect(image).toHaveJSProperty('complete', true);
  await image.evaluate((img: HTMLImageElement) => img.decode());
  await expect(banner.locator('canvas')).toHaveCount(0);
  await expect(page.locator('.widget-ship')).toHaveCount(0);
  for (const [width, height] of [
    [1200, 1920],
    [1200, 960],
    [1080, 1920],
    [900, 1600],
    [760, 1400],
    [560, 1000],
  ]) {
    await page.setViewportSize({ width, height });
    const geometry = await page.evaluate(() => {
      const widgets = Array.from(document.querySelectorAll('.command-grid > .widget')).map((e) =>
        e.getBoundingClientRect(),
      );
      const controls = Array.from(
        document.querySelectorAll('.widget-candidates select,.widget-opportunities select'),
      ).map((e) => {
        const r = e.getBoundingClientRect(),
          panel = e.closest('.widget')!.getBoundingClientRect();
        return r.left >= panel.left && r.right <= panel.right;
      });
      return {
        overflow: document.documentElement.scrollWidth > innerWidth,
        overlap: widgets.some((a, i) =>
          widgets
            .slice(i + 1)
            .some(
              (b) =>
                Math.min(a.right, b.right) > Math.max(a.left, b.left) + 1 &&
                Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top) + 1,
            ),
        ),
        controls: controls.every(Boolean),
        headerFont: parseFloat(
          getComputedStyle(document.querySelector('.widget-system .panel-heading h2')!).fontSize,
        ),
        bodyFont: parseFloat(
          getComputedStyle(document.querySelector('.hge-candidate-summary strong')!).fontSize,
        ),
      };
    });
    expect(geometry.overflow).toBe(false);
    expect(geometry.overlap).toBe(false);
    expect(geometry.controls).toBe(true);
    expect(geometry.headerFont).toBeGreaterThanOrEqual(20);
    expect(geometry.bodyFont).toBeGreaterThanOrEqual(16);
    if (width === 1200)
      await page.screenshot({
        path: `docs/screenshots/dashboard-redesign-${width}x${height}.png`,
        fullPage: height === 1920,
      });
  }
  await page.setViewportSize({ width: 1080, height: 1920 });
  await banner.screenshot({ path: 'docs/screenshots/dashboard-redesign-commander.png' });
});

test('existing preferences migrate to the reference layout while retaining their saved layout', async ({
  page,
}) => {
  await page.addInitScript(() =>
    localStorage.setItem(
      'frameshift-ui-v1',
      JSON.stringify({
        version: 1,
        state: {
          textSize: 'large',
          navigation: 'auto',
          compact: false,
          materialsWidget: { category: 'Manufactured', percent: 50, lowOnly: true },
          layout: {
            order: [
              'system',
              'ship',
              'commander',
              'hge',
              'mining',
              'materials',
              'engineers',
              'traders',
              'missions',
              'ai',
            ],
            hidden: ['ship'],
            sizes: { materials: 'wide' },
          },
          savedLayout: null,
          favorites: ['iron'],
          selected: null,
        },
      }),
    ),
  );
  await page.goto('/');
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  await expect(page.locator('.widget-outlook')).toBeVisible();
  await expect(page.locator('.widget-ship')).toHaveCount(0);
  await expect(page.locator('.widget-missions')).toBeVisible();
  await expect(page.locator('.widget-materials').getByRole('spinbutton')).toHaveValue('50');
  const saved = await page.evaluate(
    () => JSON.parse(localStorage.getItem('frameshift-ui-v1')!).state.savedLayout,
  );
  expect(saved.hidden).not.toContain('ship');
  expect(saved.order.slice(0, 5)).toEqual([
    'banner',
    'system',
    'candidates',
    'opportunities',
    'missions',
  ]);
  expect(saved.sizes.materials).toBe('wide');
});

test('version 2 layouts keep custom preferences, reveal missions after system and migrate saved layouts', async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (localStorage.getItem('frameshift-ui-v1')) return;
    const layout = {
      order: [
        'engineers',
        'ship',
        'system',
        'materials',
        'traders',
        'ai',
        'outlook',
        'commander',
        'hge',
        'mining',
        'missions',
      ],
      hidden: ['commander', 'hge', 'mining', 'missions'],
      sizes: { engineers: 'tall' },
    };
    localStorage.setItem(
      'frameshift-ui-v1',
      JSON.stringify({
        version: 2,
        state: {
          layout,
          savedLayout: layout,
          textSize: 'extra-large',
          navigation: 'rail',
          searchRadii: { hge: 250, mining: 500 },
          favorites: ['iron'],
        },
      }),
    );
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  const state = await page.evaluate(() => JSON.parse(localStorage.getItem('frameshift-ui-v1')!));
  expect(state.version).toBe(4);
  expect(state.state.layout.order.slice(0, 7)).toEqual([
    'engineers',
    'banner',
    'system',
    'candidates',
    'opportunities',
    'missions',
    'materials',
  ]);
  expect(state.state.layout.sizes.engineers).toBe('tall');
  expect(state.state.savedLayout).toEqual(state.state.layout);
  expect(state.state.searchRadii).toEqual({ hge: 250, mining: 500 });
  expect(state.state.textSize).toBe('extra-large');
  await page.getByRole('button', { name: 'Customize' }).click();
  await page.getByRole('button', { name: 'Hide Active Missions', exact: true }).click();
  await page.reload();
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  await expect(page.locator('.widget-missions')).toHaveCount(0);
  await page.getByRole('button', { name: 'Customize' }).click();
  await page.getByRole('button', { name: 'Load saved' }).click();
  await expect(page.locator('.widget-missions')).toBeVisible();
  await expect(page.locator('.widget-ship')).toHaveCount(0);
});
