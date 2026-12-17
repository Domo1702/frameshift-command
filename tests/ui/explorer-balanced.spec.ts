import { test, expect, type Page } from '@playwright/test';
import { installBridge } from '../fixture-bridge';
import { explorerSnapshot, installExplorerBridge } from '../explorer-fixture.mjs';
import { installExobiologyBridge } from '../exobiology-fixture.mjs';
import predictionCases from '../../fixtures/exobiology-prediction-cases.json' with { type: 'json' };
import type { PredictionCase } from '../../src/test/prediction-cases';
// WHY: some cases carry deliberately malformed input (see prediction-cases.ts); Node needs the JSON imported here.
const cases = predictionCases as unknown as PredictionCase[];
import { organic, surfaceBody } from '../../src/test/arrival-fixtures';

async function open(page: Page) {
  const snapshot = explorerSnapshot(),
    c = snapshot.state.commanders[snapshot.state.active!];
  const example = cases.find((c) => c.name.startsWith('Elysian Shore'))!;
  const base = c.surface_bodies!['1:Synthetic Alpha 1'];
  const explorer = c.explorer!;
  const planet = (id: number, name: string, patch: Parameters<typeof surfaceBody>[0]) => ({
    ...base,
    BodyID: id,
    body: `Synthetic Alpha ${name}`,
    key: `1:Synthetic Alpha ${name}`,
    genuses: [],
    ...patch,
  });
  const first = planet(22, 'AB 1 e', example.body);
  first.body = 'Synthetic Alpha AB 1 e';
  first.key = '1:Synthetic Alpha AB 1 e';
  const second = planet(23, 'C 5', {
    SurfaceGravity: 4.5,
    SurfaceTemperature: 230,
    Volcanism: '',
    signals: [{ Type: 'Biological', Count: 1 }],
    genuses: [{ Genus: '$Codex_Ent_Bacterial_Genus_Name;' }],
  });
  const third = planet(24, 'B 3', {
    SurfaceGravity: 4.5,
    SurfaceTemperature: 230,
    Volcanism: '',
    signals: [{ Type: 'Biological', Count: 1 }],
    genuses: [{ Genus: '$Codex_Ent_Stratum_Genus_Name;' }],
  });
  c.surface_bodies = {
    first,
    second,
    third,
    star: surfaceBody({
      BodyID: 0,
      body: 'Synthetic Alpha A',
      StarType: 'F',
      Luminosity: 'Vb',
      explorer_system_key: '1',
      DistanceFromArrivalLS: 0,
    }),
  };
  explorer.organics = {
    third: organic({
      id: 'third',
      system_key: '1',
      body_id: 24,
      Species: '$Codex_Ent_Stratum_07_Name;',
      Genus: '$Codex_Ent_Stratum_Genus_Name;',
      progress: 2,
      complete: false,
    }),
  };
  explorer.systems['1'].coords = example.coords as [number, number, number];
  explorer.systems['1'].total_bodies = 4;
  explorer.revision++;
  await installBridge(page, snapshot);
  await page.addInitScript(installExplorerBridge);
  await page.addInitScript(installExobiologyBridge);
  await page.goto('/');
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'Explorer', exact: true })
    .click();
}

test('approved balanced layout shows all six alternatives at primary size with larger text', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1064, height: 921 });
  await open(page);
  const group = page.getByRole('rowgroup', { name: 'Findings on Synthetic Alpha AB 1 e' });
  await expect(group.locator('.ex-summary-species-row')).toHaveCount(6);
  await expect(page.locator('.ex-summary-exo tbody')).toHaveCount(3);
  await expect(page.locator('.ex-summary-exo')).toContainText('2 / 3');
  const layout = await page.locator('.ex-simple-overview').evaluate((el) => {
    const system = el.querySelector('.ex-summary-system')!.getBoundingClientRect(),
      route = el.querySelector('.ex-summary-route')!.getBoundingClientRect(),
      bio = el.querySelector('.ex-summary-biology')!.getBoundingClientRect();
    const scroll = el
      .querySelector('.ex-summary-biology .ex-summary-scroll')!
      .getBoundingClientRect();
    const species = [
      ...el
        .querySelector('tbody[aria-label="Findings on Synthetic Alpha AB 1 e"]')!
        .querySelectorAll('.ex-summary-species-row'),
    ].map((r) => r.getBoundingClientRect().bottom);
    return {
      sameRow: Math.abs(system.top - route.top) < 2,
      beside: route.left >= system.right,
      ratio: bio.height / system.height,
      bottom: bio.bottom,
      scrollBottom: scroll.bottom,
      species,
      font: parseFloat(
        getComputedStyle(el.querySelector('.ex-summary-species-row strong')!).fontSize,
      ),
      overflow: document.documentElement.scrollWidth > innerWidth,
    };
  });
  expect(layout.sameRow).toBe(true);
  expect(layout.beside).toBe(true);
  expect(layout.ratio).toBeGreaterThan(1.5);
  expect(layout.bottom).toBeLessThanOrEqual(921);
  expect(layout.overflow).toBe(false);
  expect(layout.font).toBeGreaterThanOrEqual(15);
  for (const bottom of layout.species) expect(bottom).toBeLessThanOrEqual(layout.scrollBottom + 1);
  await expect(
    page.getByRole('group', { name: 'Estimated Exobiology' }).locator('strong'),
  ).toHaveText('0 Cr');
  await page.screenshot({ path: '.tools/exo-balanced/balanced-1064x921.png' });
});

test('body groups collapse with keyboard, preserve siblings and reset on system change', async ({
  page,
}) => {
  await open(page);
  const group = page.getByRole('rowgroup', { name: 'Findings on Synthetic Alpha AB 1 e' });
  const toggle = group.getByRole('button', {
    name: 'Collapse findings for Synthetic Alpha AB 1 e',
  });
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(group.locator('.ex-summary-species-row')).toHaveCount(0);
  await expect(group.getByRole('button', { name: /Expand findings/ })).toHaveAttribute(
    'aria-expanded',
    'false',
  );
  await expect(
    page
      .getByRole('rowgroup', { name: 'Findings on Synthetic Alpha C 5' })
      .locator('.ex-summary-species-row'),
  ).toHaveCount(1);
  await group.getByRole('button', { name: /Expand findings/ }).click();
  await expect(group.locator('.ex-summary-species-row')).toHaveCount(6);
  await group.getByRole('button', { name: /Collapse findings/ }).click();
  await page.evaluate(() => {
    const f = window.__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active!];
    c.system = { StarSystem: 'Synthetic Beta', SystemAddress: 2 };
    c.explorer!.current_system = '2';
    c.explorer!.revision++;
    f.update(s);
  });
  await expect(page.getByRole('region', { name: 'Exobiology finding list' })).toContainText(
    'No biological findings yet',
  );
  await page.evaluate(() => {
    const f = window.__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active!];
    c.system = { StarSystem: 'Synthetic Alpha', SystemAddress: 1 };
    c.explorer!.current_system = '1';
    c.explorer!.revision++;
    f.update(s);
  });
  await expect(group.locator('.ex-summary-species-row')).toHaveCount(6);
});

test('unknown route distances remain separated from scan status', async ({ page }) => {
  await page.setViewportSize({ width: 1064, height: 921 });
  await open(page);
  await page.evaluate(() => {
    const f = window.__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active!];
    delete c.explorer!.route!.Route[1].StarPos;
    c.explorer!.revision++;
    f.update(s);
  });
  const leg = page.locator('.ex-summary-route-table tbody tr').first().locator('td').nth(2);
  await expect(leg).toHaveText('Unknown');
  const inset = await leg.evaluate((el) => {
    const range = document.createRange();
    range.selectNodeContents(el);
    return el.getBoundingClientRect().right - range.getBoundingClientRect().right;
  });
  expect(inset).toBeGreaterThanOrEqual(5);
});
