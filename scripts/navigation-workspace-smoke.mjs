// Packaged Preview only. Synthetic read-only-to-the-app journals, isolated SQLite/WebView data.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
const root = resolve('.tools/navigation/native-' + Date.now()),
  journals = resolve(root, 'journals');
fs.mkdirSync(journals, { recursive: true });
const screenshots = process.env.NAVIGATION_SCREENSHOTS || 'docs/screenshots/navigation';
fs.mkdirSync(screenshots, { recursive: true });
const file = resolve(journals, 'Journal.SyntheticNavigation.log'),
  report = {
    passed: false,
    version: JSON.parse(fs.readFileSync('src-tauri/tauri.preview.conf.json', 'utf8')).version,
    syntheticData: true,
    liveGameAcceptance: false,
    installerExecuted: false,
    checks: {},
    layouts: [],
  };
const initial = [
  { event: 'Fileheader', Odyssey: true, gameversion: '4.0' },
  {
    event: 'LoadGame',
    FID: 'NAV-OTHER',
    Commander: 'SYNTHETIC OTHER',
    Ship: 'python',
    ShipID: 2,
    Credits: 777,
  },
  {
    event: 'LoadGame',
    FID: 'NAV-QA',
    Commander: 'SYNTHETIC NAVIGATION QA',
    Ship: 'anaconda',
    ShipID: 1,
    Credits: 123456,
  },
  {
    event: 'Location',
    StarSystem: 'SYNTHETIC A',
    SystemAddress: 1,
    StarPos: [0, 0, 0],
    Docked: false,
  },
  {
    event: 'Loadout',
    Ship: 'anaconda',
    ShipID: 1,
    MaxJumpRange: 45,
    Modules: [{ Slot: 'FrameShiftDrive', Item: 'int_hyperdrive_size6_class5', Health: 0.95 }],
  },
  {
    event: 'CarrierStats',
    CarrierID: 99,
    Name: 'SYNTHETIC CARRIER',
    Callsign: 'QA1-AAA',
    FuelLevel: 750,
  },
];
let expectedJournal =
  initial
    .map((e, i) =>
      JSON.stringify({ timestamp: new Date(Date.now() - 60000 + i * 1000).toISOString(), ...e }),
    )
    .join('\n') + '\n';
fs.writeFileSync(file, expectedJournal);
const append = (e) => {
  const line = JSON.stringify({ timestamp: new Date().toISOString(), ...e }) + '\n';
  expectedJournal += line;
  fs.appendFileSync(file, line);
};
const driver = spawn(
  process.env.TAURI_DRIVER || 'F:\\AI Tools\\Creator\\.tools\\cargo\\bin\\tauri-driver.exe',
  [
    '--port',
    '4531',
    '--native-port',
    '4532',
    '--native-driver',
    process.env.EDGE_DRIVER || resolve('.tools/edgedriver-156/msedgedriver.exe'),
  ],
  {
    windowsHide: true,
    env: {
      ...process.env,
      FRAMESHIFT_PREVIEW_DATA_DIR: root,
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
  const r = await fetch('http://127.0.0.1:4531' + path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(25000),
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
async function until(fn, label) {
  const end = Date.now() + 20000;
  while (Date.now() < end) {
    if (await fn()) return;
    await pause(100);
  }
  throw Error(label + ' timed out');
}
const snapshot = () => invoke('get_snapshot');
const commander = async () => (await snapshot()).state.commanders['NAV-QA:Live'];
const control = (action, value = null) =>
  invoke('navigation_action', {
    commanderId: 'NAV-QA:Live',
    demo: false,
    request: { action, value },
  });
async function open() {
  session = (
    await request('POST', '/session', {
      capabilities: {
        alwaysMatch: {
          'tauri:options': {
            application: resolve('.tools/preview/FrameShift-Command-Preview.exe'),
            webviewOptions: { userDataFolder: resolve(root, 'webview') },
          },
        },
      },
    })
  ).sessionId;
  await until(() => execute('return !!document.querySelector(".sidebar")'), 'app');
}
async function select(id) {
  await execute(
    'const e=document.querySelector("select[aria-label=\\"Commander profile\\"]");e.value=arguments[0];e.dispatchEvent(new Event("change",{bubbles:true}));',
    [id],
  );
}
async function nav() {
  await execute(
    'Array.from(document.querySelectorAll(".sidebar button")).find(b=>b.textContent.trim()==="Navigation").click();',
  );
  await until(
    () => execute('return !!document.querySelector(".nav-workspace")'),
    'Navigation page',
  );
}
const route = (kind) => ({
  id: kind,
  name: 'SYNTHETIC ' + kind + ' route',
  kind,
  source: 'Synthetic QA import',
  source_at: new Date().toISOString(),
  fuel_basis: 'Synthetic test estimates',
  range: kind === 'carrier' ? 500 : 60,
  granularity: 'jumps',
  reviewed: true,
  waypoints: ['A', 'B', 'C'].map((n, i) => ({
    system: 'SYNTHETIC ' + n,
    address: String(i + 1),
    coords: [i * 50, 0, 0],
    fuel: kind === 'carrier' && i ? 30 : null,
    neutron: i === 1 && kind !== 'carrier',
    refuel: i === 1 && kind !== 'carrier',
  })),
});
async function shot(name) {
  fs.writeFileSync(
    `${screenshots}/native-${name}.png`,
    Buffer.from(await request('GET', `/session/${session}/screenshot`), 'base64'),
  );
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
  const info = await invoke('get_build_info');
  report.build = info;
  assert.match(JSON.stringify(info), /preview/);
  assert.equal(info.identifier, 'com.frameshift.command.preview');
  assert.equal(info.updatesEnabled, false);
  assert.equal(info.version, report.version);
  await invoke('connect_journal', { directory: journals });
  await until(async () => !!(await commander())?.carrier?.owned_id, 'journal import');
  await select('NAV-QA:Live');
  await nav();
  await control('save', route('galaxy'));
  await control('activate', 'galaxy');
  await until(
    () =>
      execute(
        'return document.querySelector(".nav-route-hero")?.textContent.includes("SYNTHETIC B")',
      ),
    'active route',
  );
  append({ event: 'FSDTarget', Name: 'SYNTHETIC B', SystemAddress: 2, RemainingJumpsInRoute: 2 });
  await until(async () => !!(await commander()).navigation.telemetry.target, 'target');
  assert.equal((await commander()).navigation.routes[0].next, 1);
  append({ event: 'JetConeBoost', BoostValue: 3.5 });
  await until(async () => (await commander()).navigation.telemetry.boost?.value === 3.5, 'boost');
  append({ event: 'JetConeDamage', Module: 'FrameShiftDrive' });
  await until(
    async () => (await commander()).navigation.telemetry.fsd?.source === 'JetConeDamage',
    'damage',
  );
  assert.equal((await commander()).navigation.telemetry.fsd.health, null);
  append({ event: 'AfmuRepairs', Module: 'FrameShiftDrive', FullyRepaired: false, Health: 0.92 });
  await until(async () => (await commander()).navigation.telemetry.fsd?.health === 0.92, 'repair');
  const jump = {
    event: 'FSDJump',
    timestamp: new Date().toISOString(),
    StarSystem: 'SYNTHETIC B',
    SystemAddress: 2,
    StarPos: [50, 0, 0],
  };
  append(jump);
  append(jump);
  await until(async () => (await commander()).navigation.routes[0].next === 2, 'ship arrival');
  assert.equal((await commander()).navigation.routes[0].completed.length, 1);
  report.checks.targetBoostDamageRepairDuplicateArrival = true;
  append({ event: 'ShipyardSwap', ShipType: 'python', ShipID: 2 });
  await until(async () => (await commander()).current_ship === '2', 'ship switch');
  await until(
    () =>
      execute(
        'return document.querySelector(".nav-workspace").textContent.includes("linked to another ship")',
      ),
    'ship mismatch warning',
  );
  append({ event: 'FSDJump', StarSystem: 'SYNTHETIC C', SystemAddress: 3, StarPos: [100, 0, 0] });
  await pause(300);
  assert.equal((await commander()).navigation.routes[0].next, 2);
  append({ event: 'ShipyardSwap', ShipType: 'anaconda', ShipID: 1 });
  await until(async () => (await commander()).current_ship === '1', 'ship return');
  append({ event: 'FSDJump', StarSystem: 'SYNTHETIC C', SystemAddress: 3, StarPos: [100, 0, 0] });
  await until(
    async () => (await commander()).navigation.routes[0].status === 'completed',
    'route complete',
  );
  report.checks.shipIdentity = true;
  await control('save', route('carrier'));
  await control('activate', 'carrier');
  append({
    event: 'CarrierJumpRequest',
    CarrierID: 99,
    SystemName: 'SYNTHETIC B',
    SystemID: 2,
    DepartureTime: new Date(Date.now() - 1000).toISOString(),
  });
  await until(
    async () => (await commander()).navigation.routes[0].status === 'scheduled',
    'schedule',
  );
  assert.equal((await commander()).navigation.routes[0].next, 1);
  await until(
    () =>
      execute(
        'return document.querySelector(".nav-route-hero").textContent.includes("Pending verification")',
      ),
    'pending verification',
  );
  append({ event: 'CarrierJumpCancelled', CarrierID: 99 });
  await until(async () => (await commander()).navigation.routes[0].status === 'active', 'cancel');
  assert.equal((await commander()).navigation.routes[0].next, 1);
  append({
    event: 'CarrierJump',
    StationType: 'FleetCarrier',
    CarrierID: 99,
    MarketID: 99,
    StarSystem: 'SYNTHETIC B',
    SystemAddress: 2,
    Docked: true,
  });
  await until(async () => (await commander()).navigation.routes[0].next === 2, 'carrier arrival');
  await control('confirm');
  append({
    event: 'CarrierJump',
    StationType: 'FleetCarrier',
    CarrierID: 99,
    MarketID: 99,
    StarSystem: 'SYNTHETIC C',
    SystemAddress: 3,
    Docked: true,
  });
  await until(
    async () =>
      (await commander()).navigation.routes[0].completed.every((d) => d.method === 'confirmed'),
    'manual reconciliation',
  );
  report.checks.carrierScheduleCancelArrivalManualReconciliation = true;
  await control('previous');
  await control('rename', { id: 'carrier', name: 'SYNTHETIC PERSISTENT CARRIER' });
  await control('settings', { ...(await commander()).navigation.settings, cargo_tritium: 500 });
  const outer = await invoke('plugin:window|outer_size', { label: 'main' }),
    viewport = await execute(
      'return {width:innerWidth,height:innerHeight,overflow:document.documentElement.scrollWidth>innerWidth};',
    );
  assert.deepEqual(outer, { width: 1080, height: 960 });
  assert.equal(viewport.overflow, false);
  report.actualStartup = { outer, viewport };
  await shot('actual-1080x960');
  for (const [width, height] of [
    [1920, 1080],
    [1600, 900],
    [1366, 768],
    [1080, 1920],
    [1080, 960],
    [900, 900],
    [760, 1000],
    [560, 600],
  ]) {
    await request('POST', `/session/${session}/window/rect`, { width, height });
    const actual = await execute(
      'return {width:innerWidth,height:innerHeight,overflow:document.documentElement.scrollWidth>innerWidth,clipped:[...document.querySelectorAll(".nav-workspace button,.nav-workspace input,.nav-workspace select")].some(e=>{const r=e.getBoundingClientRect();return r.width>0&&(r.left<0||r.right>innerWidth+1)})};',
    );
    assert.equal(actual.overflow, false);
    assert.equal(actual.clipped, false);
    report.layouts.push({
      requested: { width, height },
      viewport: actual,
      nativeOuter: await invoke('plugin:window|outer_size', { label: 'main' }),
    });
  }
  report.layoutNote =
    'Startup native outer dimensions are verified. Matrix uses embedded WebDriver view dimensions; physical multi-monitor/DPI acceptance remains manual.';
  await request('POST', `/session/${session}/window/rect`, { width: 1080, height: 960 });
  let hud = await invoke('get_navigation_overlay');
  await invoke('configure_navigation_overlay', {
    value: {
      ...hud.settings,
      visible: true,
      mode: 'carrier',
      clickThrough: true,
      width: 440,
      opacity: 0.8,
    },
  });
  hud = await invoke('get_navigation_overlay');
  assert.equal(hud.settings.locked, true);
  assert.equal(hud.settings.clickThrough, true);
  await invoke('navigation_overlay_action', { action: 'recover' });
  hud = await invoke('get_navigation_overlay');
  assert.equal(hud.settings.clickThrough, false);
  assert.equal(hud.settings.locked, false);
  assert.equal(await invoke('plugin:window|is_visible', { label: 'navigation-overlay' }), true);
  report.checks.overlaySettingsVisibilityRecovery = true;
  await invoke('navigation_overlay_action', { action: 'settings' });
  await until(
    () => execute('return !!document.querySelector(".nav-simple-settings")'),
    'HUD settings handoff',
  );
  assert.ok((await commander()).navigation.history.some((r) => r.kind === 'arrival observation'));
  await execute(
    '[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==="Close overlay settings").click()',
  );
  report.checks.hudSettingsAndRetainedHistory = true;
  await select('NAV-OTHER:Live');
  await until(
    async () => (await invoke('get_navigation_overlay')).commanderId === 'NAV-OTHER:Live',
    'other HUD profile',
  );
  assert.equal((await invoke('get_navigation_overlay')).route, null);
  await select('NAV-QA:Live');
  await until(
    async () => (await invoke('get_navigation_overlay')).commanderId === 'NAV-QA:Live',
    'HUD return',
  );
  report.checks.commanderIsolation = true;
  const live = JSON.stringify((await commander()).navigation);
  await invoke('start_demo');
  await assert.rejects(() => control('pause'), /mode changed/);
  await invoke('connect_journal', { directory: journals });
  await until(async () => (await snapshot()).connection.status === 'Watching', 'leave replay');
  assert.equal(JSON.stringify((await commander()).navigation), live);
  report.checks.replayIsolation = true;
  await request('DELETE', `/session/${session}`);
  session = null;
  await pause(800);
  await open();
  await until(async () => !!(await commander())?.navigation.routes.length, 'restart');
  assert.equal((await commander()).navigation.routes.find((r) => r.id === 'carrier').next, 2);
  assert.equal((await commander()).navigation.settings.cargo_tritium, 500);
  assert.equal((await invoke('get_navigation_overlay')).settings.opacity, 0.8);
  report.checks.restartPersistence = true;
  await nav();
  const previousActive = (await commander()).navigation.active;
  for (const [kind, extension] of [
    ['carrier', 'csv'],
    ['neutron', 'json'],
  ]) {
    const text = fs.readFileSync(`tests/fixtures/navigation/spansh-${kind}.${extension}`, 'utf8');
    await execute(
      'const file=document.querySelector("input[aria-label=\\"Navigation route file\\"]"), data=new DataTransfer(); data.items.add(new File([arguments[0]],arguments[1],{type:arguments[2]})); file.files=data.files; file.dispatchEvent(new Event("change",{bubbles:true}));',
      [text, `spansh-${kind}.${extension}`, extension === 'json' ? 'application/json' : 'text/csv'],
    );
    await until(
      () => execute('return !!document.querySelector("[aria-label=\\"Imported route preview\\"]")'),
      'Spansh file preview',
    );
    assert.equal((await commander()).navigation.active, previousActive);
    await execute(
      'Array.from(document.querySelectorAll("button")).find(e=>e.textContent.trim()==="Save for later").click()',
    );
    await until(
      async () =>
        (await commander()).navigation.routes.some(
          (r) => r.source === `Spansh ${extension.toUpperCase()}` && r.kind === kind,
        ),
      'Persist Spansh route',
    );
    const imported = (await commander()).navigation.routes.find(
      (r) => r.source === `Spansh ${extension.toUpperCase()}` && r.kind === kind,
    );
    assert.equal(imported.reviewed, false);
    assert.equal(imported.next, 1);
    assert.equal(
      imported.waypoints[1].system,
      kind === 'carrier' ? 'SYNTHETIC CARRIER STOP' : 'SYNTHETIC NEUTRON',
    );
    if (kind === 'carrier') assert.equal(imported.waypoints[1].fuel, 70);
    assert.equal((await commander()).navigation.active, previousActive);
  }
  report.checks.localSpanshFilesPreviewAndPersistWithoutActivating = true;
  await request('DELETE', `/session/${session}`);
  session = null;
  await pause(800);
  await open();
  await until(
    async () => (await commander())?.navigation.routes.some((r) => r.source === 'Spansh JSON'),
    'Imported route restart',
  );
  const importedNeutron = (await commander()).navigation.routes.find(
    (r) => r.source === 'Spansh JSON',
  );
  await nav();
  await execute(
    '[...document.querySelectorAll(".nav-saved")].find(b=>b.querySelector("strong").textContent===arguments[0]).click()',
    [importedNeutron.name],
  );
  await until(
    () =>
      execute(
        'return document.querySelector(".nav-route-hero").textContent.includes(arguments[0])',
        [importedNeutron.name],
      ),
    'saved route selected',
  );
  await execute(
    '[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==="Track route").click()',
  );
  await until(
    async () => (await commander()).navigation.active === importedNeutron.id,
    'one-click tracking',
  );
  assert.equal(
    (await commander()).navigation.routes.find((r) => r.id === importedNeutron.id).reviewed,
    true,
  );
  report.checks.simpleImportSavedLibraryAndTrackAction = true;
  append({
    event: 'FSDJump',
    StarSystem: 'SYNTHETIC NEUTRON',
    SystemAddress: 555,
    StarPos: [10, 0, 0],
  });
  await until(
    async () =>
      (await commander()).navigation.routes.find((r) => r.id === importedNeutron.id).next === 2,
    'Imported neutron route journal progress',
  );
  report.checks.importedSpanshRouteRestartAndJournalGuidance = true;
  const digest = () => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  const before = digest();
  await pause(500);
  assert.equal(digest(), before);
  assert.equal(fs.readFileSync(file, 'utf8'), expectedJournal);
  report.checks.journalsReadOnlyDuringObservation = true;
  const config = JSON.parse(fs.readFileSync('src-tauri/tauri.preview.conf.json', 'utf8'));
  const installer = resolve(
    '.tools/preview/delivery',
    `${config.productName}_${config.version}_x64-setup.exe`,
  );
  const installerBytes = fs.readFileSync(installer);
  report.installer = {
    file: installer,
    bytes: installerBytes.length,
    sha256: createHash('sha256').update(installerBytes).digest('hex'),
  };
  report.passed = true;
} catch (e) {
  report.error = String(e.stack || e);
  process.exitCode = 1;
} finally {
  if (session) await request('DELETE', `/session/${session}`).catch(() => {});
  driver.kill();
  report.driverLog = logs.slice(-1000);
  fs.writeFileSync(
    process.env.NAVIGATION_REPORT || 'docs/navigation-native-acceptance.json',
    JSON.stringify(report, null, 2),
  );
  console.log(JSON.stringify(report, null, 2));
}
