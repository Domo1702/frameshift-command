import { test, expect } from '@playwright/test';
import { installBridge } from '../fixture-bridge';
import { consoleSnapshot, installConsoleOptions } from '../console-fixture.mjs';

test('live collection storage fits dashboard windows, updates and clears on jump', async ({
  page,
}) => {
  await installBridge(page, consoleSnapshot());
  await page.addInitScript(installConsoleOptions, {});
  await page.goto('/');
  await expect(page.locator('.console-grid')).toBeVisible();
  const notice = page.getByLabel('Material collection storage', { exact: true });
  await expect(notice).toHaveCount(0);
  await page.evaluate(() => {
    const fixture = window.__dashboardFixture,
      snapshot = fixture.snapshot();
    const c = snapshot.state.commanders[snapshot.state.active!];
    c.companion.MaterialsSnapshot = {
      categories: ['Raw', 'Manufactured'],
      timestamp: new Date().toISOString(),
    };
    const evidence = {
      provider: 'Journal',
      classification: 'LIVE_CONFIRMED' as const,
      retrieved_at: new Date().toISOString(),
      source_id: 'Synthetic collection',
      observed_at: new Date().toISOString(),
    };
    c.materials.iron = { name: 'iron', category: 'Raw', count: 297 };
    c.materials.pharmaceuticalisolators = {
      name: 'pharmaceuticalisolators',
      category: 'Manufactured',
      count: 80,
    };
    c.companion.MaterialCollections = [
      { id: 'qa:1', name: 'iron', category: 'Raw', collected: 3, evidence },
      {
        id: 'qa:2',
        name: 'pharmaceuticalisolators',
        category: 'Manufactured',
        collected: 3,
        evidence,
      },
    ];
    fixture.update(snapshot);
  });
  await expect(notice).toContainText('1%');
  await expect(notice).toContainText('20%');
  await expect(notice).toContainText('Pharmaceutical Isolators');
  for (const [width, height] of [
    [1904, 1041],
    [1064, 921],
    [744, 961],
    [544, 561],
  ]) {
    await page.setViewportSize({ width, height });
    await notice.scrollIntoViewIfNeeded();
    const layout = await notice.evaluate((el) => {
      const bounds = el.getBoundingClientRect();
      return {
        overflow: document.documentElement.scrollWidth > innerWidth,
        clipped: [...el.querySelectorAll('button,article')].some((child) => {
          const rect = child.getBoundingClientRect();
          return (
            rect.left < bounds.left ||
            rect.right > bounds.right ||
            child.scrollWidth > child.clientWidth + 1
          );
        }),
      };
    });
    expect(layout, `${width}×${height}`).toEqual({ overflow: false, clipped: false });
    if (width === 1064 || width === 544)
      await page.screenshot({
        path: `test-results/screenshots/material-collection/client-${width}x${height}.png`,
      });
  }
  await page.evaluate(() => {
    const fixture = window.__dashboardFixture,
      snapshot = fixture.snapshot();
    const c = snapshot.state.commanders[snapshot.state.active!];
    c.materials.iron.count = 300;
    c.companion.MaterialCollections!.push({
      id: 'qa:3',
      name: 'iron',
      category: 'Raw',
      collected: 3,
      evidence: {
        provider: 'Journal',
        classification: 'LIVE_CONFIRMED',
        retrieved_at: new Date().toISOString(),
        source_id: 'Synthetic collection',
        observed_at: new Date().toISOString(),
      },
    });
    fixture.update(snapshot);
  });
  await expect(notice).toContainText('FULL');
  await expect(notice).toContainText('300 / 300 stored');
  await page.evaluate(() => {
    const fixture = window.__dashboardFixture,
      snapshot = fixture.snapshot();
    snapshot.state.commanders[snapshot.state.active!].system = {
      StarSystem: 'Next synthetic system',
    };
    fixture.update(snapshot);
  });
  await expect(notice).toHaveCount(0);
});
