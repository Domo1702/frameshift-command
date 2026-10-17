import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import { systemSnapshot } from '../tests/system-fixture.mjs';
import { hgeReport } from '../tests/hge-fixture.mjs';

// Packaged native UI, real Tauri commands, SQLite cache and synthetic journals only.
const app = resolve(
  process.env.HGE_TEST_APP || '.tools/hge-preview/FrameShift-Command-HGE-Preview.exe',
);
const root = resolve('.tools/hge-operations-native-' + Date.now()),
  journals = resolve(root, 'journals'),
  shots = resolve('docs/screenshots/hge-operations/native');
mkdirSync(journals, { recursive: true });
mkdirSync(shots, { recursive: true });
const snapshot = systemSnapshot(),
  c = snapshot.state.commanders[snapshot.state.active];
const journal = resolve(journals, 'Journal.SyntheticGalaxy.log');
let tick = 0;
const append = (e) =>
  appendFileSync(
    journal,
    JSON.stringify({ timestamp: new Date(Date.now() + tick++).toISOString(), ...e }) + '\n',
  );
append({ event: 'Fileheader', gameversion: '4.0', Odyssey: true });
append({
  event: 'LoadGame',
  FID: 'SYSTEM-QA',
  Commander: c.name,
  ShipID: 20,
  Ship: 'Krait_MkII',
  Credits: 100000000,
});
for (let i = 0; i < 1000; i++)
  append({
    event: 'FSDJump',
    StarSystem: `Synthetic History ${i}`,
    StarPos: [(i % 50) + 1, Math.floor(i / 50), 0],
    SystemAddress: 10000 + i,
  });
append({ ...c.system, event: 'Location', Docked: false });
for (const ship of Object.values(c.ships)) append({ ...ship, event: 'Loadout' });
append({ ...c.ships['20'], event: 'Loadout' });
append({ event: 'StoredModules', Items: c.stored_modules });
append({ ...c.companion.StationLocation, event: 'Docked' });

const signal = (name, remaining) =>
  append({
    event: 'FSSSignalDiscovered',
    SignalName: name,
    USSType: '$USS_Type_VeryValuableSalvage;',
    SystemAddress: c.system.SystemAddress,
    ThreatLevel: 0,
    SpawningFaction: 'Synthetic Independent Faction',
    ...(remaining == null ? {} : { TimeRemaining: remaining }),
  });
signal('Synthetic known HGE', 1800);
signal('Synthetic unknown HGE');
append({
  event: 'FSSSignalDiscovered',
  timestamp: new Date(Date.now() - 120000).toISOString(),
  SignalName: 'Synthetic expired HGE',
  USSType: '$USS_Type_VeryValuableSalvage;',
  SystemAddress: c.system.SystemAddress,
  TimeRemaining: 30,
});
const original = readFileSync(journal);
const driver = spawn(
  process.env.TAURI_DRIVER || 'F:\\AI Tools\\Creator\\.tools\\cargo\\bin\\tauri-driver.exe',
  [
    '--port',
    '4493',
    '--native-port',
    '4494',
    '--native-driver',
    process.env.EDGE_DRIVER || 'F:\\AI Tools\\Creator\\.tools\\edgedriver\\msedgedriver.exe',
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
  const r = await fetch('http://127.0.0.1:4493' + path, {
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
const has = (text) => execute('return document.body.innerText.includes(arguments[0])', [text]);
async function click(label, selector = 'button') {
  const element = await execute(
    'const e=Array.from(document.querySelectorAll(arguments[1])).find(e=>e.textContent.trim()===arguments[0]||e.getAttribute("aria-label")===arguments[0]);if(!e)throw Error("Missing "+arguments[0]);e.scrollIntoView({block:"center",inline:"nearest"});return e;',
    [label, selector],
  );
  await request(
    'POST',
    `/session/${session}/element/${element['element-6066-11e4-a52e-4f735466cecf']}/click`,
    {},
  );
}
const value = (label, value) =>
  execute(
    'const e=document.querySelector(`[aria-label="${arguments[0]}"]`);if(!e)throw Error("Missing "+arguments[0]);Object.getOwnPropertyDescriptor(e instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype,"value").set.call(e,String(arguments[1]));e.dispatchEvent(new Event("input",{bubbles:true}));e.dispatchEvent(new Event("change",{bubbles:true}));',
    [label, value],
  );
const mode = (name) => value('System Search workflow', name);
const checks = [],
  tabSwitches = [],
  measurements = [];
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
  await eventually(
    () => execute('return !!window.__TAURI_INTERNALS__&&!!document.querySelector("nav")'),
    'Startup',
  );
}
async function stop() {
  if (session) {
    await request('DELETE', `/session/${session}`);
    session = undefined;
  }
}
async function paint() {
  await request('POST', `/session/${session}/execute/async`, {
    script:
      'const done=arguments[arguments.length-1];Promise.all(Array.from(document.querySelectorAll(".hge-operations img")).map(e=>e.decode().catch(()=>{}))).then(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))));',
    args: [],
  });
}
async function resize(width, height, name) {
  const args = [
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
  ];
  const r = spawnSync('powershell.exe', args, { encoding: 'utf8', windowsHide: true });
  if (r.status) throw Error(r.stderr);
  await pause(180);
  await paint();
  const geometry = await execute(
    'return {width:innerWidth,height:innerHeight,overflow:document.documentElement.scrollWidth>innerWidth}',
  );
  assert.equal(geometry.overflow, false, `${name} ${width} overflow`);
  const modal = await execute(
    'const d=document.querySelector("dialog[open]");if(!d)return null;const r=d.getBoundingClientRect(),f=d.querySelector("footer")?.getBoundingClientRect();return {centered:Math.abs(r.x+r.width/2-document.documentElement.clientWidth/2)<2&&Math.abs(r.y+r.height/2-innerHeight/2)<2,footerVisible:!f||f.bottom<=innerHeight,within:r.left>=0&&r.right<=innerWidth}',
  );
  if (modal) {
    assert.ok(modal.centered);
    assert.ok(modal.footerVisible);
    assert.ok(modal.within);
  }
  if (name) {
    await execute('window.scrollTo(0,0);document.querySelector(".workspace main")?.scrollTo(0,0)');
    await pause(80);
    const s = spawnSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-ExecutionPolicy',
        'Bypass',
        '-File',
        resolve('scripts/preview-window.ps1'),
        '-Executable',
        app,
        '-Screenshot',
        resolve(shots, `${name}-${width}x${height}.png`),
      ],
      { encoding: 'utf8', windowsHide: true },
    );
    if (s.status) throw Error(s.stderr);
  }
  measurements.push({
    view: name,
    requestedOuter: { width, height },
    nativeBounds: JSON.parse(r.stdout),
    client: geometry,
    modal,
  });
}
async function capture(name) {
  for (const [w, h] of [
    [1200, 960],
    [1080, 960],
    [1920, 1080],
  ])
    await resize(w, h, name);
  await resize(1200, 960);
}

const query = (radius = 100, page = 0) => ({
  kind: 'hge',
  system: 'Karama',
  radius,
  category: 'All',
  state: 'Outbreak',
  allegiances: ['Independent', 'Alliance'],
  mineral: 'Pharmaceutical Isolators',
  large_pad: false,
  exclude_planetary: false,
  exclude_permit: true,
  page,
});
function seedCache(path) {
  const db = new DatabaseSync(path);
  const insert = db.prepare(
    'INSERT OR REPLACE INTO external_cache(key,provider,retrieved,expires,data) VALUES(?,?,?,?,?)',
  );
  for (const radius of [100, 250, 500, 1000, 5000])
    for (let page = 0; page < 3; page++) {
      const q = query(radius, page),
        r = hgeReport(q);
      insert.run(
        'Spansh:' + JSON.stringify(q),
        r.provider,
        r.retrieved_at,
        r.expires_at,
        JSON.stringify(r),
      );
    }
  const pref = db.prepare('INSERT OR REPLACE INTO preferences(key,data) VALUES(?,?)');
  pref.run('external_opt_in', 'false');
  pref.run('spansh_opt_in', 'true');
  pref.run('arrival_alerts', 'false');
  pref.run('spansh_last_request', JSON.stringify(Date.now() + 86400000));
  db.close();
}
const count = (selector) =>
  execute('return document.querySelectorAll(arguments[0]).length', [selector]);
async function hge() {
  await click('HGE Finder', '.sidebar button');
  await eventually(() => count('.hge-hero'), 'HGE page');
}
async function cardDetails() {
  await click('View details for Synthetic Candidate 1');
  await eventually(() => count('dialog[open]'), 'Candidate details');
}
try {
  await eventually(() => fetch('http://127.0.0.1:4493/status').then((r) => r.ok), 'Driver');
  await start();
  const info = await invoke('get_build_info');
  assert.equal(info.identifier, 'com.frameshift.command.system-preview');
  assert.equal(
    info.version,
    JSON.parse(readFileSync('src-tauri/tauri.system-preview.conf.json')).version,
  );
  assert.equal(info.preview, true);
  assert.equal(info.updatesEnabled, false);
  await invoke('connect_journal', { directory: journals });
  await eventually(() => has(c.name), 'Synthetic import');
  const diagnostic = await invoke('diagnostics');
  assert.ok(diagnostic.database_path.toLowerCase().startsWith(root.toLowerCase()));
  await stop();
  seedCache(diagnostic.database_path);
  await start();
  await hge();
  assert.equal(await count('.hge-signal'), 2);
  assert.ok(await has('Lifetime unknown'));
  await click('Search', '.hge-search button');
  await eventually(async () => (await count('.hge-candidate')) === 4, 'Cached candidate search');
  assert.ok(await has('Synthetic Independent Faction'));
  await capture('operations');
  await cardDetails();
  await capture('candidate-details');
  assert.ok(await has('Matching faction conditions'));
  await click('Copy system Synthetic Candidate 1', 'dialog button');
  await eventually(() => has('System name copied'), 'Native clipboard feedback');
  const clipboard = spawnSync('powershell.exe', ['-NoProfile', '-Command', 'Get-Clipboard'], {
    encoding: 'utf8',
    windowsHide: true,
  });
  assert.equal(clipboard.stdout.trim(), 'Synthetic Candidate 1');
  await click('Close', 'dialog footer button');
  assert.equal(
    await execute('return document.activeElement?.getAttribute("aria-label")'),
    'View details for Synthetic Candidate 1',
  );
  await click('Details for HGE signal 1');
  const expiry = await execute(
    'return Array.from(document.querySelectorAll("dialog dd"))[5].textContent',
  );
  await capture('signal-details');
  await click('Close', 'dialog footer button');
  for (const destination of ['Dashboard', 'Materials', 'Ships & Builds', 'Live Galaxy']) {
    await click(destination, '.sidebar button');
    const elapsed = await request('POST', `/session/${session}/execute/async`, {
      script: `const done=arguments[arguments.length-1],start=performance.now();document.querySelector('.sidebar button[aria-label="HGE Finder"]').click();requestAnimationFrame(()=>requestAnimationFrame(()=>done(performance.now()-start)));`,
      args: [],
    });
    assert.ok(elapsed < 1000, `${destination} → HGE exceeded 1s: ${elapsed}ms`);
    tabSwitches.push({ from: destination, milliseconds: Math.round(elapsed) });
    if (destination === 'Live Galaxy') {
      const systemTime = await request('POST', `/session/${session}/execute/async`, {
        script: `const done=arguments[arguments.length-1],start=performance.now();document.querySelector('.sidebar button[aria-label="Live Galaxy"]').click();requestAnimationFrame(()=>requestAnimationFrame(()=>done(performance.now()-start)));`,
        args: [],
      });
      assert.ok(systemTime < 1000);
      tabSwitches.push({ from: 'HGE to System Search', milliseconds: Math.round(systemTime) });
      await hge();
    }
  }
  await value('Predicted HGE Candidates radius', '500');
  await click('Search', '.hge-search button');
  await eventually(() => has('500 LY · Pharmaceutical'), '500 LY search');
  await value('Sort HGE candidates', 'distance');
  await click('Next HGE cards');
  assert.ok(await has('Synthetic Candidate 5'));
  await click('Next provider page');
  await eventually(() => has('Synthetic Candidate 51'), 'Provider pagination');
  await value('Predicted HGE Candidates radius', '100');
  await click('Search', '.hge-search button');
  await eventually(() => has('Synthetic Candidate 1'), '100 LY search');
  for (const [w, h] of [
    [1600, 900],
    [1366, 768],
    [900, 900],
    [760, 1000],
    [560, 600],
  ]) {
    await resize(w, h, 'operations');
    await cardDetails();
    await resize(w, h, 'candidate-details');
    await click('Close', 'dialog footer button');
  }
  await resize(1200, 960);
  await value('Predicted HGE Candidates radius', '500');
  await stop();
  await start();
  await hge();
  assert.equal(
    await execute(
      `return document.querySelector('[aria-label="Predicted HGE Candidates radius"]').value`,
    ),
    '500',
  );
  await click('Details for HGE signal 1');
  assert.equal(
    await execute('return Array.from(document.querySelectorAll("dialog dd"))[5].textContent'),
    expiry,
  );
  await click('Close', 'dialog footer button');
  // Real journal watcher, not frontend fixture injection.
  signal('New synthetic discovery', 12);
  await eventually(async () => (await count('.hge-signal')) === 3, 'Live journal discovery');
  await eventually(
    async () => (await count('.hge-signal')) === 2,
    'Original 12 second lifetime expiry',
    20000,
  );
  await execute('document.querySelector(".hge-confirmed input").click()');
  assert.equal(await count('.hge-signal'), 4);
  assert.ok(await has('Expired'));
  append({
    event: 'FSDJump',
    StarSystem: 'Synthetic next visit',
    SystemAddress: 9990001,
    StarPos: [1, 2, 3],
  });
  await eventually(async () => (await count('.hge-signal')) === 0, 'Jump clears active signals');
  assert.ok(await has('No confirmed HGE recorded'));
  await capture('jump-empty');
  await invoke('start_demo');
  await eventually(() => has('Simulated replay'), 'Replay HGE');
  assert.equal(await count('.hge-signal.is-confirmed'), 0);
  assert.equal(await count('.hge-candidate'), 0);
  await assert.rejects(
    () => invoke('query_spansh', { search: query(), refresh: false }),
    /replay/i,
  );
  assert.ok(readFileSync(journal).subarray(0, original.length).equals(original));
  assert.ok(!existsSync(resolve(root, 'production-must-not-be-used', 'frameshift.sqlite')));
  checks.push(
    'Real journal filtering/expiry/unknown lifetime; original expiry survives native restart; native clipboard verified; modal focus restored; cached HGE pagination/radii; all eight native outer/client sizes; real watcher discovery and expiry; active signals clear on jump; replay external command rejected and sessions isolated; production data sentinel untouched; synthetic journal originals preserved',
  );
  writeFileSync(
    'docs/hge-operations-native-verification.json',
    JSON.stringify(
      {
        version: info.version,
        identity: info.identifier,
        verifiedAt: new Date().toISOString(),
        cacheOnlyAcceptance: true,
        historySize: 1000,
        tabSwitches,
        checks,
        measurements,
      },
      null,
      2,
    ) + '\n',
  );
  console.log('PASS: ' + checks.join('; ') + '\nPerformance ' + JSON.stringify(tabSwitches));
} catch (e) {
  console.error(e.stack);
  console.error(logs.slice(-1200));
  if (session)
    try {
      console.error((await execute('return document.body.innerText')).slice(-3000));
      writeFileSync(
        resolve(root, 'failure.png'),
        Buffer.from(await request('GET', `/session/${session}/screenshot`), 'base64'),
      );
    } catch {}
  process.exitCode = 1;
} finally {
  try {
    await stop();
  } catch {}
  driver.kill();
}
