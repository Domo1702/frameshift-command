import { test, expect, type Page } from '@playwright/test';
import { installBridge } from '../fixture-bridge';
import { explorerSnapshot, installExplorerBridge } from '../explorer-fixture.mjs';
import { installExobiologyBridge } from '../exobiology-fixture.mjs';
import { surfaceBody } from '../../src/test/arrival-fixtures';
import type { BodyFacts } from '../../src/lib/explorer';
import predictionCases from '../../fixtures/exobiology-prediction-cases.json' with { type: 'json' };
async function open(page: Page) {
  const snapshot = explorerSnapshot();
  const commander = snapshot.state.commanders[snapshot.state.active!];
  commander.surface_bodies!['1:Star 0'] = surfaceBody({
    BodyID: 0,
    StarType: 'F',
    explorer_system_key: '1',
    system_address: 1,
  });
  await installBridge(page, snapshot);
  await page.addInitScript(installExplorerBridge);
  await page.addInitScript(installExobiologyBridge);
  await page.goto('/');
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'Explorer', exact: true })
    .click();
  await expect(page.getByLabel('Simple Explorer overview')).toBeVisible();
}
const findings = (page: Page) => page.getByRole('region', { name: 'Exobiology finding list' });
const settings = async (page: Page) => {
  await page.getByRole('button', { name: 'Exobiology data settings' }).click();
};

test('Radialem requires known nebula proximity and preserves the DSS genus while waiting', async ({
  page,
}) => {
  await open(page);
  await page.evaluate(() => {
    const f = window.__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active!];
    c.explorer!.organics = {};
    for (const b of Object.values(c.surface_bodies!)) {
      b.signals = [];
      b.genuses = [];
    }
    Object.assign(c.surface_bodies!['1:Synthetic Alpha 5'], {
      PlanetClass: 'Icy body',
      Atmosphere: 'thin argon atmosphere',
      AtmosphereType: 'Argon',
      SurfaceGravity: 1,
      Materials: [{ Name: 'polonium', Percent: 1 }],
      signals: [{ Type: 'Biological', Count: 1 }],
      genuses: [{ Genus: '$Codex_Ent_Electricae_Genus_Name;', Genus_Localised: 'Electricae' }],
    });
    c.explorer!.revision++;
    f.update(s);
  });
  const group = findings(page).getByRole('rowgroup', { name: 'Findings on Synthetic Alpha 5' });
  await expect(group).toContainText('Electricae · species unknown');
  await expect(group).not.toContainText('Electricae Radialem');
  await page.evaluate(() => {
    const f = window.__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active!];
    // The nebula distance the prediction context adds to a body (exobiology_intelligence.rs).
    (c.surface_bodies!['1:Synthetic Alpha 5'] as BodyFacts).DistanceToNebula = 500;
    c.explorer!.revision++;
    f.update(s);
  });
  await expect(group).toContainText('Electricae Radialem');
  await expect(group).toContainText('Species inferred');
  await page.evaluate(() => {
    const f = window.__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active!];
    // The nebula distance the prediction context adds to a body (exobiology_intelligence.rs).
    (c.surface_bodies!['1:Synthetic Alpha 5'] as BodyFacts).DistanceToNebula = 501;
    c.explorer!.revision++;
    f.update(s);
  });
  await expect(group).not.toContainText('Electricae Radialem');
  await expect(group).toContainText('Electricae · species unknown');
});

test('regional context shows six possibilities for three signals and DSS narrows the same body', async ({
  page,
}) => {
  await open(page);
  const example = predictionCases.find((c) => c.name.startsWith('Elysian Shore'))!;
  await page.evaluate(async (example) => {
    // The typed record builders, served to the page by the dev server.
    const { surfaceBody } = await import('/src/test/arrival-fixtures.ts');
    const f = window.__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active!];
    c.explorer!.organics = {};
    for (const b of Object.values(c.surface_bodies!)) {
      b.signals = [];
      b.genuses = [];
    }
    const b = c.surface_bodies!['1:Synthetic Alpha 5'];
    Object.assign(b, example.body, { BodyID: 5, body: 'Synthetic Alpha 5', genuses: [] });
    c.explorer!.systems['1'].coords = example.coords;
    for (const star of example.context)
      c.surface_bodies![`context:${star.BodyID}`] = surfaceBody({
        ...star,
        explorer_system_key: '1',
        system_address: 1,
      });
    c.explorer!.revision++;
    f.update(s);
  }, example);
  const group = findings(page).getByRole('rowgroup', { name: 'Findings on Synthetic Alpha 5' });
  await expect(group.locator('.ex-summary-species-row')).toHaveCount(6);
  await expect(group).toContainText('3 signals');
  await expect(group).toContainText('6 possibilities');
  await expect(group).toContainText('Osseus Cornibus');
  await expect(group).toContainText('Tentative');
  await expect(group.getByLabel('Possible body base value Synthetic Alpha 5')).toContainText(
    '3.85–12.86 M Cr*',
  );
  for (const name of [
    'Frutexa Acus',
    'Frutexa Fera',
    'Tussock Propagito',
    'Tussock Pennatis',
    'Stratum Excutitus',
    'Stratum Limaxus',
  ])
    await expect(group).not.toContainText(name);
  await page.setViewportSize({ width: 1064, height: 921 });
  await page.screenshot({ path: '.tools/exo-context/six-alternatives-1064.png' });
  await page.evaluate(() => {
    const f = window.__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active!];
    c.surface_bodies!['1:Synthetic Alpha 5'].genuses = ['Aleoids', 'Bacterial', 'Conchas'].map(
      (g) => ({ Genus: `$Codex_Ent_${g}_Genus_Name;` }),
    );
    c.explorer!.revision++;
    f.update(s);
  });
  await expect(group.locator('.ex-summary-species-row')).toHaveCount(3);
  await expect(group).toContainText('DSS');
  await expect(group).not.toContainText('Osseus Cornibus');
  await expect(
    page.getByRole('group', { name: 'Estimated Exobiology' }).locator('strong'),
  ).toHaveText('0 Cr');
});

test('only the simple overview remains; rows open sampling and legacy advanced preferences are ignored', async ({
  page,
}) => {
  await open(page);
  await expect(page.getByRole('button', { name: 'Detailed analysis', exact: true })).toHaveCount(0);
  await expect(findings(page)).toContainText('Stratum Tectonicas');
  await findings(page)
    .getByRole('button', { name: /^Open sampling Synthetic Alpha 1/ })
    .first()
    .click();
  await expect(page.locator('.ex-biology-grid')).toContainText('Synthetic Alpha 1');
  await page
    .getByRole('navigation', { name: 'Explorer workspace views' })
    .getByRole('button', { name: 'Overview', exact: true })
    .click();
  await page.evaluate(async () => {
    const m = await import('/src/lib/explorer-workspace.ts');
    m.useExplorerWorkspace.getState().update('live:QA:Live', { overviewDetails: true });
    await m.saveExplorerWorkspace('live:QA:Live');
  });
  await page.reload();
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'Explorer', exact: true })
    .click();
  await expect(page.getByLabel('Simple Explorer overview')).toBeVisible();
  await expect(page.locator('.ex-intelligence-layout')).toHaveCount(0);
});

test('provider consent, refresh errors and stale cache stay available in data settings', async ({
  page,
}) => {
  await open(page);
  expect(await page.evaluate(() => (window as any).__biologyFixture.calls.length)).toBe(0);
  await settings(page);
  await page.getByRole('checkbox', { name: 'Allow Canonn read-only system lookups' }).check();
  await expect(page.locator('.ex-community-status')).toContainText('reports loaded');
  await page.keyboard.press('Escape');
  await expect(findings(page)).toContainText('Community');
  await settings(page);
  await page.evaluate(() => ((window as any).__biologyFixture.mode = 'offline'));
  await page.getByRole('button', { name: 'Refresh community data' }).click();
  await expect(page.getByRole('dialog')).toContainText('timed out');
  await page.evaluate(() => ((window as any).__biologyFixture.mode = 'cached'));
  await page.getByRole('button', { name: 'Refresh community data' }).click();
  await expect(page.locator('.ex-community-status')).toContainText('stale community cache');
  await page
    .getByRole('checkbox', { name: 'Automatically refresh community data on arrival' })
    .uncheck();
  await page.getByRole('button', { name: 'Clear exobiology community cache' }).click();
  await expect(page.getByRole('dialog')).toContainText('Canonn cache cleared');
  await page.getByRole('checkbox', { name: 'Allow Canonn read-only system lookups' }).uncheck();
  await expect(page.getByRole('button', { name: 'Refresh community data' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(findings(page)).not.toContainText('Community');
});

test('live species identification changes evidence; jumping never keeps previous-system findings', async ({
  page,
}) => {
  await open(page);
  await page.evaluate(async () => {
    // The typed record builders, served to the page by the dev server.
    const { organic } = await import('/src/test/arrival-fixtures.ts');
    const f = window.__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active!];
    c.explorer!.organics.new = organic({
      id: 'new',
      system_key: '1',
      body_id: 2,
      Species: '$Codex_Ent_Stratum_07_Name;',
      Genus: '$Codex_Ent_Stratum_Genus_Name;',
      complete: false,
      progress: 1,
    });
    c.explorer!.revision++;
    f.update(s);
  });
  const row = findings(page)
    .getByRole('rowgroup', { name: 'Findings on Synthetic Alpha 2', exact: true })
    .locator('.ex-summary-species-row')
    .first();
  await expect(row).toContainText('Identified');
  await expect(row).toContainText('1 / 3');
  await page.evaluate(() => {
    const f = window.__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active!];
    c.explorer!.current_system = '2';
    c.explorer!.revision++;
    c.system = { StarSystem: 'Synthetic Beta', SystemAddress: 2 };
    f.update(s);
  });
  await expect(findings(page)).toContainText('No biological findings yet');
});

test('genus-only values are labelled reference ranges and never become collected credits', async ({
  page,
}) => {
  await open(page);
  await page.evaluate(() => {
    const f = window.__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active!];
    c.explorer!.organics = {};
    for (const b of Object.values(c.surface_bodies!)) {
      b.genuses = [{ Genus: '$Codex_Ent_Bacterial_Genus_Name;', Genus_Localised: 'Bacterium' }];
      b.AtmosphereType = 'Unsupported';
    }
    c.explorer!.revision++;
    f.update(s);
  });
  await expect(findings(page)).toContainText('Genus range');
  await expect(findings(page)).toContainText('1–8.42 M Cr');
  await expect(
    page.getByRole('group', { name: 'Estimated Exobiology' }).locator('strong'),
  ).toHaveText('0 Cr');
  await page.setViewportSize({ width: 1064, height: 921 });
  await page.screenshot({ path: '.tools/explorer-values/genus-ranges-1064.png' });
});

test('findings require biology evidence and group alternatives under one body and signal count', async ({
  page,
}) => {
  await open(page);
  await page.evaluate(() => {
    const f = window.__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active!];
    c.explorer!.organics = {};
    for (const b of Object.values(c.surface_bodies!)) {
      b.signals = [];
      b.genuses = [];
    }
    c.surface_bodies!['1:Synthetic Alpha 5'].signals = [{ Type: 'Biological', Count: 1 }];
    c.surface_bodies!['1:Synthetic Alpha 5'].SurfaceGravity = 4.5;
    c.explorer!.revision++;
    f.update(s);
  });
  const group = findings(page).getByRole('rowgroup', { name: 'Findings on Synthetic Alpha 5' });
  await expect(findings(page).locator('tbody')).toHaveCount(1);
  await expect(group).toContainText('1 signal');
  await expect(group).toContainText('2 possibilities');
  await expect(group.locator('.ex-summary-species-row')).toHaveCount(2);
  await expect(group).toContainText('Stratum Tectonicas');
  await expect(group).toContainText('Bacterium Aurasus');
  await expect(group.locator('.ex-summary-group-toggle')).toHaveCount(1);
  await page.setViewportSize({ width: 1064, height: 921 });
  await page.screenshot({ path: '.tools/exo-signal-evidence/findings-1064.png' });
  // At narrow widths every alternative must keep its value and action visible.
  await page.setViewportSize({ width: 760, height: 1000 });
  await expect(group.locator('.ex-summary-species-row').nth(1).locator('td.num')).toBeVisible();
  await group.getByRole('button', { name: /Bacterium Aurasus/ }).click();
  await expect(page.locator('.ex-biology-grid')).toContainText('Synthetic Alpha 5');
});

test('FSS alternatives show a body range, DSS narrows it, and identification does not collect credits', async ({
  page,
}) => {
  await open(page);
  await page.evaluate(() => {
    const f = window.__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active!];
    c.explorer!.organics = {};
    for (const b of Object.values(c.surface_bodies!)) {
      b.signals = [];
      b.genuses = [];
    }
    const b = c.surface_bodies!['1:Synthetic Alpha 5'];
    b.signals = [{ Type: 'Biological', Count: 1 }];
    b.SurfaceGravity = 4.5;
    b.SurfaceTemperature = 230;
    c.explorer!.revision++;
    f.update(s);
  });
  const group = findings(page).getByRole('rowgroup', { name: 'Findings on Synthetic Alpha 5' });
  const range = group.getByLabel('Possible body base value Synthetic Alpha 5');
  await expect(group).toContainText('FSS');
  await expect(group).toContainText('2 possibilities');
  await expect(range).toContainText('1–19.01 M Cr');
  await page.setViewportSize({ width: 1064, height: 921 });
  await page.screenshot({ path: '.tools/exo-consistency/fss-range-1064.png' });
  await page.evaluate(() => {
    const f = window.__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active!];
    c.surface_bodies!['1:Synthetic Alpha 5'].genuses = [
      { Genus: '$Codex_Ent_Bacterial_Genus_Name;', Genus_Localised: 'Bacterium' },
    ];
    c.explorer!.revision++;
    f.update(s);
  });
  await expect(group).toContainText('DSS');
  await expect(group.locator('.ex-summary-species-row')).toHaveCount(1);
  await expect(range).toContainText('1 M Cr');
  await expect(group).not.toContainText('Stratum');
  await page.screenshot({ path: '.tools/exo-consistency/dss-range-1064.png' });
  await page.evaluate(async () => {
    // The typed record builders, served to the page by the dev server.
    const { organic } = await import('/src/test/arrival-fixtures.ts');
    const f = window.__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active!];
    c.explorer!.organics.c5 = organic({
      id: 'c5',
      system_key: '1',
      body_id: 5,
      Species: '$Codex_Ent_Bacterial_01_Name;',
      Genus: '$Codex_Ent_Bacterial_Genus_Name;',
      progress: 1,
      complete: false,
    });
    c.explorer!.revision++;
    f.update(s);
  });
  await expect(group).toContainText('Identified');
  await expect(group).toContainText('1 / 3');
  await expect(
    page.getByRole('group', { name: 'Estimated Exobiology' }).locator('strong'),
  ).toHaveText('0 Cr');
  await group.getByRole('button', { name: /Open sampling/ }).click();
  await expect(page.locator('.ex-biology-grid')).toContainText('Possible body base');
  await expect(page.locator('.ex-biology-grid')).toContainText('Identified');
});
