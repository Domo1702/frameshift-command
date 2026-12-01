import { test, expect } from '@playwright/test';

test('engineering types, manual pins and existing legacy plans persist and stay synchronized', async ({
  page,
}) => {
  await page.addInitScript(() => {
    if (!localStorage.getItem('preview:engineer_plan:simulated:DEMO:Live'))
      localStorage.setItem(
        'preview:engineer_plan:simulated:DEMO:Live',
        JSON.stringify({ felicityfarseer: 'FSD_LongRange' }),
      );
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Engineers', exact: true })
    .click();
  const card = page.getByRole('article', { name: 'Progress for Felicity Farseer', exact: true });
  const pin = card.getByLabel('Pinned blueprint for Felicity Farseer', { exact: true });
  await expect(pin).toHaveValue('FSD_LongRange');
  await expect(card.locator('.engineer-pin-current')).toContainText('module not recorded');
  await expect(
    card.getByRole('region', { name: 'Engineering types for Felicity Farseer' }),
  ).toContainText('Frame Shift DriveG5');
  await expect(
    card.getByRole('region', { name: 'Engineering types for Felicity Farseer' }),
  ).toContainText('ThrustersG3');
  await pin.selectOption('frameshiftdrive:FSD_LongRange');
  const reference = page.getByRole('article', {
    name: 'Reference for Felicity Farseer',
    exact: true,
  });
  await expect(reference.getByLabel('Reference Pinned blueprint for Felicity Farseer')).toHaveValue(
    'frameshiftdrive:FSD_LongRange',
  );
  const elvira = page.getByLabel('Pinned blueprint for Elvira Martuuk', { exact: true });
  await elvira.selectOption('shieldgenerator:ShieldGenerator_Thermic');
  await expect(elvira).toHaveValue('shieldgenerator:ShieldGenerator_Thermic');
  for (const [width, height] of [
    [1440, 1000],
    [1080, 1920],
    [760, 1400],
    [560, 1000],
  ]) {
    await page.setViewportSize({ width, height });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    expect(await card.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
    await card.scrollIntoViewIfNeeded();
    if (width === 1440 || width === 760)
      await card.screenshot({ path: `test-results/screenshots/engineer-pin-${width}.png` });
  }
  await page.reload();
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Engineers', exact: true })
    .click();
  await expect(pin).toHaveValue('frameshiftdrive:FSD_LongRange');
  await expect(elvira).toHaveValue('shieldgenerator:ShieldGenerator_Thermic');
  await pin.selectOption('__manual');
  await card
    .getByLabel('Manual blueprint for Felicity Farseer', { exact: true })
    .fill('Frame Shift Drive / Shielded');
  await card.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(card.locator('.engineer-pin-current')).toContainText('Frame Shift Drive / Shielded');
  await expect(reference.locator('.engineer-pin-current')).toContainText(
    'Frame Shift Drive / Shielded',
  );
  await pin.selectOption('');
  await expect(reference.getByLabel('Reference Pinned blueprint for Felicity Farseer')).toHaveValue(
    '',
  );
  await expect(elvira).toHaveValue('shieldgenerator:ShieldGenerator_Thermic');
  const personal = page.getByRole('article', { name: 'Reference for Domino Green', exact: true });
  await expect(
    personal.getByRole('region', { name: 'Engineering types for Domino Green' }),
  ).toContainText('Extra backpack capacity');
  await personal
    .getByLabel('Reference Saved upgrade for Domino Green')
    .selectOption('personal:Extra backpack capacity');
  await expect(personal.locator('.engineer-pin-current')).toContainText('Extra backpack capacity');
  await page.getByPlaceholder('Search engineers…', { exact: true }).fill('Frame Shift Drive');
  await expect(page.getByRole('article', { name: /^Progress for/ })).toHaveCount(2);
});
