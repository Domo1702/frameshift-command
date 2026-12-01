import { spawn, spawnSync } from 'node:child_process';
import {
  appendFileSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  existsSync,
  readdirSync,
} from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
// Real packaged WebView, Tauri IPC, SQLite and read-only synthetic journal files.
const app = resolve(
  process.env.EXPLORER_TEST_APP || '.tools/preview/FrameShift-Command-Preview.exe',
);
const root = resolve('.tools/explorer-overlays/native-' + Date.now()),
  journals = resolve(root, 'journals'),
  shots = resolve(root, 'screenshots');
mkdirSync(journals, { recursive: true });
mkdirSync(shots, { recursive: true });
const log = resolve(journals, 'Journal.SyntheticExplorer.log');
const append = (e) =>
  appendFileSync(log, JSON.stringify({ timestamp: new Date().toISOString(), ...e }) + '\n');
const old = new Date(Date.now() - 3600000).toISOString();
append({ event: 'Fileheader', gameversion: '4.0', Odyssey: true, timestamp: old });
append({
  event: 'LoadGame',
  FID: 'EXPLORER-QA',
  Commander: 'SYNTHETIC EXPLORER QA',
  ShipID: 1,
  Ship: 'Krait_MkII',
  Credits: 123456789,
  timestamp: old,
});
for (let i = 0; i < 1000; i++)
  append({
    event: 'FSDJump',
    StarSystem: `Synthetic History ${i}`,
    SystemAddress: 10000 + i,
    StarPos: [i, 0, 0],
    timestamp: old,
  });
append({
  event: 'Location',
  StarSystem: 'Synthetic Alpha',
  SystemAddress: 1,
  StarPos: [0, 0, 0],
  Docked: false,
});
append({
  event: 'Loadout',
  Ship: 'Krait_MkII',
  ShipName: 'Synthetic Surveyor',
  ShipID: 1,
  Modules: [],
});
append({ event: 'FSSDiscoveryScan', SystemAddress: 1, BodyCount: 10, NonBodyCount: 0 });
append({ event: 'FSSAllBodiesFound', SystemAddress: 1, Count: 10 });
append({
  event: 'Scan',
  StarSystem: 'Synthetic Alpha',
  SystemAddress: 1,
  BodyID: 0,
  BodyName: 'Synthetic Alpha A',
  StarType: 'G',
  StellarMass: 1.1,
  Radius: 700000000,
  DistanceFromArrivalLS: 0,
});
for (let i = 1; i < 10; i++) {
  append({
    event: 'Scan',
    SystemAddress: 1,
    BodyID: i,
    BodyName: `Synthetic Alpha ${i}`,
    PlanetClass: i === 5 ? 'Water world' : i === 8 ? 'Ammonia world' : 'High metal content body',
    Landable: i !== 5 && i !== 8,
    DistanceFromArrivalLS: 400 * i,
    Radius: 1000000,
    SurfaceGravity: 2,
    SurfaceTemperature: 190,
    MassEM: 0.5,
    TerraformState: i === 5 ? 'Terraformable' : '',
    Atmosphere: 'Thin carbon dioxide atmosphere',
    AtmosphereType: 'CarbonDioxide',
    AtmosphereComposition: [{ Name: 'CarbonDioxide', Percent: 100 }],
    Composition: { Rock: 0.8, Ice: 0.1, Metal: 0.1 },
  });
  append({
    event: 'SAASignalsFound',
    SystemAddress: 1,
    BodyID: i,
    BodyName: `Synthetic Alpha ${i}`,
    Signals: [{ Type: '$SAA_SignalType_Biological;', Count: i === 1 ? 3 : 1 }],
    Genuses: [{ Genus: '$Codex_Ent_Stratum_Genus_Name;', Genus_Localised: 'Stratum' }],
  });
  if (i < 4)
    append({
      event: 'SAAScanComplete',
      SystemAddress: 1,
      BodyID: i,
      BodyName: `Synthetic Alpha ${i}`,
      ProbesUsed: 4,
      EfficiencyTarget: 6,
    });
}
const route = () => ({
  event: 'NavRoute',
  timestamp: new Date().toISOString(),
  Route: Array.from({ length: 70 }, (_, i) => ({
    StarSystem: i === 0 ? 'Synthetic Alpha' : `Synthetic Waypoint ${i}`,
    SystemAddress: i + 1,
    StarPos: [i * 10, 0, 0],
    StarClass: ['G', 'K', 'M'][i % 3],
  })),
});
writeFileSync(resolve(journals, 'NavRoute.json'), JSON.stringify(route()));
const initialJournal = readFileSync(log);
const driver = spawn(
  process.env.TAURI_DRIVER || 'tauri-driver.exe',
  [
    '--port',
    '4495',
    '--native-port',
    '4496',
    '--native-driver',
    process.env.EDGE_DRIVER || 'msedgedriver.exe',
  ],
  {
    windowsHide: true,
    env: {
      ...process.env,
      FRAMESHIFT_PREVIEW_DATA_DIR: root,
      FRAMESHIFT_OVERLAY_TEST_WINDOW_TITLE: 'FrameShift Overlay QA Target',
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
  const r = await fetch('http://127.0.0.1:4495' + path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body == null ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(60000),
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
async function eventually(check, label, timeout = 45000) {
  const end = Date.now() + timeout;
  let last;
  while (Date.now() < end) {
    try {
      if (await check()) return;
    } catch (e) {
      last = e;
    }
    await pause(150);
  }
  throw Error(label + ': ' + (last?.message ?? 'timeout'));
}
const has = (t) => execute('return document.body.innerText.includes(arguments[0])', [t]);
const count = (s) => execute('return document.querySelectorAll(arguments[0]).length', [s]);
async function click(label, selector = 'button') {
  const el = await execute(
    'const e=Array.from(document.querySelectorAll(arguments[1])).find(e=>e.textContent.trim()===arguments[0]||e.getAttribute("aria-label")===arguments[0]);if(!e)throw Error("Missing "+arguments[0]);e.scrollIntoView({block:"center",inline:"nearest"});return e;',
    [label, selector],
  );
  await pause(100);
  await request(
    'POST',
    `/session/${session}/element/${el['element-6066-11e4-a52e-4f735466cecf']}/click`,
    {},
  );
}
async function start() {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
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
      break;
    } catch (e) {
      if (!String(e).includes('prefs file') || attempt === 2) throw e;
      await pause(2000);
    }
  }
  await eventually(() => count('nav'), 'startup');
}
async function stop() {
  if (session) {
    await request('DELETE', `/session/${session}`);
    session = undefined;
    await pause(1500);
  }
}
async function paint() {
  await request('POST', `/session/${session}/execute/async`, {
    script:
      'const done=arguments[arguments.length-1];Promise.all(Array.from(document.images).map(e=>e.decode().catch(()=>{}))).then(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))));',
    args: [],
  });
}

const checks = [],
  measurements = [];
let helper;
const os = () => JSON.parse(readFileSync(resolve(root, 'os-state.json'), 'utf8'));
const visible = () => {
  try {
    return os().visible;
  } catch {
    return false;
  }
};
const state = () => invoke('get_explorer_overlay_state');
const close = async () => {
  await eventually(() => !visible(), 'Three-second disappearance', 10000);
};
async function showTest(settings, name) {
  await invoke('set_explorer_overlay_config', { settings });
  const before = Date.now();
  await invoke('test_explorer_overlay');
  await eventually(() => visible(), 'Visible native overlay');
  const first = Date.now(),
    v = os();
  // These IPC reads must remain responsive while the worker shows the popup.
  for (let i = 0; i < 4; i++) {
    const active = await state();
    assert.equal(active.notice?.kind, 'test');
    await invoke('get_snapshot');
  }
  if (process.env.EXPLORER_TEST_WINDOW_ONLY === '1')
    assert.notEqual(v.foreground, v.overlay, 'Test popup became foreground');
  else assert.equal(v.foreground, v.target, 'Notification stole focus');
  assert.ok((v.style & 0x20) !== 0, 'Missing click-through style');
  assert.ok((v.style & 0x08000000) !== 0, 'Missing no-activate style');
  assert.ok((v.style & 8) !== 0, 'Missing topmost style');
  const p = settings.position,
    g = v.game,
    b = v.bounds;
  assert.ok(b.x >= g.x && b.x + b.width <= g.x + g.width + 1);
  assert.ok(b.y >= g.y && b.y + b.height <= g.y + g.height + 1);
  if (p.startsWith('top')) assert.ok(Math.abs(b.y - g.y - settings.yOffset) < 3);
  else assert.ok(Math.abs(g.y + g.height - b.y - b.height - settings.yOffset) < 3);
  if (p.endsWith('left')) assert.ok(Math.abs(b.x - g.x - settings.xOffset) < 3);
  else if (p.endsWith('right'))
    assert.ok(Math.abs(g.x + g.width - b.x - b.width - settings.xOffset) < 3);
  else assert.ok(Math.abs((g.width - b.width) / 2 - (b.x - g.x)) < 3);
  if (name) {
    writeFileSync(resolve(root, name + '.capture'), '');
    await eventually(() => existsSync(resolve(root, name + '.png')), 'Overlay screenshot');
  }
  await close();
  const duration = Date.now() - first;
  assert.ok(duration >= 2700 && duration <= 3600, 'Wrong popup duration: ' + duration);
  measurements.push({
    position: p,
    size: settings.size,
    visibleMs: duration,
    delayMs: first - before,
    style: v.style,
    focusPreserved: true,
    bounds: b,
  });
}
try {
  await eventually(() => fetch('http://127.0.0.1:4495/status').then((r) => r.ok), 'Driver');
  await start();
  const info = await invoke('get_build_info');
  assert.equal(
    info.version,
    JSON.parse(readFileSync('src-tauri/tauri.preview.conf.json', 'utf8')).version,
  );
  assert.equal(info.preview, true);
  assert.equal(info.updatesEnabled, false);
  assert.equal(info.identifier, 'com.frameshift.command.preview');
  await invoke('connect_journal', { directory: journals });
  await eventually(
    () => invoke('get_snapshot').then((s) => s.connection.status === 'Watching'),
    'Journal import',
  );
  assert.equal((await state()).notice, null, 'Historical import produced a toast');
  const config = await invoke('get_explorer_overlay_config');
  assert.equal(config.durationSeconds, 3);
  assert.equal(config.supported, true);
  helper = spawn(
    'powershell.exe',
    [
      '-NoProfile',
      '-STA',
      '-ExecutionPolicy',
      'Bypass',
      '-WindowStyle',
      'Hidden',
      '-File',
      resolve('scripts/explorer-overlay-target.ps1'),
      '-Output',
      root,
      '-Executable',
      app,
    ],
    { windowsHide: true, stdio: 'ignore' },
  );
  await eventually(() => existsSync(resolve(root, 'os-state.json')), 'Synthetic surface ready');
  if (process.env.EXPLORER_TEST_WINDOW_ONLY !== '1')
    await eventually(() => {
      try {
        return os().target === os().foreground;
      } catch {
        return false;
      }
    }, 'Synthetic game target foreground');
  const settings = {
    ...config.settings,
    enabled: true,
    mode: 'game',
    display: 'game',
    size: 'medium',
    xOffset: 40,
    yOffset: 20,
  };
  if (process.env.EXPLORER_TEST_WINDOW_ONLY === '1') {
    for (const position of ['top-centre', 'bottom-centre'])
      await showTest(settings && { ...settings, position }, position);
    const report = {
      version: info.version,
      identity: info.identifier,
      passed: true,
      scope: 'Test notification window only',
      checks: [
        'Top and bottom game-client-relative placement, click-through/topmost/no-activate styles and three-second expiry using Test notification',
      ],
      measurements,
      limitation:
        'This run exercises Test notification only; live game-triggered notices are checked separately.',
      root,
    };
    writeFileSync(
      'docs/preview-notification-window-verification.json',
      JSON.stringify(report, null, 2) + '\n',
    );
    writeFileSync(resolve(root, 'report.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report));
  } else if (process.env.EXPLORER_TEST_VALUE_ONLY === '1') {
    await invoke('set_explorer_overlay_config', { settings: { ...settings, size: 'small' } });
    append({
      event: 'ScanOrganic',
      ScanType: 'Log',
      SystemAddress: 1,
      Body: 1,
      Species: '$Codex_Ent_Stratum_07_Name;',
      Species_Localised: 'Stratum Tectonicas',
      Genus: '$Codex_Ent_Stratum_Genus_Name;',
    });
    await eventually(
      async () => visible() && (await state()).notice?.kind === 'sampling',
      'Discovery value overlay',
    );
    assert.deepEqual((await state()).notice.estimatedValue, {
      credits: 19010800,
      basis: 'organic',
    });
    assert.equal(os().foreground, os().target);
    const started = Date.now();
    writeFileSync(resolve(root, 'discovery-value.capture'), '');
    await eventually(
      () => existsSync(resolve(root, 'discovery-value.png')),
      'Discovery value screenshot',
    );
    await close();
    measurements.push({ visibleMs: Date.now() - started, size: 'small', focusPreserved: true });
    checks.push(
      'Live journal species identifier reaches the native three-second small popup with its exact bundled base estimate; game focus is retained',
    );
  } else {
    for (const position of [
      'top-left',
      'top-centre',
      'top-right',
      'bottom-left',
      'bottom-centre',
      'bottom-right',
    ])
      await showTest({ ...settings, position }, position);
    await showTest({ ...settings, size: 'small', position: 'top-right' }, 'small');
    await showTest({ ...settings, size: 'large', position: 'bottom-left' }, 'large');
    checks.push(
      'All six top/bottom positions, small/medium/large size, game-client anchoring, click-through, topmost and no-focus activation; each visible for three seconds',
    );
    await invoke('set_explorer_overlay_config', {
      settings: { ...settings, position: 'top-right' },
    });
    append({
      event: 'SAASignalsFound',
      SystemAddress: 1,
      BodyID: 1,
      BodyName: 'Synthetic Alpha 1',
      Signals: [{ Type: '$SAA_SignalType_Biological;', Count: 4 }],
    });
    await eventually(
      async () => visible() && (await state()).notice?.title === 'Biological signals confirmed',
      'New biological journal overlay',
    );
    assert.equal(os().foreground, os().target);
    assert.equal((await state()).notice.estimatedValue, undefined);
    await close();
    const rev = (await invoke('get_snapshot')).state.commanders['EXPLORER-QA:Live'].explorer
      .revision;
    writeFileSync(
      resolve(journals, 'Status.json'),
      JSON.stringify({ timestamp: new Date().toISOString(), event: 'Status', Flags: 0 }),
    );
    await pause(500);
    assert.equal(visible(), false);
    assert.equal(
      (await invoke('get_snapshot')).state.commanders['EXPLORER-QA:Live'].explorer.revision,
      rev,
    );
    checks.push(
      'Only a new confirmed biology event produces the overlay; routine status snapshots do not replay it',
    );
    await invoke('set_explorer_workspace', {
      scope: 'live:EXPLORER-QA:Live',
      value: {
        notifications: { biology: false, analysis: true, sampling: true },
        view: 'Overview',
        imported: [],
        destinations: [],
      },
    });
    append({
      event: 'SAASignalsFound',
      SystemAddress: 1,
      BodyID: 2,
      BodyName: 'Synthetic Alpha 2',
      Signals: [{ Type: '$SAA_SignalType_Biological;', Count: 5 }],
    });
    await pause(900);
    assert.equal(visible(), false);
    await invoke('set_explorer_overlay_config', { settings: { ...settings, size: 'small' } });
    append({
      event: 'ScanOrganic',
      ScanType: 'Analyse',
      SystemAddress: 1,
      Body: 1,
      Species: '$Codex_Ent_Stratum_07_Name;',
      Species_Localised: 'Stratum Tectonicas',
      Genus: '$Codex_Ent_Stratum_Genus_Name;',
    });
    await eventually(
      async () => visible() && (await state()).notice?.kind === 'analysis',
      'Genetic analysis overlay',
    );
    assert.deepEqual((await state()).notice.estimatedValue, {
      credits: 19010800,
      basis: 'organic',
    });
    writeFileSync(resolve(root, 'discovery-value.capture'), '');
    await eventually(
      () => existsSync(resolve(root, 'discovery-value.png')),
      'Discovery value screenshot',
    );
    await close();
    checks.push(
      'Identified organic discoveries show the bundled base value; no discovery bonus is inferred',
    );
    checks.push(
      'Per-Commander category controls suppress biology while permitting confirmed genetic analysis',
    );
    // Minimise only FrameShift, leaving the synthetic game in the foreground.
    writeFileSync(resolve(root, 'minimize-main'), '');
    await eventually(() => os().mainMinimized, 'Main window minimised');
    append({
      event: 'ScanOrganic',
      ScanType: 'Log',
      SystemAddress: 1,
      Body: 2,
      Species: '$Codex_Ent_Stratum_07_Name;',
      Species_Localised: 'Stratum Tectonicas',
      Genus: '$Codex_Ent_Stratum_Genus_Name;',
    });
    await eventually(
      async () => visible() && (await state()).notice?.kind === 'sampling',
      'Notification while app minimised',
    );
    assert.equal(os().foreground, os().target);
    await close();
    checks.push('Native journal notifications continue with the main FrameShift window minimised');
    await invoke('set_explorer_overlay_config', { settings: { ...settings, enabled: false } });
    append({
      event: 'ScanOrganic',
      ScanType: 'Sample',
      SystemAddress: 1,
      Body: 2,
      Species: '$Codex_Ent_Stratum_07_Name;',
      Genus: '$Codex_Ent_Stratum_Genus_Name;',
    });
    await pause(900);
    assert.equal(visible(), false);
    const saved = {
      ...settings,
      position: 'bottom-right',
      size: 'large',
      xOffset: 70,
      yOffset: 35,
    };
    await invoke('set_explorer_overlay_config', { settings: saved });
    const journalBefore = readFileSync(log);
    await stop();
    await start();
    assert.deepEqual((await invoke('get_explorer_overlay_config')).settings, saved);
    await pause(500);
    assert.equal((await state()).notice, null);
    assert.ok(readFileSync(log).equals(journalBefore));
    checks.push(
      'Master disable suppresses alerts; placement persists after restart without replaying history or modifying journals',
    );
  }
  if (process.env.EXPLORER_TEST_WINDOW_ONLY !== '1') {
    const report = {
      version: info.version,
      identity: info.identifier,
      preview: true,
      productionUpdatesEnabled: false,
      checks,
      measurements,
      root,
      verifiedAt: new Date().toISOString(),
    };
    const { root: localRoot, ...receipt } = report;
    receipt.target =
      'Synthetic Windows game-client window; actual Elite Dangerous session requires user acceptance';
    writeFileSync(
      process.env.EXPLORER_TEST_VALUE_ONLY === '1'
        ? 'docs/explorer-discovery-value-native-verification.json'
        : 'docs/explorer-overlay-native-verification.json',
      JSON.stringify(receipt, null, 2) + '\n',
    );
    writeFileSync(
      '.tools/explorer-overlays/latest-native-report.json',
      JSON.stringify(report, null, 2) + '\n',
    );
    console.log(JSON.stringify(report));
  }
} catch (e) {
  console.error(e.stack);
  try {
    console.error('state', JSON.stringify(await state()));
    console.error('os', JSON.stringify(os()));
  } catch {}
  console.error(logs.slice(-1300));
  process.exitCode = 1;
} finally {
  writeFileSync(resolve(root, 'stop-target'), '');
  try {
    await stop();
  } catch {}
  driver.kill();
  helper?.kill();
}
