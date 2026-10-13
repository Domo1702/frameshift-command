import { test, expect } from '@playwright/test';

test('reference command dashboard retains live controls in the intended panel layout', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 920 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  const grid = page.locator('.command-grid');
  const classes = await grid
    .locator(':scope > .widget')
    .evaluateAll((els) => els.map((el) => el.className.match(/widget-(\w+)/)?.[1]));
  expect(classes).toEqual([
    'system',
    'missions',
    'materials',
    'engineers',
    'traders',
    'ai',
    'outlook',
  ]);
  await expect(page.locator('.system-intelligence-grid > section')).toHaveCount(3);
  await expect(page.getByRole('heading', { name: 'Sol', exact: true })).toBeVisible();
  await expect(page.locator('.command-faction')).toHaveCount(3);
  await expect(page.getByRole('heading', { name: 'Active Missions', exact: true })).toBeVisible();
  await expect(page.getByText('Mission-board offers are not in journals.')).toHaveCount(0);
  await expect(page.locator('.hge-candidate-date')).toHaveCount(0);
  await expect(page.locator('.command-trader-tabs')).toBeVisible();
  const headerClean = await page.locator('.widget-traders .panel-heading').evaluate((header) => {
    const tabs = document.querySelector('.command-trader-tabs')!.getBoundingClientRect();
    return tabs.top >= header.getBoundingClientRect().bottom;
  });
  expect(headerClean).toBe(true);
  await expect(
    page.locator('.widget-traders').getByRole('button', { name: 'Find Nearest', exact: true }),
  ).toBeDisabled();
  const geometry = await grid.locator(':scope > .widget').evaluateAll((els) =>
    els.map((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.x, y: r.y, right: r.right, bottom: r.bottom };
    }),
  );
  expect(geometry[0].x).toBe(geometry[1].x);
  expect(geometry[0].right).toBeCloseTo(geometry[3].right, 0);
  expect(geometry[1].right).toBeCloseTo(geometry[0].right, 0);
  expect(geometry[1].y).toBeGreaterThanOrEqual(geometry[0].bottom);
  expect(geometry[2].y).toBeGreaterThanOrEqual(geometry[1].bottom);
  expect(geometry[2].y).toBe(geometry[3].y);
  expect(geometry[4].y).toBe(geometry[5].y);
  expect(geometry[5].y).toBe(geometry[6].y);
  await page.screenshot({ path: 'docs/screenshots/command-dashboard-wide.png', fullPage: true });
  await page.setViewportSize({ width: 1250, height: 900 });
  const intermediate = await page.locator('.widget-missions').boundingBox();
  const system = await page.locator('.widget-system').boundingBox();
  expect(intermediate!.width).toBeCloseTo(system!.width, 0);
  await page.setViewportSize({ width: 1440, height: 920 });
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
  await page
    .locator('.widget-ai')
    .getByRole('button', { name: 'Need Selenium', exact: true })
    .click();
  await expect(page.getByRole('heading', { name: 'AI Search', exact: true })).toBeVisible();
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Dashboard', exact: true })
    .click();
  for (const width of [560, 760, 1080]) {
    await page.setViewportSize({ width, height: 1400 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
  await page.setViewportSize({ width: 760, height: 1400 });
  await page.screenshot({
    path: 'docs/screenshots/command-dashboard-portrait.png',
    fullPage: true,
  });
});

test('portrait dashboard stays readable at full-HD width with visible system details and fitted HGE controls', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1080, height: 1920 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  const details = page.getByRole('region', { name: 'System details' });
  await expect(details).toBeVisible();
  await expect(details).toContainText('High Tech');
  await expect(page.locator('details.command-system-details')).toHaveCount(0);
  await expect(page.locator('.hge-candidate-context')).not.toContainText('Sol');
  for (const [width, height] of [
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
      const select = document
        .querySelector('.hge-candidate-context select')!
        .getBoundingClientRect();
      const hge = document.querySelector('.intel-hge')!.getBoundingClientRect();
      const name = document.querySelector('.system-name')!.getBoundingClientRect();
      const details = document.querySelector('.command-system-details')!.getBoundingClientRect();
      const header = document.querySelector('.widget-system .panel-heading h2')!;
      const row = document.querySelector('.hge-candidate-summary strong')!;
      return {
        overflow: document.documentElement.scrollWidth > innerWidth,
        stacked: widgets.every((r, i) => i === 0 || r.top >= widgets[i - 1].bottom),
        fitted: select.left >= hge.left && select.right <= hge.right,
        detailsBelow: details.top >= name.bottom,
        headerFont: parseFloat(getComputedStyle(header).fontSize),
        bodyFont: parseFloat(getComputedStyle(row).fontSize),
        hero: document.querySelector('.command-system-banner')!.getBoundingClientRect().height,
      };
    });
    expect(geometry.overflow).toBe(false);
    expect(geometry.stacked).toBe(true);
    expect(geometry.fitted).toBe(true);
    expect(geometry.detailsBelow).toBe(true);
    expect(geometry.headerFont).toBeGreaterThanOrEqual(20);
    expect(geometry.bodyFont).toBeGreaterThanOrEqual(16);
    expect(geometry.hero).toBeGreaterThanOrEqual(260);
    if (width === 1080 || width === 760)
      await page.screenshot({ path: `docs/screenshots/dashboard-clean-portrait-${width}.png` });
  }
  await page.setViewportSize({ width: 1080, height: 1920 });
  const banner = page.locator('.command-system-banner');
  await expect(banner.getByAltText('Python hull illustration')).toBeVisible();
  await expect(page.locator('.widget-ship')).toHaveCount(0);
  await expect(banner.locator('canvas')).toHaveCount(0);
  await expect(banner.getByRole('button')).toHaveCount(0);
  await banner.screenshot({ path: 'docs/screenshots/dashboard-current-ship-banner.png' });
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
  expect(saved.order.slice(0, 2)).toEqual(['system', 'missions']);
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
  expect(state.version).toBe(3);
  expect(state.state.layout.order.slice(0, 4)).toEqual([
    'engineers',
    'system',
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
