import { test, expect, type Page } from '@playwright/test';
import { fixtureSnapshot, fixtureReport, installFixtureBridge } from '../dashboard-fixture.mjs';

async function open(page: Page) {
  await page.addInitScript(installFixtureBridge, {
    snapshot: fixtureSnapshot(),
    reportFunction: fixtureReport.toString(),
  });
  await page.goto('/');
  await expect(
    page.getByRole('region', { name: 'Current system discoveries', exact: true }),
  ).toBeVisible();
}
async function findings(page: Page, count = 8) {
  await page.evaluate(async (count) => {
    const n = await import('/src/lib/notifications.ts');
    n.updateNotificationSettings({ location: 'off' });
    for (const category of ['mining', 'hge', 'exobiology', 'powerplay'] as const)
      for (let i = 0; i < (category === 'powerplay' ? 1 : count); i++)
        await n.emitNotification({
          category,
          scope: 'live:QA:Live',
          system: 'Karama',
          systemKey: '123',
          body: `Karama ${i + 1} A`,
          title: `${category} finding ${i + 1}`,
          description: 'Synthetic discovery with its original source and location.',
          source: 'Synthetic journal',
          sourceId: `${category}-${i}`,
          dedupKey: `${category}-${i}`,
          timestamp: new Date().toISOString(),
          severity: category === 'exobiology' ? 'info' : 'high',
          verification: 'journal',
          estimatedValue:
            category === 'exobiology' ? { credits: 19010800, basis: 'organic' } : undefined,
        });
  }, count);
}

test('Exobiology findings appear immediately even behind another popup, without changing its duration', async ({
  page,
}) => {
  await page.clock.install();
  await open(page);
  await page.evaluate(async () => {
    const n = await import('/src/lib/notifications.ts');
    n.updateNotificationSettings({ location: 'app', duration: 3 });
    for (const category of ['hge', 'exobiology'] as const)
      await n.emitNotification({
        category,
        scope: 'live:QA:Live',
        system: 'Karama',
        systemKey: '123',
        title: `${category} live finding`,
        description: 'Synthetic live discovery',
        source: 'Live journal',
        sourceId: `immediate-${category}`,
        dedupKey: `immediate-${category}`,
        timestamp: new Date().toISOString(),
        severity: 'info',
        verification: 'journal',
        ...(category === 'exobiology'
          ? { estimatedValue: { credits: 1000000, basis: 'organic' } }
          : {}),
      });
  });
  const exo = page.getByRole('region', { name: 'Exobiology discovery list', exact: true });
  await expect(exo.getByRole('article')).toHaveCount(1);
  await expect(page.locator('.unified-notice-layer')).toContainText('hge live finding');
  const pending = await page.evaluate(async () => {
    const m = (await import('/src/lib/notifications.ts')).notificationManager;
    const r = m.archives['live:QA:Live'].records.find((r) => r.title === 'exobiology live finding');
    return { finished: r?.finishedAt, queued: m.queue.some((p) => p.event.id === r?.id) };
  });
  expect(pending).toEqual({ finished: undefined, queued: true });
  await page.clock.runFor(3000);
  await expect(page.locator('.unified-notice-layer')).toContainText('exobiology live finding');
  await page.clock.runFor(2999);
  await expect(page.locator('.unified-notice-layer')).toContainText('exobiology live finding');
  await page.clock.runFor(251);
  await expect(page.locator('.unified-notice-layer')).toHaveCount(0);
  await expect(exo.getByRole('article')).toHaveCount(1);
});

test('three tidy panels scroll and clear independently while retaining sources and navigation', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1080, height: 960 });
  await open(page);
  await findings(page);
  const group = page.getByRole('region', { name: 'Current system discoveries', exact: true });
  await group.scrollIntoViewIfNeeded();
  await expect(group.locator('.discovery-panel')).toHaveCount(3);
  await expect(group.getByRole('combobox')).toHaveCount(0);
  await expect(group).not.toContainText('powerplay finding');
  for (const name of ['Mining', 'HGE', 'Exobiology']) {
    const panel = group.getByRole('region', { name: `${name} discoveries`, exact: true });
    await expect(panel.getByRole('article')).toHaveCount(name === 'Exobiology' ? 1 : 8);
    if (name === 'Exobiology') {
      await expect(panel).toContainText('Possible exobiology in this system');
      await expect(panel).not.toContainText('19,010,800');
      continue;
    }
    // Option 01 uses the compact Confirmed badge; transport wording stays out of cards.
    await expect(panel).toContainText('Confirmed');
    expect(
      await panel
        .getByRole('region', { name: `${name} discovery list`, exact: true })
        .evaluate((el) => el.scrollHeight > el.clientHeight),
    ).toBe(true);
  }
  const mining = group.getByRole('region', { name: 'Mining discovery list', exact: true });
  await mining.focus();
  await page.keyboard.press('End');
  await expect.poll(() => mining.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
  expect(
    await group
      .getByRole('region', { name: 'HGE discovery list', exact: true })
      .evaluate((el) => el.scrollTop),
  ).toBe(0);
  await group.getByRole('button', { name: 'Clear Mining discoveries', exact: true }).click();
  await expect(mining.getByRole('article')).toHaveCount(0);
  await expect(
    group.getByRole('region', { name: 'HGE discoveries', exact: true }).getByRole('article'),
  ).toHaveCount(8);
  await expect(
    group.getByRole('region', { name: 'Exobiology discoveries', exact: true }).getByRole('article'),
  ).toHaveCount(1);
  await page.reload();
  await expect(
    group.getByRole('region', { name: 'Mining discoveries', exact: true }).getByRole('article'),
  ).toHaveCount(0);
  for (const [action, pageName] of [
    ['Open Mining', 'Mining'],
    ['Open HGE Finder', 'HGE Finder'],
    ['Open Explorer', 'Explorer'],
  ]) {
    await group.getByRole('button', { name: action, exact: true }).click();
    expect(
      await page.evaluate(async () => (await import('/src/lib/store.ts')).useApp.getState().page),
    ).toBe(pageName);
    await page
      .getByRole('navigation', { name: 'Main navigation' })
      .getByRole('button', { name: 'Dashboard', exact: true })
      .click();
    await expect(group).toBeAttached();
  }
});

test('three panels match the approved arrangement and wrap without clipped controls at supported widths', async ({
  page,
}) => {
  await open(page);
  await findings(page, 3);
  const group = page.getByRole('region', { name: 'Current system discoveries', exact: true });
  for (const [width, height] of [
    [1920, 1080],
    [1600, 900],
    [1366, 768],
    [1080, 1920],
    [1064, 921],
    [900, 900],
    [744, 961],
    [544, 561],
  ]) {
    await page.setViewportSize({ width, height });
    await group.scrollIntoViewIfNeeded();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
      true,
    );
    const geometry = await group.locator('.discovery-panel').evaluateAll((panels) =>
      panels.map((p) => {
        const box = p.getBoundingClientRect(),
          footer = p.querySelector('footer')!.getBoundingClientRect();
        return {
          x: box.x,
          y: box.y,
          width: box.width,
          height: box.height,
          footerFits: footer.left >= box.left && footer.right <= box.right + 1,
        };
      }),
    );
    expect(geometry.every((p) => p.width > 250 && p.footerFits)).toBe(true);
    if (width >= 1064)
      expect(
        Math.max(...geometry.map((p) => p.y)) - Math.min(...geometry.map((p) => p.y)),
      ).toBeLessThan(2);
    else expect(geometry[1].y).toBeGreaterThan(geometry[0].y);
  }
  await page.setViewportSize({ width: 1080, height: 960 });
  await group.scrollIntoViewIfNeeded();
  await group.screenshot({ path: '.tools/discovery-panels/three-panels-1080.png' });
  await page.screenshot({ path: '.tools/discovery-panels/dashboard-1080x960.png' });
});
