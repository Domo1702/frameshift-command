import { test, expect, type Page } from '@playwright/test';
import { fixtureReport, installFixtureBridge } from '../dashboard-fixture.mjs';
import { installConsoleOptions } from '../console-fixture.mjs';
import { shipsSnapshot } from '../ships-fixture.mjs';
import { readFile } from 'node:fs/promises';

async function start(page: Page) {
  await page.addInitScript(installFixtureBridge, {
    snapshot: shipsSnapshot(),
    reportFunction: fixtureReport.toString(),
  });
  await page.addInitScript(installConsoleOptions, {});
  await page.setViewportSize({ width: 1184, height: 921 });
  await page.goto('/', { timeout: 60000 });
  await page
    .locator('.sidebar')
    .getByRole('button', { name: 'Ships & Builds', exact: true })
    .click();
}
const tab = (page: Page, name: string) =>
  page
    .getByRole('navigation', { name: 'Ships & Builds views' })
    .getByRole('button', { name, exact: true })
    .click();
async function configureFsd(page: Page) {
  await tab(page, 'Build Planner');
  await page.getByLabel('Build preset').selectOption('Trading');
  await page.getByRole('button', { name: 'Configure Frame shift drive', exact: true }).click();
}
test('fleet uses selected-hull imagery, recorded loadouts and focused model viewer', async ({
  page,
}) => {
  await start(page);
  await expect(page.locator('.studio-fleet-row')).toHaveCount(5);
  await expect(page.locator('.studio-fleet-hero')).toContainText('Synthetic Venture');
  await expect(page.locator('.studio-fleet-hero img')).toHaveAttribute('src', /krait/);
  await page.locator('.studio-fleet-row').filter({ hasText: 'Anaconda' }).click();
  await expect(page.locator('.studio-fleet-hero img')).toHaveAttribute('src', /anaconda/);
  await expect(page.locator('.studio-recorded-loadout')).toContainText('Frame shift drive');
  await page.getByRole('button', { name: 'View Ship Model', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('Import 3D mesh');
  await expect(page.getByRole('dialog').locator('.ship-visual')).toHaveAttribute(
    'data-hull',
    'anaconda',
  );
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Create From Recorded Loadout', exact: true }).click();
  await expect(page.getByLabel('Build name', { exact: true })).toHaveValue(
    'Synthetic Long Road recorded draft',
  );
  await expect(page.locator('.studio-slot-row').filter({ hasText: 'Empty slot' })).not.toHaveCount(
    0,
  );
});
test('stored inventory combines filters, leaves unknown estimates unknown and reuses only a compatible base fit', async ({
  page,
}) => {
  await start(page);
  await tab(page, 'Stored Modules');
  await expect(page.locator('.studio-inventory-table tbody tr')).toHaveCount(12);
  await page.getByLabel('Storage location', { exact: true }).selectOption('Sol');
  await page.getByLabel('Stored engineering state').selectOption('no');
  await expect(page.locator('.studio-inventory-table tbody tr')).toHaveCount(6);
  await page.getByLabel('Search stored modules').fill('drive');
  await expect(page.locator('.studio-inventory-table tbody tr')).toHaveCount(1);
  await page.locator('.studio-inventory-table .studio-text-button').click();
  await expect(page.getByRole('dialog')).toContainText('copies its catalog base fit only');
  await page.getByRole('button', { name: 'Use Base Fit In Build Draft', exact: true }).click();
  await expect(page.getByLabel('Build name', { exact: true })).toBeVisible();
  await expect(
    page.locator('.studio-slot-row').filter({ hasText: 'Frame shift drive' }),
  ).not.toContainText('Empty slot');
  await tab(page, 'Stored Modules');
  await page.getByRole('button', { name: 'Clear filters', exact: true }).click();
  await expect(page.locator('.studio-inventory-table tbody tr')).toHaveCount(12);
  await expect(page.locator('.studio-inventory-table')).toContainText('Unknown');
  await page.getByRole('button', { name: 'Plan Transfer', exact: true }).first().click();
  await expect(
    page.getByRole('dialog', { name: 'Plan Transfer — Information Only' }),
  ).toContainText('Arrange any transfer inside Elite Dangerous');
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    const b = (window as any).__dashboardFixture,
      s = b.snapshot();
    s.state.commanders[s.state.active].stored_modules.forEach((m: any) => delete m.StarSystem);
    b.update(s);
  });
  await expect(page.locator('.studio-summary-strip')).toContainText('0 known systems');
});
test('module configuration is transactional, restricts grades and carries contextual engineering and material links', async ({
  page,
}) => {
  await start(page);
  await configureFsd(page);
  const modal = page.getByRole('dialog', { name: 'Module Configuration', exact: true });
  await page.getByLabel('Engineering blueprint', { exact: true }).selectOption('FSD_LongRange');
  await page.getByLabel('Engineering grade').selectOption('5');
  await page.getByRole('button', { name: 'Plan all grades', exact: false }).click();
  await expect(page.getByLabel('G5 remaining rolls')).toHaveValue('5');
  await page.getByLabel('G1 remaining rolls').fill('0');
  await expect(modal).toContainText('Available Engineers');
  await page.getByRole('button', { name: 'Open in Engineering', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Engineering Planner', exact: true }),
  ).toBeVisible();
  await page
    .locator('.sidebar')
    .getByRole('button', { name: 'Ships & Builds', exact: true })
    .click();
  await expect(modal).toBeVisible();
  await expect(page.getByLabel('Engineering grade')).toHaveValue('5');
  await modal.locator('.studio-material-table .studio-text-button').first().click();
  await expect(page.locator('.material-dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await page
    .locator('.sidebar')
    .getByRole('button', { name: 'Ships & Builds', exact: true })
    .click();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(
    page.locator('.studio-slot-row').filter({ hasText: 'Frame shift drive' }).locator('.orange'),
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'Configure Frame shift drive', exact: true }).click();
  await page.getByLabel('Engineering blueprint', { exact: true }).selectOption('FSD_LongRange');
  await page.getByRole('button', { name: 'Apply to Draft', exact: true }).click();
  await expect(
    page.locator('.studio-slot-row').filter({ hasText: 'Frame shift drive' }).locator('.orange'),
  ).toHaveCount(1);
});
test('saved library persists, compares, confirms overwrites/deletions and protects dirty hull changes', async ({
  page,
}) => {
  await start(page);
  await tab(page, 'Build Planner');
  await page.getByLabel('Build preset').selectOption('Trading');
  await page.getByLabel('Build name', { exact: true }).fill('Synthetic Trader');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Build saved');
  await page.getByRole('button', { name: 'Duplicate', exact: true }).click();
  await page.getByLabel('Build name', { exact: true }).fill('Synthetic Trader Two');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Build saved');
  await tab(page, 'Saved Builds');
  await expect(page.locator('.studio-library-row')).toHaveCount(2);
  await page.getByLabel('Compare build').selectOption({ label: 'Synthetic Trader' });
  await expect(page.locator('.studio-comparison')).toContainText('Cargo Capacity');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export FrameShift JSON', exact: true }).click();
  expect((await download).suggestedFilename()).toContain('.frameshift.json');
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.locator('.studio-library-row')).toHaveCount(2);
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(page.locator('.studio-library-row')).toHaveCount(1);
  await page.reload();
  await page
    .locator('.sidebar')
    .getByRole('button', { name: 'Ships & Builds', exact: true })
    .click();
  await tab(page, 'Saved Builds');
  await expect(page.locator('.studio-library-row')).toHaveCount(1);
  await tab(page, 'Build Planner');
  await page.getByLabel('Build name', { exact: true }).fill('Unsaved work');
  await page.getByLabel('Build hull').selectOption('anaconda');
  await expect(page.getByRole('dialog', { name: 'Replace Unsaved Draft?' })).toBeVisible();
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByLabel('Build name', { exact: true })).toHaveValue('Unsaved work');
});
test('all four views and centered popup fit supported client sizes with accessible actions', async ({
  page,
}) => {
  await start(page);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  for (const size of [
    [1184, 921],
    [1064, 921],
    [1904, 1041],
    [1584, 861],
    [1350, 729],
    [884, 861],
    [744, 961],
    [544, 561],
  ]) {
    await page.setViewportSize({ width: size[0], height: size[1] });
    for (const view of ['My Fleet', 'Stored Modules', 'Build Planner', 'Saved Builds']) {
      await tab(page, view);
      const overflow = await page.evaluate(() => ({
        ok: document.documentElement.scrollWidth <= innerWidth,
        items: Array.from(document.querySelectorAll('main *'))
          .filter((e) => e.getBoundingClientRect().right > innerWidth + 1)
          .slice(0, 7)
          .map((e) => ({
            tag: e.tagName,
            cls: e.className,
            right: e.getBoundingClientRect().right,
          })),
      }));
      expect(overflow.ok, JSON.stringify({ size, view, items: overflow.items })).toBe(true);
    }
    await tab(page, 'Build Planner');
    await page.getByRole('button', { name: 'Configure Frame shift drive', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Module Configuration', exact: true });
    await expect(
      dialog.getByRole('button', { name: 'Apply to Draft', exact: true }),
    ).toBeInViewport();
    const center = await dialog.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return {
        x: Math.abs(r.x + r.width / 2 - document.documentElement.clientWidth / 2),
        y: Math.abs(r.y + r.height / 2 - innerHeight / 2),
      };
    });
    expect(center.x).toBeLessThan(2);
    expect(center.y).toBeLessThan(2);
    await page.keyboard.press('Escape');
    await expect(
      page.getByRole('button', { name: 'Configure Frame shift drive', exact: true }),
    ).toBeFocused();
  }
  expect(errors).toEqual([]);
});

test('optimizer remains reviewable and FrameShift/SLEF exchange round-trips through actual files', async ({
  page,
}) => {
  await start(page);
  await tab(page, 'Build Planner');
  await page.getByLabel('Build preset').selectOption('Trading');
  await page.getByText('Constrained Jump Fit Search', { exact: true }).click();
  await page.getByRole('button', { name: 'Find jump fit', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Apply candidate to draft', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Discard candidate', exact: true }).click();
  await expect(page.locator('.studio-candidate')).toHaveCount(0);
  await page.getByRole('button', { name: 'Find jump fit', exact: true }).click();
  await page.getByRole('button', { name: 'Apply candidate to draft', exact: true }).click();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Build saved');
  for (const format of ['SLEF', 'FrameShift']) {
    const pending = page.waitForEvent('download');
    await page
      .getByRole('button', { name: format === 'SLEF' ? 'Export SLEF' : 'Export', exact: true })
      .click();
    const download = await pending;
    const data = await readFile((await download.path())!);
    expect(JSON.parse(data.toString())).toBeTruthy();
    await page.getByLabel('Import build file').setInputFiles({
      name: download.suggestedFilename(),
      mimeType: 'application/json',
      buffer: data,
    });
    const confirmation = page.getByRole('dialog', { name: 'Replace Unsaved Draft?' });
    if (await confirmation.isVisible())
      await confirmation.getByRole('button', { name: 'Confirm', exact: true }).click();
    await expect(page.getByLabel('Build hull')).toHaveValue('python');
    await expect(
      page.locator('.studio-slot-row').filter({ hasText: 'Frame shift drive' }),
    ).not.toContainText('Empty slot');
  }
});

test('drafts and pending edits remain isolated across Commander and replay scopes and survive returning', async ({
  page,
}) => {
  await start(page);
  await tab(page, 'Build Planner');
  await page.getByLabel('Build name', { exact: true }).fill('Live scoped work');
  await page.evaluate(() => {
    const bridge = (window as any).__dashboardFixture,
      next = bridge.snapshot(),
      first = next.state.commanders[next.state.active];
    next.state.commanders['SECOND:Live'] = {
      ...structuredClone(first),
      id: 'SECOND:Live',
      name: 'SECOND SYNTHETIC CMDR',
    };
    bridge.update(next);
  });
  await page.getByLabel('Commander profile').selectOption('SECOND:Live');
  await tab(page, 'Build Planner');
  await expect(page.getByLabel('Build name', { exact: true })).not.toHaveValue('Live scoped work');
  await page.getByLabel('Build name', { exact: true }).fill('Second scoped work');
  await page.getByLabel('Commander profile').selectOption('QA:Live');
  await expect(page.getByLabel('Build name', { exact: true })).toHaveValue('Live scoped work');
  await page.evaluate(() => {
    const b = (window as any).__dashboardFixture,
      s = b.snapshot();
    s.demo = true;
    b.update(s);
  });
  await tab(page, 'Build Planner');
  await expect(page.getByLabel('Build name', { exact: true })).not.toHaveValue('Live scoped work');
  await page.evaluate(() => {
    const b = (window as any).__dashboardFixture,
      s = b.snapshot();
    s.demo = false;
    b.update(s);
  });
  await expect(page.getByLabel('Build name', { exact: true })).toHaveValue('Live scoped work');
  await page.reload();
  await page
    .locator('.sidebar')
    .getByRole('button', { name: 'Ships & Builds', exact: true })
    .click();
  await tab(page, 'Build Planner');
  await expect(page.getByLabel('Build name', { exact: true })).toHaveValue('Live scoped work');
});

test('grade-one recipes cannot select G5 and imported meshes remain local and persist per hull', async ({
  page,
}) => {
  await start(page);
  await tab(page, 'Build Planner');
  await page.getByLabel('Build preset').selectOption('Combat');
  await page
    .getByRole('button', { name: /^Configure Utility mount/ })
    .first()
    .click();
  await page
    .getByLabel('Engineering blueprint', { exact: true })
    .selectOption('Misc_HeatSinkCapacity');
  await expect(page.getByLabel('Engineering grade').locator('option')).toHaveCount(1);
  await expect(page.getByLabel('Engineering grade')).toHaveValue('1');
  await expect(page.getByRole('dialog')).toContainText('Ram Tah');
  await expect(page.getByRole('dialog')).not.toContainText('Felicity Farseer');
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await tab(page, 'My Fleet');
  await page.getByRole('button', { name: 'View Ship Model', exact: true }).click();
  const mesh = `solid synthetic\nfacet normal 0 0 1\nouter loop\nvertex 0 0 0\nvertex 1 0 0\nvertex 0 1 1\nendloop\nendfacet\nendsolid synthetic\n`;
  await page.getByLabel('Import 3D model for Krait Mk II').setInputFiles({
    name: 'synthetic-test.stl',
    mimeType: 'model/stl',
    buffer: Buffer.from(mesh),
  });
  await expect(page.getByRole('button', { name: 'Auto rotate', exact: true })).toBeEnabled({
    timeout: 30000,
  });
  await expect(page.getByRole('dialog')).toContainText('Saved for this hull.');
  await page.getByRole('button', { name: 'Auto rotate', exact: true }).click();
  await page.getByRole('button', { name: 'Reset view', exact: true }).click();
  await page.keyboard.press('Escape');
  await page.reload();
  await page
    .locator('.sidebar')
    .getByRole('button', { name: 'Ships & Builds', exact: true })
    .click();
  await tab(page, 'My Fleet');
  await page.getByRole('button', { name: 'View Ship Model', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('synthetic-test.stl', { timeout: 30000 });
  await expect(page.getByRole('button', { name: 'Auto rotate', exact: true })).toBeEnabled();
});
