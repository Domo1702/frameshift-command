import { test, expect, type Page } from '@playwright/test';
import { installBridge } from '../fixture-bridge';
import { explorerSnapshot, installExplorerBridge } from '../explorer-fixture.mjs';
import { installVoiceBridge } from '../voice-fixture.mjs';
async function setup(page: Page, { platform = 'windows', installed = true } = {}) {
  await page.addInitScript(
    ([p, i]) => {
      localStorage.setItem('qa:voice-platform', p);
      localStorage.setItem('qa:voice-installed', i ? '1' : '0');
    },
    [platform, installed] as const,
  );
  await installBridge(page, explorerSnapshot());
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
  await expect(
    installed || platform === 'windows'
      ? page.getByLabel('Enable voice announcements')
      : page.getByRole('heading', { name: 'Install the voice engine' }),
  ).toBeVisible();
}

test('on Windows the settings stay usable before Supertonic is installed, which is opt-in', async ({
  page,
}) => {
  await setup(page, { installed: false });
  const settings = page.locator('.voice-settings');
  await expect(page.getByLabel('Enable voice announcements')).toBeEnabled();
  await expect(page.getByRole('group', { name: 'Voice settings sections' })).toBeVisible();
  await page.getByRole('button', { name: 'Voice Library', exact: true }).click();
  await expect(page.getByText('Not installed', { exact: true })).toBeVisible();
  expect(
    await page.evaluate(() =>
      window.__voiceFixture.calls.some((c) => c.name === 'voice_library_install'),
    ),
  ).toBe(false);
  await page.getByRole('button', { name: 'Download & install Supertonic', exact: true }).click();
  await page.getByLabel('Voice gender filter').selectOption('Male');
  await expect(page.getByLabel('Voice provider filter')).toHaveCount(0);
  await page.getByLabel('Search voices').fill('George');
  await expect(page.locator('.voice-card')).toHaveCount(1);
  await page.getByLabel('Voice sample text').fill('Commander, High Grade Emissions detected.');
  await page.getByRole('button', { name: /Play Sample/ }).click();
  await expect(settings.getByRole('status').last()).toContainText('Voice preview');
  expect(
    await page.evaluate(
      () => window.__voiceFixture.calls.filter((c) => c.name === 'voice_configure').length,
    ),
  ).toBe(0);
  await page.getByRole('button', { name: 'Assign to HGE', exact: true }).click();
  await page.getByRole('button', { name: 'Voice Assignments', exact: true }).click();
  await expect(page.getByLabel('HGE voice', { exact: true })).toHaveValue('supertonic:GEORGE');
  await expect(page.getByLabel('Mining voice', { exact: true })).toHaveValue('');
  await page.getByRole('button', { name: 'Advanced', exact: true }).click();
  await expect(page.getByLabel('CPU threads')).toHaveValue('2');
  await expect(page.getByText('No neural generation in this session.')).toBeVisible();
});
test('on Windows without the pack, the untouched Supertonic default is shown without a fallback engine', async ({
  page,
}) => {
  await page.addInitScript(() => {
    const profiles = {
      hge: { voice: 'supertonic:M5', rate: 3, volume: 100 },
      exobiology: { voice: 'supertonic:EMMA', rate: 0, volume: 100 },
      mining: { voice: 'supertonic:M5', rate: 5, volume: 100 },
      other: { voice: 'supertonic:M5', rate: 3, volume: 100 },
    };
    localStorage.setItem(
      'qa:voice',
      JSON.stringify({
        enabled: false,
        categories: { hge: true, exobiology: true, mining: true, other: false },
        importantOnly: true,
        suppressRepeats: true,
        volume: 80,
        rate: 0,
        output: '',
        profiles,
        options: {},
      }),
    );
  });
  await setup(page, { installed: false });
  await page.getByRole('button', { name: 'Voice Assignments', exact: true }).click();
  const hge = page.getByLabel('HGE voice', { exact: true });
  await expect(hge.locator('option:checked')).toHaveText(
    'Default Supertonic voice · install required',
  );
  await expect(page.locator('[data-voice-category="hge"] .voice-warning')).toHaveCount(0);
  await expect(
    page.getByLabel('Mining voice', { exact: true }).locator('option:checked'),
  ).toHaveText('Requested voice unavailable · choose a Supertonic voice');
});
test('the recommended voices are the Rust defaults, named and applied with their rates', async ({
  page,
}) => {
  await setup(page, { installed: true });
  await page.getByRole('button', { name: 'Voice Library', exact: true }).click();
  const offer = page.locator('.voice-pack', { hasText: 'Recommended category voices' });
  await expect(offer).toContainText(
    'HGE: Draven, rate +3 · Exobiology: Emma · Mining: Draven, rate +3 · Other: Draven, rate +3.',
  );
  await offer.getByRole('button', { name: 'Apply recommended Supertonic voices' }).click();
  const saved = await page.evaluate(
    () => window.__voiceFixture.calls.filter((c) => c.name === 'voice_configure').at(-1)?.args,
  );
  expect(saved).toMatchObject({
    settings: {
      profiles: {
        hge: { voice: 'supertonic:M5', rate: 3, fallbackVoice: '' },
        exobiology: { voice: 'supertonic:EMMA', rate: 0 },
        mining: { voice: 'supertonic:M5', rate: 3 },
        other: { voice: 'supertonic:M5', rate: 3 },
      },
    },
  });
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
  await page.getByLabel('HGE voice', { exact: true }).selectOption('supertonic:EMMA');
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
  await expect(page.getByLabel('HGE voice', { exact: true })).toHaveValue('supertonic:EMMA');
});
test('preview and stop are explicit, and missing voices/devices have truthful labels', async ({
  page,
}) => {
  await setup(page);
  await page.getByLabel('Speech output device').selectOption('qa-headphones');
  await page.getByRole('button', { name: 'Voice Assignments', exact: true }).click();
  await page.getByRole('button', { name: 'Preview Exobiology voice', exact: true }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Voice preview' })).toBeVisible();
  await page.getByRole('button', { name: 'Stop Playback', exact: true }).click();
  await page.getByLabel('Exobiology voice', { exact: true }).selectOption('supertonic:NOVA');
  await page.evaluate(() => {
    const f = window.__voiceFixture;
    f.voices = f.voices.filter((v) => v.gender === 'Male');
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

test('on Linux a first visit shows only the install; afterwards no Windows options and voices preview and assign', async ({
  page,
}) => {
  await setup(page, { platform: 'linux', installed: false });
  const settings = page.locator('.voice-settings');
  await expect(page.getByLabel('Enable voice announcements')).toHaveCount(0);
  await expect(page.getByRole('group', { name: 'Voice settings sections' })).toHaveCount(0);
  await expect(settings).not.toContainText('Windows');
  await page.getByRole('button', { name: 'Download & install Supertonic', exact: true }).click();
  await expect(page.getByLabel('Speech output device')).toHaveCount(0);
  await expect(settings.getByText(/system default output/)).toBeVisible();
  await page.getByRole('button', { name: 'Voice Assignments', exact: true }).click();
  await expect(page.getByLabel('HGE fallback voice')).toHaveCount(0);
  await expect(settings).not.toContainText('Windows');
  await page.getByRole('button', { name: 'Voice Library', exact: true }).click();
  await expect(settings).not.toContainText('Windows');
  await page.getByLabel('Search voices').fill('George');
  await page.getByRole('button', { name: /Play Sample/ }).click();
  await expect(settings.getByRole('status').last()).toContainText('Voice preview');
  await page.getByRole('button', { name: 'Assign to HGE', exact: true }).click();
  await page.getByRole('button', { name: 'Voice Assignments', exact: true }).click();
  await expect(page.getByLabel('HGE voice', { exact: true })).toHaveValue('supertonic:GEORGE');
  await expect(page.getByRole('button', { name: 'Preview HGE voice' })).toBeEnabled();
});
