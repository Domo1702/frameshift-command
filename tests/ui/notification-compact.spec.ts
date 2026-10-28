import { test, expect } from '@playwright/test';
import { fixtureSnapshot, fixtureReport, installFixtureBridge } from '../dashboard-fixture.mjs';

test('smaller game cards fit discovery information at every overlay size', async ({ page }) => {
  await page.addInitScript(installFixtureBridge, {
    snapshot: fixtureSnapshot(),
    reportFunction: fixtureReport.toString(),
  });
  await page.goto('/');
  for (const [size, width, height] of [
    ['compact', 360, 220],
    ['normal', 440, 260],
    ['large', 520, 300],
  ] as const) {
    await page.setViewportSize({ width, height });
    for (const mining of [false, true]) {
      await page.evaluate(
        async ({ size, mining }) => {
          const { renderCard } = await import('/tests/notification-card-fixture.tsx');
          renderCard(size, mining);
        },
        { size, mining },
      );
      const card = page.locator('#compact-overlay-test .unified-notice');
      await expect(card).toContainText(mining ? 'Platinum' : '19,010,800');
      await card.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
      const bounds = await card.boundingBox();
      expect(bounds!.y).toBeGreaterThanOrEqual(0);
      expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(height);
      expect(
        await card.evaluate((el) => el.scrollHeight <= el.clientHeight + 1),
        `${size} ${mining ? 'mining' : 'biology'} text clipped`,
      ).toBe(true);
      await page.screenshot({
        path: `.tools/exo-system-notice/game-${size}-${mining ? 'mining' : 'exo'}.png`,
      });
    }
  }
});
