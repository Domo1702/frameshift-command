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
  const disclosure = page.getByRole('button', { name: 'Voice and audio', exact: true });
  if ((await disclosure.getAttribute('aria-expanded')) === 'false') await disclosure.click();
  await expect(page.getByLabel('Enable voice announcements')).toBeVisible();
}

test('Kokoro is opt-in, searchable and independently previewed before assignment', async ({
  page,
}) => {
  await setup(page);
  await page.getByRole('button', { name: 'Voice Library', exact: true }).click();
  await expect(page.getByText('Not installed', { exact: true })).toBeVisible();
  expect(
    await page.evaluate(() =>
      (window as any).__voiceFixture.calls.some((c: any) => c.name === 'voice_library_install'),
    ),
  ).toBe(false);
  await page.getByLabel('Voice gender filter').selectOption('Male');
  await page.getByLabel('Voice provider filter').selectOption('Kokoro');
  await page.getByLabel('Search voices').fill('George');
  await expect(page.locator('.voice-card')).toHaveCount(1);
  await expect(page.getByRole('button', { name: /Play Sample/ })).toBeDisabled();
  await page.getByRole('button', { name: 'Download & install Kokoro', exact: true }).click();
  await expect(page.getByRole('button', { name: /Play Sample/ })).toBeEnabled();
  await page.getByLabel('Voice sample text').fill('Commander, High Grade Emissions detected.');
  await page.getByRole('button', { name: /Play Sample/ }).click();
  await expect(page.locator('.voice-settings').getByRole('status').last()).toContainText(
    'Voice preview',
  );
  expect(
    await page.evaluate(
      () =>
        (window as any).__voiceFixture.calls.filter((c: any) => c.name === 'voice_configure')
          .length,
    ),
  ).toBe(0);
  await page.getByRole('button', { name: 'Assign to hge', exact: true }).click();
  await page.getByRole('button', { name: 'Voice Assignments', exact: true }).click();
  await expect(page.getByLabel('HGE voice', { exact: true })).toHaveValue('kokoro:bm_george');
  await expect(page.getByLabel('Mining voice', { exact: true })).toHaveValue('');
  await page.getByRole('button', { name: 'Advanced', exact: true }).click();
  await expect(page.getByLabel('threads')).toHaveValue('2');
  await expect(page.getByText('No neural generation in this session.')).toBeVisible();
});
test('defaults off, resolves four profiles and persists independent voice/output controls', async ({
  page,
}) => {
  await setup(page);
  await expect(page.getByLabel('Enable voice announcements')).not.toBeChecked();
  await page.getByLabel('Enable voice announcements').check();
  await page.getByLabel('Speech output device').selectOption('qa-headphones');
  await page.getByRole('button', { name: 'Voice Assignments', exact: true }).click();
  for (const category of ['hge', 'exobiology', 'mining', 'other'])
    await expect(
      page.locator(`[data-voice-category="${category}"] .voice-effective`),
    ).toContainText(category === 'exobiology' ? 'Female' : 'Male');
  await page.getByLabel('HGE voice', { exact: true }).selectOption('qa-female');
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
  const disclosure = page.getByRole('button', { name: 'Voice and audio', exact: true });
  if ((await disclosure.getAttribute('aria-expanded')) === 'false') await disclosure.click();
  await expect(page.getByLabel('Enable voice announcements')).toBeChecked();
  await expect(page.getByLabel('Speech output device')).toHaveValue('qa-headphones');
  await page.getByRole('button', { name: 'Voice Assignments', exact: true }).click();
  await expect(page.getByLabel('HGE voice', { exact: true })).toHaveValue('qa-female');
});
test('preview and stop are explicit, and missing voices/devices have truthful labels', async ({
  page,
}) => {
  await setup(page);
  await page.getByLabel('Speech output device').selectOption('qa-headphones');
  await page.getByRole('button', { name: 'Voice Assignments', exact: true }).click();
  await page.getByRole('button', { name: 'Preview Exobiology voice', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Voice preview');
  await page.getByRole('button', { name: 'Stop Playback', exact: true }).click();
  await page.getByLabel('Exobiology voice', { exact: true }).selectOption('qa-female');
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
  await page.getByRole('button', { name: 'General', exact: true }).click();
  await expect(page.getByLabel('Enable voice announcements')).not.toBeChecked();
  await expect(page.getByLabel('Speech output device').locator('option:checked')).toHaveText(
    'Selected output unavailable',
  );
  await expect(page.locator('.voice-settings .error-text')).toContainText(
    'audio output is unavailable',
  );
});
for (const [width, height] of [
  [1920, 1080],
  [1600, 900],
  [1366, 768],
  [1080, 1920],
  [1080, 960],
  [900, 900],
  [760, 1000],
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
      await page
        .getByRole('button', {
          name: label === 'Speech output device' ? 'General' : 'Voice Assignments',
          exact: true,
        })
        .click();
      const e = page.getByLabel(label, { exact: true });
      await e.scrollIntoViewIfNeeded();
      expect(
        await e.evaluate((e) => {
          const r = e.getBoundingClientRect();
          return r.left >= 0 && r.right <= innerWidth;
        }),
      ).toBe(true);
    }
    await page.getByRole('button', { name: 'Voice Library', exact: true }).click();
    for (const label of [
      'Voice sample text',
      'Search voices',
      'Voice gender filter',
      'Library assignment category',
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
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(
      false,
    );
    await page.getByRole('button', { name: 'Advanced', exact: true }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(
      false,
    );
    await page.getByRole('button', { name: 'Voice Library', exact: true }).click();
    await page.screenshot({ path: `.tools/neural-voice/browser/library-${width}.png` });
  });
