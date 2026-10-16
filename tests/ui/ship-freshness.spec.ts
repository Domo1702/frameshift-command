import { test, expect } from '@playwright/test';
import { fixtureReport, installFixtureBridge } from '../dashboard-fixture.mjs';
import { consoleSnapshot, installConsoleOptions } from '../console-fixture.mjs';

test('current ship retains unaffected readings after utility engineering and switches without stale values', async ({
  page,
}) => {
  const snapshot = consoleSnapshot();
  const c = snapshot.state.commanders[snapshot.state.active];
  c.current_ship = '10';
  c.ships = {
    '10': {
      Ship: 'lakonminer',
      ShipName: 'Synthetic Prospector',
      MaxJumpRange: 50.46,
      CargoCapacity: 235,
      FuelCapacity: { Main: 32 },
      Modules: [
        { Slot: 'TinyHardpoint2', Item: 'hpt_heatsinklauncher_turret_tiny', On: true },
        { Slot: 'Slot06_Size4', Item: 'int_shieldgenerator_size4_class2', On: true },
      ],
      loadout_status: 'Changed since last Loadout; cached',
      loadout_stale_stats: ['range'],
    },
  };
  await page.addInitScript(installFixtureBridge, {
    snapshot,
    reportFunction: fixtureReport.toString(),
  });
  await page.addInitScript(installConsoleOptions, {});
  await page.setViewportSize({ width: 1064, height: 921 });
  await page.goto('/');
  const banner = page.getByRole('figure', { name: 'Current ship' });
  const stat = (name: string) =>
    banner
      .locator('.reference-ship-stats > div')
      .filter({
        has: page.locator('dt', { hasText: new RegExp(`^${name}$`) }),
      })
      .locator('dd');
  await expect(banner).toContainText('Type-11 Prospector · Synthetic Prospector');
  await expect(stat('Cargo Capacity')).toHaveText('235 T');
  await expect(stat('Fuel Capacity')).toHaveText('32 T');
  await expect(stat('Shield Strength')).toHaveText(/[\d,.]+ MJ/);
  await expect(stat('Jump Range')).toContainText('50.5 LY');
  await expect(banner.locator('.reference-loadout p')).not.toHaveText(
    'Loadout details unavailable',
  );
  const shield = await stat('Shield Strength').textContent();
  await page.evaluate(() => {
    const bridge = (window as any).__dashboardFixture,
      next = bridge.snapshot();
    next.state.commanders[next.state.active].ships['10'].loadout_stale_stats.push('shield');
    bridge.update(next);
  });
  await expect(stat('Shield Strength')).toHaveText('Unavailable');
  await expect(stat('Cargo Capacity')).toHaveText('235 T');
  await page.evaluate(() => {
    const bridge = (window as any).__dashboardFixture,
      next = bridge.snapshot();
    const c = next.state.commanders[next.state.active];
    c.ships['10'].loadout_status = 'Verified at event time';
    delete c.ships['10'].loadout_stale_stats;
    bridge.update(next);
  });
  await expect(stat('Shield Strength')).toHaveText(shield!);
  await page.evaluate(() => {
    const bridge = (window as any).__dashboardFixture,
      next = bridge.snapshot();
    const c = next.state.commanders[next.state.active];
    c.current_ship = '11';
    c.ships['11'] = { Ship: 'federation_corvette', ShipName: 'Synthetic Second Ship' };
    bridge.update(next);
  });
  await expect(banner).toContainText('Federal Corvette · Synthetic Second Ship');
  await expect(stat('Cargo Capacity')).toHaveText('Unavailable');
  await expect(stat('Fuel Capacity')).toHaveText('Unavailable');
  await expect(stat('Shield Strength')).toHaveText('Unavailable');
});
