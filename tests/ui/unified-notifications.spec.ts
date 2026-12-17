import type { NotificationInput } from '../../src/lib/notification-core';
import { openSettingsGroup } from './settings-fixture';
import { installBridge } from '../fixture-bridge';
import { test, expect, type Page } from '@playwright/test';
import { fixtureSnapshot } from '../dashboard-fixture.mjs';
async function open(page: Page) {
  await installBridge(page, fixtureSnapshot());
  await page.goto('/');
  await expect(page.getByRole('region', { name: 'Current system discoveries' })).toBeAttached();
}
async function notify(
  page: Page,
  id = 'sample',
  category: NotificationInput['category'] = 'exobiology',
  severity: NotificationInput['severity'] = 'info',
  verification: NotificationInput['verification'] = 'journal',
) {
  await page.evaluate(
    async ({ id, category, severity, verification }) => {
      const { emitNotification } = await import('/src/lib/notifications.ts');
      await emitNotification({
        scope: 'live:QA:Live',
        category,
        severity,
        title: `Synthetic ${id}`,
        description: 'Synthetic QA discovery. No live player information.',
        system: 'Karama',
        systemKey: '123',
        body: 'Karama A 1',
        source: 'Synthetic journal',
        sourceId: id,
        verification,
        timestamp: new Date().toISOString(),
        dedupKey: id,
        estimatedValue: { credits: 19010800, basis: 'organic' },
        destination: { module: 'Explorer', bodyKey: 'missing' },
      });
    },
    { id, category, severity, verification },
  );
}
test('journal mining discoveries share one card per body and later rings update it silently', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1080, height: 960 });
  await open(page);
  const scan = async (later = false) =>
    page.evaluate((later) => {
      const f = window.__dashboardFixture,
        s = f.snapshot(),
        c = s.state.commanders[s.state.active!];
      const evidence = {
        provider: 'Journal',
        classification: 'LIVE_CONFIRMED' as const,
        observed_at: new Date().toISOString(),
        retrieved_at: new Date().toISOString(),
        source_id: 'Synthetic grouping scan',
      };
      const hotspot = (body: string, type: string, count = 2) => ({
        body,
        type,
        count,
        evidence,
        system: 'Karama',
        system_address: 123,
      });
      if (later) c.hotspots.extra = hotspot('Karama 1 B Ring', 'Tritium', 3);
      else {
        c.surface_bodies = {
          one: {
            body: 'Karama 1',
            system: 'Karama',
            system_address: 123,
            ReserveLevel: 'PristineResources',
            ring_evidence: evidence,
            Rings: [{ Name: 'Karama 1 A Ring' }, { Name: 'Karama 1 B Ring' }],
          },
          two: {
            body: 'Karama 2',
            system: 'Karama',
            system_address: 123,
            ReserveLevel: 'PristineResources',
            ring_evidence: evidence,
            Rings: [{ Name: 'Karama 2 A Ring' }],
          },
        };
        c.hotspots = {
          a: hotspot('Karama 1 A Ring', 'Platinum'),
          b: hotspot('Karama 1 B Ring', 'Painite'),
          other: hotspot('Karama 2 A Ring', 'Platinum'),
        };
      }
      f.update(s);
    }, later);
  await scan();
  const popup = page.locator('.unified-notice-layer'),
    history = page.getByRole('region', { name: 'Current system discoveries' });
  await expect(popup).toContainText('Karama 1');
  await expect(popup).toContainText('Platinum ×2');
  await expect(popup).toContainText('Painite ×2');
  await popup.getByRole('button', { name: 'Dismiss popup' }).click();
  await expect(popup).toContainText('Karama 2');
  await popup.getByRole('button', { name: 'Dismiss popup' }).click();
  await expect(popup).toHaveCount(0);
  await expect(history.locator('article[data-category=mining]')).toHaveCount(2);
  await scan(true);
  const first = history
    .locator('article[data-category=mining]')
    .filter({ hasText: 'Karama 1 A Ring' });
  await expect(first).toContainText('Tritium ×3');
  await expect(first).toContainText('Platinum ×2');
  await expect(first).toContainText('Painite ×2');
  await expect(first).toContainText('Journal confirmed');
  await expect(history.locator('article[data-category=mining]')).toHaveCount(2);
  await page.waitForTimeout(700);
  await expect(popup).toHaveCount(0);
  await history.scrollIntoViewIfNeeded();
  await history.screenshot({ path: '.tools/unified-notifications/mining-body-groups.png' });
  for (const width of [760, 560]) {
    await page.setViewportSize({ width, height: 960 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
  await page.reload();
  await expect(history.locator('article[data-category=mining]')).toHaveCount(2);
  await expect(history).toContainText('Tritium ×3');
  await expect(popup).toHaveCount(0);
});

const sizes = [
  [1080, 960],
  [900, 900],
  [760, 1000],
  [1366, 768],
  [1600, 900],
  [1920, 1080],
  [1080, 1920],
  [560, 600],
];
for (const [width, height] of sizes)
  test(`shared popup is centred and unclipped at ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    await notify(page);
    const card = page.locator('.unified-notice-layer .unified-notice');
    await expect(card).toBeVisible();
    await expect(card).toContainText('Recorded');
    await expect(card).toHaveClass(/severity-info/);
    await card.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    expect(
      await card.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return (
          Math.abs(r.x + r.width / 2 - innerWidth / 2) < 2 &&
          Math.abs(r.y + r.height / 2 - innerHeight / 2) < 2 &&
          r.x >= 0 &&
          r.right <= innerWidth &&
          r.y >= 0 &&
          r.bottom <= innerHeight
        );
      }),
    ).toBe(true);
    expect(await card.evaluate((el) => el.getBoundingClientRect().width)).toBeLessThanOrEqual(560);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({
      path: `test-results/screenshots/unified-notifications/popup-${width}x${height}.png`,
    });
  });
test('four categories share a single popup, history and sound; dedup survives restart', async ({
  page,
}) => {
  await open(page);
  await page.evaluate(async () => {
    const { updateNotificationSettings } = await import('/src/lib/notifications.ts');
    updateNotificationSettings({ sound: true });
  });
  for (const [category, severity] of [
    ['exobiology', 'potential'],
    ['mining', 'info'],
    ['hge', 'high'],
    ['powerplay', 'info'],
  ] as const)
    await notify(page, category, category, severity);
  await expect(page.locator('.unified-notice-layer .unified-notice')).toHaveCount(1);
  await page.waitForTimeout(13500);
  const history = page.getByRole('region', { name: 'Current system discoveries' });
  await history.scrollIntoViewIfNeeded();
  await expect(history.getByRole('article')).toHaveCount(3);
  expect(
    await page.evaluate(
      () => window.__dashboardFixture.calls.filter((c) => c.name === 'notification_sound').length,
    ),
  ).toBe(4);
  await page.screenshot({
    path: 'test-results/screenshots/unified-notifications/history.png',
    fullPage: true,
  });
  await page.reload();
  await expect(page.locator('.unified-notice-layer')).toHaveCount(0);
  await notify(page, 'hge', 'hge', 'high');
  await page.waitForTimeout(500);
  await expect(page.locator('.unified-notice-layer')).toHaveCount(0);
  const hge = history.getByRole('region', { name: 'HGE discoveries', exact: true });
  await expect(hge.getByRole('article')).toHaveCount(1);
  await hge.locator('.notification-history-open').click();
  await expect(page.getByRole('dialog', { name: 'Discovery details' })).toBeVisible();
  await page.keyboard.press('Escape');
  await history.getByRole('button', { name: 'Clear HGE discoveries' }).click();
  await expect(hge.getByRole('article')).toHaveCount(0);
  await expect(history.getByRole('article')).toHaveCount(2);
});
test('disabled popups retain history, disabled categories do not, settings survive reload', async ({
  page,
}) => {
  await open(page);
  await page.getByRole('navigation').getByRole('button', { name: 'Settings', exact: true }).click();
  await openSettingsGroup(page, 'Notifications & Overlay', 'Popup Delivery');
  await page.getByLabel('Notification destination').selectOption('off');
  await openSettingsGroup(page, 'Notifications & Overlay', 'Discovery Alerts');
  await page.getByRole('checkbox', { name: 'Mining', exact: true }).uncheck();
  await notify(page, 'off', 'hge');
  await notify(page, 'disabled', 'mining');
  await expect(page.locator('.unified-notice-layer')).toHaveCount(0);
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Dashboard', exact: true })
    .click();
  const history = page.getByRole('region', { name: 'Current system discoveries' });
  await expect(history.getByRole('article')).toHaveCount(1);
  await history.getByRole('button', { name: 'Mark Synthetic off as read' }).click();
  await expect(history.getByRole('button', { name: 'Mark Synthetic off as read' })).toBeDisabled();
  await history.getByRole('button', { name: 'Dismiss Synthetic off', exact: true }).click();
  await expect(history.getByRole('article')).toHaveCount(0);
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: 'Settings', exact: true }).click();
  await openSettingsGroup(page, 'Notifications & Overlay', 'Popup Delivery');
  await expect(page.getByLabel('Notification destination')).toHaveValue('off');
  await openSettingsGroup(page, 'Notifications & Overlay', 'Discovery Alerts');
  await expect(page.getByRole('checkbox', { name: 'Mining', exact: true })).not.toBeChecked();
});
test('HGE history opens existing search destination and app popup retains keyboard focus', async ({
  page,
}) => {
  await open(page);
  await page.getByRole('navigation').getByRole('button', { name: 'Settings', exact: true }).focus();
  await notify(page, 'HGE', 'hge', 'high');
  await expect(
    page.getByRole('navigation').getByRole('button', { name: 'Settings', exact: true }),
  ).toBeFocused();
  await page.getByRole('button', { name: 'Dismiss popup', exact: true }).click();
  const history = page.getByRole('region', { name: 'Current system discoveries' });
  await history.locator('.notification-history-open').click();
  await expect(page.getByRole('dialog', { name: 'Discovery details' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.evaluate(async () => {
    const { notificationManager } = await import('/src/lib/notifications.ts');
    const r = notificationManager.archives['live:QA:Live'].records[0];
    r.destination = { module: 'HGE Finder', system: 'Karama' };
    notificationManager.read(r.scope, r.id);
  });
  await history.locator('.notification-history-open').click();
  await expect(page.getByRole('heading', { name: 'HGE Finder', exact: true })).toBeVisible();
});
test('game-only queues for focus, both shares one ID/history and settings test is never live data', async ({
  page,
}) => {
  await open(page);
  await page.evaluate(async () => {
    const n = await import('/src/lib/notifications.ts');
    n.updateNotificationSettings({
      location: 'game',
      overlay: { ...n.notificationManager.settings.overlay, enabled: true },
    });
  });
  await notify(page, 'game', 'hge', 'high');
  await expect(page.locator('.unified-notice-layer')).toHaveCount(0);
  await page.evaluate(async () => {
    const { useNotifications } = await import('/src/lib/notifications.ts');
    const overlay = { supported: true, gameDetected: true, gameAvailable: true, displays: [] };
    window.__dashboardFixture.overlayStatus = overlay;
    useNotifications.setState({ overlay });
  });
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          window.__dashboardFixture.calls.filter(
            (c) =>
              c.name === 'notification_overlay_present' &&
              c.args.presentation &&
              !(c.args.presentation as { awaitingGame?: boolean }).awaitingGame,
          ).length,
      ),
    )
    .toBe(1);
  await page.waitForTimeout(3500);
  await expect(
    page.getByRole('region', { name: 'Current system discoveries' }).getByRole('article'),
  ).toHaveCount(1);
  await page.evaluate(async () => {
    const n = await import('/src/lib/notifications.ts');
    n.updateNotificationSettings({ location: 'both' });
  });
  await notify(page, 'both');
  await expect(page.locator('.unified-notice-layer')).toBeVisible();
  const id = await page
    .locator('.unified-notice-layer .unified-notice')
    .getAttribute('data-notification-id');
  expect(
    await page.evaluate(
      () =>
        (
          window.__dashboardFixture.calls
            .filter((c) => c.name === 'notification_overlay_present' && c.args.presentation)
            .at(-1)!.args.presentation as { event: { id: string } }
        ).event.id,
    ),
  ).toBe(id);
});
test('records fade/slide, visible popup and collapse into history as actual browser video', async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 1080, height: 960 },
    recordVideo: { dir: '.tools/unified-notifications/video', size: { width: 1080, height: 960 } },
    baseURL: 'http://127.0.0.1:1420',
  });
  const page = await context.newPage();
  await open(page);
  await notify(page, 'Animation', 'hge', 'potential', 'predicted');
  await expect(page.locator('.unified-notice-layer')).toBeVisible();
  await page.waitForTimeout(3500);
  await expect(page.locator('.unified-notice-layer')).toHaveCount(0);
  await page.getByRole('region', { name: 'Current system discoveries' }).scrollIntoViewIfNeeded();
  await page.waitForTimeout(600);
  const video = page.video()!;
  await context.close();
  await video.saveAs('.tools/unified-notifications/popup-animation.webm');
});

test('dashboard keeps a single green Exobiology opportunity and detailed lighter/deeper orange HGE', async ({
  page,
}) => {
  await open(page);
  for (const [id, category, severity, verification] of [
    ['Green biology', 'exobiology', 'high', 'journal'],
    ['Potential material', 'hge', 'potential', 'predicted'],
    ['Confirmed signal', 'hge', 'high', 'journal'],
  ] as const) {
    await notify(page, id, category, severity, verification);
    const popup = page.locator('.unified-notice-layer .unified-notice');
    await expect(popup).toBeVisible();
    if (category === 'exobiology')
      await expect(popup).toHaveCSS('border-left-color', 'rgb(21, 150, 91)');
    await page.getByRole('button', { name: 'Dismiss popup', exact: true }).click();
    await expect(page.locator('.unified-notice-layer')).toHaveCount(0);
  }
  const history = page.getByRole('region', { name: 'Current system discoveries' });
  await history.scrollIntoViewIfNeeded();
  await expect(history.getByRole('article')).toHaveCount(3);
  const biology = history.locator('article[data-category=exobiology]');
  await expect(biology).toContainText('Possible exobiology in this system');
  await expect(biology).toContainText('Karama');
  await expect(biology).not.toContainText('19,010,800 Cr');
  await expect(biology.locator('svg')).toHaveCSS('color', 'rgb(48, 223, 139)');
  await expect(history.locator('.severity-potential')).toHaveCSS(
    'border-left-color',
    'rgb(255, 189, 131)',
  );
  await expect(history.locator('article[data-category=hge].severity-high')).toHaveCSS(
    'border-left-color',
    'rgb(196, 90, 23)',
  );
  await page.evaluate(async () => {
    const n = await import('/src/lib/notifications.ts');
    n.updateNotificationSettings({ location: 'off' });
    await n.emitNotification({
      scope: 'live:QA:Live',
      category: 'powerplay',
      severity: 'info',
      title: 'Powerplay merits updated',
      description: 'Legacy recorded merit update',
      system: 'Karama',
      systemKey: '123',
      source: 'Live journal',
      sourceId: 'old-merits',
      verification: 'journal',
      timestamp: new Date().toISOString(),
      dedupKey: 'old-merits',
    });
  });
  await expect(history.getByRole('article')).toHaveCount(3);
  await expect(history).not.toContainText('Powerplay merits updated');
  for (const width of [1080, 900, 760, 560]) {
    await page.setViewportSize({ width, height: 960 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
  await page.setViewportSize({ width: 1080, height: 960 });
  await history.scrollIntoViewIfNeeded();
  await page.screenshot({
    path: '.tools/unified-notifications/dashboard-card-refresh.png',
    fullPage: true,
  });
});

test('dashboard collapses current-visit biology into one possibility notice and clears it on every jump', async ({
  page,
}) => {
  await open(page);
  const add = async (count: number) =>
    page.evaluate(async (count) => {
      const n = await import('/src/lib/notifications.ts'),
        f = window.__dashboardFixture,
        c = f.snapshot().state.commanders['QA:Live'];
      n.updateNotificationSettings({ location: 'off' });
      for (let i = 0; i < count; i++)
        await n.emitNotification({
          scope: 'live:QA:Live',
          category: 'exobiology',
          severity: 'info',
          title: `Current finding ${c.system!.SystemAddress}-${i}`,
          description: 'Verified useful discovery details',
          system: c.system!.StarSystem,
          systemKey: String(c.system!.SystemAddress),
          body: `${c.system!.StarSystem} A ${i + 1}`,
          source: 'Synthetic journal',
          sourceId: `${c.system!.SystemAddress}-${i}`,
          verification: 'journal',
          estimatedValue: { credits: 1000000, basis: 'organic' },
          timestamp: new Date().toISOString(),
          dedupKey: `${c.system!.SystemAddress}-${i}`,
        });
    }, count);
  const jump = async (system: string, address: number) =>
    page.evaluate(
      ({ system, address }) => {
        const f = window.__dashboardFixture,
          s = f.snapshot(),
          c = s.state.commanders[s.state.active!];
        c.system = {
          ...c.system,
          event: 'FSDJump',
          StarSystem: system,
          SystemAddress: address,
          Factions: [],
          evidence: { ...c.system!.evidence!, observed_at: new Date().toISOString() },
        };
        f.update(s);
      },
      { system, address },
    );
  const history = page.getByRole('region', { name: 'Current system discoveries' }),
    list = page.getByRole('region', { name: 'Exobiology discovery list' });
  await page.evaluate(async () => {
    const n = await import('/src/lib/notifications.ts');
    n.updateNotificationSettings({ location: 'off' });
    await n.emitNotification({
      scope: 'live:QA:Live',
      category: 'exobiology',
      severity: 'info',
      title: 'High-value body observed',
      description: 'Cartographic scan without biology',
      system: 'Karama',
      systemKey: '123',
      body: 'Karama A 1',
      source: 'Live journal',
      sourceId: 'carto-only',
      verification: 'journal',
      timestamp: new Date().toISOString(),
      dedupKey: 'carto-only',
      estimatedValue: { credits: 1000000, basis: 'cartographic' },
    });
  });
  await expect(list.getByRole('article')).toHaveCount(0);
  await add(10);
  await expect(history.getByRole('article')).toHaveCount(1);
  await expect(history.getByRole('button', { name: 'View All', exact: true })).toHaveCount(0);
  await expect(list).toContainText('Possible exobiology in this system');
  await expect(list).not.toContainText('Current finding');
  await expect(list).not.toContainText('1,000,000');
  await page.setViewportSize({ width: 1080, height: 960 });
  await history.screenshot({ path: '.tools/route-notices-release/current-visit-cards.png' });
  await jump('Sirius', 456);
  await expect(history.getByRole('region', { name: 'HGE discoveries', exact: true })).toBeVisible();
  await expect(history.getByRole('article')).toHaveCount(0);
  await add(1);
  await expect(history.getByRole('article')).toHaveCount(1);
  await expect(list).toContainText('Sirius');
  await page.getByRole('navigation').getByRole('button', { name: 'Settings', exact: true }).click();
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Dashboard', exact: true })
    .click();
  await expect(list.getByRole('article')).toHaveCount(1);
  await history.getByRole('button', { name: 'Clear Exobiology discoveries' }).click();
  await expect(list.getByRole('article')).toHaveCount(0);
  await expect(history).not.toContainText('Current finding 123-');
  await jump('Karama', 123);
  await expect(history.getByRole('article')).toHaveCount(0);
  await expect(history).not.toContainText('Current finding 123-');
  await page.reload();
  await expect(history.getByRole('article')).toHaveCount(0);
});
