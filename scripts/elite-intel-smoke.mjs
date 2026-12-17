// Packaged Windows check using synthetic journals and isolated application/WebView data.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { eliteIntelServer, openPage } from '../tests/elite-intel-server.mjs';

const root = resolve('.tools/elite-intel/native-' + Date.now());
const journals = resolve(root, 'journals');
fs.mkdirSync(journals, { recursive: true });
const screenshotDir = process.env.ELITE_INTEL_SCREENSHOTS || 'docs/screenshots/elite-intel';
fs.mkdirSync(screenshotDir, { recursive: true });
const journal = resolve(journals, 'Journal.SyntheticEliteIntel.log');
const rows = [
  { event: 'Fileheader', Odyssey: true, gameversion: '4.0' },
  {
    event: 'LoadGame',
    FID: 'INTEL-OTHER',
    Commander: 'SYNTHETIC OTHER',
    Ship: 'python',
    ShipID: 2,
    Credits: 777,
  },
  {
    event: 'LoadGame',
    FID: 'INTEL-QA',
    Commander: 'SYNTHETIC INTEGRATION QA',
    Ship: 'anaconda',
    ShipID: 1,
    Credits: 123456,
  },
  {
    event: 'Location',
    StarSystem: 'SYNTHETIC ALPHA',
    SystemAddress: 1,
    StarPos: [0, 0, 0],
    Docked: false,
  },
  { event: 'Materials', Raw: [{ Name: 'iron', Count: 123 }], Encoded: [], Manufactured: [] },
];
const originalJournal =
  rows
    .map((row, i) =>
      JSON.stringify({ timestamp: new Date(Date.now() - 60000 + i * 1000).toISOString(), ...row }),
    )
    .join('\n') + '\n';
fs.writeFileSync(journal, originalJournal);
const stable = process.argv.includes('--stable');
const config = JSON.parse(
  fs.readFileSync(
    stable ? 'src-tauri/tauri.conf.json' : 'src-tauri/tauri.preview.conf.json',
    'utf8',
  ),
);
const binary = resolve(
  process.env.ELITE_INTEL_APP ||
    (stable
      ? '.tools/release-' + config.version + '/frameshift-command.exe'
      : '.tools/preview/FrameShift-Command-Preview.exe'),
);
const report = {
  passed: false,
  version: config.version,
  syntheticData: true,
  actualEliteIntel: false,
  installerExecuted: false,
  checks: {},
};
const server = await eliteIntelServer();
const driver = spawn(
  process.env.TAURI_DRIVER || 'tauri-driver',
  [
    '--port',
    '4541',
    '--native-port',
    '4542',
    '--native-driver',
    process.env.EDGE_DRIVER || resolve('.tools/edgedriver-158/msedgedriver.exe'),
  ],
  {
    windowsHide: true,
    env: {
      ...process.env,
      FRAMESHIFT_PREVIEW_DATA_DIR: root,
      FRAMESHIFT_DATA_DIR: root,
      WEBVIEW2_USER_DATA_FOLDER: resolve(root, 'webview'),
    },
  },
);
let session,
  driverLog = '';
driver.on('error', (error) => {
  driverLog += String(error);
});
driver.stdout.on('data', (bytes) => {
  driverLog += bytes;
});
driver.stderr.on('data', (bytes) => {
  driverLog += bytes;
});
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function request(method, path, body) {
  const response = await fetch('http://127.0.0.1:4541' + path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(25000),
  });
  const data = await response.json();
  if (!response.ok || data.value?.error) throw Error(JSON.stringify(data));
  return data.value;
}
const execute = (script, args = []) =>
  request('POST', `/session/${session}/execute/sync`, { script, args });
async function invoke(name, args = {}) {
  const result = await request('POST', `/session/${session}/execute/async`, {
    script:
      'const done=arguments[arguments.length-1];window.__TAURI_INTERNALS__.invoke(arguments[0],arguments[1]).then(value=>done({value}),error=>done({error:String(error)}));',
    args: [name, args],
  });
  if (result.error) throw Error(result.error);
  return result.value;
}
async function until(fn, label) {
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    if (await fn()) return;
    await pause(100);
  }
  throw Error(label + ' timed out');
}
async function open() {
  session = (
    await request('POST', '/session', {
      capabilities: {
        alwaysMatch: {
          'tauri:options': {
            application: binary,
            webviewOptions: { userDataFolder: resolve(root, 'webview') },
          },
        },
      },
    })
  ).sessionId;
  await until(() => execute('return !!document.querySelector(".sidebar")'), 'main app');
}
async function settings() {
  await execute('document.querySelector(".sidebar button[aria-label=\\"Settings\\"]").click()');
  await until(() => execute('return !!document.querySelector(".settings-sections")'), 'Settings');
  await execute(
    '[...document.querySelectorAll(".settings-sections button")].find(b=>b.textContent.trim()==="Integrations").click()',
  );
  await execute(
    `const button = document.querySelector('.settings-category button[aria-label="Elite Intel"]');
     if (button?.getAttribute('aria-expanded') === 'false') button.click();`,
  );
  await until(
    () => execute('return !!document.querySelector(".elite-intel-settings")'),
    'Integrations',
  );
}
const phase = () => execute('return document.querySelector(".elite-intel-status")?.dataset.phase');
const selected = () =>
  execute('return document.querySelector("select[aria-label=\\"Commander profile\\"]").value');
async function call(page, id) {
  server.send(openPage(page, id));
  await until(
    () => server.messages.some((message) => message.id === id),
    'correlated result ' + page,
  );
  const result = server.messages.find((message) => message.id === id);
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(result.data.page, page);
  return result;
}
async function shot(name) {
  fs.writeFileSync(
    `${screenshotDir}/${name}.png`,
    Buffer.from(await request('GET', `/session/${session}/screenshot`), 'base64'),
  );
}

function closeWindowsTestWindow(title, mode) {
  const result = spawnSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      resolve('scripts/windows-close-smoke.ps1'),
    ],
    {
      env: {
        ...process.env,
        FRAMESHIFT_SMOKE_BINARY: binary,
        FRAMESHIFT_SMOKE_TITLE: title,
        FRAMESHIFT_SMOKE_MODE: mode,
      },
      encoding: 'utf8',
      windowsHide: true,
      timeout: 15000,
    },
  );
  assert.equal(result.status, 0, result.error?.message || result.stderr);
}

try {
  await until(async () => {
    try {
      return await request('GET', '/status');
    } catch {
      return false;
    }
  }, 'driver');
  await open();
  const build = await invoke('get_build_info');
  assert.equal(build.identifier, config.identifier);
  assert.equal(build.version, config.version);
  assert.equal(build.updatesEnabled, stable);
  report.build = build;
  const localization = await invoke('get_localization');
  await invoke('set_localization', {
    preferences: {
      ...localization.preferences,
      applicationMode: 'manual',
      applicationLocale: 'en-GB',
    },
  });
  await invoke('connect_journal', { directory: journals });
  await until(
    async () => !!(await invoke('get_snapshot')).state.commanders['INTEL-QA:Live'],
    'synthetic import',
  );
  await until(
    () => execute('return !!document.querySelector("option[value=\\"INTEL-QA:Live\\"]")'),
    'Commander option',
  );
  await execute(
    'const select=document.querySelector("select[aria-label=\\"Commander profile\\"]");select.value="INTEL-QA:Live";select.dispatchEvent(new Event("change",{bubbles:true}));',
  );
  await until(async () => (await selected()) === 'INTEL-QA:Live', 'selected Commander');
  await execute(`document.querySelector('.sidebar button[aria-label="Settings"]').click()`);
  await until(
    () => execute('return !!document.querySelector(".settings-layout")'),
    'Settings layout',
  );
  const dashboard = await execute(`return {
    categories: document.querySelectorAll('.settings-sections button').length,
    language: [...document.querySelectorAll('.settings-sections button')].some(b=>b.textContent.trim()==='Language & Voice'),
    expanded: document.querySelectorAll('.settings-disclosure button[aria-expanded="true"]').length,
    hasJournalControl: !!document.querySelector('[aria-label="Journal directory"]'),
  }`);
  assert.deepEqual(dashboard, {
    categories: 9,
    language: true,
    expanded: 0,
    hasJournalControl: false,
  });
  await execute(
    `[...document.querySelectorAll('.settings-sections button')].find(b=>b.textContent.trim()==='Display & Replay').click();`,
  );
  await execute(
    `document.querySelector('.settings-category button[aria-label="Interface"]').click();`,
  );
  await until(
    () => execute(`return !!document.querySelector('[aria-label="Navigation layout"]')`),
    'Interface settings',
  );
  await shot('display-and-replay');
  await execute(`document.querySelector('.settings-category button[aria-label="Window"]').click()`);
  assert.equal(
    await execute(
      `return document.querySelectorAll('.settings-disclosure button[aria-expanded="true"]').length`,
    ),
    1,
  );
  assert.equal(
    await execute(`return !!document.querySelector('[aria-label="Navigation layout"]')`),
    false,
  );
  await execute(
    `[...document.querySelectorAll('.settings-sections button')].find(b=>b.textContent.trim()==='Data & Updates').click();`,
  );
  await execute(
    `document.querySelector('.settings-category button[aria-label="Application Updates"]').click();`,
  );
  assert.equal(
    await execute(
      `return [...document.querySelectorAll('.settings-disclosure-body button')].some(b=>b.textContent.trim()==='Check for updates')`,
    ),
    true,
  );
  report.checks.collapsedSettingsSectionsAndUpdateEntryPoint = true;
  await settings();
  await until(async () => (await phase()) === 'disabled', 'default off');
  assert.equal(server.connections, 0);
  report.checks.disabledByDefault = true;
  await execute('document.querySelector(".elite-intel-settings details summary").click()');
  await execute(
    'const input=document.querySelector("input[aria-label=\\"Elite Intel socket address\\"]");Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,arguments[0]);input.dispatchEvent(new Event("input",{bubbles:true}));',
    [server.address],
  );
  await execute(
    '[...document.querySelectorAll(".elite-intel-settings button")].find(b=>b.textContent.trim()==="Apply address").click()',
  );
  await until(
    async () =>
      (await invoke('get_preference', { key: 'elite_intel_integration_v1' }))?.address ===
      server.address,
    'persisted address',
  );
  await execute('document.querySelector(".elite-intel-enable input").click()');
  await until(async () => (await phase()) === 'connected', 'acknowledged native socket');
  const registration = server.messages.find((message) => message.type === 'integration.register');
  assert.equal(registration.pages.length, 18);
  report.checks.nativeCspAndRegistration = true;
  const names = {
    'system-search': 'Live Galaxy',
    engineering: 'Engineers',
    navigation: 'Navigation',
    'ai-search': 'AI Search AI',
  };
  for (const destination of registration.pages) {
    const id = 'native-' + destination.id;
    await call(destination.id, id);
    assert.equal(
      await execute(
        'return document.querySelector(".sidebar button[aria-current=\\"page\\"]")?.getAttribute("aria-label")',
      ),
      names[destination.id] ?? destination.label,
    );
    assert.equal(await selected(), 'INTEL-QA:Live');
    assert.equal((await invoke('get_snapshot')).demo, false);
  }
  report.checks.allPagesAndCommanderContext = true;
  const before = server.messages.length;
  server.send(openPage('materials', 'native-materials'));
  await until(() => server.messages.length === before + 1, 'cached duplicate result');
  assert.equal(
    await execute(
      'return document.querySelector(".sidebar button[aria-current=\\"page\\"]")?.getAttribute("aria-label")',
    ),
    'Settings',
  );
  server.send({ ...openPage('materials', 'native-reject'), tool: 'run_shell' });
  await until(
    () => server.messages.some((message) => message.id === 'native-reject'),
    'rejected command',
  );
  assert.equal(
    server.messages.find((message) => message.id === 'native-reject').error.code,
    'unknown_tool',
  );
  report.checks.duplicateAndUnknownCommand = true;
  await settings();
  await shot('native-connected');
  await execute(
    '[...document.querySelectorAll(".elite-intel-settings button")].find(b=>b.textContent.trim()==="Disconnect").click()',
  );
  await until(async () => (await phase()) === 'disconnected', 'manual disconnect');
  const count = server.connections;
  await pause(1300);
  assert.equal(server.connections, count);
  await execute(
    '[...document.querySelectorAll(".elite-intel-settings button")].find(b=>b.textContent.trim()==="Connect").click()',
  );
  await until(async () => (await phase()) === 'connected', 'manual connect');
  report.checks.manualConnectionControls = true;
  await invoke('start_demo');
  await until(() => execute('return !!document.querySelector(".demo-banner")'), 'replay UI');
  const replayCommander = await selected();
  await call('explorer', 'native-replay');
  assert.equal((await invoke('get_snapshot')).demo, true);
  assert.equal(await selected(), replayCommander);
  report.checks.replayContextPreserved = true;

  server.send({
    ...openPage('materials', 'native-manufactured'),
    arguments: { page: 'materials', tab: 'manufactured' },
  });
  await until(
    () => server.messages.some((message) => message.id === 'native-manufactured'),
    'tab result',
  );
  assert.equal(server.messages.find((message) => message.id === 'native-manufactured').ok, true);
  await until(
    () =>
      execute(
        `return Array.from(document.querySelectorAll('.material-primary-tabs [role="tab"]')).some(tab => tab.textContent.trim().toLowerCase() === 'manufactured' && tab.getAttribute('aria-selected') === 'true')`,
      ),
    'Manufactured tab',
  );
  report.checks.namedTabOpened = true;

  await invoke('configure_carrier_overlay', { value: { visible: true } });
  closeWindowsTestWindow('Carrier Companion', 'overlay');
  assert.equal((await invoke('get_carrier_state')).settings.visible, false);
  assert.equal(server.activeConnections, 1);
  closeWindowsTestWindow(config.app.windows[0].title, 'exit');
  await until(() => server.activeConnections === 0, 'Elite Intel disconnected on main close');
  report.checks.overlayCloseKeepsMainAndMainCloseExits = true;
  await request('DELETE', `/session/${session}`).catch(() => {});
  session = null;
  await pause(700);
  await open();
  await settings();
  await until(async () => (await phase()) === 'connected', 'restart saved connection');
  const saved = await invoke('get_preference', { key: 'elite_intel_integration_v1' });
  assert.equal(saved.enabled, true);
  assert.equal(saved.address, server.address);
  await execute('document.querySelector(".elite-intel-enable input").click()');
  await until(async () => (await phase()) === 'disabled', 'disable switch');
  await request('DELETE', `/session/${session}`);
  session = null;
  await pause(700);
  const disabledConnections = server.connections;
  await open();
  await settings();
  await until(async () => (await phase()) === 'disabled', 'persisted off');
  assert.equal(server.connections, disabledConnections);
  report.checks.nativeRestartPersistenceAndOff = true;
  assert.equal(fs.readFileSync(journal, 'utf8'), originalJournal);
  report.checks.syntheticJournalsUnmodified = true;
  const installer = resolve(
    stable ? 'src-tauri/target/release/bundle/nsis' : '.tools/preview/delivery',
    `${config.productName}_${config.version}_x64-setup.exe`,
  );
  const bytes = fs.readFileSync(installer);
  report.installer = {
    file: installer,
    bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  };
  report.passed = true;
} catch (error) {
  report.error = String(error.stack || error);
  process.exitCode = 1;
} finally {
  if (session) await request('DELETE', `/session/${session}`).catch(() => {});
  driver.kill();
  await server.close();
  report.driverLog = driverLog.slice(-1500);
  fs.writeFileSync(
    process.env.ELITE_INTEL_REPORT || 'docs/elite-intel-native-acceptance.json',
    JSON.stringify(report, null, 2),
  );
  console.log(JSON.stringify(report, null, 2));
}
