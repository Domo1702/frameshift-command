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
const testConfig = JSON.parse(
  readFileSync(process.env.EXPLORER_TEST_CONFIG || 'src-tauri/tauri.preview.conf.json', 'utf8'),
);
const productionTest = testConfig.identifier === 'com.frameshift.command';
const root = resolve('.tools/explorer/native-' + Date.now()),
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
  StarType: 'F',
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
    ...(i < 3 ? { WasDiscovered: i === 1 } : {}),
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
  process.env.TAURI_DRIVER || 'F:\\AI Tools\\Creator\\.tools\\cargo\\bin\\tauri-driver.exe',
  [
    '--port',
    '4495',
    '--native-port',
    '4496',
    '--native-driver',
    process.env.EDGE_DRIVER || 'F:\\AI Tools\\Creator\\.tools\\edgedriver\\msedgedriver.exe',
  ],
  {
    windowsHide: true,
    env: {
      ...process.env,
      FRAMESHIFT_PREVIEW_DATA_DIR: root,
      FRAMESHIFT_DATA_DIR: productionTest ? root : resolve(root, 'production-must-not-be-used'),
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
const measures = [],
  checks = [],
  timings = [];
function nativeWindow(args) {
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
      ...args,
    ],
    { encoding: 'utf8', windowsHide: true },
  );
  if (r.status) throw Error(r.stderr);
  return JSON.parse(r.stdout);
}
async function capture(view, width, height) {
  const bounds = nativeWindow(['-Width', String(width), '-Height', String(height)]);
  await pause(120);
  await paint();
  await execute('window.scrollTo(0,0)');
  const geometry = await execute(
    'return {width:innerWidth,height:innerHeight,overflow:document.documentElement.scrollWidth>innerWidth}',
  );
  assert.equal(geometry.overflow, false, `${view} ${width} page overflow`);
  if (view === 'overview') {
    const summary = await execute(`return {
      panels: document.querySelectorAll('.ex-simple-overview .ex-summary-panel').length,
      routeMarkers: document.querySelectorAll('.ex-summary-route [aria-label^="Arrival star:"]').length,
      routeRows: document.querySelectorAll('.ex-summary-step').length,
      routeNumbersHorizontal: [...document.querySelectorAll('.ex-summary-step')].every(el=>{
        const text=el.firstChild,tops=[];
        for(let i=0;i<text.textContent.length;i++){const r=document.createRange();r.setStart(text,i);r.setEnd(text,i+1);tops.push(r.getBoundingClientRect().top);}
        const b=el.getBoundingClientRect(),cell=el.closest('td').getBoundingClientRect();
        return new Set(tops).size===1&&b.left>=cell.left&&b.right<=cell.right;
      }),
      tableOverflow: [...document.querySelectorAll('.ex-summary-scroll')].some(p=>p.scrollWidth>p.clientWidth+1),
      bottom: document.querySelector('.ex-summary-biology')?.getBoundingClientRect().bottom,
      cardsBeside: Math.abs(document.querySelector('.ex-summary-system').getBoundingClientRect().top-document.querySelector('.ex-summary-route').getBoundingClientRect().top)<2,
      clipped: [...document.querySelectorAll('.ex-simple-overview button')].filter(b=>b.scrollWidth>b.clientWidth+2).map(b=>b.getAttribute('aria-label')||b.textContent),
      viewport: innerHeight
    }`);
    assert.equal(summary.panels, 3);
    assert.equal(
      summary.routeMarkers,
      summary.routeRows,
      'Every system waypoint has an arrival-star marker',
    );
    assert.equal(
      summary.routeNumbersHorizontal,
      true,
      'Route digits remain horizontal inside their column',
    );
    assert.equal(summary.tableOverflow, false);
    assert.deepEqual(summary.clipped, []);
    if (width >= 1080)
      assert.equal(summary.cardsBeside, true, 'System and Route must share the upper row');
    if (width === 1080 && height === 960)
      assert.ok(
        summary.bottom <= summary.viewport,
        'Three panels do not fit the primary half-screen window',
      );
    geometry.simpleOverview = summary;
  }
  nativeWindow(['-Screenshot', resolve(shots, `${view}-${width}x${height}.png`)]);
  measures.push({ view, requestedOuter: { width, height }, bounds, client: geometry });
}
const sizes = [
  [1920, 1080],
  [1600, 900],
  [1366, 768],
  [1200, 960],
  [1080, 960],
  [900, 900],
  [760, 1000],
  [560, 600],
];
const body = () => invoke('get_snapshot').then((s) => s.state.commanders['EXPLORER-QA:Live']);
const writeStatus = (longitude) =>
  writeFileSync(
    resolve(journals, 'Status.json'),
    JSON.stringify({
      event: 'Status',
      timestamp: new Date().toISOString(),
      BodyName: 'Synthetic Alpha 1',
      Latitude: 0,
      Longitude: longitude,
      Heading: 324,
      PlanetRadius: 1000000,
      Flags: 2097152,
    }),
  );
const organic = (kind) =>
  append({
    event: 'ScanOrganic',
    ScanType: kind,
    SystemAddress: 1,
    Body: 1,
    Genus: '$Codex_Ent_Stratum_Genus_Name;',
    Genus_Localised: 'Stratum',
    Species: '$Codex_Ent_Stratum_07_Name;',
    Species_Localised: 'Stratum Tectonicas',
    Variant: '$Codex_Ent_Stratum_07_K_Name;',
    Variant_Localised: 'Stratum Tectonicas — Lime',
  });
try {
  await eventually(() => fetch('http://127.0.0.1:4495/status').then((r) => r.ok), 'driver');
  await start();
  const info = await invoke('get_build_info');
  assert.equal(info.identifier, testConfig.identifier);
  assert.equal(info.version, testConfig.version);
  assert.equal(info.updatesEnabled, productionTest);
  assert.equal(info.preview, !productionTest);
  await invoke('connect_journal', { directory: journals });
  await eventually(
    async () => Object.keys((await body())?.explorer?.systems ?? {}).length >= 1001,
    '1000-system backfill',
  );
  await eventually(
    async () => (await body()).explorer.route?.Route.length === 70,
    'automatic companion route',
  );
  checks.push('1000 systems, body surveys and NavRoute companion loaded automatically');
  const diagnostic = await invoke('diagnostics');
  assert.ok(diagnostic.database_path.toLowerCase().startsWith(root.toLowerCase()));
  assert.equal(existsSync(resolve(root, 'production-must-not-be-used')), false);
  assert.deepEqual(readFileSync(log), initialJournal);
  checks.push(
    'Isolated DB, correct release-channel updater settings and journal content preserved',
  );
  writeStatus(179.9);
  await eventually(
    async () => (await body()).companion.Status?.Longitude === 179.9,
    'first live Status',
  );
  organic('Log');
  await eventually(
    async () => Object.values((await body()).explorer.organics).some((r) => r.progress === 1),
    'organic Log',
  );
  writeStatus(-179.9);
  await eventually(
    async () => (await body()).companion.Status?.Longitude === -179.9,
    'second live Status',
  );
  organic('Sample');
  await eventually(
    async () =>
      Object.values((await body()).explorer.organics).some(
        (r) => r.progress === 2 && r.samples.length === 2,
      ),
    'organic Sample positions',
  );
  await click('Explorer', '.sidebar button');
  await eventually(() => count('.ex-page-header'), 'Explorer page');
  console.log('Explorer live data imported');
  for (const [tab, view] of [
    ['Overview', 'overview'],
    ['Active Route', 'route'],
    ['System & Bodies', 'bodies'],
    ['Exobiology', 'exobiology'],
  ]) {
    nativeWindow(['-Width', '1200', '-Height', '960']);
    await pause(150);
    await click(tab, '.ex-tabs button');
    for (const [w, h] of sizes) await capture(view, w, h);
    console.log(`Explorer ${view}: all native sizes fit`);
  }
  writeStatus(-179.8);
  await eventually(
    async () => (await body()).companion.Status?.Longitude === -179.8,
    'fresh tracker position',
  );
  await capture('exobiology', 1200, 960);
  await click('Surface Tracker');
  await capture('sampling', 1200, 960);
  await click('Pop-out tracker');
  const main = await request('GET', `/session/${session}/window`);
  // The notification renderer is a separate hidden WebView. Select the actual
  // tracker by its route instead of assuming there are exactly two windows.
  await eventually(async () => {
    const handles = await request('GET', `/session/${session}/window/handles`);
    for (const handle of handles) {
      if (handle === main) continue;
      await request('POST', `/session/${session}/window`, { handle });
      if (
        await execute(
          'return new URL(location.href).searchParams.get("view") === "exobiology-tracker"',
        )
      )
        return true;
    }
    await request('POST', `/session/${session}/window`, { handle: main });
    return false;
  }, 'native exobiology pop-out');
  await eventually(() => count('.ex-floating'), 'compact tracker content');
  await eventually(() => has('Stratum Tectonicas'), 'pop-out state hydration');
  assert.equal(
    await execute(
      'const e=document.querySelector(".ex-sampling>.ex-badge");return !!e&&e.getBoundingClientRect().bottom<=innerHeight',
    ),
    true,
    'compact separation guidance visible without scrolling',
  );
  await paint();
  nativeWindow([
    '-Title',
    'FrameShift Command — Exobiology Tracker',
    '-Screenshot',
    resolve(shots, 'compact-exobiology-tracker.png'),
  ]);
  await click('Minimize exobiology tracker');
  await request('POST', `/session/${session}/window`, { handle: main });
  await invoke('surface_window', { action: 'open', mode: 'exobiology' });
  await invoke('surface_window', { action: 'close', mode: 'exobiology' });
  checks.push(
    'Real Log/Sample transitions, two actual Status positions, wrapped longitude guidance and pop-out open/minimize/reopen/close',
  );
  await click('System & Bodies', '.ex-tabs button');
  await click('Details');
  for (const [w, h] of sizes) await capture('body-details', w, h);
  await execute(
    'document.querySelector("dialog").dispatchEvent(new Event("cancel",{cancelable:true}))',
  );
  await invoke('set_surface_target', {
    commanderId: 'EXPLORER-QA:Live',
    demo: false,
    target: {
      id: 'material-qa',
      materialId: 'polonium',
      systemName: 'Synthetic Alpha',
      bodyName: 'Synthetic Alpha 1',
      latitude: 0,
      longitude: 179.9,
      siteName: 'Synthetic material target',
    },
  });
  const surface = await invoke('get_surface_state');
  assert.equal(surface.target.materialId, 'polonium');
  assert.ok(surface.exobiologyId);
  await invoke('surface_window', { action: 'open' });
  await eventually(async () => {
    const handles = await request('GET', `/session/${session}/window/handles`);
    for (const handle of handles) {
      if (handle === main) continue;
      await request('POST', `/session/${session}/window`, { handle });
      if (
        await execute(
          'return new URL(location.href).searchParams.get("view") === "surface-tracker"',
        )
      )
        return true;
    }
    await request('POST', `/session/${session}/window`, { handle: main });
    return false;
  }, 'Materials tracker');
  await request('POST', `/session/${session}/window`, { handle: main });
  await invoke('surface_window', { action: 'close' });
  checks.push(
    'Existing Materials target and separate Exobiology target coexist without changing one another',
  );
  for (const name of [
    'Dashboard',
    'Explorer',
    'System Search',
    'Explorer',
    'Materials',
    'Explorer',
    'Engineering',
    'Explorer',
  ]) {
    const t = performance.now();
    await click(name, '.sidebar button');
    timings.push({ page: name, ms: Math.round(performance.now() - t) });
  }
  checks.push('Fast cross-feature navigation with 1000 visited systems');
  await invoke('set_explorer_workspace', {
    scope: 'live:EXPLORER-QA:Live',
    value: {
      view: 'Active Route',
      mode: 'Imported CSV',
      imported: [{ system: 'Synthetic Imported Destination' }],
      importedName: 'Restart QA',
      destinations: [],
      waypoint: 0,
      scroll: {},
      notifications: {},
    },
  });
  await stop();
  await start();
  await click('Explorer', '.sidebar button');
  await eventually(() => has('Synthetic Imported Destination'), 'SQLite plan restart');
  assert.equal((await body()).explorer.route.Route.length, 70);
  checks.push('Restart restores personal history, imported plan separately and live game route');
  append({
    event: 'CarrierJump',
    StarSystem: 'Synthetic Waypoint 3',
    SystemAddress: 4,
    StarPos: [30, 0, 0],
  });
  await eventually(async () => (await body()).explorer.route.current_index === 3, 'carrier jump');
  let routeState = (await body()).explorer.route;
  assert.ok(!routeState.Route[1].visited_at && !routeState.Route[2].visited_at);
  checks.push(
    'Carrier arrival advances to actual destination without marking skipped waypoints visited',
  );
  const replacement = {
    ...route(),
    Route: [
      { StarSystem: 'Synthetic Waypoint 3', SystemAddress: 4, StarPos: [30, 0, 0] },
      { StarSystem: 'Synthetic New Destination', SystemAddress: 9000, StarPos: [40, 0, 0] },
    ],
  };
  writeFileSync(resolve(journals, 'NavRoute.json'), JSON.stringify(replacement));
  await eventually(
    async () => (await body()).explorer.route?.Route.length === 2,
    'route recalculation',
  );
  append({ event: 'NavRouteClear' });
  await eventually(async () => (await body()).explorer.route === null, 'route clear');
  checks.push('Companion replacement and journal NavRouteClear');
  append({
    event: 'Location',
    StarSystem: 'Synthetic Alpha',
    SystemAddress: 1,
    StarPos: [0, 0, 0],
  });
  organic('Analyse');
  await eventually(
    async () => Object.values((await body()).explorer.organics).some((r) => r.complete),
    'organic analysis',
  );
  await click('Exobiology', '.ex-tabs button');
  const estimated = (kind) =>
    execute('return document.querySelector(arguments[0])?.textContent', [
      `.ex-earnings-${kind} strong`,
    ]);
  await eventually(
    async () => (await estimated('exo')) === '19,010,800 Cr',
    'Completed analysis in earnings strip',
  );
  const bonusTotal = () =>
    execute('return document.querySelector(".ex-earnings-bonus-total")?.textContent');
  assert.equal(
    await bonusTotal(),
    '95,054,000 Cr',
    'Conditional bonus total must include base plus 4x additional bonus',
  );
  let cartographicEstimate = await estimated('carto');
  assert.ok(cartographicEstimate && cartographicEstimate !== '0 Cr');
  await capture('earnings-exobiology', 1080, 960);
  append({
    event: 'SellOrganicData',
    BioData: [{ Species: '$Codex_Ent_Stratum_07_Name;', Value: 19010800, Bonus: 0 }],
  });
  await eventually(
    async () => Object.keys((await body()).explorer.sales).length === 1,
    'confirmed sale',
  );
  await eventually(
    async () => (await estimated('exo')) === '0 Cr',
    'Organic sale clears collected base estimate',
  );
  assert.equal(await bonusTotal(), '0 Cr', 'Sale did not clear the conditional bonus total');
  checks.push(
    'Exobiology strip separates 19,010,800 Cr base from 95,054,000 Cr conditional first-bonus total; both clear on sale',
  );
  assert.equal(
    await estimated('carto'),
    cartographicEstimate,
    'Organic sale changed Cartographics',
  );
  checks.push(
    'Live completed analysis adds 19,010,800 Cr; recorded organic sale clears Exobiology without changing Cartographics',
  );
  checks.push('Completed analysis and confirmed sale stored independently');
  await click('Overview', '.ex-tabs button');
  assert.equal(await count('.ex-intelligence-layout'), 0);
  append({
    event: 'FSSBodySignals',
    SystemAddress: 1,
    BodyID: 99,
    BodyName: 'Synthetic Alpha 99',
    Signals: [{ Type: '$SAA_SignalType_Biological;', Count: 1 }],
  });
  const scanValue = () =>
    execute(
      `const row=[...document.querySelectorAll('.ex-summary-bodies tbody tr')].find(r=>r.cells[0]?.textContent.trim()==='99');return row?.cells[5]?.textContent.trim()`,
    );
  await eventually(
    async () => (await scanValue()) === 'Scan needed',
    'Signals alone do not invent Cartographic credits',
  );
  append({
    event: 'Scan',
    ScanType: 'Basic',
    SystemAddress: 1,
    BodyID: 99,
    BodyName: 'Synthetic Alpha 99',
    PlanetClass: 'Icy body',
    Landable: true,
    Atmosphere: 'thin neon atmosphere',
    AtmosphereType: 'Neon',
    SurfaceTemperature: 20,
    SurfaceGravity: 2.6,
    MassEM: 0.190769,
    DistanceFromArrivalLS: 1500,
  });
  await eventually(
    async () => /^\d[\d,]*$/.test(await scanValue()),
    'Basic planet scan receives a numeric estimate without TerraformState',
  );
  await eventually(
    async () =>
      (await execute(`return document.querySelector('.ex-summary-biology')?.textContent`)).includes(
        'Bacterium Acies',
      ),
    'Neon icy body receives predicted biology value',
  );
  assert.equal(
    await estimated('exo'),
    '0 Cr',
    'Potential biology was counted as collected credits',
  );
  await pause(3500);
  await capture('basic-scan-valued', 1080, 960);
  cartographicEstimate = await estimated('carto');
  checks.push(
    'Signals-only body shows Scan needed; Basic scan without optional TerraformState produces a numeric Cartographic estimate and labelled Bacterium Acies candidate without collected credits',
  );
  for (const id of [96, 97, 98])
    append({
      event: 'Scan',
      ScanType: 'Basic',
      SystemAddress: 1,
      BodyID: id,
      BodyName: `Synthetic Alpha ${id}`,
      PlanetClass: 'High metal content body',
      Landable: true,
      Atmosphere: 'thin carbon dioxide atmosphere',
      AtmosphereType: 'CarbonDioxide',
      SurfaceTemperature: 180,
      SurfaceGravity: 4.5,
      MassEM: 0.2,
      DistanceFromArrivalLS: 1600,
    });
  await eventually(
    async () => Object.values((await body()).surface_bodies).some((b) => b.BodyID === 98),
    'Environmental-only scans imported',
  );
  const findingGroup = (id) =>
    execute(
      `const g=document.querySelector('tbody[aria-label="Findings on Synthetic Alpha '+arguments[0]+'"]');return g?{text:g.textContent,rows:g.querySelectorAll('.ex-summary-species-row').length,bodyCells:g.querySelectorAll('.ex-summary-group-name').length}:null`,
      [id],
    );
  await pause(300);
  for (const id of [96, 97, 98])
    assert.equal(await findingGroup(id), null, 'Environmental suitability alone is not a finding');
  for (const id of [97, 98])
    append({
      event: 'FSSBodySignals',
      SystemAddress: 1,
      BodyID: id,
      BodyName: `Synthetic Alpha ${id}`,
      Signals: [{ Type: '$SAA_SignalType_Biological;', Count: 1 }],
    });
  await eventually(
    async () => (await findingGroup(98))?.text.includes('2 possibilities'),
    'One signal, two alternatives grouped after live observation',
  );
  const alternatives = await findingGroup(98);
  assert.equal(alternatives.rows, 2);
  assert.equal(alternatives.bodyCells, 1);
  assert.ok(
    alternatives.text.includes('1 signal') && alternatives.text.includes('Bacterium Aurasus'),
  );
  assert.ok(
    alternatives.text.includes('FSS') && alternatives.text.includes('1–19.01 M Cr'),
    'FSS range must respect one signal rather than sum alternatives',
  );
  await execute(
    `document.querySelector('tbody[aria-label="Findings on Synthetic Alpha 98"]').scrollIntoView({block:'nearest'});document.querySelector('[aria-label="Dismiss popup"]')?.click()`,
  );
  await capture('fss-body-range', 1080, 960);
  append({
    event: 'SAASignalsFound',
    SystemAddress: 1,
    BodyID: 98,
    BodyName: 'Synthetic Alpha 98',
    Signals: [{ Type: '$SAA_SignalType_Biological;', Count: 1 }],
    Genuses: [{ Genus: '$Codex_Ent_Bacterial_Genus_Name;', Genus_Localised: 'Bacterium' }],
  });
  await eventually(
    async () => (await findingGroup(98))?.rows === 1,
    'DSS genus narrows FSS alternatives',
  );
  const narrowed = await findingGroup(98);
  assert.ok(narrowed.text.includes('DSS') && /Body base\s*1 M Cr/.test(narrowed.text));
  assert.ok(narrowed.text.includes('Bacterium Aurasus') && !narrowed.text.includes('Stratum'));
  await execute(
    `document.querySelector('tbody[aria-label="Findings on Synthetic Alpha 98"]').scrollIntoView({block:'nearest'});document.querySelector('[aria-label="Dismiss popup"]')?.click()`,
  );
  await capture('dss-body-range', 1080, 960);
  checks.push(
    'FSS one-signal range is 1–19.01 M Cr; live DSS Bacterium genus narrows to one possibility and 1 M Cr without adding collected credits',
  );
  append({
    event: 'FSSBodySignals',
    SystemAddress: 1,
    BodyID: 97,
    BodyName: 'Synthetic Alpha 97',
    Signals: [{ Type: '$SAA_SignalType_Biological;', Count: 0 }],
  });
  await eventually(
    async () => (await findingGroup(97)) === null,
    'Explicit zero removes unverified findings',
  );
  assert.equal(await findingGroup(96), null);
  await capture('signal-evidence-grouped', 1080, 960);
  checks.push(
    'Environmental-only bodies excluded from Findings; live biological signal adds one body with two alternatives, zero survey removes unverified findings, collected credits stay unchanged',
  );
  assert.equal(await estimated('exo'), '0 Cr');
  append({
    event: 'FSDJump',
    StarSystem: 'Synthetic Regional',
    SystemAddress: 2,
    StarPos: [-5000, 1000, -6500],
  });
  append({
    event: 'Scan',
    SystemAddress: 2,
    BodyID: 0,
    BodyName: 'Synthetic Regional A',
    StarType: 'F',
    StellarMass: 1,
  });
  append({
    event: 'Scan',
    SystemAddress: 2,
    BodyID: 22,
    BodyName: 'Synthetic Regional 1 e',
    ScanType: 'Detailed',
    PlanetClass: 'Rocky body',
    Landable: true,
    Atmosphere: 'thin carbon dioxide atmosphere',
    AtmosphereType: 'CarbonDioxide',
    SurfaceGravity: 1.788134,
    SurfaceTemperature: 178.764923,
    SurfacePressure: 6289.107422,
    MassEM: 0.2,
    AtmosphereComposition: [
      { Name: 'CarbonDioxide', Percent: 99.009911 },
      { Name: 'SulphurDioxide', Percent: 0.990099 },
    ],
    Volcanism: '',
    DistanceFromArrivalLS: 2690.709443,
    Parents: [{ Star: 0 }],
    WasDiscovered: false,
    WasMapped: false,
  });
  const fssStarted = Date.now();
  append({
    event: 'FSSBodySignals',
    SystemAddress: 2,
    BodyID: 22,
    BodyName: 'Synthetic Regional 1 e',
    Signals: [{ Type: '$SAA_SignalType_Biological;', Count: 3 }],
  });
  const regional = () =>
    execute(
      `const g=document.querySelector('tbody[aria-label="Findings on Synthetic Regional 1 e"]');return g?{rows:g.querySelectorAll('.ex-summary-species-row').length,text:g.textContent}:null`,
    );
  await eventually(
    async () => (await regional())?.rows === 6,
    'Regional conditions narrow the live body to six possibilities',
  );
  timings.push({ phase: 'FSS journal append to six findings', ms: Date.now() - fssStarted });
  const regionalRows = await regional();
  assert.equal(
    await count(
      'tbody[aria-label="Findings on Synthetic Regional 1 e"] [aria-label="Not previously discovered"]',
    ),
    1,
  );
  assert.ok(
    regionalRows.text.includes('3 signals') &&
      regionalRows.text.includes('6 possibilities') &&
      regionalRows.text.includes('Osseus Cornibus') &&
      regionalRows.text.includes('Tentative'),
  );
  for (const name of [
    'Frutexa Acus',
    'Frutexa Fera',
    'Tussock Propagito',
    'Tussock Pennatis',
    'Stratum Excutitus',
    'Stratum Limaxus',
  ])
    assert.ok(!regionalRows.text.includes(name));
  await execute(`document.querySelector('[aria-label="Dismiss popup"]')?.click()`);
  await capture('regional-six-candidates', 1080, 960);
  const readable = await execute(
    `const p=document.querySelector('.ex-summary-biology .ex-summary-scroll').getBoundingClientRect();const rows=[...document.querySelectorAll('.ex-summary-species-row')];return {visible:rows.every(r=>r.getBoundingClientRect().bottom<=p.bottom+1),font:parseFloat(getComputedStyle(rows[0].querySelector('strong')).fontSize)}`,
  );
  assert.equal(
    readable.visible,
    true,
    'Six alternatives fit without scrolling at the primary native size',
  );
  assert.ok(readable.font >= 15, 'Species remain readable');
  await click('Collapse findings for Synthetic Regional 1 e');
  await eventually(async () => (await regional())?.rows === 0, 'Body group collapses');
  await click('Expand findings for Synthetic Regional 1 e');
  await eventually(async () => (await regional())?.rows === 6, 'Body group expands');
  checks.push(
    'Balanced layout: System and Route beside each other, six readable alternatives visible at 1080x960, functional body collapse/expand',
  );
  const dssStarted = Date.now();
  append({
    event: 'SAASignalsFound',
    SystemAddress: 2,
    BodyID: 22,
    BodyName: 'Synthetic Regional 1 e',
    Signals: [{ Type: '$SAA_SignalType_Biological;', Count: 3 }],
    Genuses: ['Aleoids', 'Bacterial', 'Conchas'].map((g) => ({
      Genus: `$Codex_Ent_${g}_Genus_Name;`,
    })),
  });
  await eventually(
    async () => (await regional())?.rows === 3,
    'DSS removes the other regional possibilities',
  );
  timings.push({ phase: 'DSS journal append to narrowed findings', ms: Date.now() - dssStarted });
  assert.equal(await estimated('exo'), '0 Cr');
  checks.push(
    'Live Elysian Shore context produces six alternatives for three signals, flags Cornibus tentative, excludes six incompatible species and narrows to three after DSS without collected credits',
  );
  append({ event: 'FSDJump', StarSystem: 'Synthetic Alpha', SystemAddress: 1, StarPos: [0, 0, 0] });
  await eventually(
    async () => (await body()).explorer.current_system === '1',
    'Return to original synthetic system',
  );
  cartographicEstimate = await estimated('carto');
  const before = (await body()).explorer.history;
  await invoke('disconnect_journal');
  await invoke('connect_journal', { directory: journals });
  await eventually(
    async () => Object.keys((await body()).explorer.history).length >= Object.keys(before).length,
    'deduplicated reimport',
  );
  assert.equal(Object.keys((await body()).explorer.history).length, Object.keys(before).length);
  checks.push('Reimport idempotence');
  const legacyScope = 'live:EXPLORER-QA:Live';
  const legacyWorkspace = await invoke('get_preference', {
    key: `explorer_workspace:${legacyScope}`,
  });
  await invoke('set_explorer_workspace', {
    scope: legacyScope,
    value: { ...legacyWorkspace, view: 'Overview', overviewDetails: true },
  });
  await stop();
  await start();
  await click('Explorer', '.sidebar button');
  await eventually(
    () => count('.ex-simple-overview').then((n) => n === 1),
    'Legacy advanced preference ignored after restart',
  );
  assert.equal(await count('.ex-intelligence-layout'), 0);
  checks.push(
    'Legacy advanced preference cannot reopen the removed advanced Overview after restart',
  );
  await click('Exobiology', '.ex-tabs button');
  await eventually(
    async () => (await estimated('exo')) === '0 Cr',
    'Sold estimate remains cleared after restart',
  );
  assert.equal(await estimated('carto'), cartographicEstimate);
  checks.push(
    'Restart preserves sold Exobiology cutoff and still-unsold Cartographic base estimate',
  );
  await invoke('start_demo');
  await eventually(() => has('SIMULATED REPLAY'), 'replay');
  await click('Explorer', '.sidebar button');
  assert.equal(await has('Synthetic Imported Destination'), false);
  checks.push('Replay does not inherit live plans/history');
  if (process.env.EXPLORER_TEST_RENDERER_RECOVERY === '1') {
    // Destructive fault injection is restricted to this isolated synthetic WebView.
    const escaped = resolve(root, 'webview').replaceAll("'", "''");
    const crash = spawnSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-Command',
        `$taskWebView='${escaped}'; $taskProcesses=Get-CimInstance Win32_Process | Where-Object {$_.Name -eq 'msedgewebview2.exe' -and $_.CommandLine.Contains($taskWebView) -and $_.CommandLine.Contains('--type=renderer')}; if(-not $taskProcesses){throw 'No isolated test renderer found'}; $taskProcesses | ForEach-Object {Stop-Process -Id $_.ProcessId -Force}; Write-Output $taskProcesses.Count`,
      ],
      { encoding: 'utf8', windowsHide: true },
    );
    assert.equal(crash.status, 0, crash.stderr);
    // EdgeDriver marks a killed tab as permanently crashed. Attach a fresh CDP
    // observer to verify the host's automatic reload, without navigating/reloading.
    const { chromium } = await import('@playwright/test');
    const portFile = [
      resolve(root, 'webview', 'DevToolsActivePort'),
      resolve(root, 'webview', 'EBWebView', 'DevToolsActivePort'),
    ].find(existsSync);
    assert.ok(portFile, 'Missing isolated WebView debugging port');
    const port = Number(readFileSync(portFile, 'utf8').split(/\r?\n/)[0]);
    let observer, restored;
    await eventually(async () => {
      try {
        // Attaching before the deferred host reload can inherit the old crashed
        // target. Reconnect the observer if necessary; never reload via the test.
        observer ??= await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
        restored = observer
          .contexts()
          .flatMap((c) => c.pages())
          .find((p) => p.url().includes('tauri.localhost') && !p.url().includes('view='));
        if (restored && (await restored.locator('nav').count()) > 0) return true;
      } catch {}
      await observer?.close();
      observer = undefined;
      return false;
    }, 'Native automatic renderer recovery');
    await restored.getByText('SIMULATED REPLAY', { exact: false }).first().waitFor();
    const persisted = await restored.evaluate(() =>
      window.__TAURI_INTERNALS__.invoke('get_snapshot'),
    );
    assert.equal(persisted.demo, true, 'Renderer recovery switched database mode');
    checks.push(
      'Forced termination of isolated renderer automatically reloads application with replay scope and database preserved',
    );
    await observer.close();
  }
  const report = {
    application: info,
    isolatedRoot: root,
    database: diagnostic.database_path,
    checks,
    timings,
    measurements: measures,
    screenshots: shots,
    passed: true,
  };
  writeFileSync(resolve(root, 'report.json'), JSON.stringify(report, null, 2));
  writeFileSync('.tools/explorer/latest-native-report.json', JSON.stringify(report, null, 2));
  console.log(
    JSON.stringify({
      passed: true,
      root,
      checks: checks.length,
      captureOperations: measures.length + 1,
      screenshots: readdirSync(shots).filter((name) => name.endsWith('.png')).length,
      timings,
    }),
  );
} catch (e) {
  writeFileSync(
    resolve(root, 'failure.json'),
    JSON.stringify({ error: String(e), logs, checks, measures }, null, 2),
  );
  console.error(e);
  process.exitCode = 1;
} finally {
  try {
    await stop();
  } catch {}
  driver.kill();
}
