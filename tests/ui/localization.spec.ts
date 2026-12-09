import { expect, test } from '@playwright/test';

test('changes and persists the interface language across browser preview windows', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Language & Voice', exact: true }).click();
  await page
    .getByRole('combobox', { name: 'Application language', exact: true })
    .selectOption('manual');
  const overlay = await context.newPage();
  await overlay.goto('/?view=surface-tracker');
  await expect(overlay.getByRole('heading', { name: 'Surface Tracker' })).toBeVisible();
  await page.getByRole('combobox', { name: 'Choose manually', exact: true }).selectOption('de-DE');
  await expect(page.getByRole('heading', { name: 'Sprache & Stimme' })).toBeVisible();
  await expect(
    page.getByText(
      'Muttersprachliche Prüfung ausstehend. Bitte melden Sie Probleme mit Formulierungen.',
    ),
  ).toBeVisible();
  await expect(page.getByText('Übersetzungsvorschau', { exact: false })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Einstellungen', exact: true })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.getByRole('button', { name: 'Dashboard', exact: true })).toBeVisible();
  await expect(page.locator('.connection-state')).toHaveText('Browser-Vorschau');
  await expect(page.locator('.credits')).toHaveText('Unbekannt Cr');
  await expect(overlay.getByRole('heading', { name: 'Oberflächen-Tracker' })).toBeVisible();
  await page
    .getByRole('combobox', { name: 'Sprache der Sprachausgabe', exact: true })
    .selectOption('en-GB');
  await expect(page.getByText('Sprache für Ansagen: English')).toBeVisible();
  await overlay.close();
  const reopened = await context.newPage();
  await reopened.goto('/?view=surface-tracker');
  await expect(reopened.getByRole('heading', { name: 'Oberflächen-Tracker' })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Einstellungen', exact: true })).toBeVisible();
});

test('pseudo-localizes shell and settings controls while retaining their IDs', async ({ page }) => {
  await page.goto('/?pseudoLocale=1');
  await expect(page.getByRole('navigation', { name: /⟦.*⟧/ })).toBeVisible();
  await page.locator('.sidebar .nav-item').last().click();
  await expect(page.locator('.settings-title')).toHaveText(/⟦.*⟧/);
  await page.locator('.settings-sections button').nth(1).click();
  await page.locator('.settings-disclosure button').first().click();
  const layout = page.getByRole('combobox', { name: /Náávíígáátííóón lááyóóúút/i });
  await expect(layout).toBeVisible();
  await layout.selectOption('rail');
  await expect(layout).toHaveValue('rail');
});

test('enables pseudo-localization only in the development view without rewriting route IDs', async ({
  page,
}) => {
  await page.goto('/?view=surface-tracker&pseudoLocale=1');
  await expect(page.getByRole('heading', { name: /⟦.*⟧/ })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en-GB');
});

test('switches material names while preserving selected identities and the trade calculation', async ({
  page,
  context,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Try simulated replay' }).click();
  await page
    .getByRole('navigation')
    .getByRole('button', { name: 'Materials', exact: true })
    .click();
  await page.getByRole('button', { name: 'Trade planner', exact: true }).click();
  const planner = page.locator('.panel').filter({
    has: page.getByRole('heading', {
      name: /^(Material Trade Planner|Planificateur d'échange de matériaux)$/,
    }),
  });
  const give = planner.getByRole('combobox', { name: /^(Give|Céder)$/ });
  const receive = planner.getByRole('combobox', { name: /^(Receive|Recevoir)$/ });
  await give.selectOption('iron');
  await receive.selectOption('zinc');
  await planner.getByLabel('Quantity wanted').fill('2');
  await expect(planner).toContainText('Give 12');
  await expect(give.locator('option:checked')).toHaveText('Iron · G1');

  const settings = await context.newPage();
  await settings.goto('/');
  await settings.getByRole('button', { name: 'Settings', exact: true }).click();
  await settings.getByRole('button', { name: 'Language & Voice', exact: true }).click();
  await settings
    .getByRole('combobox', { name: 'Application language', exact: true })
    .selectOption('manual');
  await settings
    .getByRole('combobox', { name: 'Choose manually', exact: true })
    .selectOption('fr-FR');
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr-FR');
  await expect(give.locator('option:checked')).toHaveText('Fer · G1');
  await expect(give).toHaveValue('iron');
  await expect(receive).toHaveValue('zinc');
  await expect(planner).toContainText('Céder 12');
  await page.getByRole('button', { name: 'Inventaire', exact: true }).click();
  const search = page.getByLabel('Rechercher des matériaux', { exact: true });
  await search.fill('Fer');
  await expect(page.getByRole('button', { name: 'Détails sur Fer', exact: true })).toBeVisible();
  await search.fill('Iron');
  await expect(page.getByRole('button', { name: 'Détails sur Fer', exact: true })).toBeVisible();
});

test('switches among all six packaged browser locales while offline', async ({ page, context }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Language & Voice', exact: true }).click();
  await page
    .getByRole('combobox', { name: 'Application language', exact: true })
    .selectOption('manual');
  const languages = page.locator('.settings-disclosure-body select').nth(1);
  const speech = page.locator('.settings-disclosure-body select').last();
  await expect(languages.locator('option')).toHaveText([
    'English',
    'Deutsch',
    'Français',
    'Español',
    'Русский',
    'Português (Brasil)',
  ]);
  const requests: string[] = [];
  const surface = await context.newPage();
  await surface.goto('/?view=surface-tracker');
  const navigation = await context.newPage();
  await navigation.goto('/?view=navigation-overlay');
  await expect(navigation.getByRole('heading', { name: 'No active route' })).toBeVisible();
  context.on('request', (request) => requests.push(request.url()));
  await context.setOffline(true);
  const pairs = [
    ['de-DE', 'Einstellungen', 'Keine aktive Route', 'Deutsch'],
    ['fr-FR', 'Paramètres', 'Aucun itinéraire actif', 'Français'],
    ['es-ES', 'Ajustes', 'No hay ruta activa', 'Español'],
    ['ru-RU', 'Настройки', 'Нет активного маршрута', 'Русский'],
    ['pt-BR', 'Configurações', 'Nenhuma rota ativa', 'Português (Brasil)'],
    ['en-GB', 'Settings', 'No active route', 'English'],
  ];
  for (const [locale, settings, route] of pairs) {
    await languages.selectOption(locale);
    await expect(page.locator('html')).toHaveAttribute('lang', locale);
    await expect(page.getByRole('button', { name: settings, exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(languages).toHaveValue(locale);
    await expect(navigation.getByRole('heading', { name: route })).toBeVisible();
    await expect(surface.locator('html')).toHaveAttribute('lang', locale);
    for (const [speechLocale, , , nativeName] of pairs) {
      await speech.selectOption(speechLocale);
      await expect(speech).toHaveValue(speechLocale);
      await expect(
        page.locator('.settings-disclosure-body p').filter({ hasText: nativeName }),
      ).toHaveCount(speechLocale === locale ? 2 : 1);
      await expect(page.locator('html')).toHaveAttribute('lang', locale);
      await expect(navigation.getByRole('heading', { name: route })).toBeVisible();
    }
    if (locale === 'ru-RU')
      await expect(surface.locator('.surface-status')).toContainText('Выберите место');
  }
  expect(requests).toEqual([]);
});
