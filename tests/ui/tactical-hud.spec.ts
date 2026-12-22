import { expect, test, type Page } from '@playwright/test';

async function openHud(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Tactical HUD — Experimental' }).click();
  await expect(page.getByRole('heading', { name: 'Cockpit preview' })).toBeVisible({
    timeout: 12000,
  });
}
test('configures an inactive HUD, cancels drafts, and persists only saved changes', async ({
  page,
}) => {
  await openHud(page);
  const settings = page.getByRole('region', { name: 'HUD Settings', exact: true });
  const enter = settings.getByRole('button', { name: 'Enter Configuration Mode' });
  const pin = settings.getByRole('checkbox', { name: 'Keep HUD visible when game loses focus' });
  const enabled = page.getByRole('checkbox', { name: 'Enable Tactical HUD' });
  await expect(enabled).not.toBeChecked();
  await expect(pin).not.toBeChecked();
  await enter.click();
  await expect(settings.getByRole('status')).toHaveText('Configuration Mode active');
  const opacity = page.getByRole('slider', { name: /^HUD opacity/ });
  await opacity.fill('52');
  await pin.check();
  await page.getByLabel('Simulated game menu').selectOption('6');
  await expect(page.locator('.tactical-hud-preview [data-hud-panel=demo] image')).toBeVisible();
  await settings.getByRole('button', { name: 'Cancel Changes' }).click();
  await expect(opacity).toHaveValue('94');
  await expect(pin).not.toBeChecked();
  await page.getByLabel('Simulated game menu').selectOption('0');
  await enter.click();
  await opacity.fill('67');
  await pin.check();
  await settings
    .getByRole('combobox', { name: 'Configuration shortcut (in HUD Settings)' })
    .selectOption('Ctrl+Shift+F9');
  await settings.getByRole('button', { name: 'Save & Exit Configuration' }).click();
  await expect(enter).toBeVisible();
  await openHud(page);
  await expect(pin).toBeChecked();
  await expect(enter).toBeVisible();
  await page.keyboard.press('Control+Shift+F9');
  await expect(opacity).toHaveValue('67');
  await opacity.fill('30');
  await page.keyboard.press('Escape');
  await expect(enter).toBeVisible();
  await expect(opacity).toHaveValue('67');
  if (process.env.FRAMESHIFT_HUD_SCREENSHOTS) {
    await enter.click();
    await page.locator('.tactical-hud').screenshot({
      path: process.env.FRAMESHIFT_HUD_SCREENSHOTS + '/hud-settings.png',
    });
  }
});
test('keeps the Exobiology catalogue readable at desktop and minimum widths', async ({ page }) => {
  await page.setViewportSize({ width: 1064, height: 921 });
  await openHud(page);
  await page
    .getByRole('navigation', { name: 'Tactical HUD settings' })
    .getByRole('button', { name: 'Exobiology Intelligence' })
    .click();
  const inspector = page.getByRole('region', { name: 'Exobiology Intelligence', exact: true });
  await inspector.getByRole('button', { name: 'Catalogue', exact: true }).click();
  await inspector.getByLabel('Search biological reference').fill('Bacterium Aurasus');
  await inspector.getByText('Bacterium Aurasus', { exact: true }).click();
  await expect(inspector.getByText('Base payout reference', { exact: true })).toBeVisible();
  for (const width of [1064, 560]) {
    await page.setViewportSize({ width, height: 921 });
    await expect
      .poll(() => inspector.evaluate((element) => element.scrollWidth - element.clientWidth))
      .toBeLessThanOrEqual(1);
    await expect(inspector.getByText('Sample spacing', { exact: true })).toBeVisible();
  }
});
test('persists notification presets and restores custom category rules', async ({ page }) => {
  await openHud(page);
  const tab = page
    .getByRole('navigation', { name: 'Tactical HUD settings' })
    .getByRole('button', { name: 'Notifications' });
  await tab.click();
  await page.getByLabel('Notification category').selectOption('materials');
  const enabled = page.getByRole('checkbox', { name: 'Category enabled' });
  await enabled.uncheck();
  await expect(page.getByLabel('Notification preset')).toHaveValue('Custom');
  await page.getByLabel('Notification preset').selectOption('Critical only');
  await expect(page.getByLabel('Minimum priority')).toHaveValue('critical');
  await openHud(page);
  await tab.click();
  await expect(page.getByLabel('Notification preset')).toHaveValue('Critical only');
  await page.getByLabel('Notification category').selectOption('materials');
  await page.getByLabel('Notification preset').selectOption('Custom');
  await expect(enabled).not.toBeChecked();
});
test('VR layouts work without a headset and warn when a panel enters central vision', async ({
  page,
}) => {
  await page.setViewportSize({ width: 560, height: 900 });
  await openHud(page);
  const tab = page.getByRole('button', { name: 'Virtual reality', exact: true });
  await tab.click();
  const section = page.getByRole('region', { name: 'Virtual reality settings' });
  await expect(page.getByRole('heading', { name: 'Cockpit preview' })).toBeHidden();
  await expect(section.getByRole('combobox', { name: 'Presentation target' })).toHaveValue(
    'desktop',
  );
  await section.getByRole('combobox', { name: 'Presentation target' }).selectOption('headset');
  await expect(
    section.getByRole('img', { name: 'Approximate front view of headset panel angles' }),
  ).toBeVisible();
  await expect
    .poll(() => section.getByRole('img').evaluate((node) => node.clientWidth))
    .toBeGreaterThan(260);
  await section.getByRole('textbox', { name: 'Profile name' }).fill('Cobra');
  await section.getByRole('button', { name: 'Save layout', exact: true }).click();
  const yaw = section.getByRole('slider', { name: 'Horizontal angle' });
  await yaw.fill('0');
  await expect(section.getByText('Move Left support away from the centre.')).toBeVisible();
  await section.getByRole('button', { name: 'Load layout', exact: true }).click();
  await expect(yaw).toHaveValue('-32');
  await openHud(page);
  await tab.click();
  await expect(section.getByRole('combobox', { name: 'Presentation target' })).toHaveValue(
    'headset',
  );
  await section.getByRole('combobox', { name: 'Saved profiles' }).selectOption('Cobra');
  await expect(section.getByRole('textbox', { name: 'Profile name' })).toHaveValue('Cobra');
  await expect
    .poll(() => section.evaluate((node) => node.scrollWidth - node.clientWidth))
    .toBeLessThanOrEqual(1);
});
test('opens Combat Intelligence and the shared Combat layout at minimum width', async ({
  page,
}) => {
  await page.setViewportSize({ width: 560, height: 900 });
  await openHud(page);
  await page.getByRole('button', { name: 'Combat Intelligence', exact: true }).click();
  const inspector = page.getByRole('region', { name: 'Combat Intelligence', exact: true });
  await inspector.getByRole('button', { name: 'Diagnostics', exact: true }).click();
  await expect(inspector.getByRole('heading', { name: 'Combat evidence' })).toBeVisible();
  await expect
    .poll(() => inspector.evaluate((element) => element.scrollWidth - element.clientWidth))
    .toBeLessThanOrEqual(1);
  await inspector.getByRole('button', { name: 'Adjust Combat HUD layout' }).click();
  await expect(page.getByRole('region', { name: 'Layout editor' })).toBeVisible();
  await expect(
    page
      .getByRole('group', { name: 'Preview activity' })
      .getByRole('button', { name: 'Combat', exact: true }),
  ).toHaveAttribute('aria-pressed', 'true');
});
test('preserves the Adaptive HUD manual lock and chosen interruption across reload', async ({
  page,
}) => {
  await page.setViewportSize({ width: 560, height: 900 });
  await openHud(page);
  const tab = page.getByRole('button', { name: 'Adaptive HUD', exact: true });
  await tab.click();
  const inspector = page.getByRole('region', { name: 'Adaptive HUD', exact: true });
  await inspector.getByLabel('Requested HUD mode').selectOption('mining');
  await inspector.getByRole('button', { name: 'Detection', exact: true }).click();
  await inspector.getByLabel('Combat interruption').selectOption('combat');
  await expect
    .poll(() => inspector.evaluate((element) => element.scrollWidth - element.clientWidth))
    .toBeLessThanOrEqual(1);
  await openHud(page);
  await tab.click();
  await expect(inspector.getByLabel('Requested HUD mode')).toHaveValue('mining');
  await inspector.getByRole('button', { name: 'Detection', exact: true }).click();
  await expect(inspector.getByLabel('Combat interruption')).toHaveValue('combat');
  await expect(
    inspector.getByLabel('Allow defensive assistance during a manual lock'),
  ).not.toBeChecked();
});
test('uses four individual scenes and restores the selected view after menu suppression', async ({
  page,
}) => {
  await openHud(page);
  await expect(page.getByRole('checkbox', { name: 'Enable Tactical HUD' })).not.toBeChecked();
  const stage = page.locator('.tactical-hud-preview > .tactical-hud-stage');
  const picker = page.getByRole('group', { name: 'Preview activity' });
  for (const [mode, label] of [
    ['Mining', 'PROSPECTOR ANALYSIS'],
    ['Exobiology', 'SAMPLE TRACKING'],
    ['Combat', 'TARGET INTELLIGENCE'],
    ['Notifications', 'DEMO DATA'],
  ]) {
    await picker.getByRole('button', { name: mode, exact: true }).click();
    await expect(
      stage.locator('g[aria-label*=' + JSON.stringify(label) + '] image').last(),
    ).toBeVisible();
    await expect(stage.locator('[data-hud-panel=rail]')).toHaveCount(0);
    await expect(stage).toHaveCSS('background-image', new RegExp(mode.toLowerCase() + '.webp'));
    if (process.env.FRAMESHIFT_HUD_SCREENSHOTS) {
      await page.getByRole('button', { name: 'Expand preview' }).click();
      const enlarged = page
        .getByRole('dialog', { name: 'Expanded cockpit preview' })
        .locator('.tactical-hud-stage');
      await expect(enlarged.locator('[data-hud-panel=demo] image')).toBeVisible();
      await enlarged.screenshot({
        path: process.env.FRAMESHIFT_HUD_SCREENSHOTS + '/' + mode.toLowerCase() + '.png',
      });
      await page.getByRole('button', { name: 'Close preview' }).click();
    }
  }
  await picker.getByRole('button', { name: 'Mining', exact: true }).click();
  await page.getByLabel('Simulated game menu').selectOption('6');
  await expect(stage.getByText('Galaxy map suppression')).toBeVisible();
  await expect(stage.locator('[data-hud-panel=left] image')).toHaveCount(0);
  await page.getByLabel('Simulated game menu').selectOption('0');
  await expect(stage.locator('[data-hud-panel=left] image')).toBeVisible();
});

test('adjusts and saves the Mining prospector independently of the left support panel', async ({
  page,
}) => {
  await openHud(page);
  await page.getByRole('button', { name: 'Layout editor' }).click();
  const editor = page.getByLabel('Panel to edit');
  const stage = page.locator('.tactical-hud-preview > .tactical-hud-stage');
  const left = stage.locator('[data-hud-panel=left]');
  const advisory = stage.locator('[data-hud-panel=prospect-cue]');
  await page.getByRole('checkbox', { name: 'Show left support panel' }).uncheck();
  await expect(left).toHaveCount(0);
  await expect(advisory).toBeVisible();
  await advisory.press('ArrowUp');
  await expect(editor).toHaveValue('prospect-cue');
  await page.getByLabel('Vertical position').fill('65');
  await page.getByRole('slider', { name: /^Twist \(Y axis\)/ }).fill('12');
  await page.getByRole('slider', { name: /^Panel scale/ }).fill('120');
  await expect(advisory).toHaveAttribute('transform', /^translate\(.+ 702\)$/);
  const adjusted = await advisory.getAttribute('transform');
  await page.getByLabel('Profile name').fill('Mining setup');
  await page.getByRole('button', { name: 'Save current layouts' }).click();
  await page.getByRole('checkbox', { name: 'Show prospector advisory' }).uncheck();
  await expect(advisory).toHaveCount(0);
  await page.getByRole('button', { name: 'Restore this layout' }).click();
  await expect(page.getByLabel('Vertical position')).toHaveValue('72.3');
  await page.getByLabel('Saved profile').selectOption('Mining setup');
  await page.getByRole('button', { name: 'Load layouts' }).click();
  await expect(page.getByLabel('Vertical position')).toHaveValue('65');
  await expect(page.getByRole('slider', { name: /^Twist \(Y axis\)/ })).toHaveValue('12');
  await expect(page.getByRole('slider', { name: /^Panel scale/ })).toHaveValue('120');
  await expect(advisory).toHaveAttribute('transform', adjusted!);
  await page
    .getByRole('group', { name: 'Preview activity' })
    .getByRole('button', { name: 'Combat' })
    .click();
  await expect(editor).toHaveValue('left');
  await expect(editor.locator('option[value=prospect-cue]')).toHaveCount(0);
  await expect(advisory).toHaveCount(0);
});

test('drags, turns, persists and resets a side panel at an ultrawide aspect ratio', async ({
  page,
}) => {
  await openHud(page);
  await page.getByRole('button', { name: 'Layout editor' }).click();
  await page.getByLabel('Preview resolution').selectOption('3440 × 1440');
  const handle = page.locator(
    '.tactical-hud-preview > .tactical-hud-stage [data-hud-panel="left"]',
  );
  const box = await handle.boundingBox();
  if (!box) throw new Error('Panel missing from scene');
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 35, { steps: 4 });
  await page.mouse.up();
  await expect
    .poll(async () => Number(await page.getByLabel('Vertical position').inputValue()))
    .toBeGreaterThan(21.6);
  const moved = await page.getByLabel('Vertical position').inputValue();
  const twist = page.getByRole('slider', { name: /^Twist \(Y axis\)/ });
  const tilt = page.getByRole('slider', { name: /^Tilt / });
  const artwork = handle.locator('image');
  const rightArtwork = page.locator(
    '.tactical-hud-preview > .tactical-hud-stage [data-hud-panel="right"] image',
  );
  await expect(artwork).toBeVisible();
  const initialArtwork = await artwork.getAttribute('href');
  const initialRight = await rightArtwork.getAttribute('href');
  if (!initialArtwork || !initialRight) throw new Error('Side-panel artwork missing');
  await twist.fill('18');
  await tilt.fill('-3');
  await expect(artwork).not.toHaveAttribute('href', initialArtwork);
  await expect(rightArtwork).toHaveAttribute('href', initialRight);
  await expect(page.getByLabel('Vertical position')).toHaveValue(moved);
  await page.getByLabel('Panel to edit').selectOption('top');
  await expect(twist).toHaveCount(0);
  await page.getByLabel('Panel to edit').selectOption('left');
  await page.getByLabel('Profile name').fill('Ultrawide');
  await page.getByRole('button', { name: 'Save current layouts' }).click();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem('preview:tactical_hud_v1')))
    .toContain('"version":1');
  await openHud(page);
  await page.getByRole('button', { name: 'Layout editor' }).click();
  await expect(page.getByLabel('Vertical position')).toHaveValue(moved);
  await expect(twist).toHaveValue('18');
  await expect(tilt).toHaveValue('-3');
  await page.getByRole('button', { name: 'Restore this layout' }).click();
  await expect(page.getByLabel('Vertical position')).toHaveValue('21.6');
  await expect(twist).toHaveValue('11');
  await expect(tilt).toHaveValue('0.9');
  await page.getByLabel('Saved profile').selectOption('Ultrawide');
  await page.getByRole('button', { name: 'Load layouts' }).click();
  await expect(page.getByLabel('Vertical position')).toHaveValue(moved);
  await expect(twist).toHaveValue('18');
  await expect(tilt).toHaveValue('-3');
});
