import { test, expect } from '@playwright/test';
import { installBridge } from '../fixture-bridge';
import { fixtureSnapshot } from '../dashboard-fixture.mjs';

test('repaints a compact notification in place as the locale changes', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 220 });
  await page.goto('/');
  await page.evaluate(async () => {
    const { renderCard } = await import('/tests/notification-card-fixture.tsx');
    renderCard('compact', true, true);
  });
  const card = page.locator('#compact-overlay-test .unified-notice');
  await expect(card).toContainText('Pristine mining hotspots confirmed');
  await card.evaluate((element) => element.setAttribute('data-observed-card', 'same'));
  for (const [locale, title] of [
    ['fr-FR', 'Point chaud de minage détecté'],
    ['ru-RU', 'Обнаружена горячая точка добычи'],
  ] as const) {
    await page.evaluate(async (locale) => {
      const { localization } = await import('/src/localization/session.ts');
      await localization.save({ applicationMode: 'manual', applicationLocale: locale });
    }, locale);
    await expect(card.getByRole('heading', { name: title })).toBeVisible();
    await expect(card).toHaveAttribute('data-notification-id', 'compact');
    await expect(card).toHaveAttribute('data-observed-card', 'same');
    await card.evaluate((element) => Promise.all(element.getAnimations().map((a) => a.finished)));
    const bounds = await card.boundingBox();
    expect(bounds?.y ?? -1).toBeGreaterThanOrEqual(0);
    expect(bounds ? bounds.y + bounds.height : Infinity).toBeLessThanOrEqual(220);
  }
});

test('smaller game cards fit discovery information at every overlay size', async ({ page }) => {
  await installBridge(page, fixtureSnapshot());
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
