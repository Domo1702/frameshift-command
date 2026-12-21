import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { copyFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { chromium } from 'playwright';

assert.equal(process.platform, 'win32', 'Requires an interactive Windows desktop with WebView2');
const work = resolve('.tools/tactical-hud');
mkdirSync(work, { recursive: true });
const profile = mkdtempSync(join(work, 'localisation-'));
const executable = resolve(process.argv[2] ?? '.tools/preview/FrameShift-Command-Preview.exe');
const port = 19366;
const labels = [
  ['en-GB', 'DEMO DATA'],
  ['ru-RU', 'ДЕМО-ДАННЫЕ'],
  ['de-DE', 'DEMODATEN'],
  ['fr-FR', 'DONNÉES DE DÉMONSTRATION'],
  ['es-ES', 'DATOS DE DEMOSTRACIÓN'],
  ['pt-BR', 'DADOS DE DEMONSTRAÇÃO'],
];

async function until(check, description, timeout = 15000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const value = await check();
    if (value) return value;
    await pause(100);
  }
  throw Error('Timed out waiting for ' + description);
}

async function withApp(path, data, run) {
  const app = spawn(path, [], {
    stdio: 'ignore',
    windowsHide: true,
    env: {
      ...process.env,
      FRAMESHIFT_PREVIEW_DATA_DIR: join(profile, data),
      WEBVIEW2_USER_DATA_FOLDER: join(profile, data + '-webview'),
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:
        '--remote-debugging-address=127.0.0.1 --remote-debugging-port=' + port,
    },
  });
  const exited = once(app, 'exit');
  let browser;
  try {
    browser = await until(async () => {
      try {
        return await chromium.connectOverCDP('http://127.0.0.1:' + port, { timeout: 500 });
      } catch {
        return null;
      }
    }, 'Preview WebView');
    const page = await until(
      () =>
        browser
          .contexts()
          .flatMap((context) => context.pages())
          .find((p) => p.url().includes('tauri.localhost')),
      'Preview page',
    );
    const invoke = (name, args = {}) =>
      page.evaluate(
        ([command, parameters]) => window.__TAURI_INTERNALS__.invoke(command, parameters),
        [name, args],
      );
    await page.locator('.tactical-hud').count();
    await run(page, invoke);
    execFileSync(
      'powershell.exe',
      ['-NoProfile', '-Command', `(Get-Process -Id ${app.pid}).CloseMainWindow()`],
      { windowsHide: true },
    );
    const [code] = await Promise.race([exited, pause(5000, [], { ref: false })]);
    assert.equal(code, 0, 'Preview exited cleanly');
  } finally {
    if (app.exitCode === null) app.kill();
    if (browser) await browser.close().catch(() => undefined);
  }
}

async function language(page, invoke, locale) {
  const current = await invoke('get_localization');
  await invoke('set_localization', {
    preferences: { ...current.preferences, applicationMode: 'manual', applicationLocale: locale },
  });
  await until(
    () =>
      page
        .locator('html')
        .getAttribute('lang')
        .then((lang) => lang === locale),
    locale,
  );
}

async function openHud(page, invoke) {
  await language(page, invoke, 'en-GB');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Tactical HUD — Experimental' }).click();
  return page.locator('.tactical-hud');
}

const state = (invoke) => invoke('tactical_hud_status');
const report = (invoke) => invoke('tactical_hud_export');
const connected = (invoke) =>
  until(async () => {
    const status = await state(invoke);
    return status.connection === 'Connected' && !status.error;
  }, 'connected renderer');
const visibleDemo = (invoke) =>
  until(async () => {
    const status = await state(invoke);
    return status.test && status.visible && !status.error;
  }, 'visible demonstration scene');

async function checkLocalisedArtwork(ui, invoke, label) {
  const marker = ui.locator('.tactical-hud-preview > .tactical-hud-stage [data-hud-panel=demo]');
  await until(
    async () => (await marker.count()) > 0 && (await marker.getAttribute('aria-label')) === label,
    label,
  );
  await visibleDemo(invoke);
  const texture = await marker.locator('image').getAttribute('href');
  assert.ok(texture?.startsWith('data:image/'), 'localized demo artwork loaded');
  return texture;
}

await withApp(executable, 'data', async (page, invoke) => {
  // Fail decoding even if WebView2 has already cached the packaged image.
  await page.evaluate(() => {
    window.hudFixtureDecode = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = function () {
      if (this.src.endsWith('/art/tactical-hud/skin/sprites.png')) {
        return Promise.reject(new Error('Fixture artwork decode failure'));
      }
      return window.hudFixtureDecode.call(this);
    };
  });
  const ui = await openHud(page, invoke);
  const enabled = ui.locator('.tactical-hud-header input[type=checkbox]');
  assert.equal(await enabled.isChecked(), false);
  await until(
    async () => (await report(invoke)).configured?.enabled === false,
    'initial disabled frame',
  );
  const initial = await report(invoke);
  assert.equal(initial.schemaVersion, 3);
  assert.equal(initial.savedConfiguration.state, 'default');
  assert.equal(initial.synchronisation.validation, 'accepted');
  assert.equal(initial.renderer.visible, false);

  const marker = {
    id: 'demo',
    title: 'DEMODATEN',
    x: 0.8,
    y: 0.06,
    width: 0.1,
    height: 0.03,
    font: 0.014,
    border: 0.001,
    glow: 0.25,
    accent: '#ffad58ff',
    text: '#fff1dcff',
    background: '#00000000',
    lines: [],
    expiresAt: 0,
    packed: 'AQABAAAAAP//',
  };
  const invalidFrame = {
    enabled: true,
    mode: 'notifications',
    monitor: -1,
    hotkey: '',
    fixtureEligible: true,
    fixtureReason: 'Eligible to render',
    productionSessionMs: 10000,
    visibility: {
      galaxy: true,
      system: true,
      services: true,
      panels: true,
      communications: true,
      scanners: true,
      other: true,
      inactive: true,
      hyperspace: true,
      surface: false,
      srv: true,
    },
    cards: [marker],
    fixtureCards: [marker],
  };
  const rejection = await page.evaluate(async (frame) => {
    try {
      await window.__TAURI_INTERNALS__.invoke('tactical_hud_sync', { frame });
      return null;
    } catch (error) {
      return error;
    }
  }, invalidFrame);
  assert.equal(rejection?.code, 'invalid_input');
  const rejected = await report(invoke);
  assert.equal(rejected.synchronisation.validation, 'rejected');
  assert.equal(rejected.synchronisation.lastError.subsystem, 'presentationValidation');
  assert.equal(rejected.configured.enabled, false);
  assert.equal(rejected.renderer.visible, false);

  await enabled.check();
  await ui.getByRole('button', { name: 'Diagnostics', exact: true }).click();
  const refresh = ui.getByRole('button', { name: 'Refresh diagnostics' });
  const json = ui.getByRole('textbox', { name: 'Redacted diagnostic JSON' });
  const failed = await until(async () => {
    await refresh.click();
    const value = JSON.parse(await json.inputValue());
    return value.frontend.synchronisation.phase === 'failed' && value;
  }, 'artwork failure diagnostics');
  assert.equal(failed.frontend.synchronisation.lastError.subsystem, 'artwork');
  assert.equal(failed.savedConfiguration.enabled, true);
  assert.equal(failed.configured.enabled, false);
  await page.evaluate(() => {
    HTMLImageElement.prototype.decode = window.hudFixtureDecode;
    delete window.hudFixtureDecode;
  });
  await ui.getByRole('button', { name: 'Overview', exact: true }).click();
  await ui.getByRole('button', { name: 'Start', exact: true }).click();
  await connected(invoke);
  await ui.getByRole('button', { name: 'Diagnostics', exact: true }).click();
  await refresh.click();
  await until(
    async () => JSON.parse(await json.inputValue()).configured.enabled === true,
    'refreshed accepted report',
  );
  const refreshed = JSON.parse(await json.inputValue());
  assert.equal(refreshed.frontend.synchronisation.phase, 'accepted');
  assert.equal(refreshed.synchronisation.validation, 'accepted');
  assert.doesNotMatch(
    JSON.stringify(refreshed),
    /frameshift\.sqlite|Journal\.|API[_ -]?key|password|webview/i,
  );
  await ui.getByRole('button', { name: 'Overview', exact: true }).click();
  await invoke('tactical_hud_action', { action: 'test' });
  await visibleDemo(invoke);

  const textures = new Set();
  for (const [locale, label] of labels) {
    const previous = await report(invoke);
    const previousStatus = await state(invoke);
    await language(page, invoke, locale);
    if (previous.applicationLanguage !== locale) {
      await until(async () => {
        const current = await report(invoke);
        const status = await state(invoke);
        return (
          current.synchronisation.lastSuccessAt > previous.synchronisation.lastSuccessAt &&
          status.ack !== previousStatus.ack &&
          status.visible &&
          !status.error
        );
      }, locale + ' while running');
    }
    textures.add(await checkLocalisedArtwork(ui, invoke, label));
    await enabled.uncheck();
    await until(
      async () =>
        (await report(invoke)).configured?.enabled === false &&
        (await state(invoke)).process === 'Stopped',
      locale + ' disabled',
    );
    await enabled.check();
    await connected(invoke);
    await invoke('tactical_hud_action', { action: 'test' });
    await checkLocalisedArtwork(ui, invoke, label);
    const current = await report(invoke);
    assert.equal(current.applicationLanguage, locale);
    assert.equal(current.synchronisation.validation, 'accepted');
    const tabs = ui.locator('.tactical-hud-tabs button');
    await tabs.last().click();
    const target = ui.locator('select:has(option[value="both"])');
    for (const display of ['both', 'automatic', 'desktop']) {
      const prior = await state(invoke);
      await target.selectOption(display);
      await until(
        async () => {
          const diagnostics = await report(invoke);
          const native = await state(invoke);
          return (
            diagnostics.configured?.target === display &&
            diagnostics.synchronisation.validation === 'accepted' &&
            native.ack !== prior.ack &&
            !native.error &&
            native.test &&
            native.visible
          );
        },
        locale + ' ' + display + ' target',
      );
    }
    await tabs.first().click();
  }
  assert.equal(textures.size, labels.length, 'all six marker textures differ');
  console.log(
    JSON.stringify({
      locales: labels.map(([locale]) => locale),
      artworkRecovery: true,
      diagnostics: true,
    }),
  );
});

await withApp(executable, 'data', async (page, invoke) => {
  await until(
    () =>
      page
        .locator('html')
        .getAttribute('lang')
        .then((lang) => lang === 'pt-BR'),
    'saved non-English language',
  );
  await connected(invoke);
  const current = await report(invoke);
  assert.equal(current.savedConfiguration.enabled, true);
  assert.equal(current.configured.enabled, true);
  assert.equal(current.applicationLanguage, 'pt-BR');
  assert.equal(current.renderer.demo, false);
  await invoke('tactical_hud_action', { action: 'test' });
  await visibleDemo(invoke);
  console.log(JSON.stringify({ nonEnglishRestart: true }));
});

// Use a harmless test executable that exits before the native renderer handshake. Only this
// isolated package is modified. The candidate's own native bundle remains available for recovery.
const isolated = join(profile, 'startup-fixture');
const helperDir = join(isolated, 'tactical-hud');
mkdirSync(helperDir, { recursive: true });
const host = join(isolated, 'FrameShift-Command-Preview.exe');
const helper = join(helperDir, 'frameshift-tactical-hud.exe');
copyFileSync(executable, host);
copyFileSync(join(work, 'win32-x64', 'frameshift-tactical-hud-vr-test.exe'), helper);
copyFileSync(join(work, 'bundle', 'openvr_api.dll'), join(helperDir, 'openvr_api.dll'));
await withApp(host, 'startup-data', async (page, invoke) => {
  const ui = await openHud(page, invoke);
  await ui.locator('.tactical-hud-header input[type=checkbox]').check();
  await until(
    async () => ['Failed', 'Unavailable'].includes((await state(invoke)).process),
    'bounded startup failure',
  );
  const failure = await report(invoke);
  assert.equal(failure.configured.enabled, true);
  assert.equal(failure.renderer.lastError.subsystem, 'rendererStartup');
  await until(() => {
    try {
      copyFileSync(join(work, 'bundle', 'frameshift-tactical-hud.exe'), helper);
      return true;
    } catch {
      return false;
    }
  }, 'failed helper released');
  await ui.getByRole('button', { name: 'Restart', exact: true }).click();
  await connected(invoke);
  await invoke('tactical_hud_action', { action: 'test' });
  await visibleDemo(invoke);
  console.log(JSON.stringify({ rendererStartupRecovery: true }));
});
