import { test, expect } from '@playwright/test';
test('nearby tools respect replay privacy and trade planner uses recorded quantities', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Live Galaxy', exact: true })
    .click();
  await page.getByLabel('System Search workflow').selectOption('Stations & Services');
  await expect(page.locator('.sys-console')).toContainText('external searches are disabled');
  await expect(
    page.getByRole('heading', { name: 'Material Trade Planner', exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Materials', exact: true })
    .click();
  await page.getByRole('button', { name: 'Trade planner', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Material Trade Planner', exact: true }),
  ).toBeVisible();
  const panel = page
    .locator('.panel')
    .filter({ has: page.getByRole('heading', { name: 'Material Trade Planner', exact: true }) });
  await panel.getByLabel('Give').selectOption('iron');
  await panel.getByLabel('Receive').selectOption('zinc');
  await panel.getByLabel('Quantity wanted').fill('2');
  await expect(panel).toContainText('Give 12');
  await expect(panel).toContainText('116 given material');
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'HGE Finder', exact: true })
    .click();
  await page.getByRole('button', { name: 'Candidate systems', exact: true }).click();
  await expect(page.locator('main')).toContainText('Predicted HGE Candidates');
  await expect(page.locator('main')).toContainText('not a discovered signal');
});
test('progression budget, SLEF import and fit proposal work through UI', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Ships & Builds', exact: true })
    .click();
  await page.getByRole('button', { name: 'Build Planner', exact: true }).click();
  await page.getByLabel('Build preset').selectOption('Trading');
  await page.getByRole('button', { name: 'Configure Frame shift drive', exact: true }).click();
  await page.getByLabel('Engineering blueprint').selectOption('FSD_LongRange');
  await page.getByLabel('Engineering grade').selectOption('5');
  await page.getByRole('button', { name: 'Plan all grades', exact: false }).click();
  await expect(page.getByLabel('G5 remaining rolls')).toHaveValue('5');
  await page.getByRole('button', { name: 'Apply to Draft', exact: true }).click();
  await page.getByText('Constrained Jump Fit Search', { exact: true }).click();
  await page.getByRole('button', { name: 'Find jump fit', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Apply candidate to draft', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Apply candidate to draft', exact: true }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export SLEF', exact: true }).click();
  expect((await download).suggestedFilename()).toContain('.slef.json');
});
test('engineer pin plans persist and new screens fit a portrait viewport', async ({ page }) => {
  await page.setViewportSize({ width: 760, height: 1100 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Engineers', exact: true })
    .click();
  await page.getByRole('button', { name: 'Pinned Blueprints', exact: true }).click();
  await page
    .getByLabel('Reference Pinned blueprint for Felicity Farseer')
    .selectOption('frameshiftdrive:FSD_LongRange');
  await page.reload();
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Engineers', exact: true })
    .click();
  await page.getByRole('button', { name: 'Pinned Blueprints', exact: true }).click();
  await expect(page.getByLabel('Reference Pinned blueprint for Felicity Farseer')).toHaveValue(
    'frameshiftdrive:FSD_LongRange',
  );
  for (const name of ['Live Galaxy', 'Mining', 'Missions']) {
    await page.getByRole('navigation').getByRole('button', { name, exact: true }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
});
