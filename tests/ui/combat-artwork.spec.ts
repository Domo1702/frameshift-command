import { test, expect } from '@playwright/test';
import { installBridge } from '../fixture-bridge';
import { operationsSnapshot, installOperationsBridge } from '../operations-fixture.mjs';
test('reference Combat panels retain live readings with correctly scoped transparent hull visuals', async ({
  page,
}) => {
  await installBridge(page, operationsSnapshot());
  await page.addInitScript(installOperationsBridge);
  await page.goto('/');
  await page
    .locator('.sidebar')
    .getByRole('button', { name: 'Combat Operations', exact: true })
    .click();
  const own = page.getByRole('region', { name: 'My Ship — Combat Status', exact: true });
  const loadout = page.getByRole('region', { name: 'Weapon & Utility Loadout', exact: true });
  await expect(own.getByRole('img', { name: 'Federal Corvette hull illustration' })).toBeVisible();
  await expect(loadout.getByRole('img', { name: 'Federal Corvette hull schematic' })).toBeVisible();
  await expect(own).toContainText('80%');
  for (const width of [1904, 1064, 744, 544]) {
    await page.setViewportSize({ width, height: 921 });
    await page
      .locator('.operations-cockpit')
      .evaluate((el) => el.scrollIntoView({ block: 'start' }));
    const geometry = await own.evaluate((el) => {
      const ship = el.querySelector('.ops-combat-hull')!.getBoundingClientRect(),
        power = el.querySelector('.ops-combat-power')!.getBoundingClientRect();
      return {
        arranged: innerWidth > 850 ? ship.right <= power.left + 1 : power.top >= ship.bottom - 1,
        overflow: el.scrollWidth > el.clientWidth,
        documentOverflow: document.documentElement.scrollWidth > innerWidth,
      };
    });
    expect(geometry).toEqual({ arranged: true, overflow: false, documentOverflow: false });
    if (width === 1904 || width === 1064)
      await page.screenshot({
        path: `test-results/screenshots/combat-art/combat-status-${width}.png`,
      });
    await loadout.scrollIntoViewIfNeeded();
    expect(await loadout.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
    for (const card of [own, loadout]) {
      const art = await card
        .locator('.ops-ship-visual img')
        .evaluate(async (img: HTMLImageElement) => {
          await img.decode();
          const frame = img.closest('.ops-ship-visual')?.getBoundingClientRect();
          const bounds = img.getBoundingClientRect();
          return {
            fits: !!frame && bounds.width <= frame.width + 1 && bounds.height <= frame.height + 1,
            fit: getComputedStyle(img).objectFit,
          };
        });
      expect(art).toEqual({ fits: true, fit: 'contain' });
    }
    if (width === 1904 || width === 1064)
      await page.screenshot({
        path: `test-results/screenshots/combat-art/combat-loadout-${width}.png`,
      });
  }
  const alpha = await own.locator('img').evaluate(async (el: HTMLImageElement) => {
    await el.decode();
    const c = document.createElement('canvas');
    c.width = el.naturalWidth;
    c.height = el.naturalHeight;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(el, 0, 0);
    return ctx.getImageData(0, 0, 1, 1).data[3];
  });
  expect(alpha).toBe(0);
  await page.evaluate(() => {
    const f = window.__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active!];
    c.ships['21'] = { Ship: 'python', ShipName: 'SYNTHETIC PYTHON', Modules: [] };
    c.current_ship = '21';
    f.update(s);
  });
  await expect(own.getByRole('img', { name: 'Python hull illustration' })).toBeVisible();
  await expect(loadout.getByRole('img', { name: 'Python hull schematic' })).toBeAttached();
  await expect(loadout).toContainText('No recorded weapons or utilities');
  await expect(own).toContainText('Unavailable');
});
