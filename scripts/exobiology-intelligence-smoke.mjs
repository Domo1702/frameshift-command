// Packaged Windows validation. Only this script's synthetic journals/database are written.
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
const app = resolve('.tools/preview/FrameShift-Command-Preview.exe');
const config = JSON.parse(readFileSync('src-tauri/tauri.preview.conf.json', 'utf8'));
const root = resolve('.tools/preview/exobiology-intelligence-' + Date.now()),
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
  StarSystem: 'Synthetic Atlas',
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
  BodyName: 'Synthetic Atlas',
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
    BodyName: `Synthetic Atlas ${id}`,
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
    BodyName: `Synthetic Atlas ${id}`,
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
    { StarSystem: 'Synthetic Atlas', SystemAddress: 1, StarPos: [0, 0, 0] },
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
    'docs/screenshots/exobiology-intelligence',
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
  await start();
  const info = await invoke('get_build_info');
  assert.equal(info.version, config.version);
  assert.equal(info.identifier, 'com.frameshift.command.preview');
  assert.equal(info.updatesEnabled, false);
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
  await invoke('set_preference', {
    key: 'explorer_workspace:live:BIOLOGY-QA:Live',
    value: {
      view: 'Overview',
      mode: 'In-game Route',
      imported: [],
      importedName: 'Imported route',
      destinations: [],
      waypoint: 0,
      scroll: {},
      intelligence: {
        enabled: true,
        community: true,
        predictions: true,
        notifications: true,
        minimumValue: 10000000,
        autoRefresh: false,
      },
      notifications: {
        route: false,
        destination: false,
        biology: false,
        analysis: false,
        sampling: false,
        codex: false,
        value: false,
      },
    },
  });
  await invoke('connect_journal', { directory: journals });
  await eventually(async () => {
    const s = await invoke('get_snapshot');
    return (
      s.connection.status === 'Watching' &&
      s.state.commanders['BIOLOGY-QA:Live']?.explorer.current_system === '1'
    );
  }, 'Journal import');
  await click('Explorer');
  await click('Detailed analysis');
  await eventually(
    async () => (await text('.ex-intelligence-table')).includes('Stratum Tectonicas'),
    'Predictions',
  );
  assert.equal(await text('[aria-label="Explorer notifications"]'), '');
  // Change delivery through the real UI as well as the backend; the main renderer
  // owns its overlay preference store and must observe the same user action.
  await click('Explorer notification settings');
  await execute('const e=document.querySelector(arguments[0]);Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,"value").set.call(e,"app");e.dispatchEvent(new Event("change",{bubbles:true}));',
    ['[aria-label="Explorer notification delivery"]']);
  await eventually(async()=>(await invoke('get_explorer_overlay_config')).settings.mode==='app','In-app delivery');
  await pause(150);
  await click('Close Explorer Notifications');
  await assert.rejects(
    () =>
      invoke('query_exobiology', {
        scope: 'live:BIOLOGY-QA:Live',
        system: 'Synthetic Atlas',
        address: '1',
        refresh: false,
        cacheOnly: true,
      }),
    /Enable Canonn/,
  );
  // Fresh Scan arrives through the actual watcher, not injected UI state.
  append({
    event: 'Scan',
    SystemAddress: 1,
    BodyID: 1,
    BodyName: 'Synthetic Atlas 1',
    SurfaceTemperature: 181,
  });
  await eventually(
    async () => (await text('.exobiology-potential')).includes('Valuable candidate'),
    'Yellow opportunity',
  );
  let started = Date.now();
  await eventually(async () => (await text('.exobiology-potential')) === '', 'Yellow expiry');
  notifications.push({ kind: 'predicted', visibleMs: Date.now() - started });
  append({
    event: 'Scan',
    SystemAddress: 1,
    BodyID: 1,
    BodyName: 'Synthetic Atlas 1',
    SurfaceTemperature: 182,
  });
  await pause(500);
  assert.equal(await text('.exobiology-potential'), '');
  append({
    event: 'ScanOrganic',
    ScanType: 'Log',
    SystemAddress: 1,
    Body: 1,
    Species: '$Codex_Ent_Stratum_07_Name;',
    Species_Localised: 'Stratum Tectonicas',
    Genus: '$Codex_Ent_Stratum_Genus_Name;',
    Genus_Localised: 'Stratum',
  });
  await eventually(
    async () => (await text('.exobiology-high')).includes('19,010,800'),
    'Red confirmed species',
  );
  started = Date.now();
  await eventually(async () => (await text('.exobiology-high')) === '', 'Red expiry');
  notifications.push({ kind: 'confirmed', visibleMs: Date.now() - started });
  append({event:'ScanOrganic',ScanType:'Analyse',SystemAddress:1,Body:1,
    Species:'$Codex_Ent_Stratum_07_Name;',Species_Localised:'Stratum Tectonicas',
    Genus:'$Codex_Ent_Stratum_Genus_Name;',Genus_Localised:'Stratum'});
  await eventually(async()=>Object.values((await invoke('get_snapshot')).state.commanders['BIOLOGY-QA:Live'].explorer.organics).some((r)=>r.complete),'Completed sampling');
  await click('Analyse Synthetic Atlas 1');
  await eventually(
    async () => (await text('.ex-intelligence-analysis')).includes('Species Confirmed'),
    'Live row promotion',
  );
  await screenshot(1080, 960, 'local');
  // Seed only this test's community cache; no live provider request is made.
  const db = new DatabaseSync(resolve(root, 'frameshift.sqlite'));
  const now = new Date().toISOString(),
    expired = new Date(Date.now() - 86400000).toISOString();
  const report = {
    provider: 'Canonn',
    source_id: 'Synthetic Canonn test cache',
    classification: 'COMMUNITY_REPORTED',
    retrieved_at: expired,
    expires_at: expired,
    data: {
      system: 'Synthetic Atlas',
      address: '1',
      bodies: [
        {
          BodyID: 2,
          body: 'Synthetic Atlas 2',
          reported_species: ['Fonticulua Fluctus - Teal'],
          reported_signals: 1,
        },
      ],
    },
  };
  db.prepare(
    'INSERT INTO external_cache(key,provider,retrieved,expires,data) VALUES(?,?,?,?,?)',
  ).run('Canonn:exobiology:synthetic atlas:1', 'Canonn', expired, expired, JSON.stringify(report));
  db.close();
  await click('Explorer notification settings');
  await execute(
    'const label=Array.from(document.querySelectorAll("label")).find(e=>e.textContent.includes("Allow Canonn read-only system lookups"));label.querySelector("input").click();',
  );
  await eventually(
    async () => (await invoke('get_preference', { key: 'exobiology_canonn_opt_in' })) === true,
    'Provider consent',
  );
  await click('Close Explorer Notifications');
  const cached = await invoke('query_exobiology', {
    scope: 'live:BIOLOGY-QA:Live',
    system: 'Synthetic Atlas',
    address: '1',
    refresh: false,
    cacheOnly: true,
  });
  assert.equal(cached.classification, 'CACHED');
  assert.ok(cached.warning.includes('stale'));
  await eventually(
    async () => (await text('.ex-intelligence-table')).includes('Known from Community'),
    'Cached community report',
  );
  await click('Analyse Synthetic Atlas 2');
  await click('Set as Next Target');
  await eventually(
    async () =>
      !!(await invoke('get_preference', { key: 'explorer_workspace:live:BIOLOGY-QA:Live' }))
        ?.intelligenceTarget,
    'Target saved',
  );
  await screenshot(1920, 1080, 'community');
  await click('Powerplay');
  await eventually(
    () => execute('return document.body.innerText.includes("Powerplay")'),
    'Combined Powerplay',
  );
  await click('Explorer');
  await stop();
  await start();
  await click('Explorer');
  await eventually(
    async () =>
      (await text('.ex-intelligence-recommendation')).includes('In-app target: Synthetic Atlas 2'),
    'Restart persistence',
  );
  assert.equal(await text('[aria-label="Explorer notifications"]'), '');
  const settings = await invoke('get_preference', {
    key: 'explorer_workspace:live:BIOLOGY-QA:Live',
  });
  assert.equal(settings.intelligence.autoRefresh, false);
  const before = await invoke('get_snapshot');
  append({ event: 'FSDJump', SystemAddress: 2, StarSystem: 'Synthetic Beta', StarPos: [10, 0, 0] });
  await eventually(
    async () => (await text('.ex-current-system-v2')).includes('Synthetic Beta'),
    'System jump',
  );
  assert.equal((await text('.ex-intelligence-table')).includes('Stratum Tectonicas'), false);
  assert.equal(readFileSync(journal, 'utf8'), expected);
  assert.equal(existsSync(resolve(root, 'production-must-not-be-used')), false);
  const installer = resolve(
      '.tools/preview/delivery',
      `${config.productName}_${config.version}_x64-setup.exe`,
    ),
    bytes = readFileSync(installer);
  const result = {
    version: info.version,
    identity: info.identifier,
    verifiedAt: now,
    passed: true,
    measurements,
    notifications,
    checks: [
      'Actual journal import, live Scan/ScanOrganic processing, signal vs species classification',
      'Yellow/red opportunities expire after approximately three seconds; repeated candidates suppressed',
      'Provider consent enforced; cached-only stale Canonn response through real IPC',
      'In-app target and settings survive restart; historical observations do not re-alert',
      'Current system jump clears previous body rows, same Preview retains Powerplay',
      'Read-only synthetic journal bytes preserved; production data path unused; updater disabled',
    ],
    installer: {
      file: installer,
      bytes: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'),
    },
    limitations: [
      'Native opportunities tested inside FrameShift; automatic foreground-game overlay requires live Elite Dangerous acceptance.',
      'Community cache in UI test is synthetic. Separate read-only public Canonn endpoint probe is documented in source audit.',
      'No global first-footfall proof, regional/star-dependent predictions or game input injection.',
    ],
  };
  writeFileSync(
    'docs/exobiology-intelligence-native-verification.json',
    JSON.stringify(result, null, 2) + '\n',
  );
  console.log(JSON.stringify(result));
} catch (e) {
  console.error(e.stack, logs.slice(-1600));
  process.exitCode = 1;
} finally {
  try {
    await stop();
  } catch {}
  driver.kill();
}
