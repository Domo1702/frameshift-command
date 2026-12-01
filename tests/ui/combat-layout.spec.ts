import { test, expect, type Page } from '@playwright/test';
import { fixtureReport, installFixtureBridge } from '../dashboard-fixture.mjs';
import { operationsSnapshot, installOperationsBridge } from '../operations-fixture.mjs';

const defaults = ['ship', 'target', 'session', 'activity', 'history', 'loadout'];
async function open(page: Page) {
  await page.addInitScript(installFixtureBridge, {
    snapshot: operationsSnapshot(),
    reportFunction: fixtureReport.toString(),
  });
  await page.addInitScript(installOperationsBridge);
  await page.goto('/');
  await combat(page);
}
async function combat(page: Page) {
  await page
    .locator('.sidebar')
    .getByRole('button', { name: 'Combat Operations', exact: true })
    .click();
  await expect(page.getByRole('button', { name: 'Arrange panels', exact: true })).toBeEnabled();
}
async function order(page: Page) {
  return page
    .locator('.ops-layout-panel')
    .evaluateAll((els) => els.map((el) => el.getAttribute('data-panel-id')));
}
test('drag panels across rows; hide History without a hole; save and restore arrangement', async ({
  page,
}) => {
  // Keep both ends on screen so native HTML drag does not depend on auto-scroll timing.
  await page.setViewportSize({ width: 1600, height: 2400 });
  await open(page);
  await page.getByRole('button', { name: 'Arrange panels', exact: true }).click();
  await page
    .getByRole('button', { name: 'Move Weapon & Utility Loadout', exact: true })
    .dragTo(page.locator('[data-panel-id="target"]'));
  await expect
    .poll(() => order(page))
    .toEqual(['ship', 'loadout', 'target', 'session', 'activity', 'history']);
  await page.getByRole('button', { name: 'Done arranging' }).click();
  await page.getByRole('button', { name: 'Cockpit settings' }).click();
  await page.getByRole('checkbox', { name: 'Show history' }).uncheck();
  await expect(page.locator('[data-panel-id="history"]')).toHaveCount(0);
  const geometry = await page.locator('.ops-combat-layout').evaluate((el) => {
    const r = [...el.querySelectorAll<HTMLElement>('.ops-layout-panel')].map((e) =>
      e.getBoundingClientRect(),
    );
    return {
      sameRow: Math.abs(r[1].top - r[2].top) < 2 && Math.abs(r[3].top - r[4].top) < 2,
      pinnedFull: Math.abs(r[0].width - el.clientWidth) < 2,
    };
  });
  expect(geometry).toEqual({ sameRow: true, pinnedFull: true });
  await page.getByRole('checkbox', { name: 'Show history' }).check();
  await expect
    .poll(() => order(page))
    .toEqual(['ship', 'loadout', 'target', 'session', 'activity', 'history']);
  await page.getByRole('checkbox', { name: 'Show history' }).uncheck();
  await page.evaluate(() => {
    const f = (window as any).__dashboardFixture,
      s = f.snapshot();
    s.state.commanders[s.state.active].operations.target.PilotName = 'SYNTHETIC LIVE UPDATE';
    f.update(s);
  });
  await expect(page.locator('[data-panel-id="target"]')).toContainText('SYNTHETIC LIVE UPDATE');
  await expect
    .poll(() => order(page))
    .toEqual(['ship', 'loadout', 'target', 'session', 'activity']);
  await page.getByRole('button', { name: 'Cockpit settings' }).click();
  await page.setViewportSize({ width: 1600, height: 900 });
  await page.screenshot({
    path: 'test-results/screenshots/combat-layout/landscape.png',
    fullPage: true,
  });
  await page.reload();
  await combat(page);
  await expect
    .poll(() => order(page))
    .toEqual(['ship', 'loadout', 'target', 'session', 'activity', 'history']);
  await page.getByRole('button', { name: 'Arrange panels', exact: true }).click();
  await page.getByRole('button', { name: 'Reset panel order' }).click();
  await expect.poll(() => order(page)).toEqual(defaults);
});

test('keyboard movements and Commander/replay layouts stay isolated', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Arrange panels', exact: true }).click();
  const grip = page.getByRole('button', { name: 'Move Current Scanned Target', exact: true });
  await grip.focus();
  await grip.press('ArrowDown');
  await expect
    .poll(() => order(page))
    .toEqual(['ship', 'session', 'target', 'activity', 'history', 'loadout']);
  await grip.press('Escape');
  await expect(page.getByRole('button', { name: 'Arrange panels', exact: true })).toBeVisible();
  await page.evaluate(() => {
    const f = (window as any).__dashboardFixture,
      s = f.snapshot();
    s.state.active = 'OTHER:Live';
    f.update(s);
  });
  await expect.poll(() => order(page)).toEqual(defaults);
  await page.evaluate(() => {
    const f = (window as any).__dashboardFixture,
      s = f.snapshot();
    s.state.active = Object.keys(s.state.commanders).find((k) => k !== 'OTHER:Live');
    f.update(s);
  });
  await expect
    .poll(() => order(page))
    .toEqual(['ship', 'session', 'target', 'activity', 'history', 'loadout']);
  await page.evaluate(() => {
    const f = (window as any).__dashboardFixture,
      s = f.snapshot();
    s.demo = true;
    f.update(s);
  });
  await expect.poll(() => order(page)).toEqual(defaults);
});

test('failed save can be retried and rapid moves serialize their saved positions', async ({
  page,
}) => {
  await open(page);
  await page.evaluate(() => {
    const t = (window as any).__TAURI_INTERNALS__,
      base = t.invoke;
    let failed = false,
      pending = 0;
    (window as any).__layoutConcurrent = false;
    t.invoke = async (name: string, args: any) => {
      if (name === 'set_preference' && args.key.startsWith('operations_combat_layout:')) {
        if (!failed) {
          failed = true;
          throw new Error('Synthetic disk write failure');
        }
        pending++;
        if (pending > 1) (window as any).__layoutConcurrent = true;
        await new Promise((r) => setTimeout(r, 150));
        const result = await base(name, args);
        pending--;
        return result;
      }
      return base(name, args);
    };
  });
  await page.getByRole('button', { name: 'Arrange panels', exact: true }).click();
  const down = page.getByRole('button', { name: 'Move Current Scanned Target later', exact: true });
  await down.click();
  await expect(page.getByRole('alert')).toContainText('could not be saved');
  await page.getByRole('button', { name: 'Retry saving arrangement' }).click();
  await down.click();
  await down.click();
  await expect
    .poll(() =>
      page.evaluate(() => {
        const key = Object.keys(localStorage).find((k) =>
          k.startsWith('qa:preference:operations_combat_layout:'),
        );
        return key ? JSON.parse(localStorage.getItem(key)!).order : null;
      }),
    )
    .toEqual(['ship', 'session', 'activity', 'history', 'target', 'loadout']);
  expect(await page.evaluate(() => (window as any).__layoutConcurrent)).toBe(false);
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('arrange controls remain readable in half-screen portrait and minimum window', async ({
  page,
}) => {
  await open(page);
  await page.getByRole('button', { name: 'Arrange panels', exact: true }).click();
  for (const width of [1064, 744, 544]) {
    await page.setViewportSize({ width, height: 921 });
    expect(
      await page.locator('.operations-cockpit').evaluate((el) => ({
        overflow: document.documentElement.scrollWidth > innerWidth,
        clipped: [...el.querySelectorAll('button')].some((e) => {
          const r = e.getBoundingClientRect();
          return r.width > 0 && (r.left < 0 || r.right > innerWidth + 1);
        }),
      })),
    ).toEqual({ overflow: false, clipped: false });
    await page.screenshot({
      path: `test-results/screenshots/combat-layout/arrange-${width}.png`,
      fullPage: true,
    });
  }
});

test('dragging scrolls to an off-screen panel and Escape cancels a move', async ({ page }) => {
  await page.setViewportSize({ width: 1064, height: 700 });
  await open(page);
  await page.getByRole('button', { name: 'Arrange panels', exact: true }).click();
  const handle = page.getByRole('button', { name: 'Move Current Scanned Target', exact: true });
  await handle.scrollIntoViewIfNeeded();
  const box = await handle.boundingBox();
  await page.mouse.move(box!.x + 10, box!.y + 10);
  await page.mouse.down();
  await page.mouse.move(box!.x + 20, box!.y + 20);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect.poll(() => order(page)).toEqual(defaults);
  await page.getByRole('button', { name: 'Arrange panels', exact: true }).click();
  await handle.scrollIntoViewIfNeeded();
  const b = await handle.boundingBox();
  await page.mouse.move(b!.x + 10, b!.y + 10);
  await page.mouse.down();
  await page.mouse.move(800, 690, { steps: 10 });
  const loadout = page.locator('[data-panel-id="loadout"]');
  await expect
    .poll(async () => loadout.evaluate((el) => el.getBoundingClientRect().top < 450))
    .toBe(true);
  const target = await loadout.boundingBox();
  await page.mouse.move(target!.x + 100, target!.y + 50, { steps: 5 });
  await page.mouse.up();
  await expect
    .poll(() => order(page))
    .toEqual(['ship', 'session', 'activity', 'history', 'loadout', 'target']);
});
