import { test, expect, type Page } from '@playwright/test';
import { fixtureReport, installFixtureBridge } from '../dashboard-fixture.mjs';
import { powerplaySnapshot, installPowerplayBridge } from '../powerplay-fixture.mjs';
import powerMedia from '../../data/powerplay-media.json' with { type: 'json' };
const views = (p: Page, name: string) =>
  p
    .getByRole('navigation', { name: 'Powerplay workspace views' })
    .getByRole('button', { name, exact: true });
async function open(page: Page, empty = false) {
  await page.addInitScript(installFixtureBridge, {
    snapshot: powerplaySnapshot(empty),
    reportFunction: fixtureReport.toString(),
  });
  await page.addInitScript(installPowerplayBridge);
  await page.goto('/');
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'Powerplay', exact: true })
    .click();
  await expect(views(page, 'My Power')).toHaveAttribute('aria-pressed', 'true');
}
test('pledge, merits, local history, sources and current-system intelligence remain distinct', async ({
  page,
}) => {
  await open(page);
  await expect(page.locator('.pp-pledge-identity')).toContainText('Aisling Duval');
  await expect(page.locator('.pp-merits')).toContainText('250,000');
  await page.getByRole('button', { name: 'View all / filter' }).click();
  const dialog = page.getByRole('dialog', { name: 'Powerplay merit history' });
  await expect(dialog).toContainText('Unattributed');
  await dialog.getByLabel('History activity').selectOption('PowerplayDeliver');
  await expect(dialog.locator('tbody tr')).toHaveCount(4);
  await expect(dialog).not.toContainText('Reported award:');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Sources & coverage' }).click();
  await expect(page.getByRole('dialog')).toContainText(
    'EliteHub Vault read-only GraphQL is available',
  );
  await page.keyboard.press('Escape');
  await page.evaluate(() => {
    const f = (window as any).__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active];
    c.system = { StarSystem: 'Synthetic Rival', SystemAddress: 5, StarPos: [40, 0, 0] };
    f.update(s);
  });
  await expect(page.locator('.pp-pledge-identity')).toContainText('Aisling Duval');
  await expect(page.locator('.pp-side-stack').first()).toContainText('Jerome Archer');
});

test('pledged portraits cover every power and follow Commander switching without external image requests', async ({
  page,
}) => {
  const remoteImages: string[] = [];
  page.on('request', (request) => {
    if (request.resourceType() === 'image' && new URL(request.url()).hostname !== '127.0.0.1')
      remoteImages.push(request.url());
  });
  await open(page);
  const pledge = page.locator('.pp-pledge-identity');
  for (const portrait of powerMedia.portraits) {
    await page.evaluate((name) => {
      const f = (window as any).__dashboardFixture,
        s = f.snapshot(),
        c = s.state.commanders[s.state.active];
      c.powerplay = {
        ...c.powerplay,
        power: name,
        pledge_known: true,
        revision: c.powerplay.revision + 1,
      };
      f.update(s);
    }, portrait.name);
    const image = pledge.getByRole('img', { name: `${portrait.name} portrait` });
    await expect(image).toHaveAttribute('src', portrait.local);
    await expect
      .poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 100))
      .toBe(true);
  }
  await page.evaluate(() => {
    const f = (window as any).__dashboardFixture,
      s = f.snapshot(),
      first = s.state.commanders[s.state.active];
    first.powerplay = {
      ...first.powerplay,
      power: 'Aisling Duval',
      revision: first.powerplay.revision + 1,
    };
    s.state.commanders['SECOND:Live'] = {
      ...structuredClone(first),
      id: 'SECOND:Live',
      name: 'SECOND SYNTHETIC CMDR',
      powerplay: { ...first.powerplay, power: 'Nakato Kaine' },
    };
    f.update(s);
  });
  await page.getByLabel('Commander profile').selectOption('SECOND:Live');
  await expect(pledge.getByRole('img', { name: 'Nakato Kaine portrait' })).toBeVisible();
  await page.getByLabel('Commander profile').selectOption('QA:Live');
  await expect(pledge.getByRole('img', { name: 'Aisling Duval portrait' })).toBeVisible();
  await page.setViewportSize({ width: 1080, height: 960 });
  await page.screenshot({ path: '.tools/power-portraits/pledge-1080x960.png' });
  for (const width of [760, 560]) {
    await page.setViewportSize({ width, height: 960 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(
      true,
    );
  }
  await page.evaluate(() => {
    const f = (window as any).__dashboardFixture,
      s = f.snapshot(),
      c = s.state.commanders[s.state.active];
    c.powerplay = {
      ...c.powerplay,
      power: null,
      pledge_known: true,
      revision: c.powerplay.revision + 1,
    };
    f.update(s);
  });
  await expect(pledge).toContainText('Not pledged');
  await expect(pledge.locator('img')).toHaveCount(0);
  await expect(pledge.getByRole('img', { name: 'Power portrait unavailable' })).toBeVisible();
  expect(remoteImages).toEqual([]);
});
test('system filters, copying, details, saved notes, removal and System Search handoff work', async ({
  page,
}) => {
  await open(page);
  await views(page, 'Systems').click();
  await page.getByLabel('Powerplay power filter').selectOption('Jerome Archer');
  await page.getByRole('button', { name: 'Search systems', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Inspect Synthetic Rival' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Inspect Synthetic Anchor' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Copy system Synthetic Rival' }).click();
  expect(await page.evaluate(() => (window as any).__dashboardFixture.copied())).toBe(
    'Synthetic Rival',
  );
  await page.getByRole('button', { name: 'Save target', exact: true }).click();
  await views(page, 'Targets').click();
  await page.getByLabel('Powerplay target type').selectOption('Saved');
  await page.getByRole('button', { name: 'Search targets', exact: true }).click();
  await page.getByLabel('Target notes').fill('SYNTHETIC saved investigation');
  await page.getByLabel('Saved target priority').selectOption('High');
  await page.getByRole('button', { name: 'Save notes', exact: true }).click();
  await expect(page.locator('.pp-target-notes').getByRole('status')).toContainText('Notes saved');
  await page.reload();
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'Powerplay', exact: true })
    .click();
  await expect(views(page, 'Targets')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByLabel('Target notes')).toHaveValue('SYNTHETIC saved investigation');
  await expect(page.getByLabel('Saved target priority')).toHaveValue('High');
  await page.getByRole('button', { name: 'Full intelligence', exact: true }).click();
  await expect(page.getByRole('dialog')).toContainText('Synthetic Rival');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Open System Search', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'System Search', exact: true })).toBeVisible();
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'Powerplay', exact: true })
    .click();
  await page.getByRole('button', { name: 'Remove target', exact: true }).click();
  await expect(page.getByLabel('Target notes')).toHaveCount(0);
});
test('strategy uses observed links and bounded hypothetical scenarios', async ({ page }) => {
  await open(page);
  await views(page, 'Strategy').click();
  await page
    .getByRole('button', { name: 'Select network system Synthetic Anchor', exact: true })
    .click();
  await expect(page.locator('.pp-scenario')).toContainText('1 recorded dependents');
  await expect(page.locator('.pp-scenario')).toContainText('Synthetic Isolated');
  await expect(page.locator('.pp-scenario')).not.toContainText('will fall');
  await page.getByLabel('Modelled support scenario').selectOption('Fortified');
  await expect(page.locator('.pp-scenario')).toContainText('Synthetic Isolated');
  await page.getByRole('button', { name: 'Zoom network in' }).click();
  await expect(
    page.getByRole('img', { name: 'Powerplay support network, schematic layout' }),
  ).toBeVisible();
});
test('no pledge, unavailable provider, errors and profile/replay isolation are explicit', async ({
  page,
}) => {
  await open(page, true);
  await expect(page.locator('.pp-pledge-identity')).toContainText('Pledge unknown');
  await views(page, 'Systems').click();
  await expect(page.locator('.pp-coverage')).toContainText('local journal observations');
  await expect(page.locator('.pp-empty').first()).toContainText('No matching');
  await page.getByLabel('Powerplay reference system').fill('Not recorded');
  await page.getByRole('button', { name: 'Search systems', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('recorded coordinates');
  await page.evaluate(() => {
    const f = (window as any).__dashboardFixture,
      s = f.snapshot();
    s.demo = true;
    s.state.commanders[s.state.active].name = 'SYNTHETIC REPLAY';
    f.update(s);
  });
  await expect(views(page, 'My Power')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('.pp-banner-status')).toContainText('Simulated replay');
});
for (const [width, height] of [
  [1920, 1080],
  [1600, 900],
  [1366, 768],
  [1200, 960],
  [1080, 960],
  [900, 900],
  [760, 1000],
  [560, 600],
])
  test(`Powerplay four views fit ${width}x${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await open(page);
    for (const view of ['My Power', 'Systems', 'Targets', 'Strategy']) {
      await views(page, view).click();
      await expect(views(page, view)).toHaveAttribute('aria-pressed', 'true');
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
      ).toBe(true);
      await page.screenshot({
        path: `.tools/powerplay/browser/${view.replaceAll(' ', '-')}-${width}x${height}.png`,
        fullPage: true,
      });
    }
  });

test('weekly tick expires cached network conclusions without clearing Commander merits', async ({
  page,
}) => {
  await page.clock.install({ time: new Date() });
  await open(page);
  await views(page, 'Strategy').click();
  await expect(
    page.getByRole('button', { name: 'Select network system Synthetic Anchor', exact: true }),
  ).toBeVisible();
  await page.clock.fastForward(7 * 86400000);
  await expect(page.locator('.pp-node')).toHaveCount(0);
  await expect(page.locator('.pp-network').locator('line')).toHaveCount(0);
  await views(page, 'My Power').click();
  await expect(page.locator('.pp-merits')).toContainText('250,000');
});

test('combined Preview keeps Explorer and Powerplay accessible in one application', async ({
  page,
}) => {
  await open(page);
  const nav = page.getByRole('navigation', { name: 'Main navigation' });
  await nav.getByRole('button', { name: 'Explorer', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Explorer & Exobiology', exact: true }),
  ).toBeVisible();
  await nav.getByRole('button', { name: 'Powerplay', exact: true }).click();
  await expect(page.locator('.pp-merits')).toContainText('250,000');
  await expect(views(page, 'My Power')).toHaveAttribute('aria-pressed', 'true');
});
