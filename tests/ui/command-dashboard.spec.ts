import { test, expect } from '@playwright/test';

test('console keeps four sections and preserves navigation, replay and saved display preferences', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  expect(
    await page
      .locator('.console-grid > .widget')
      .evaluateAll((els) => els.map((el) => el.className.match(/widget-(\w+)/)?.[1])),
  ).toEqual(['banner', 'system', 'station', 'ai']);
  await expect(page.getByRole('figure', { name: 'Current ship' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Sol', exact: true })).toBeVisible();
  await expect(page.locator('.widget-system .current-ship-banner')).toHaveCount(0);
  await expect(
    page.locator(
      '.widget-candidates,.widget-opportunities,.widget-missions,.widget-materials,.widget-engineers',
    ),
  ).toHaveCount(0);
  await page.getByRole('button', { name: 'Customize', exact: true }).click();
  await page.getByLabel('Dashboard spacing', { exact: true }).selectOption('comfortable');
  await page.getByRole('button', { name: 'Save layout', exact: true }).click();
  await page.reload();
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  await expect(page.locator('.ship-console')).toHaveClass(/density-comfortable/);
  await page.getByRole('button', { name: 'Nearest material trader', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'AI Search', exact: true })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'AI question', exact: true })).toHaveValue(
    'Nearest material trader',
  );
});

for (const version of [1, 2, 3, 4])
  test(
    'version ' +
      version +
      ' layouts archive previous choices and migrate to the console without losing specialist preferences',
    async ({ page }) => {
      await page.addInitScript(
        ({ version }) => {
          if (localStorage.getItem('frameshift-ui-v1')) return;
          const layout = {
            order: ['materials', 'system', 'engineers', 'ai'],
            hidden: ['system', 'ai'],
            sizes: { engineers: 'tall', banner: 'wide' },
          };
          localStorage.setItem(
            'frameshift-ui-v1',
            JSON.stringify({
              version,
              state: {
                layout,
                savedLayout: layout,
                searchRadii: { hge: 250, mining: 500 },
                materialsWidget: { category: 'Encoded', percent: 50, lowOnly: false },
                arrivalAlerts: false,
                favorites: ['iron'],
                textSize: 'large',
              },
            }),
          );
        },
        { version },
      );
      await page.goto('/');
      await page.getByRole('button', { name: 'Try simulated replay' }).click();
      const stored = await page.evaluate(() =>
        JSON.parse(localStorage.getItem('frameshift-ui-v1')!),
      );
      expect(stored.version).toBe(5);
      expect(stored.state.layout.order).toEqual(['banner', 'system', 'station', 'ai']);
      expect(stored.state.layout.hidden).toEqual([]);
      expect(stored.state.previousDashboardLayout.order).toEqual([
        'materials',
        'system',
        'engineers',
        'ai',
      ]);
      expect(stored.state.previousSavedDashboardLayout).toEqual(
        stored.state.previousDashboardLayout,
      );
      expect(stored.state.searchRadii).toEqual({ hge: 250, mining: 500 });
      expect(stored.state.materialsWidget).toEqual({
        category: 'Encoded',
        percent: 50,
        lowOnly: false,
      });
      expect(stored.state.arrivalAlerts).toBe(false);
      expect(stored.state.favorites).toContain('iron');
      await page.getByRole('button', { name: 'Customize', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Export previous layout' })).toBeVisible();
      await page.getByRole('button', { name: 'Save layout', exact: true }).click();
      await page.reload();
      expect(
        (await page.evaluate(() => JSON.parse(localStorage.getItem('frameshift-ui-v1')!))).state
          .layout.order,
      ).toEqual(['banner', 'system', 'station', 'ai']);
    },
  );
