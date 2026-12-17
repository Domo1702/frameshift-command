import { test, expect } from '@playwright/test';

test('local engineer portraits load offline and invited cards show their required delivery', async ({
  page,
}) => {
  const remote: string[] = [];
  page.on('request', (request) => {
    if (/^https?:/.test(request.url()) && !request.url().startsWith('http://127.0.0.1:1420'))
      remote.push(request.url());
  });
  await page.setViewportSize({ width: 760, height: 1400 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  await expect(page.locator('.widget-engineers')).toHaveCount(0);
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Engineers', exact: true })
    .click();
  const invited = page.getByRole('article', { name: 'Progress for Elvira Martuuk', exact: true });
  await expect(invited).toContainText('Provide 3 Soontill Relics');
  await expect(invited).toContainText('Long Sight Base');
  await expect(invited).toContainText('Khun');
  await expect(invited.getByRole('link', { name: 'View requirements on Inara' })).toHaveAttribute(
    'href',
    'https://inara.cz/elite/engineer/2/',
  );
  const photo = invited.getByRole('img', { name: 'Elvira Martuuk portrait' });
  await photo.scrollIntoViewIfNeeded();
  await expect
    .poll(() => photo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
    .toBe(true);
  await expect(photo).toHaveAttribute('src', '/engineers/2.jpg');
  const unlocked = page.getByRole('article', {
    name: 'Progress for Felicity Farseer',
    exact: true,
  });
  await expect(
    unlocked.getByRole('region', { name: 'Unlock requirements for Felicity Farseer' }),
  ).toHaveCount(0);
  await expect(
    unlocked.getByRole('region', { name: 'Engineering types for Felicity Farseer' }),
  ).toContainText('Frame Shift Drive');
  expect(await page.locator('.engineer-portrait[src]').count()).toBe(41);
  for (const width of [560, 760, 1440]) {
    await page.setViewportSize({ width, height: 1400 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
  }
  expect(remote).toEqual([]);
  await page.setViewportSize({ width: 760, height: 1400 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: 'test-results/screenshots/engineer-portraits-invited.png' });
});
