import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import { systemSnapshot, systemReport, systemSpanshReport } from '../tests/system-fixture.mjs';

// Packaged native UI, real Tauri commands, SQLite cache and synthetic journals only.
const app = resolve(
  process.env.SYSTEM_TEST_APP || '.tools/system-preview/FrameShift-Command-System-Preview.exe',
);
const root = resolve('.tools/system-intelligence-native-' + Date.now()),
  journals = resolve(root, 'journals'),
  shots = resolve('docs/screenshots/system-search/native');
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
const original = readFileSync(journal);
const driver = spawn(
  process.env.TAURI_DRIVER || 'F:\\AI Tools\\Creator\\.tools\\cargo\\bin\\tauri-driver.exe',
  [
    '--port',
    '4491',
    '--native-port',
    '4492',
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
  const r = await fetch('http://127.0.0.1:4491' + path, {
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
      'const done=arguments[arguments.length-1];Promise.all(Array.from(document.querySelectorAll(".sys-console img")).map(e=>e.decode().catch(()=>{}))).then(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))));',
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
function seedCache(path) {
  const db = new DatabaseSync(path);
  const insert = db.prepare(
    'INSERT OR REPLACE INTO external_cache(key,provider,retrieved,expires,data) VALUES(?,?,?,?,?)',
  );
  const put = (key, report) =>
    insert.run(
      key,
      report.provider,
      report.retrieved_at,
      report.expires_at,
      JSON.stringify(report),
    );
  for (const name of ['Karama', 'Sirius'])
    for (const kind of ['system', 'stations', 'bodies', 'factions'])
      for (const radius of [50, 100])
        put(`EDSM:${kind}:${name}:${radius}`, systemReport(kind, name));
  const core = (kind, extra = {}) => ({
    kind,
    system: 'Karama',
    radius: 100,
    category: '',
    state: '',
    allegiances: [],
    mineral: '',
    large_pad: false,
    exclude_planetary: false,
    exclude_permit: false,
    page: 0,
    ...extra,
  });
  for (const services of [[], ['raw'], ['materialtrader']]) {
    const q = core('services', {
      state: 'All',
      ...(services.length ? { services } : {}),
      service_match: 'all',
      pad: 'Any',
    });
    put('Spansh:' + JSON.stringify(q), systemSpanshReport(q));
  }
  const q = core('intelligence', { state: 'All', service_match: 'all', pad: 'Any' });
  put('Spansh:' + JSON.stringify(q), systemSpanshReport(q));
  const catalog = JSON.parse(readFileSync('data/catalog.json'));
  for (const module of catalog.modules.filter((m) => m.group === 'fsd' && !m.preEngineered))
    for (const pad of ['M', 'L', 'Any']) {
      const q = core('outfitting', {
        module_id: module.id,
        ...(pad !== 'Any' ? { pad } : {}),
        large_pad: pad === 'L',
      });
      const r = systemSpanshReport(q);
      r.data.results[0].module = {
        ed_symbol: module.symbol,
        class: module.class,
        rating: module.rating,
      };
      put('Spansh:' + JSON.stringify(q), r);
    }
  // Deterministic cache-only native acceptance: any unseeded background query is
  // throttled rather than sending synthetic Commander/system data to a provider.
  const pref = db.prepare('INSERT OR REPLACE INTO preferences(key,data) VALUES(?,?)');
  pref.run('external_opt_in', 'true');
  pref.run('spansh_opt_in', 'true');
  pref.run('spansh_last_request', JSON.stringify(Date.now() + 86400000));
  db.close();
}
try {
  await eventually(() => fetch('http://127.0.0.1:4491/status').then((r) => r.ok), 'Driver');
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
  await eventually(() => has(c.name), 'Restarted import');
  await click('Live Galaxy', '.sidebar button');
  await eventually(() => has('Karama 1'), 'Cached body details');
  for (const destination of ['Dashboard', 'Materials', 'Ships & Builds']) {
    await click(destination, '.sidebar button');
    const elapsed = await request('POST', `/session/${session}/execute/async`, {
      script: `const done=arguments[arguments.length-1],start=performance.now();document.querySelector('.sidebar button[aria-label="Live Galaxy"]').click();requestAnimationFrame(()=>requestAnimationFrame(()=>done(performance.now()-start)));`,
      args: [],
    });
    assert.ok(elapsed < 1000, `${destination} → System Search exceeded 1s: ${elapsed}ms`);
    tabSwitches.push({ from: destination, milliseconds: Math.round(elapsed) });
  }
  console.log('Native tab switching with 1,000 visited systems: ' + JSON.stringify(tabSwitches));
  await capture('main-page');
  await click('Search Systems');
  await eventually(
    () =>
      execute(
        `return document.querySelectorAll(".sys-result").length===20 && !!document.querySelector('.sys-result[aria-label="Inspect system Sirius"]')`,
      ),
    'Nearby cache',
  );
  await click('Inspect system Sirius');
  await eventually(
    () =>
      execute(
        'return document.querySelector(".sys-selected-banner")?.textContent.includes("Sirius")&&document.querySelector(".sys-body-list")?.textContent.includes("Sirius 1")',
      ),
    'Selected system',
  );
  await capture('selected-system');
  await click('Details for Synthetic Galaxy Port');
  await capture('station-details');
  const copy = await request('POST', `/session/${session}/element`, {
    using: 'css selector',
    value: 'dialog button[aria-label="Copy system Sirius"]',
  });
  await request(
    'POST',
    `/session/${session}/element/${copy['element-6066-11e4-a52e-4f735466cecf']}/click`,
    {},
  );
  await eventually(() => has('System name copied'), 'Native clipboard');
  await click('Save station Synthetic Galaxy Port');
  await click('Close', 'dialog footer button');
  assert.equal(
    await execute('return document.activeElement?.getAttribute("aria-label")'),
    'Details for Synthetic Galaxy Port',
  );
  await click('Bookmark System');
  await mode('Saved Destinations');
  await value('Note for Sirius', 'Synthetic destination note');
  await capture('saved-destinations');
  await mode('Systems');
  await click('Synthetic Research Group');
  await capture('faction-details');
  await click('Close', 'dialog footer button');
  await execute(
    'Array.from(document.querySelectorAll(".sys-body-list button")).find(b=>b.textContent.includes("Sirius 1")).click()',
  );
  await capture('body-details');
  await click('Close', 'dialog footer button');
  await click('Clear filters', '.sys-toolbar button');
  await mode('Stations & Services');
  await click('Search Stations');
  await eventually(
    () => execute('return document.querySelectorAll(".sys-result").length===2'),
    'Service cache',
  );
  await capture('stations-services');
  await mode('Outfitting');
  await capture('outfitting');
  await click('Ships & Builds', '.sidebar button');
  await click('Build Planner', '.studio-tabs button');
  await value('Build preset', 'Trading');
  await value('Build name', 'Native System Search Draft');
  await click('Configure Frame shift drive');
  await click('Find Where To Buy');
  await eventually(
    () =>
      execute(
        `return document.querySelector('[aria-label="System Search workflow"]')?.value==="Outfitting"&&document.querySelectorAll(".component-table tbody tr").length===1`,
      ),
    'Exact component',
  );
  await capture('builder-outfitting-handoff');
  await click('Find nearest', '.component-table button');
  await eventually(
    () =>
      execute(
        'return document.querySelector(".component-seller")?.textContent.includes("Synthetic Galaxy Port")',
      ),
    'Native seller cache',
  );
  await click('View Seller Reports');
  assert.ok(await has('Observation'));
  await click('Close', 'dialog footer button');
  await click('Return to Ships & Builds');
  assert.equal(
    await execute(`return document.querySelector('[aria-label="Build name"]').value`),
    'Native System Search Draft',
  );
  assert.ok(await execute('return !!document.querySelector("dialog[open]")'));
  await click('Cancel', 'dialog footer button');
  checks.push(
    'Production-derived preview identity and updater isolation; synthetic journal import; real Tauri/SQLite cached system/station/faction/body/seller commands; nearby pagination; exact module identity and pad handoff; draft preserved on return; real native clipboard and dialog focus return',
  );
  await click('Live Galaxy', '.sidebar button');
  await mode('Systems');
  await value('Search systems', 'Karama');
  await click('Search Systems');
  await eventually(
    () => execute('return document.querySelectorAll(".sys-result").length===1'),
    'Exact system',
  );
  append({ ...c.system, event: 'Location', Population: 999999, Docked: false });
  await eventually(
    () =>
      execute(
        'return document.querySelector(".sys-selected-banner")?.textContent.includes("999,999")',
      ),
    'Live journal system facts',
  );
  for (const [w, h] of [
    [1600, 900],
    [1366, 768],
    [900, 900],
    [760, 1000],
    [560, 600],
  ]) {
    await resize(w, h);
    await click('Details for Synthetic Galaxy Port');
    await resize(w, h);
    await click('Close', 'dialog footer button');
  }
  await stop();
  await start();
  await click('Live Galaxy', '.sidebar button');
  await mode('Saved Destinations');
  await value('Search systems', '');
  assert.ok(
    await execute(
      `return document.querySelector('[aria-label="Note for Sirius"]')?.value==="Synthetic destination note"`,
    ),
  );
  await capture('saved-after-restart');
  await invoke('start_demo');
  await eventually(() => has('external searches are disabled'), 'Replay');
  await mode('Saved Destinations');
  assert.equal(await execute('return document.querySelectorAll(".sys-saved-row").length'), 0);
  await assert.rejects(
    () => invoke('query_galaxy', { kind: 'system', system: 'Karama', radius: 100, refresh: false }),
    /replay/i,
  );
  await assert.rejects(
    () =>
      invoke('query_spansh', {
        search: { kind: 'intelligence', system: 'Karama', radius: 100 },
        refresh: false,
      }),
    /replay/i,
  );
  assert.ok(readFileSync(journal).subarray(0, original.length).equals(original));
  assert.ok(!existsSync(resolve(root, 'production-must-not-be-used', 'frameshift.sqlite')));
  checks.push(
    'Live journal facts refresh while browsing; eight actual outer/client sizes with centered bounded dialogs and visible actions; bookmarks/notes survive native restart; replay bookmarks isolated and external commands rejected; original fixture bytes unchanged except explicit QA append; production data sentinel untouched',
  );
  writeFileSync(
    'docs/system-search-native-verification.json',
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
  console.log('PASS: ' + checks.join('; '));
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
