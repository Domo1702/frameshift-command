import { test, expect, type Page } from '@playwright/test';
import { eliteIntelServer, openPage, scrollPage, selectHudMode } from '../elite-intel-server.mjs';

async function settings(page: Page) {
  await page
    .getByRole('navigation', { name: 'Main navigation' })
    .getByRole('button', { name: 'Settings', exact: true })
    .click();
  await page
    .getByRole('group', { name: 'Settings sections' })
    .getByRole('button', { name: 'Integrations', exact: true })
    .click();
  const disclosure = page.getByRole('button', { name: 'Elite Intel', exact: true });
  if ((await disclosure.getAttribute('aria-expanded')) === 'false') await disclosure.click();
  return page.locator('.elite-intel-settings');
}
async function connect(page: Page, address: string) {
  const panel = await settings(page);
  await panel.getByText('Advanced connection settings').click();
  await panel.getByRole('textbox', { name: 'Elite Intel socket address' }).fill(address);
  await panel.getByRole('button', { name: 'Apply address' }).click();
  await panel.getByRole('checkbox', { name: 'Enable Elite Intel connection' }).check();
  await expect(panel.locator('[data-phase="connected"]')).toBeVisible();
  return panel;
}

test('a real socket opens every advertised page, returns correlated results and retains context', async ({
  page,
}) => {
  test.setTimeout(60000);
  const server = await eliteIntelServer();
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  try {
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Load replay', exact: true }).click();
    await expect(page.getByLabel('Commander profile')).not.toHaveValue('');
    const panel = await settings(page);
    await expect(
      panel.getByRole('checkbox', { name: 'Enable Elite Intel connection' }),
    ).not.toBeChecked();
    expect(server.connections).toBe(0);
    const commander = await page.getByLabel('Commander profile').inputValue();
    const replay = await page.locator('.demo-banner').count();
    await connect(page, server.address);
    const registration = server.messages.find((message) => message.type === 'integration.register');
    expect(registration).toMatchObject({ version: 1, client: 'frameshift-command' });
    expect(registration!.pages).toHaveLength(18);
    const nav = page.getByRole('navigation', { name: 'Main navigation' });
    const names: Record<string, string> = {
      'system-search': 'Live Galaxy',
      engineering: 'Engineers',
      navigation: 'Navigation',
      'ai-search': 'AI Search AI',
    };
    for (const destination of registration!.pages!) {
      const id = `ui-${destination.id}`;
      server.send(openPage(destination.id, id));
      await expect(
        nav.getByRole('button', { name: names[destination.id] ?? destination.label, exact: true }),
      ).toHaveAttribute('aria-current', 'page');
      await expect
        .poll(() => server.messages.find((message) => message.id === id))
        .toMatchObject({
          type: 'tool_result',
          ok: true,
          data: { page: destination.id, label: destination.label },
        });
      expect(await page.getByLabel('Commander profile').inputValue()).toBe(commander);
      expect(await page.locator('.demo-banner').count()).toBe(replay);
    }
    server.send({ message: 'open Powerplay', headers: { Authorization: 'synthetic-not-a-key' } });
    server.send({ ...openPage('materials', 'unknown-tool'), tool: 'run_shell' });
    await expect
      .poll(() => server.messages.find((message) => message.id === 'unknown-tool'))
      .toMatchObject({ ok: false, error: { code: 'unknown_tool' } });
    await expect(nav.getByRole('button', { name: 'Settings', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
    const current = await settings(page);
    await page.screenshot({
      path: 'test-results/screenshots/elite-intel/settings-1440.png',
      fullPage: true,
    });
    for (const width of [1080, 560]) {
      await page.setViewportSize({ width, height: 960 });
      await expect(current).toBeVisible();
      expect(
        await current.evaluate((element) => element.scrollWidth <= element.clientWidth + 1),
      ).toBe(true);
      await page.screenshot({
        path: `test-results/screenshots/elite-intel/settings-${width}.png`,
        fullPage: true,
      });
    }
    expect(errors).toEqual([]);
  } finally {
    await server.close();
  }
});

test('scrolls the open page by a step and to its ends, saying when it is there already', async ({
  page,
}) => {
  const server = await eliteIntelServer();
  try {
    await page.goto('/');
    await page.getByRole('button', { name: 'Load replay', exact: true }).click();
    await expect(page.getByLabel('Commander profile')).not.toHaveValue('');
    await connect(page, server.address);
    server.send(openPage('materials', 'materials'));
    await expect
      .poll(() => server.messages.find((m) => m.id === 'materials'))
      .toMatchObject({ ok: true });
    const { position, visible, end } = await page.evaluate(() => {
      const root = document.documentElement;
      return {
        position: root.scrollTop,
        visible: root.clientHeight,
        end: root.scrollHeight - root.clientHeight,
      };
    });
    expect(end).toBeGreaterThan(visible * 0.8);
    expect(position).toBe(0);
    for (const [direction, id, moved, top] of [
      ['up', 'already-top', false, 0],
      ['down', 'one-step', true, visible * 0.8],
      ['bottom', 'to-bottom', true, end],
      ['top', 'to-top', true, 0],
    ] as const) {
      server.send(scrollPage(direction, id));
      await expect
        .poll(() => server.messages.find((m) => m.id === id))
        .toMatchObject({ ok: true, data: { moved } });
      const now = await page.evaluate(() => document.documentElement.scrollTop);
      expect(Math.abs(now - top)).toBeLessThanOrEqual(1);
    }
  } finally {
    await server.close();
  }
});

test('saved enablement reconnects after reload, manual disconnect pauses and off persists', async ({
  page,
}) => {
  const server = await eliteIntelServer();
  try {
    await page.goto('/');
    await connect(page, server.address);
    await page.reload();
    let panel = await settings(page);
    await expect(panel.locator('[data-phase="connected"]')).toBeVisible();
    expect(server.connections).toBeGreaterThanOrEqual(2);
    await panel.getByRole('button', { name: 'Disconnect', exact: true }).click();
    await expect(panel.locator('[data-phase="disconnected"]')).toBeVisible();
    const connections = server.connections;
    await page.waitForTimeout(1300);
    expect(server.connections).toBe(connections);
    await panel.getByRole('button', { name: 'Connect', exact: true }).click();
    await expect(panel.locator('[data-phase="connected"]')).toBeVisible();
    await panel.getByRole('checkbox', { name: 'Enable Elite Intel connection' }).uncheck();
    await expect(panel.locator('[data-phase="disabled"]')).toBeVisible();
    await page.reload();
    panel = await settings(page);
    await expect(
      panel.getByRole('checkbox', { name: 'Enable Elite Intel connection' }),
    ).not.toBeChecked();
    await expect(panel.locator('[data-phase="disabled"]')).toBeVisible();
  } finally {
    await server.close();
  }
});

test('opens Tactical HUD, refuses unregistered HUD tools, declares the HUD switch, build engineering, finding an engineer and Powerplay targets', async ({
  page,
}) => {
  test.setTimeout(60000);
  const server = await eliteIntelServer();
  try {
    await page.goto('/');
    await connect(page, server.address);
    const nav = page.getByRole('navigation', { name: 'Main navigation' });
    const engineeringTab = (name: string) =>
      page
        .getByRole('navigation', { name: 'Engineers sections' })
        .getByRole('button', { name, exact: true });
    server.send({
      ...openPage('settings', 'hud-settings'),
      arguments: { page: 'settings', tab: 'tactical-hud' },
    });
    await expect
      .poll(() => server.messages.find((m) => m.id === 'hud-settings'))
      .toMatchObject({
        ok: true,
        data: { tab: 'tactical-hud' },
      });
    // WHY: the answer shows the tab was opened. The tab's code is loaded on first use, and the dev server compiles it
    // then; on a busy machine that takes longer than an assertion's usual wait, so the heading gets the time it needs.
    await expect(page.getByRole('heading', { name: 'Tactical HUD', exact: true })).toBeVisible({
      timeout: 30_000,
    });
    server.send({ ...openPage('settings', 'hud-write'), tool: 'frameshift_hud_control' });
    await expect
      .poll(() => server.messages.find((m) => m.id === 'hud-write'))
      .toMatchObject({
        ok: false,
        error: { code: 'unknown_tool' },
      });

    expect(
      server.messages.find((m) => m.type === 'integration.register')?.tools?.map((t) => t.name),
    ).toContain('frameshift_tactical_hud');
    expect(
      server.messages.find((m) => m.type === 'integration.register')?.tools?.map((t) => t.name),
    ).toContain('frameshift_build_engineering');
    // The VR tools need the desktop application, so the browser preview never declares them.
    const declared = server.messages
      .filter((m) => m.type === 'integration.register')
      .flatMap((m) => m.tools?.map((t) => t.name) ?? []);
    expect(declared).not.toContain('frameshift_mirror');
    expect(declared).not.toContain('frameshift_capture_seat_position');
    server.send({
      ...openPage('engineering', 'build-engineering'),
      tool: 'frameshift_build_engineering',
      arguments: { buildId: 'no-such-build', language: 'de' },
    });
    // The preview's replay is simulated, so the tool refuses; it still shows the Engineering Planner.
    await expect
      .poll(() => server.messages.find((m) => m.id === 'build-engineering'))
      .toMatchObject({ ok: false, error: { code: 'simulated' } });
    await expect(nav.getByRole('button', { name: 'Engineers', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await expect(engineeringTab('Engineering Planner')).toHaveAttribute('aria-pressed', 'true');
    expect(
      server.messages.find((m) => m.type === 'integration.register')?.tools?.map((t) => t.name),
    ).toContain('frameshift_find_engineer');
    server.send({
      ...openPage('engineering', 'find-engineer'),
      tool: 'frameshift_find_engineer',
      arguments: { symbol: 'Int_Hyperdrive_Size5_Class5', grade: 5 },
    });
    // Simulated replay again: refused, with Engineering's Overview shown.
    await expect
      .poll(() => server.messages.find((m) => m.id === 'find-engineer'))
      .toMatchObject({ ok: false, error: { code: 'simulated' } });
    await expect(engineeringTab('Overview')).toHaveAttribute('aria-pressed', 'true');
    expect(
      server.messages.find((m) => m.type === 'integration.register')?.tools?.map((t) => t.name),
    ).toContain('frameshift_list_power_targets');
    server.send({
      ...openPage('powerplay', 'power-targets'),
      tool: 'frameshift_list_power_targets',
      arguments: {},
    });
    // Simulated replay: refused, with the Powerplay page shown.
    await expect
      .poll(() => server.messages.find((m) => m.id === 'power-targets'))
      .toMatchObject({ ok: false, error: { code: 'simulated' } });
    await expect(nav.getByRole('button', { name: 'Powerplay', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
    server.send({
      ...openPage('settings', 'hud-hide'),
      tool: 'frameshift_tactical_hud',
      arguments: { action: 'hide' },
    });
    // The browser has no native renderer, so the switch refuses rather than pretend.
    await expect
      .poll(() => server.messages.find((m) => m.id === 'hud-hide'))
      .toMatchObject({ ok: false, error: { code: 'not_ready' } });

    expect(
      server.messages.find((m) => m.type === 'integration.register')?.tools?.map((t) => t.name),
    ).toContain('frameshift_set_hud_mode');
    server.send(selectHudMode('mining', 'hud-select-mode'));
    await expect
      .poll(() => server.messages.find((m) => m.id === 'hud-select-mode'))
      .toMatchObject({ ok: false, error: { code: 'not_ready' } });

    const panel = await settings(page);
    await expect(panel.getByRole('checkbox', { name: 'Speak through Elite Intel' })).toBeChecked();
    await panel.getByRole('button', { name: 'Test Elite Intel speech' }).click();
    await expect(panel.getByText('Elite Intel accepted the test line for speech.')).toBeVisible();
    expect(server.messages.find((m) => m.type === 'announce')).toMatchObject({
      source: 'frameshift-command',
      text: 'FrameShift speech test.',
      lang: 'en',
    });

    await panel.getByText('Local Tactical HUD action console').click();
    await panel
      .getByRole('combobox', { name: 'Action', exact: true })
      .selectOption('overlay.selectMode');
    await expect(panel.getByRole('button', { name: 'Run local action' })).toBeDisabled();
    await panel
      .getByRole('checkbox', {
        name: 'Apply this change to my current FrameShift settings or session',
      })
      .check();
    await panel
      .getByRole('textbox', { name: 'Arguments', exact: true })
      .fill('{"mode":"mining","unexpected":true}');
    await expect(panel.getByRole('button', { name: 'Run local action' })).toBeDisabled();
    await page.setViewportSize({ width: 560, height: 900 });
    await expect(panel).toBeVisible();
    expect(await panel.evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
    await page.screenshot({
      path: 'test-results/screenshots/elite-intel/phase-6-integration.png',
      fullPage: true,
    });
  } finally {
    await server.close();
  }
});

test('transport loss reconnects but old commands are not replayed', async ({ page }) => {
  const server = await eliteIntelServer();
  try {
    await page.goto('/');
    await connect(page, server.address);
    server.send(openPage('materials', 'before-loss'));
    await expect
      .poll(() => server.messages.find((message) => message.id === 'before-loss'))
      .toMatchObject({ ok: true });
    server.disconnect();
    const panel = await settings(page);
    await expect(panel.locator('[data-phase="connected"]')).toBeVisible({ timeout: 8000 });
    expect(server.connections).toBeGreaterThanOrEqual(2);
    expect(server.messages.filter((message) => message.id === 'before-loss')).toHaveLength(1);
    await expect(
      page
        .getByRole('navigation', { name: 'Main navigation' })
        .getByRole('button', { name: 'Settings', exact: true }),
    ).toHaveAttribute('aria-current', 'page');
    server.send(openPage('missions', 'after-loss'));
    await expect
      .poll(() => server.messages.find((message) => message.id === 'after-loss'))
      .toMatchObject({ ok: true, data: { page: 'missions' } });
  } finally {
    await server.close();
  }
});

test('a chatter-only server is clearly reported as missing its extension', async ({ page }) => {
  const server = await eliteIntelServer({ acknowledge: false });
  try {
    await page.goto('/');
    const panel = await settings(page);
    await panel.getByText('Advanced connection settings').click();
    await panel.getByRole('textbox', { name: 'Elite Intel socket address' }).fill(server.address);
    await panel.getByRole('button', { name: 'Apply address' }).click();
    await panel.getByRole('checkbox', { name: 'Enable Elite Intel connection' }).check();
    await expect(panel.locator('[data-phase="registering"]')).toBeVisible();
    server.send({ text: 'open materials' });
    server.send(openPage('materials', 'too-early'));
    await expect
      .poll(() => server.messages.find((message) => message.id === 'too-early'))
      .toMatchObject({ ok: false, error: { code: 'not_ready' } });
    await expect(panel.locator('[data-phase="error"]')).toContainText(
      'needs the page-control socket extension',
      { timeout: 8000 },
    );
    await expect(panel.getByRole('button', { name: 'Connect', exact: true })).toBeEnabled();
    expect(server.connections).toBe(1);
  } finally {
    await server.close();
  }
});
