// Packaged Windows validation. Only this script's synthetic journals/database are written.
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
const app = resolve('.tools/preview/FrameShift-Command-Preview.exe');
const config = JSON.parse(readFileSync('src-tauri/tauri.preview.conf.json', 'utf8'));
const root = resolve('.tools/preview/powerplay-intelligence-' + Date.now()),
  journals = resolve(root, 'journals');
mkdirSync(journals, { recursive: true });
const journal = resolve(journals, 'Journal.SyntheticIntelligence.log');
let expected = '',
  sequence = 0;
function append(row) {
  const line =
    JSON.stringify({ timestamp: new Date(Date.now() + sequence++).toISOString(), ...row }) + '\n';
  appendFileSync(journal, line);
  expected += line;
}
const old = new Date(Date.now() - 3600000).toISOString();
append({ event: 'Fileheader', gameversion: '4.4', Odyssey: true, timestamp: old });
append({
  event: 'LoadGame',
  FID: 'BIOLOGY-QA',
  Commander: 'SYNTHETIC INTELLIGENCE QA',
  Credits: 1000000,
  Ship: 'Anaconda',
  ShipID: 1,
  timestamp: old,
});
append({
  event: 'Location',
  StarSystem: 'Cubeo',
  SystemAddress: 1,
  StarPos: [0, 0, 0],
  Population: 0,
  SystemAllegiance: 'Independent',
  timestamp: old,
});
append({
  event: 'Scan',
  SystemAddress: 1,
  BodyID: 0,
  BodyName: 'Cubeo',
  StarType: 'K',
  Subclass: 4,
  Luminosity: 'V',
  DistanceFromArrivalLS: 0,
  timestamp: old,
});
for (const id of [1, 2]) {
  append({
    event: 'Scan',
    SystemAddress: 1,
    BodyID: id,
    BodyName: `Cubeo ${id}`,
    PlanetClass: id === 1 ? 'High metal content body' : 'Icy body',
    Landable: true,
    Atmosphere: id === 1 ? 'Thin carbon dioxide atmosphere' : 'Thin oxygen atmosphere',
    AtmosphereType: id === 1 ? 'CarbonDioxide' : 'Oxygen',
    SurfaceTemperature: 180,
    SurfaceGravity: 1.5,
    SurfacePressure: 1013.25,
    Volcanism: '',
    DistanceFromArrivalLS: 300 * id,
    timestamp: old,
  });
  append({
    event: 'SAASignalsFound',
    SystemAddress: 1,
    BodyID: id,
    BodyName: `Cubeo ${id}`,
    Signals: [{ Type: '$SAA_SignalType_Biological;', Count: 1 }],
    Genuses: [
      {
        Genus: `$Codex_Ent_${id === 1 ? 'Stratum' : 'Fonticulus'}_Genus_Name;`,
        Genus_Localised: id === 1 ? 'Stratum' : 'Fonticulua',
      },
    ],
    timestamp: old,
  });
}
append({
  event: 'NavRoute',
  Route: [
    { StarSystem: 'Cubeo', SystemAddress: 1, StarPos: [0, 0, 0] },
    { StarSystem: 'Synthetic Beta', SystemAddress: 2, StarPos: [10, 0, 0] },
  ],
  timestamp: old,
});
const driver = spawn(
  process.env.TAURI_DRIVER || 'tauri-driver.exe',
  [
    '--port',
    '4497',
    '--native-port',
    '4498',
    '--native-driver',
    process.env.EDGE_DRIVER || 'msedgedriver.exe',
  ],
  {
    windowsHide: true,
    env: {
      ...process.env,
      FRAMESHIFT_PREVIEW_DATA_DIR: root,
      FRAMESHIFT_DATA_DIR: resolve(root, 'production-must-not-be-used'),
      WEBVIEW2_USER_DATA_FOLDER: resolve(root, 'webview'),
    },
  },
);
let session,
  logs = '';
driver.stdout.on('data', (b) => (logs += b));
driver.stderr.on('data', (b) => (logs += b));
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function request(method, path, body) {
  const r = await fetch('http://127.0.0.1:4497' + path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body == null ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30000),
  });
  const data = await r.json();
  if (!r.ok || data.value?.error) throw Error(JSON.stringify(data));
  return data.value;
}
const execute = (script, args = []) =>
  request('POST', `/session/${session}/execute/sync`, { script, args });
async function invoke(name, args = {}) {
  const r = await request('POST', `/session/${session}/execute/async`, {
    script:
      'const done=arguments[arguments.length-1];window.__TAURI_INTERNALS__.invoke(arguments[0],arguments[1]).then(value=>done({value}),error=>done({error:String(error)}));',
    args: [name, args],
  });
  if (r.error) throw Error(r.error);
  return r.value;
}
async function eventually(check, label) {
  const end = Date.now() + 30000;
  while (Date.now() < end) {
    if (await check()) return;
    await pause(120);
  }
  throw Error('Timed out: ' + label);
}
async function start() {
  session = (
    await request('POST', '/session', {
      capabilities: {
        alwaysMatch: {
          'tauri:options': {
            application: app,
            webviewOptions: { userDataFolder: resolve(root, 'webview') },
          },
        },
      },
    })
  ).sessionId;
  await eventually(() => execute('return !!document.querySelector("nav")'), 'Startup');
}
async function stop() {
  if (session) {
    await request('DELETE', `/session/${session}`);
    session = undefined;
  }
}
const click = (text) =>
  execute(
    'const e=Array.from(document.querySelectorAll("button")).find(e=>e.getAttribute("aria-label")===arguments[0]||e.textContent.trim()===arguments[0]);if(!e)throw Error("Missing "+arguments[0]);e.click();',
    [text],
  );
const text = (selector) =>
  execute('return document.querySelector(arguments[0])?.innerText||""', [selector]);
const measurements = [],
  notifications = [];
async function screenshot(width, height, label) {
  const base = [
    '-NoProfile',
    '-ExecutionPolicy',
    'Bypass',
    '-File',
    resolve('scripts/preview-window.ps1'),
    '-Executable',
    app,
  ];
  const resize = spawnSync(
    'powershell.exe',
    [...base, '-Width', String(width), '-Height', String(height)],
    { windowsHide: true, encoding: 'utf8' },
  );
  assert.equal(resize.status, 0, resize.stderr);
  await pause(350);
  const geometry = await execute(
    'return {width:innerWidth,height:innerHeight,overflow:document.documentElement.scrollWidth>innerWidth}',
  );
  assert.equal(geometry.overflow, false);
  await execute('window.scrollTo(0,0)');
  const path = resolve(
    'docs/screenshots/powerplay-intelligence',
    `native-${label}-${width}x${height}.png`,
  );
  mkdirSync(resolve('docs/screenshots/exobiology-intelligence'), { recursive: true });
  const capture = spawnSync('powershell.exe', [...base, '-Screenshot', path], {
    windowsHide: true,
    encoding: 'utf8',
  });
  assert.equal(capture.status, 0, capture.stderr);
  measurements.push({ outer: { width, height }, client: geometry, screenshot: path });
}
try {
  await eventually(
    () =>
      fetch('http://127.0.0.1:4497/status')
        .then((r) => r.ok)
        .catch(() => false),
    'Driver',
  );
  append({ event: 'Powerplay', Power: 'Aisling Duval', Rank: 2, Merits: 1000 });
  append({
    event: 'Location',
    StarSystem: 'Cubeo',
    SystemAddress: 2415692581235,
    StarPos: [128.28125, -155.625, 84.21875],
    ControllingPower: 'Aisling Duval',
    PowerplayState: 'Stronghold',
  });
  append({ event: 'Materials', Raw: [{ Name: 'iron', Count: 20 }] });
  await start();
  const info = await invoke('get_build_info');
  assert.equal(info.version, '0.10.1-preview.1');
  assert.equal(info.identifier, 'com.frameshift.command.preview');
  assert.equal(info.updatesEnabled, false);
  await invoke('connect_journal', { directory: journals });
  await eventually(
    async () =>
      !!(await invoke('get_snapshot')).state.commanders['BIOLOGY-QA:Live']?.powerplay?.power,
    'Journal Powerplay',
  );
  const search = { reference: 'Cubeo', system: '', power: '', state: '', after: '', radius: 100 },
    scope = 'live:BIOLOGY-QA:Live';
  let denied = false;
  try {
    await invoke('query_powerplay_intelligence', {
      scope,
      location: 'Cubeo',
      search,
      refresh: false,
      cacheOnly: false,
    });
  } catch (e) {
    denied = String(e).includes('Enable Powerplay');
  }
  assert.ok(denied, 'Consent gate');
  await invoke('set_preference', {
    key: 'powerplay_intelligence',
    value: {
      enabled: true,
      community: true,
      automatic: false,
      notifications: true,
      significant: true,
      preferredPower: '',
      radius: 100,
    },
  });
  await invoke('set_preference', { key: 'external_opt_in', value: false });
  await invoke('set_preference', { key: 'spansh_opt_in', value: false });
  await invoke('set_explorer_overlay_config', {
    settings: {
      enabled: true,
      mode: 'app',
      position: 'top-right',
      size: 'medium',
      display: 'game',
      xOffset: 40,
      yOffset: 20,
    },
  });
  const report = await invoke('query_powerplay_intelligence', {
    scope,
    location: 'Cubeo',
    search,
    refresh: false,
    cacheOnly: false,
  });
  assert.equal(report.provider, 'EliteHub Vault');
  assert.equal(report.powers.length, 12);
  assert.ok(report.rows.length > 0);
  assert.equal(report.classification, 'COMMUNITY_REPORTED');
  assert.ok(report.rows.some((r) => r.name === 'Cubeo'));
  assert.ok(report.rows.every((r) => r.vulnerability === null));
  const cache = await invoke('query_powerplay_intelligence', {
    scope,
    location: 'Cubeo',
    search,
    refresh: false,
    cacheOnly: true,
  });
  assert.equal(cache.classification, 'CACHED');
  assert.equal(cache.retrieved_at, report.retrieved_at);
  await stop();
  await pause(600);
  await start();
  await click('Powerplay');
  await click('Intelligence');
  await eventually(
    () => execute('return document.querySelector(".pp-vault-scroll")?.innerText.includes("Cubeo")'),
    'Cached community UI',
  );
  assert.ok((await text('.pp-coverage')).includes('Cached community reports'));
  await screenshot(1080, 960, 'vault-primary');
  await screenshot(1920, 1080, 'vault-wide');
  const before = await invoke('get_snapshot');
  assert.equal(before.state.commanders['BIOLOGY-QA:Live'].powerplay.merits, 1000);
  for (const [event, kind, title] of [
    [
      { event: 'PowerplayMerits', Power: 'Aisling Duval', MeritsGained: 250, TotalMerits: 1250 },
      'yellow',
      'Powerplay merits updated',
    ],
    [
      {
        event: 'Location',
        StarSystem: 'Cubeo',
        SystemAddress: 2415692581235,
        StarPos: [128.28125, -155.625, 84.21875],
        ControllingPower: 'Aisling Duval',
        PowerplayState: 'Fortified',
      },
      'red',
      'Powerplay system change observed',
    ],
  ]) {
    append(event);
    await eventually(
      () =>
        execute(
          `return document.querySelector('[aria-label="Powerplay notifications"]')?.innerText.includes(arguments[0])`,
          [title],
        ),
      title,
    );
    const shown = Date.now();
    await eventually(
      () => execute(`return !document.querySelector('[aria-label="Powerplay notifications"]')`),
      'Notice expiry',
    );
    const duration = Date.now() - shown;
    assert.ok(duration >= 2500 && duration <= 4200, 'Three second notice');
    notifications.push({ kind, visibleMs: duration });
  }
  append({ event: 'PowerplayMerits', Power: 'Aisling Duval', MeritsGained: 0, TotalMerits: 1250 });
  await pause(700);
  assert.equal(
    await execute(`return !!document.querySelector('[aria-label="Powerplay notifications"]')`),
    false,
  );
  append({ event: 'MaterialCollected', Category: 'Raw', Name: 'iron', Count: 3 });
  await eventually(
    async () =>
      (await invoke('get_snapshot')).state.commanders['BIOLOGY-QA:Live'].materials.iron.count ===
      23,
    'Materials preserved',
  );
  await click('Explorer');
  await eventually(
    () => execute('return !!document.querySelector(".ex-overview-v2")'),
    'Explorer preserved',
  );
  await invoke('start_demo');
  denied = false;
  try {
    await invoke('query_powerplay_intelligence', {
      scope,
      location: 'Cubeo',
      search,
      refresh: false,
      cacheOnly: false,
    });
  } catch (e) {
    denied = String(e).includes('replay');
  }
  assert.ok(denied);
  await invoke('connect_journal', { directory: journals });
  await eventually(async () => (await invoke('get_snapshot')).demo === false, 'Reconnect live');
  assert.equal(
    (await invoke('get_snapshot')).state.commanders['BIOLOGY-QA:Live'].materials.iron.count,
    23,
  );
  assert.equal(readFileSync(journal, 'utf8'), expected);
  assert.equal(existsSync(resolve(root, 'production-must-not-be-used')), false);
  const settings = await invoke('get_preference', { key: 'powerplay_intelligence' });
  assert.equal(settings.automatic, false);
  assert.equal(settings.community, true);
  const result = {
    version: info.version,
    identity: info.identifier,
    passed: true,
    syntheticJournals: true,
    genuineEliteHubNetworkCheck: true,
    communityRows: report.rows.length,
    powers: report.powers.length,
    providerControllerMayBeNull: true,
    consentAndReplayGuards: true,
    cacheAndPreferencesPersisted: true,
    journalMeritsAndThreeSecondNotices: true,
    notifications,
    measurements,
    explorerPreserved: true,
    materialInventoryAndJournalBytesPreserved: true,
    productionDataUnused: true,
    productionUpdatesDisabled: true,
    verifiedAt: new Date().toISOString(),
  };
  writeFileSync(
    'docs/powerplay-intelligence-native-verification.json',
    JSON.stringify(result, null, 2) + '\n',
  );
  console.log(JSON.stringify(result));
} catch (e) {
  console.error(e.stack, logs.slice(-1200));
  process.exitCode = 1;
} finally {
  try {
    await stop();
  } catch {}
  driver.kill();
}
