import type { Page } from '@playwright/test';

export async function openSettingsGroup(page: Page, category: string, group: string) {
  await page
    .getByRole('group', { name: 'Settings sections' })
    .getByRole('button', { name: category, exact: true })
    .click();
  const disclosure = page.locator('.settings-category').getByRole('button', {
    name: group,
    exact: true,
  });
  if ((await disclosure.getAttribute('aria-expanded')) === 'false') await disclosure.click();
}
