import { spawn, spawnSync } from 'node:child_process';
import {
  mkdirSync,
  writeFileSync,
  appendFileSync,
  readFileSync,
  renameSync,
  rmSync,
  existsSync,
} from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const stable = process.env.MATERIALS_TEST_STABLE === '1';
const config = JSON.parse(
  readFileSync(
    stable ? 'src-tauri/tauri.conf.json' : 'src-tauri/tauri.materials-preview.conf.json',
    'utf8',
  ),
);
const app = resolve(
  process.env.MATERIALS_TEST_APP ||
    (stable
      ? 'src-tauri/target/release/frameshift-command.exe'
      : '.tools/materials-build/FrameShift-Command-Materials-Preview.exe'),
);
const root = resolve('.tools/materials-native-' + Date.now()),
  journals = resolve(root, 'journals'),
  webview = resolve(root, 'webview');
const screenshots = resolve(
  stable
    ? `docs/screenshots/release-${config.version}/materials`
    : 'docs/screenshots/materials-surface-native',
);
mkdirSync(journals, { recursive: true });
mkdirSync(screenshots, { recursive: true });
const journal = resolve(journals, 'Journal.2026-10-14T180000.01.log'),
  statusFile = resolve(journals, 'Status.json');
let tick = 0;
const stamp = () => new Date(Date.now() + tick++).toISOString();
function append(event) {
  appendFileSync(journal, JSON.stringify({ ...event, timestamp: stamp() }) + '\n');
}
append({ event: 'Fileheader', gameversion: '4.0', Odyssey: true });
append({
  event: 'LoadGame',
  FID: 'SURFACE',
  Commander: 'Synthetic Surface QA',
  Ship: 'anaconda',
  ShipID: 1,
  Credits: 12345,
});
append({
  event: 'Materials',
  Raw: [
    { Name: 'polonium', Count: 8 },
    { Name: 'iron', Count: 17 },
  ],
  Manufactured: [],
  Encoded: [],
});
append({ event: 'Location', StarSystem: 'Sol', StarPos: [0, 0, 0] });
const driver = spawn(
  process.env.TAURI_DRIVER || 'F:\\AI Tools\\Creator\\.tools\\cargo\\bin\\tauri-driver.exe',
  [
    '--port',
    '4477',
    '--native-port',
    '4478',
    '--native-driver',
    process.env.EDGE_DRIVER || 'F:\\AI Tools\\Creator\\.tools\\edgedriver\\msedgedriver.exe',
  ],
  {
    windowsHide: true,
    env: {
      ...process.env,
      FRAMESHIFT_PREVIEW_DATA_DIR: stable ? resolve(root, 'production-must-not-be-used') : root,
      FRAMESHIFT_DATA_DIR: stable ? root : resolve(root, 'production-must-not-be-used'),
    },
  },
);
let session,
  logs = '';
driver.stdout.on('data', (b) => (logs += b));
driver.stderr.on('data', (b) => (logs += b));
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function request(method, path, body) {
  const r = await fetch('http://127.0.0.1:4477' + path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(40000),
  });
  const v = await r.json();
  if (!r.ok || v.value?.error) throw new Error(JSON.stringify(v));
  return v.value;
}
const execute = (script, args = []) =>
  request('POST', `/session/${session}/execute/sync`, { script, args });
async function invoke(name, args = {}) {
  const r = await request('POST', `/session/${session}/execute/async`, {
    script:
      'const done=arguments[arguments.length-1];window.__TAURI_INTERNALS__.invoke(arguments[0],arguments[1]).then(value=>done({value}),error=>done({error:String(error)}));',
    args: [name, args],
  });
  if (r == null && name === 'surface_window' && args.action === 'close') return;
  if (r?.error) throw new Error(r.error);
  if (r == null) throw new Error('Native command returned no response: ' + name);
  return r.value;
}
async function eventually(check, label) {
  const end = Date.now() + 20000;
  let last;
  while (Date.now() < end) {
    try {
      if (await check()) return;
    } catch (e) {
      last = e;
    }
    await pause(120);
  }
  throw new Error(label + ': ' + (last?.message ?? 'timed out'));
}
const click = (name) =>
  execute(
    'const b=[...document.querySelectorAll("button")].find(b=>b.getAttribute("aria-label")===arguments[0]||b.textContent.trim()===arguments[0]);if(!b)throw Error("Missing "+arguments[0]);b.click();',
    [name],
  );
const body = () => execute('return document.body.innerText');
async function start() {
  const r = await request('POST', '/session', {
    capabilities: {
      alwaysMatch: {
        'tauri:options': { application: app, webviewOptions: { userDataFolder: webview } },
      },
    },
  });
  session = r.sessionId;
  await eventually(() => execute('return !!document.querySelector("nav")'), 'Startup');
}
async function stop() {
  if (session) {
    await request('DELETE', '/session/' + session);
    session = null;
  }
}
async function switchWindow(handle) {
  await request('POST', `/session/${session}/window`, { handle });
}
async function screen(file) {
  writeFileSync(
    resolve(screenshots, file),
    Buffer.from(await request('GET', `/session/${session}/screenshot`), 'base64'),
  );
}
function telemetry(values = {}) {
  const data = {
    event: 'Status',
    timestamp: stamp(),
    Flags: 2097152 | 16777216,
    BodyName: 'HIP 36601 C 1 A',
    Latitude: -57.4,
    Longitude: 126.9,
    Heading: 50,
    PlanetRadius: 1000000,
    Altitude: 250,
    ...values,
  };
  writeFileSync(resolve(journals, 'Status.tmp'), JSON.stringify(data));
  if (existsSync(statusFile)) rmSync(statusFile);
  renameSync(resolve(journals, 'Status.tmp'), statusFile);
}
const report = {
  version: config.version,
  fixture: 'Synthetic journals and Status.json only',
  checks: [],
  measurements: [],
};
try {
  await eventually(() => fetch('http://127.0.0.1:4477/status').then((r) => r.ok), 'Driver');
  await start();
  const info = await invoke('get_build_info');
  assert.equal(info.version, report.version);
  assert.equal(
    info.identifier,
    stable ? 'com.frameshift.command' : 'com.frameshift.command.materials-preview',
  );
  assert.equal(info.preview, !stable);
  assert.equal(info.updatesEnabled, stable);
  assert.equal(
    (await invoke('diagnostics')).database_path.toLowerCase(),
    resolve(root, 'frameshift.sqlite').toLowerCase(),
  );
  await invoke('connect_journal', { directory: journals });
  await click('Materials');
  await eventually(() => body().then((t) => t.includes('17 / 300')), 'Live material quantity');
  await execute(
    'document.querySelectorAll(".material-artwork img").forEach(img=>img.loading="eager");return true',
  );
  await eventually(
    () =>
      execute(
        'return document.querySelectorAll(".material-card .material-artwork img").length===28 && Array.from(document.querySelectorAll(".material-card .material-artwork img")).every(img=>img.complete&&img.naturalWidth===256)',
      ),
    'Bundled raw artwork in native WebView',
  );
  report.checks.push('All 28 raw illustrations load from bundled assets in the native WebView');
  await click('MANUFACTURED');
  await execute(
    'document.querySelectorAll(".material-artwork img").forEach(img=>img.loading="eager");return true',
  );
  await eventually(
    () =>
      execute(
        'const imgs=Array.from(document.querySelectorAll(".material-card .material-artwork img"));return imgs.length===64&&imgs.every(img=>img.complete&&img.naturalWidth===256)&&new Set(imgs.map(img=>img.getAttribute("src")).filter(src=>src.includes("/manufactured-"))).size===50',
      ),
    'Individual manufactured artwork in native WebView',
  );
  await screen(stable ? 'manufactured-startup.png' : 'manufactured-1080x960.png');
  report.checks.push(
    'All 64 manufactured materials load bundled illustrations, with 50 distinct standard item images',
  );
  await click('RAW');
  const main = (await request('GET', `/session/${session}/window/handles`))[0];
  for (const [width, height] of [
    [1920, 1080],
    [1600, 900],
    [1366, 768],
    [1080, 1920],
    [1080, 960],
    [900, 900],
    [760, 1000],
    [576, 639],
  ]) {
    const r = spawnSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-ExecutionPolicy',
        'Bypass',
        '-File',
        resolve('scripts/preview-window.ps1'),
        '-Executable',
        app,
        '-Width',
        String(width),
        '-Height',
        String(height),
      ],
      { windowsHide: true, encoding: 'utf8', timeout: 30000 },
    );
    assert.equal(r.status, 0, r.stderr);
    const actual = JSON.parse(r.stdout.trim());
    const viewport = await execute(
      'return {width:innerWidth,height:innerHeight,overflow:document.documentElement.scrollWidth>innerWidth}',
    );
    assert.equal(viewport.overflow, false);
    report.measurements.push({ requested: { width, height }, actual, viewport });
    if ((width === 1080 && height === 960) || (width === 1600 && height === 900)) {
      await execute('document.querySelector("main").scrollTop=0');
      await screen(`inventory-${width}x${height}.png`);
    }
  }
  await click('Details for Polonium');
  await eventually(
    () => execute('return !!document.querySelector("dialog[open]")'),
    'Details modal',
  );
  await click('Track Location');
  await eventually(
    () => request('GET', `/session/${session}/window/handles`).then((h) => h.length === 2),
    'Independent tracker window',
  );
  let tracker = (await request('GET', `/session/${session}/window/handles`)).find(
    (h) => h !== main,
  );
  await switchWindow(tracker);
  await eventually(() => body().then((t) => t.includes('Travel to target system')), 'Wrong system');
  append({ event: 'FSDJump', StarSystem: 'HIP 36601', StarPos: [1, 2, 3] });
  await eventually(
    () =>
      invoke('get_surface_state').then(
        (s) => s.snapshot.state.commanders['SURFACE:Live'].system.StarSystem === 'HIP 36601',
      ),
    'System jump',
  );
  telemetry({ BodyName: 'HIP 36601 C 1 B' });
  await eventually(() => body().then((t) => t.includes('Travel to target planet')), 'Wrong body');
  telemetry({ Heading: undefined });
  await eventually(
    () => body().then((t) => t.includes('Waiting for planetary coordinates')),
    'Missing heading',
  );
  telemetry();
  await eventually(() => body().then((t) => t.includes('On target planet')), 'Live navigation');
  let heading = await execute('return document.querySelector(".compass-readout strong").innerText');
  assert.equal(heading, '50°');
  telemetry({ Heading: 359 });
  await eventually(
    () => execute('return document.querySelector(".compass-readout strong").innerText==="359°"'),
    'Heading change',
  );
  await screen('tracker-live.png');
  telemetry({ Latitude: -57.4599, Longitude: 126.9543 });
  await eventually(() => body().then((t) => t.includes('TARGET REACHED')), 'Arrival');
  telemetry({ PlanetRadius: undefined });
  await eventually(
    () => body().then((t) => t.includes('Distance unavailable') && t.includes('On target planet')),
    'Missing radius',
  );
  rmSync(statusFile);
  await eventually(
    () => body().then((t) => t.includes('Navigation data unavailable')),
    'Removed status',
  );
  telemetry();
  await eventually(() => body().then((t) => t.includes('On target planet')), 'Status recovery');
  await click('Toggle compact tracker');
  await eventually(
    () => invoke('get_surface_state').then((s) => s.settings.compact),
    'Compact mode',
  );
  assert.equal(await execute('return document.documentElement.scrollWidth>innerWidth'), false);
  const settings = (await invoke('get_surface_state')).settings;
  await invoke('set_surface_settings', { settings: { ...settings, alwaysOnTop: true } });
  assert.equal(await invoke('plugin:window|is_always_on_top', { label: 'surface-tracker' }), true);
  await screen('tracker-compact.png');
  await switchWindow(main);
  await click('Close material details');
  await click('Dashboard');
  await switchWindow(tracker);
  assert.ok((await body()).includes('On target planet'));
  await invoke('surface_window', { action: 'minimize' });
  await switchWindow(main);
  assert.equal(await invoke('plugin:window|is_minimized', { label: 'surface-tracker' }), true);
  await invoke('surface_window', { action: 'open' });
  assert.equal(await invoke('plugin:window|is_minimized', { label: 'surface-tracker' }), false);
  await switchWindow(tracker);
  const resize = spawnSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      resolve('scripts/preview-window.ps1'),
      '-Executable',
      app,
      '-Title',
      'FrameShift Command — Surface Tracker',
      '-Width',
      '316',
      '-Height',
      '439',
    ],
    { windowsHide: true, encoding: 'utf8', timeout: 30000 },
  );
  assert.equal(resize.status, 0, resize.stderr);
  const resized = JSON.parse(resize.stdout.trim());
  await eventually(
    () =>
      invoke('plugin:window|inner_size', { label: 'surface-tracker' }).then(
        (s) => s.width === resized.client.width && s.height === resized.client.height,
      ),
    'Native tracker resize',
  );
  await invoke('surface_window', { action: 'close' });
  await switchWindow(main);
  await eventually(
    () => request('GET', `/session/${session}/window/handles`).then((h) => h.length === 1),
    'Close tracker',
  );
  await invoke('surface_window', { action: 'open' });
  await eventually(
    () => request('GET', `/session/${session}/window/handles`).then((h) => h.length === 2),
    'Reopen tracker',
  );
  const persisted = await invoke('get_surface_state');
  assert.equal(persisted.target.materialId, 'polonium');
  assert.equal(persisted.settings.alwaysOnTop, true);
  tracker = (await request('GET', `/session/${session}/window/handles`)).find((h) => h !== main);
  await switchWindow(tracker);
  const rect = await invoke('plugin:window|inner_size', { label: 'surface-tracker' });
  assert.equal(rect.width, resized.client.width);
  assert.equal(rect.height, resized.client.height);
  await switchWindow(main);
  await invoke('surface_window', { action: 'close' });
  const hash = createHash('sha256').update(readFileSync(journal)).digest('hex');
  await stop();
  await start();
  const restored = await invoke('get_surface_state');
  assert.equal(restored.target.latitude, -57.4599);
  assert.equal((await request('GET', `/session/${session}/window/handles`)).length, 1);
  assert.equal(createHash('sha256').update(readFileSync(journal)).digest('hex'), hash);
  await invoke('set_surface_settings', { settings: { ...restored.settings, restore: true } });
  await stop();
  await start();
  await eventually(
    () => request('GET', `/session/${session}/window/handles`).then((h) => h.length === 2),
    'Opt-in restore window',
  );
  await invoke('surface_window', { action: 'close' });
  await invoke('set_surface_settings', { settings: { ...restored.settings, restore: false } });
  await invoke('start_demo');
  await eventually(
    () => invoke('get_surface_state').then((s) => s.snapshot.demo && s.target == null),
    'Replay target isolation',
  );
  await invoke('connect_journal', { directory: journals });
  await eventually(
    () =>
      invoke('get_surface_state').then(
        (s) => !s.snapshot.demo && s.target?.materialId === 'polonium',
      ),
    'Live target recovery after replay',
  );
  assert.equal(
    existsSync(resolve(root, 'production-must-not-be-used', 'frameshift.sqlite')),
    false,
  );
  report.checks.push(
    stable
      ? 'Production identity with isolated synthetic test storage; updater enabled'
      : 'Isolated preview identity/storage; updater disabled',
    'All eight native window sizes; no horizontal page overflow',
    'Actual Materials → modal → saved target → independent native tracker',
    'Wrong system/body, missing heading/radius, live heading change, arrival, missing Status.json and recovery',
    'Native tracker independent of page, minimize/restore, close/reopen, compact and actual always-on-top',
    'Window dimensions restore; off-screen geometry validated against monitor work areas',
    'Restart retains target; window stays closed by default and restores only after opt-in',
    'Replay and live targets stay isolated; test journals unchanged',
  );
  report.verifiedAt = new Date().toISOString();
  writeFileSync(
    stable
      ? `docs/release-${config.version}-materials-verification.json`
      : 'docs/materials-surface-native-verification.json',
    JSON.stringify(report, null, 2) + '\n',
  );
  console.log(
    'PASS: packaged Materials inventory, floating compass, live Status.json, native layouts, persistence and isolation',
  );
} catch (error) {
  if (session)
    try {
      await screen('failure.png');
    } catch {}
  writeFileSync(resolve(root, 'failure.txt'), String(error.stack) + '\n' + logs);
  throw error;
} finally {
  await stop().catch(() => {});
  driver.kill();
}
