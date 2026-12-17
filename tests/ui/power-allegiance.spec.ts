import { test, expect } from '@playwright/test';
import { installBridge } from '../fixture-bridge';
import { consoleSnapshot, installConsoleOptions } from '../console-fixture.mjs';

test('Commander Power Allegiance follows live pledges independently of the system and squadron', async ({
  page,
}) => {
  const snapshot = consoleSnapshot();
  const c = snapshot.state.commanders[snapshot.state.active!];
  c.system!.SystemAllegiance = 'Federation';
  c.companion.Powerplay = { event: 'Powerplay', Power: 'Aisling Duval', Rank: 35 };
  // A squadron allegiance the app does not use: it must not decide the Power Allegiance.
  const squadron = { SquadronName: 'Synthetic Squadron', Allegiance: 'Alliance' };
  c.companion.Squadron = squadron;
  await installBridge(page, snapshot);
  await page.addInitScript(installConsoleOptions, {});
  await page.setViewportSize({ width: 1064, height: 921 });
  await page.goto('/');
  const facts = page.locator('.reference-profile-facts');
  const affiliation = facts
    .locator('div')
    .filter({ has: page.locator('dt', { hasText: /^Power Allegiance$/ }) });
  const power = facts.locator('div').filter({ has: page.locator('dt', { hasText: /^Power$/ }) });
  await expect(affiliation.locator('dd')).toHaveText('Empire');
  await expect(power.locator('dd')).toHaveText('Aisling Duval');
  await expect(page.locator('.widget-system')).toContainText('Federation');
  for (const [record, expectedPower, expectedAllegiance] of [
    [
      // As the backend stores a defection: the new Power in Power (ToPower kept as written).
      {
        event: 'PowerplayDefect',
        FromPower: 'Aisling Duval',
        ToPower: 'Jerome Archer',
        Power: 'Jerome Archer',
      },
      'Jerome Archer',
      'Federation',
    ],
    [{ event: 'PowerplayLeave', Power: null }, 'None', 'None'],
    [{ event: 'Powerplay', Power: 'Unrecognised Power' }, 'Unrecognised Power', 'Unknown'],
  ] as const) {
    await page.evaluate((record) => {
      const bridge = window.__dashboardFixture;
      const next = bridge.snapshot();
      next.state.commanders[next.state.active!].companion.Powerplay = record;
      bridge.update(next);
    }, record);
    await expect(power.locator('dd')).toHaveText(expectedPower);
    await expect(affiliation.locator('dd')).toHaveText(expectedAllegiance);
  }
  for (const size of [
    { width: 1432, height: 1047 },
    { width: 1064, height: 921 },
    { width: 544, height: 561 },
  ]) {
    await page.setViewportSize(size);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(
      false,
    );
    expect(
      await affiliation.evaluate((el) => {
        const label = el.querySelector('dt')!.getBoundingClientRect();
        const value = el.querySelector('dd')!.getBoundingClientRect();
        return label.right <= value.left;
      }),
    ).toBe(true);
  }
});
