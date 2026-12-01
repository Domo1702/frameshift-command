import { test, expect } from '@playwright/test';
import { fixtureReport, installFixtureBridge } from '../dashboard-fixture.mjs';
import { operationsSnapshot, installOperationsBridge } from '../operations-fixture.mjs';
test('full-width command panel uses actual state, recorded ammo and safe fallbacks', async ({
  page,
}) => {
  const snapshot = operationsSnapshot(),
    c = snapshot.state.commanders[snapshot.state.active];
  c.ships['20'].timestamp = new Date().toISOString();
  c.ships['20'].Modules = [
    {
      Slot: 'HugeHardpoint1',
      Item: 'hpt_multicannon_gimbal_huge',
      AmmoInClip: 90,
      AmmoInHopper: 2010,
    },
    {
      Slot: 'HugeHardpoint2',
      Item: 'hpt_multicannon_gimbal_huge',
      AmmoInClip: 90,
      AmmoInHopper: 2010,
    },
    { Slot: 'LargeHardpoint1', Item: 'hpt_beamlaser_fixed_large' },
    { Slot: 'MediumHardpoint1', Item: 'hpt_railgun_fixed_medium', AmmoInClip: 1, AmmoInHopper: 80 },
    { Slot: 'MediumHardpoint2', Item: 'hpt_railgun_fixed_medium', AmmoInClip: 0, AmmoInHopper: 0 },
  ];
  await page.addInitScript(installFixtureBridge, {
    snapshot,
    reportFunction: fixtureReport.toString(),
  });
  await page.addInitScript(installOperationsBridge);
  await page.goto('/');
  await page
    .locator('.sidebar')
    .getByRole('button', { name: 'Combat Operations', exact: true })
    .click();
  const own = page.getByRole('region', { name: 'My Ship — Combat Status', exact: true });
  await expect(own).toContainText('90 / 2,010 each');
  await expect(own).toContainText('No ammunition');
  await expect(own).toContainText('0 / 0');
  await expect(own).toContainText('Charge % unavailable');
  await expect(own).toContainText('Last reported');
  await expect(own).toContainText('Ammo is last recorded; firing is not tracked.');
  for (const [width, height] of [
    [1904, 1041],
    [1584, 861],
    [1350, 729],
    [1064, 1881],
    [1064, 921],
    [884, 861],
    [744, 961],
    [544, 561],
  ]) {
    await page.setViewportSize({ width, height });
    const geometry = await own.evaluate((el) => {
      const grid = el.closest('.ops-combat-layout')!,
        r = el.getBoundingClientRect();
      return {
        full: Math.abs(r.width - grid.clientWidth) < 2,
        first: grid.firstElementChild?.contains(el),
        overflow: document.documentElement.scrollWidth > innerWidth,
        clipped: el.scrollWidth > el.clientWidth + 1,
      };
    });
    expect(geometry).toEqual({ full: true, first: true, overflow: false, clipped: false });
    if ((width === 1064 && height === 921) || width === 1904 || width === 544) {
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({
        path: `test-results/screenshots/combat-command/command-${width}x${height}.png`,
        fullPage: true,
      });
    }
  }
  await page.getByRole('button', { name: 'Arrange panels', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Move My Ship — Combat Status', exact: true }),
  ).toHaveCount(0);
  await page.evaluate(() => {
    const f = (window as any).__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active];
    c.companion.Status.FireGroup = 3;
    c.companion.Status.Pips = [3, 5, 4];
    c.companion.Status.Flags = 2 ** 24 + 8 + 32 + 1024 + 65536 + 1048576;
    f.update(s);
  });
  await expect(own.locator('.ops-ship-state-strip')).toContainText('Flight assistOFF');
  await expect(own.locator('.ops-ship-state-strip')).toContainText('Silent runningON');
  await expect(own.locator('.ops-ship-state-strip')).toContainText('Mass lockLOCKED');
  await expect(own.locator('.ops-ship-state-strip')).toContainText('Heat warningON');
  await expect(own).toContainText('RETRACTED');
  await expect(own.getByLabel('SYS 1.5 pips')).toBeAttached();
  // Status changes cannot consume ammunition or synthesize a new Loadout.
  await expect(own).toContainText('90 / 2,010 each');
  await page.evaluate(() => {
    const f = (window as any).__dashboardFixture,
      s = f.snapshot();
    s.connection.status = 'Disconnected';
    f.update(s);
  });
  await expect(own.locator('.ops-ship-state-strip')).not.toContainText('LOCKED');
  await expect(own.locator('.ops-ship-state-strip')).toContainText('Unavailable');
  await page.evaluate(() => {
    const f = (window as any).__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active];
    c.ships['21'] = { Ship: 'python', Modules: [] };
    c.current_ship = '21';
    f.update(s);
  });
  await expect(own).not.toContainText('90 / 2,010');
  await expect(own).toContainText('No recorded hardpoints');
  await expect(own.locator('.ops-hull-reading')).toContainText('Unavailable');
});
