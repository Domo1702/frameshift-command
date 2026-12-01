import { test, expect } from '@playwright/test';
import { fixtureSnapshot, fixtureReport, installFixtureBridge } from '../dashboard-fixture.mjs';
test('approved reference cards keep white headings, category shades, real fields and no source diagnostics', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 1080 });
  await page.addInitScript(installFixtureBridge, {
    snapshot: fixtureSnapshot(),
    reportFunction: fixtureReport.toString(),
  });
  await page.goto('/');
  await page.evaluate(async () => {
    (await import('/tests/reference-notice-render.tsx')).renderExamples();
  });
  const cards = page.locator('#reference-notifications .unified-notice');
  await expect(cards).toHaveCount(6);
  const expected = ['#8fe3b0', '#15965b', '#ffe58a', '#b99014', '#ffbd83', '#c45a17'];
  for (let i = 0; i < 6; i++) {
    const card = cards.nth(i);
    await expect(card).toHaveAttribute('data-tone', i % 2 ? 'confirmed' : 'predicted');
    expect(
      await card.evaluate((e) => getComputedStyle(e).getPropertyValue('--notice').trim()),
    ).toBe(expected[i]);
    expect(await card.locator('h2').evaluate((e) => getComputedStyle(e).color)).toBe(
      'rgb(255, 255, 255)',
    );
    expect(await card.evaluate((e) => e.scrollWidth <= e.clientWidth + 1)).toBe(true);
    await expect(card).not.toContainText(/Live journal|FRAMESHIFT ·|sourceId/);
  }
  await expect(cards.nth(1)).toContainText('95,054,000 Cr');
  await expect(cards.nth(1)).toContainText('500 m');
  await expect(cards.nth(5)).toContainText('Time remaining:');
  await cards.evaluateAll(async (elements) => {
    await Promise.all(elements.flatMap((el) => el.getAnimations().map((a) => a.finished)));
  });
  await page.screenshot({
    path: 'test-results/screenshots/notification-reference/option-01-actual.png',
    fullPage: false,
  });
});
