import { test, expect } from '@playwright/test';
import { fixtureSnapshot, fixtureReport, installFixtureBridge } from '../dashboard-fixture.mjs';

test('alien quantities, journal-only details, live updates and profile isolation remain readable', async ({
  page,
}) => {
  const snapshot = fixtureSnapshot();
  const c = snapshot.state.commanders[snapshot.state.active];
  c.companion.MaterialsSnapshot = { categories: ['Raw', 'Manufactured', 'Encoded'] };
  Object.assign(c.materials, {
    guardian_powercell: { name: 'guardian_powercell', category: 'Manufactured', count: 17 },
    tg_causticshard: {
      name: 'tg_causticshard',
      display_name: 'Caustic Shard',
      category: 'Manufactured',
      count: 7,
    },
    tg_wreckagecomponents: { name: 'tg_wreckagecomponents', category: 'Manufactured', count: 0 },
    ancientbiologicaldata: { name: 'ancientbiologicaldata', category: 'Encoded', count: 11 },
  });
  await page.addInitScript(installFixtureBridge, {
    snapshot,
    reportFunction: fixtureReport.toString(),
  });
  await page.goto('/');
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Materials', exact: true })
    .click();
  await page.getByRole('tab', { name: 'MANUFACTURED', exact: true }).click();
  const guardian = page.getByRole('article', { name: 'Guardian Power Cell', exact: true });
  const shard = page.getByRole('article', { name: 'Caustic Shard', exact: true });
  await expect(guardian).toContainText('17 owned');
  await expect(shard).toContainText('7 owned');
  await expect(shard.getByLabel('Grade unknown', { exact: true })).toHaveText('G?');
  await expect(shard.getByRole('meter')).toHaveCount(0);
  await page.getByLabel('Material family', { exact: true }).selectOption('Thargoid');
  await page.getByRole('checkbox', { name: 'Owned only', exact: true }).check();
  await expect(page.locator('.material-card')).toHaveCount(1);
  await shard.getByRole('button', { name: 'Details for Caustic Shard', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Owned · limit unverified');
  await expect(dialog).toContainText('Grade unknown');
  await dialog.getByRole('button', { name: 'Traders', exact: true }).click();
  await expect(
    dialog.getByRole('button', { name: 'Search traders within 100 LY', exact: true }),
  ).toBeDisabled();
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    const f = (window as any).__dashboardFixture,
      s = f.snapshot();
    s.state.commanders[s.state.active].materials.tg_causticshard.count = 10;
    f.update(s);
  });
  await expect(shard).toContainText('10 owned');
  await page.getByRole('button', { name: 'Reset filters', exact: true }).click();
  await page.getByRole('checkbox', { name: 'Owned only', exact: true }).check();
  for (const width of [1064, 544]) {
    await page.setViewportSize({ width, height: 921 });
    await expect(shard).toContainText('10 owned');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
      true,
    );
    expect(await shard.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    await page.screenshot({
      path: `test-results/screenshots/material-inventory-owned-${width}.png`,
    });
  }
  await page.getByRole('tab', { name: 'ENCODED', exact: true }).click();
  await expect(
    page.getByRole('article', { name: 'Pattern Alpha Obelisk Data', exact: true }),
  ).toContainText('11 owned');
  await page.evaluate(() => {
    const f = (window as any).__dashboardFixture,
      s = f.snapshot();
    const c = structuredClone(s.state.commanders[s.state.active]);
    c.id = 'SECOND:Live';
    c.name = 'Second Synthetic Commander';
    c.materials = {};
    s.state.active = c.id;
    s.state.commanders[c.id] = c;
    f.update(s);
  });
  await page.getByRole('tab', { name: 'MANUFACTURED', exact: true }).click();
  await expect(page.getByRole('article', { name: 'Caustic Shard', exact: true })).toHaveCount(0);
  await expect(guardian).toContainText('0 owned');
});
