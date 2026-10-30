import { test, expect, type Page } from '@playwright/test';
import { fixtureReport, installFixtureBridge } from '../dashboard-fixture.mjs';
import { explorerSnapshot, installExplorerBridge } from '../explorer-fixture.mjs';
import { installVoiceBridge } from '../voice-fixture.mjs';
async function setup(page: Page) {
  await page.addInitScript(installFixtureBridge, {
    snapshot: explorerSnapshot(),
    reportFunction: fixtureReport.toString(),
  });
  await page.addInitScript(installExplorerBridge);
  await page.addInitScript(installVoiceBridge);
  await page.goto('/');
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'Settings', exact: true })
    .click();
  await page
    .getByRole('group', { name: 'Settings sections' })
    .getByRole('button', { name: 'Voice Announcements', exact: true })
    .click();
  await expect(page.getByLabel('Enable voice announcements')).toBeVisible();
}
test('defaults off, resolves four profiles and persists independent voice/output controls', async ({
  page,
}) => {
  await setup(page);
  await expect(page.getByLabel('Enable voice announcements')).not.toBeChecked();
  for (const category of ['hge', 'exobiology', 'mining', 'other'])
    await expect(
      page.locator(`[data-voice-category="${category}"] .voice-effective`),
    ).toContainText(category === 'exobiology' ? 'Female' : 'Male');
  await page.getByLabel('Enable voice announcements').check();
  await page.getByLabel('HGE voice', { exact: true }).selectOption('qa-female');
  await page.getByLabel('Speech output device').selectOption('qa-headphones');
  await expect(page.locator('[data-voice-category="hge"] .voice-effective')).toContainText(
    'Female',
  );
  await page.reload();
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'Settings', exact: true })
    .click();
  await page
    .getByRole('group', { name: 'Settings sections' })
    .getByRole('button', { name: 'Voice Announcements', exact: true })
    .click();
  await expect(page.getByLabel('Enable voice announcements')).toBeChecked();
  await expect(page.getByLabel('HGE voice', { exact: true })).toHaveValue('qa-female');
  await expect(page.getByLabel('Speech output device')).toHaveValue('qa-headphones');
});
test('preview and stop are explicit, and missing voices/devices have truthful labels', async ({
  page,
}) => {
  await setup(page);
  await page.getByRole('button', { name: 'Preview Exobiology voice', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Voice preview');
  await expect(page.getByLabel('Enable voice announcements')).not.toBeChecked();
  await page.getByRole('button', { name: 'Stop speaking', exact: true }).click();
  await page.getByLabel('Exobiology voice', { exact: true }).selectOption('qa-female');
  await page.getByLabel('Speech output device').selectOption('qa-headphones');
  await page.evaluate(() => {
    const f = (window as any).__voiceFixture;
    f.voices = f.voices.filter((v: any) => v.gender === 'Male');
    f.outputs = [];
    f.error = 'Selected audio output is unavailable.';
  });
  await expect(page.locator('[data-voice-category="exobiology"] .voice-warning')).toContainText(
    'Requested voice unavailable',
  );
  await expect(page.locator('[data-voice-category="exobiology"] .voice-effective')).toContainText(
    'Male',
  );
  await expect(page.getByLabel('Speech output device').locator('option:checked')).toHaveText(
    'Selected output unavailable',
  );
  await expect(page.locator('.voice-settings .error-text')).toContainText(
    'audio output is unavailable',
  );
});
for (const [width, height] of [
  [1080, 960],
  [560, 600],
])
  test(`voice settings remain usable at ${width} by ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await setup(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(
      false,
    );
    for (const label of [
      'HGE voice',
      'Exobiology voice',
      'Mining voice',
      'Other voice',
      'Speech output device',
    ]) {
      const e = page.getByLabel(label, { exact: true });
      await e.scrollIntoViewIfNeeded();
      expect(
        await e.evaluate((e) => {
          const r = e.getBoundingClientRect();
          return r.left >= 0 && r.right <= innerWidth;
        }),
      ).toBe(true);
    }
    await page.getByLabel('Enable voice announcements').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `docs/screenshots/voice-announcements/settings-${width}.png` });
  });
