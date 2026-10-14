import { test, expect } from '@playwright/test';
import { fixtureSnapshot, fixtureReport, installFixtureBridge } from '../dashboard-fixture.mjs';
import { mkdirSync } from 'node:fs';
function snapshot() {
  const value = fixtureSnapshot(),
    c = value.state.commanders['QA:Live'];
  Object.assign(c, {
    companion: { Statistics: { Exploration: { Greatest_Distance_From_Start: 1200 } } },
    ranks: { Rank: { Explore: 1 } },
    reputation: null,
    cargo: null,
    backpack: null,
    warnings: [],
    engineers: {
      one: { Engineer: 'Felicity Farseer', EngineerID: 1, Progress: 'Invited', Rank: 0 },
      two: { Engineer: 'Elvira Martuuk', EngineerID: 2, Progress: 'Unlocked', Rank: 5 },
    },
  });
  return value;
}
async function open(page: any, tab = 'Engineering Planner') {
  await page.goto('/');
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Engineers', exact: true })
    .click();
  await page.getByRole('button', { name: tab, exact: true }).click();
  await expect(page.getByRole('button', { name: 'Save focus goal' })).toBeEnabled();
}
test.beforeEach(async ({ page }) => {
  await page.addInitScript(installFixtureBridge, {
    snapshot: snapshot(),
    reportFunction: fixtureReport.toString(),
  });
});

test('responsive engineering planner and unlock graph stay usable at actual client sizes', async ({
  page,
}) => {
  test.setTimeout(120000);
  mkdirSync('.tools/engineering-browser-screenshots', { recursive: true });
  await open(page);
  for (const [width, height] of [
    [1904, 1041],
    [1584, 861],
    [1350, 729],
    [1064, 1881],
    [1064, 921],
    [884, 861],
    [744, 961],
    [560, 600],
  ]) {
    await page.setViewportSize({ width, height });
    const geometry = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth > innerWidth,
      overlaps: [...document.querySelectorAll('.engineering-columns>.panel')]
        .map((el) => el.getBoundingClientRect())
        .some((a, i, all) =>
          all
            .slice(i + 1)
            .some(
              (b) =>
                Math.min(a.right, b.right) > Math.max(a.left, b.left) + 1 &&
                Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top) + 1,
            ),
        ),
      clipped: [
        ...document.querySelectorAll(
          '.engineering-workbench button,.engineering-workbench select,.engineering-workbench input',
        ),
      ]
        .filter((el) => {
          const rect = el.getBoundingClientRect();
          return (
            rect.width > 0 &&
            !el.closest('.engineering-graph') &&
            el.scrollWidth > el.clientWidth + 3
          );
        })
        .map((el) => el.getAttribute('aria-label') || el.textContent),
    }));
    expect(geometry.overflow, `${width} page overflow`).toBe(false);
    expect(geometry.overlaps, `${width} column overlaps`).toBe(false);
    expect(geometry.clipped, `${width} clipped controls`).toEqual([]);
    await expect(
      page.getByRole('button', { name: 'Select engineer Felicity Farseer' }),
    ).toBeVisible();
    if (width === 1904 || (width === 1064 && height === 921)) {
      await page.locator('main').evaluate((el) => (el.scrollTop = 0));
      await page.screenshot({
        path: `.tools/engineering-browser-screenshots/planner-${width}x${height}.png`,
      });
      await page.getByRole('button', { name: 'Unlock Tree', exact: true }).click();
      await page.locator('main').evaluate((el) => (el.scrollTop = 0));
      await page.screenshot({
        path: `.tools/engineering-browser-screenshots/tree-${width}x${height}.png`,
      });
      await page.getByRole('button', { name: 'Engineering Planner', exact: true }).click();
    }
  }
  await page.getByRole('button', { name: 'Odyssey engineers', exact: true }).click();
  await page.getByLabel('Engineering focus').selectOption('All Engineers');
  await expect(page.locator('.engineering-node')).toHaveCount(13);
  await page.getByRole('button', { name: 'Select engineer Yi Shen' }).scrollIntoViewIfNeeded();
  await page.getByRole('button', { name: 'Select engineer Yi Shen' }).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.engineering-profile')).toContainText('Yi Shen');
  await expect(page.getByLabel('Equipment & modification')).toContainText('Night Vision');
  await page.getByRole('button', { name: 'Ship engineers', exact: true }).click();
  await page.getByLabel('Engineering focus').selectOption('All Engineers');
  await expect(page.locator('.engineering-node')).toHaveCount(25);
});

test('goals, pins, copy, live evidence, profile isolation and restart persist through functional actions', async ({
  page,
}) => {
  await open(page);
  await page.getByLabel('Goal name', { exact: true }).fill('FSD expedition');
  await page.getByRole('button', { name: 'Save engineering goal', exact: true }).click();
  const goal = page.getByRole('article', { name: 'Engineering goal FSD expedition' });
  await expect(goal).toBeVisible();
  await expect(goal).toContainText('Invited');
  await page.getByRole('button', { name: 'Save manual blueprint pin' }).click();
  await expect(page.locator('.engineering-detail-panel .engineer-pin-current')).not.toContainText(
    'Not recorded',
  );
  await page.getByRole('button', { name: 'Copy system Deciat' }).click();
  expect(await page.evaluate(() => (window as any).__dashboardFixture.copied())).toBe('Deciat');
  await goal.getByRole('button', { name: 'Pause', exact: true }).click();
  await expect(goal).toContainText('paused');
  await goal.getByRole('button', { name: 'Resume', exact: true }).click();
  await goal.getByText('Edit goal name and notes', { exact: true }).click();
  await goal.getByLabel('Goal name', { exact: true }).fill('FSD revised');
  await goal.getByRole('button', { name: 'Save name & notes' }).click();
  await expect(page.getByRole('article', { name: 'Engineering goal FSD revised' })).toBeVisible();
  await page.getByRole('button', { name: 'Unlock Tree', exact: true }).click();
  const row = page.getByRole('article', { name: 'Requirement 1 Meta Alloy' });
  await row.getByText('Manual tracking', { exact: true }).click();
  await row.getByLabel('Local completion').selectOption('yes');
  await row.getByLabel('Manual amount for 1 Meta Alloy').fill('1');
  await row.getByRole('button', { name: 'Save manual record' }).click();
  await expect(row).toContainText('Manually recorded');
  await page.evaluate(() => {
    const fixture = (window as any).__dashboardFixture;
    const value = fixture.snapshot();
    value.state.commanders['QA:Live'].companion['EngineerContribution:1'] = {
      Engineer: 'Felicity Farseer',
      Type: 'Commodity',
      Commodity: 'metaalloy',
      TotalQuantity: 0,
    };
    fixture.update(value);
  });
  await expect(row).toContainText('conflicts');
  await page.evaluate(() => {
    const fixture = (window as any).__dashboardFixture;
    const value = fixture.snapshot();
    value.state.commanders['QA:Live'].engineers.one.Progress = 'Unlocked';
    fixture.update(value);
  });
  await expect(page.locator('.engineering-profile')).toContainText('Unlocked');
  await page.reload();
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Engineers', exact: true })
    .click();
  await page.getByRole('button', { name: 'Engineering Planner', exact: true }).click();
  await expect(page.getByRole('article', { name: 'Engineering goal FSD revised' })).toBeVisible();
  await page.evaluate(() => {
    const fixture = (window as any).__dashboardFixture;
    const value = fixture.snapshot(),
      c = value.state.commanders['QA:Live'];
    value.state.commanders = {
      'QA:Legacy': { ...c, id: 'QA:Legacy', name: 'Other profile', mode: 'Legacy' },
    };
    value.state.active = 'QA:Legacy';
    fixture.update(value);
  });
  await page.getByRole('button', { name: 'Engineering Planner', exact: true }).click();
  await expect(page.getByRole('article', { name: 'Engineering goal FSD revised' })).toHaveCount(0);
  expect(
    await page.evaluate(() =>
      localStorage.getItem('qa:preference:engineering_goals:local:QA:Live'),
    ),
  ).toContain('FSD revised');
});
