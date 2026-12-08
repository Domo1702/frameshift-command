import { openSettingsGroup } from './settings-fixture';
import { test, expect } from '@playwright/test';

const entries = [
  ['Dashboard', 'Dashboard'],
  ['Live Galaxy', 'System Search'],
  ['HGE Finder', 'HGE Finder'],
  ['Missions', 'Missions'],
  ['Materials', 'Materials'],
  ['Commodities', 'Commodities'],
  ['Engineers', 'Engineering'],
  ['Ships & Builds', 'Ships & Builds'],
  ['Mining', 'Mining'],
  ['Combat Operations', 'Combat Operations'],
  ['Navigation', 'Navigation'],
  ['Explorer', 'Explorer'],
  ['Powerplay', 'Powerplay'],
  ['Fleet Carrier', 'Fleet Carrier'],
  ['AI Search AI', 'AI Search'],
  ['Market Alerts', 'Market Alerts'],
  ['Galaxy Map', 'Galaxy Map'],
  ['Settings', 'Settings'],
];

test('sidebar groups, order and presentation remain identical on every page', async ({ page }) => {
  await page.setViewportSize({ width: 1448, height: 1086 });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  await expect(nav.getByRole('button')).toHaveText(
    entries.map(([, label]) => label + (label === 'AI Search' ? 'AI' : '')),
  );
  expect(
    await nav.locator(':scope > div').evaluateAll((items) => {
      let section = 'Dashboard';
      return items.map((item) => {
        section = item.querySelector('.nav-section')?.textContent ?? section;
        return [section, item.querySelector('button > span')?.textContent];
      });
    }),
  ).toEqual(
    entries.map(([, label], i) => [
      i === 0 ? 'Dashboard' : i < 6 ? 'GALAXY INTELLIGENCE' : i < 14 ? 'OPERATIONS' : 'UTILITIES',
      label,
    ]),
  );
  let baseline: unknown;
  for (const [name] of entries) {
    const button = nav.getByRole('button', { name, exact: true });
    await button.click();
    await expect(button).toHaveAttribute('aria-current', 'page');
    if (name === 'Galaxy Map')
      await expect(
        page.getByRole('heading', { name: 'Galaxy Map · Recorded Systems' }),
      ).toBeVisible();
    if (name === 'Powerplay')
      await expect(page.getByRole('heading', { name: 'POWERPLAY', exact: true })).toBeVisible();
    const style = await page.locator('.sidebar').evaluate((sidebar) => {
      const first = sidebar.querySelector('.nav-item')!;
      return {
        width: sidebar.getBoundingClientRect().width,
        background: getComputedStyle(sidebar).backgroundImage,
        font: getComputedStyle(first).fontSize,
        height: first.getBoundingClientRect().height,
      };
    });
    baseline ??= style;
    expect(style, name).toEqual(baseline);
    expect(style.width).toBe(154);
  }
  await expect(nav.getByRole('button', { name: 'Data', exact: true })).toHaveCount(0);
  await expect(nav.getByRole('button', { name: 'Traders', exact: true })).toHaveCount(0);
  await expect(nav.getByRole('button', { name: 'Components', exact: true })).toHaveCount(0);
  await page.screenshot({ path: 'test-results/screenshots/navigation/settings-1448x1086.png' });
  expect(errors).toEqual([]);
});

test('Data is available inside Settings and the compact rail persists', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 1080, height: 960 });
  await page.goto('/');
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  await expect(page.locator('.app-shell')).toHaveClass(/nav-rail/);
  await nav.getByRole('button', { name: 'Settings', exact: true }).click();
  const sections = page.getByRole('group', { name: 'Settings sections' });
  await expect(sections.getByRole('button')).toHaveText([
    'Journal Connection',
    'Display & Replay',
    'Notifications & Overlay',
    'Tactical HUD — Experimental',
    'Language & Voice',
    'Voice Announcements',
    'Providers & Privacy',
    'Integrations',
    'Data & Updates',
  ]);
  const expanded = page.locator('.settings-disclosure > h3 > button[aria-expanded="true"]');
  await expect(expanded).toHaveCount(0);
  await expect(page.getByLabel('Journal directory')).toHaveCount(0);
  await openSettingsGroup(page, 'Display & Replay', 'Interface');
  await expect(expanded).toHaveCount(1);
  const windowSection = page.getByRole('button', { name: 'Window', exact: true });
  await windowSection.focus();
  await page.keyboard.press('Enter');
  await expect(expanded).toHaveCount(1);
  await expect(windowSection).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByLabel('Navigation layout')).toHaveCount(0);
  await page.keyboard.press('Space');
  await expect(expanded).toHaveCount(0);
  await sections.getByRole('button', { name: 'Data & Updates', exact: true }).click();
  await expect(
    sections.getByRole('button', { name: 'Data & Updates', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('heading', { name: 'Database & Diagnostics' })).toBeVisible();
  await openSettingsGroup(page, 'Data & Updates', 'Database & Diagnostics');
  await expect(page.getByRole('button', { name: 'Export SQLite backup' })).toBeVisible();
  await page.getByRole('button', { name: 'Read diagnostics', exact: true }).click();
  await expect(page.locator('.diagnostics')).toBeVisible();
  await page.getByText('Full diagnostics', { exact: true }).click();
  await expect(page.locator('.diagnostics pre')).toContainText('events_processed');
  await page.screenshot({ path: 'test-results/screenshots/navigation/settings-data-1080x960.png' });
  await openSettingsGroup(page, 'Display & Replay', 'Interface');
  await expect(page.getByLabel('Navigation layout')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('compact-settings.png') });
  await page.getByLabel('Navigation layout').selectOption('rail');
  await page.reload();
  await nav.getByRole('button', { name: 'Settings', exact: true }).click();
  await openSettingsGroup(page, 'Display & Replay', 'Interface');
  await expect(page.getByLabel('Navigation layout')).toHaveValue('rail');
  for (const size of [
    { width: 1080, height: 960 },
    { width: 760, height: 1000 },
    { width: 560, height: 600 },
  ]) {
    await page.setViewportSize(size);
    await expect(page.locator('.sidebar')).toHaveCSS('width', '66px');
    expect(
      await page
        .locator('.settings-workspace')
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    ).toBe(true);
    await nav.getByRole('button', { name: 'Settings', exact: true }).scrollIntoViewIfNeeded();
    await expect(nav.getByRole('button', { name: 'Settings', exact: true })).toBeInViewport();
    expect(await page.locator('.sidebar').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    );
    await page.screenshot({
      path: testInfo.outputPath(`rail-${size.width}x${size.height}.png`),
    });
  }
  await page.getByRole('button', { name: 'Expand navigation', exact: true }).click();
  await expect(nav.getByRole('button', { name: 'Fleet Carrier', exact: true })).toContainText(
    'Fleet Carrier',
  );
  await expect(nav.locator('.nav-section')).toHaveText([
    'GALAXY INTELLIGENCE',
    'OPERATIONS',
    'UTILITIES',
  ]);
  await expect(page.locator('.sidebar')).toHaveCSS('width', '154px');
});
