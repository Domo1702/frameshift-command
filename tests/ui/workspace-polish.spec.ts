import { test, expect, type Page } from '@playwright/test';
import { fixtureReport, installFixtureBridge } from '../dashboard-fixture.mjs';
import { marketSnapshot, installMarketOptions } from '../market-fixture.mjs';
import {
  systemSnapshot,
  systemReport,
  systemSpanshReport,
  installSystemFixture,
} from '../system-fixture.mjs';

async function open(page: Page, system = false) {
  const snapshot = system ? systemSnapshot() : marketSnapshot();
  const c = snapshot.state.commanders[snapshot.state.active];
  c.missions = {
    active: {
      MissionID: 1,
      LocalisedName: 'Deliver research supplies to Synthetic Orbital',
      Faction: 'Synthetic Research Cooperative',
      DestinationSystem: 'Sirius',
      DestinationStation: 'Synthetic Orbital',
      Reward: 450000,
      Expiry: '2099-01-01T12:00:00Z',
      status: 'Active',
    },
    completed: {
      MissionID: 2,
      LocalisedName: 'Completed courier task',
      DestinationSystem: 'Sol',
      status: 'Completed',
    },
  };
  await page.addInitScript(installFixtureBridge, {
    snapshot,
    reportFunction: fixtureReport.toString(),
  });
  await page.addInitScript(installMarketOptions);
  if (system)
    await page.addInitScript(installSystemFixture, {
      reports: Object.fromEntries(
        ['Karama', 'Sirius'].map((name) => [
          name,
          Object.fromEntries(
            ['system', 'stations', 'bodies', 'factions'].map((kind) => [
              kind,
              systemReport(kind, name),
            ]),
          ),
        ]),
      ),
      spanshReport: systemSpanshReport.toString(),
      spansh: true,
      external: true,
    });
  await page.goto('/');
}
async function fits(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
    true,
  );
  const main = page.locator('main');
  expect(await main.evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
}

test('compact material cards and grade placement persist across categories, alien rows and narrow layouts', async ({
  page,
}) => {
  await open(page);
  await page.locator('.sidebar').getByRole('button', { name: 'Materials', exact: true }).click();
  for (const width of [1904, 1064, 744, 544]) {
    await page.setViewportSize({ width, height: 921 });
    let reference: number | undefined;
    for (const category of ['RAW', 'MANUFACTURED', 'ENCODED']) {
      await page.getByRole('tab', { name: category, exact: true }).click();
      const metrics = await page.locator('.material-card').evaluateAll((cards) =>
        cards.map((c) => {
          const r = c.getBoundingClientRect(),
            grade = c.querySelector('.material-tile-grade')!.getBoundingClientRect(),
            art = c.querySelector('.material-artwork')!.getBoundingClientRect(),
            button = c.querySelector('.material-open')!;
          return {
            width: r.width,
            height: r.height,
            gradeAbove: grade.bottom <= art.top + 1,
            overflow: button.scrollHeight > button.clientHeight + 1,
          };
        }),
      );
      expect(metrics.length).toBeGreaterThan(0);
      for (const m of metrics) {
        expect(m.height).toBe(88);
        expect(m.width).toBeGreaterThan(m.height);
        expect(m.gradeAbove).toBe(true);
        expect(m.overflow).toBe(false);
        expect(Math.abs(m.width - (reference ?? m.width))).toBeLessThan(1.1);
      }
      reference = metrics[0].width;
      await expect(page.locator('.material-card [role="meter"]')).toHaveCount(0);
      if (category !== 'RAW') {
        const guardian = page.getByRole('region', { name: 'Guardian family', exact: true }),
          thargoid = page.getByRole('region', { name: 'Thargoid family', exact: true });
        expect(await guardian.locator('.material-card').count()).toBeGreaterThan(0);
        expect(await thargoid.locator('.material-card').count()).toBeGreaterThan(0);
        await expect(guardian).not.toContainText('Thargoid');
        if (width === 1064)
          await page.screenshot({
            path: `test-results/screenshots/materials-compact/${category.toLowerCase()}-1064.png`,
          });
      }
      await fits(page);
    }
  }
  await page.getByLabel('Material sort').selectOption('alphabetical');
  await expect(page.getByRole('region', { name: 'Guardian family', exact: true })).toBeAttached();
  await page.getByLabel('Material family', { exact: true }).selectOption('Guardian');
  await expect(page.locator('.material-card')).toHaveCount(8);
});

test('mission filters, record disclosure and stop planner remain usable in the polished layout', async ({
  page,
}) => {
  await open(page);
  await page.locator('.sidebar').getByRole('button', { name: 'Missions', exact: true }).click();
  await expect(page.locator('.missions-count')).toContainText('1 shown');
  await expect(page.locator('.missions-table')).toContainText('450,000 Cr');
  await page.getByText('Journal record', { exact: true }).click();
  await expect(page.locator('.mission-evidence')).toContainText('Mission 1');
  await page.getByLabel('Include history').check();
  await expect(page.locator('.missions-count')).toContainText('2 shown');
  await page.getByPlaceholder('Search missions…').fill('courier');
  await expect(page.locator('.missions-count')).toContainText('1 shown');
  await expect(page.locator('.missions-table')).toContainText('Completed courier task');
  await page.getByPlaceholder('Search missions…').fill('');
  await page.locator('.mission-planner > summary').click();
  await expect(
    page.getByRole('heading', { name: 'Mission Stop Planner', exact: true }),
  ).toBeVisible();
  for (const width of [1904, 1064, 744, 544]) {
    await page.setViewportSize({ width, height: 921 });
    await fits(page);
    if (width === 1064)
      await page.screenshot({
        path: 'test-results/screenshots/workspace-polish/missions-1064.png',
      });
  }
});

test('rare goods can be selected, searched and restored without changing provider consent', async ({
  page,
}) => {
  await open(page);
  await page.locator('.sidebar').getByRole('button', { name: 'Commodities', exact: true }).click();
  await page.getByLabel('Commodity type', { exact: true }).selectOption('Rare');
  await expect(page.getByLabel('Search commodities', { exact: true })).toHaveValue('Lavian Brandy');
  await expect(page.locator('#commodity-catalog option')).toHaveCount(142);
  await page.getByRole('button', { name: 'Search Markets', exact: true }).click();
  await expect(page.locator('.market-results')).toContainText('Lavian Brandy');
  for (const width of [1904, 1064, 744, 544]) {
    await page.setViewportSize({ width, height: 921 });
    await fits(page);
    if (width === 1064)
      await page.screenshot({
        path: 'test-results/screenshots/workspace-polish/rare-commodities-1064.png',
      });
  }
  await page.reload();
  await page.locator('.sidebar').getByRole('button', { name: 'Commodities', exact: true }).click();
  await expect(page.getByLabel('Commodity type', { exact: true })).toHaveValue('Rare');
  await expect(page.getByLabel('Search commodities', { exact: true })).toHaveValue('Lavian Brandy');
});

test('integrated outfitting retains seller search, copy and detail dialogs across window sizes', async ({
  page,
}) => {
  await open(page, true);
  await page.locator('.sidebar').getByRole('button', { name: 'Live Galaxy', exact: true }).click();
  await page.getByLabel('System Search workflow', { exact: true }).selectOption('Outfitting');
  await page.getByLabel('Component category', { exact: true }).selectOption('Cargo racks');
  await page.getByLabel('Component module size', { exact: true }).selectOption('6');
  await page.getByLabel('Component rating', { exact: true }).selectOption('E');
  await page.getByRole('button', { name: 'Find nearest', exact: true }).click();
  await expect(
    page.locator('.component-seller').filter({ hasText: 'Synthetic Galaxy Port' }),
  ).toHaveCount(1);
  await page.getByRole('button', { name: /Copy system for/ }).click();
  expect(await page.evaluate(() => (window as any).__dashboardFixture.copied())).toBe('Karama');
  for (const width of [1904, 1064, 744, 544]) {
    await page.setViewportSize({ width, height: 921 });
    await fits(page);
    if (width === 1064)
      await page.screenshot({
        path: 'test-results/screenshots/workspace-polish/outfitting-1064.png',
      });
  }
  await page.getByRole('button', { name: 'View Seller Reports', exact: true }).click();
  await expect(
    page.getByRole('dialog', { name: 'Outfitting Seller Reports', exact: true }),
  ).toContainText('Synthetic Galaxy Port');
});
