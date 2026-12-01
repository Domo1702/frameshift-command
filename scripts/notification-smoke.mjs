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
  readFileSync(process.env.NOTIFICATION_TEST_CONFIG || 'src-tauri/tauri.preview.conf.json', 'utf8'),
);
assert.ok(
  ['com.frameshift.command.preview', 'com.frameshift.command'].includes(testConfig.identifier),
);
const productionTest = testConfig.identifier === 'com.frameshift.command';
const root = resolve('.tools/unified-notifications/native-' + Date.now()),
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
    '4505',
    '--native-port',
    '4506',
    '--native-driver',
    process.env.EDGE_DRIVER || 'msedgedriver.exe',
  ],
  {
    windowsHide: true,
    env: {
      ...process.env,
      FRAMESHIFT_PREVIEW_DATA_DIR: root,
      FRAMESHIFT_OVERLAY_TEST_WINDOW_TITLE: 'FrameShift Overlay QA Target',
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
  const r = await fetch('http://127.0.0.1:4505' + path, {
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
const scope = 'live:EXPLORER-QA:Live';
const os = () => JSON.parse(readFileSync(resolve(root, 'os-state.json'), 'utf8'));
const visible = () => {
  try {
    return os().visible;
  } catch {
    return false;
  }
};
const control = (name) => writeFileSync(resolve(root, name), '');
const history = async () =>
  (await invoke('get_preference', { key: 'notifications_history_v1:' + scope }))?.records ?? [];
async function choose(label, value) {
  await execute(
    'const e=document.querySelector(`select[aria-label="${arguments[0]}"]`);if(!e)throw Error("Missing select "+arguments[0]);e.value=arguments[1];e.dispatchEvent(new Event("change",{bubbles:true}));',
    [label, value],
  );
  await pause(120);
}
async function configure(location = 'game', duration = '3', position = 'centre', size = 'normal') {
  control('focus-main');
  await click('Settings');
  await click('Notifications & Overlay', '.settings-sections button');
  await execute(
    `const button=document.querySelector('.settings-category button[aria-label="Popup Delivery"]');if(button.getAttribute('aria-expanded')==='false')button.click();`,
  );
  await eventually(() => count('select[aria-label="Notification destination"]'), 'Shared settings');
  await choose('Notification destination', location);
  await choose('Popup duration', duration);
  if (['game', 'both'].includes(location)) {
    await execute(
      `document.querySelector('.settings-category button[aria-label="Game Overlay"]').click()`,
    );
    await choose('Overlay position', position);
    await choose('Overlay size', size);
  }
}
async function focusGame() {
  control('focus-target');
  await eventually(() => os().foreground === os().target, 'Synthetic target foreground');
  await eventually(
    async () => (await invoke('notification_overlay_status')).gameAvailable,
    'Native foreground availability',
  );
}
async function capture(name) {
  control(name + '.capture');
  await eventually(() => existsSync(resolve(root, name + '.png')), 'Native popup screenshot');
}
function assertWindow() {
  const v = os();
  assert.equal(v.foreground, v.target, 'Overlay stole focus');
  assert.ok(v.style & 0x20, 'Click-through');
  assert.ok(v.style & 0x08000000, 'No-activate');
  assert.ok(v.style & 8, 'Topmost');
  assert.ok(
    v.bounds.x >= v.game.x &&
      v.bounds.y >= v.game.y &&
      v.bounds.x + v.bounds.width <= v.game.x + v.game.width + 2 &&
      v.bounds.y + v.bounds.height <= v.game.y + v.game.height + 2,
    'Game client bounds',
  );
  return v;
}
try {
  await eventually(() => fetch('http://127.0.0.1:4505/status').then((r) => r.ok), 'Driver');
  await start();
  const info = await invoke('get_build_info');
  assert.equal(info.version, testConfig.version);
  assert.equal(info.identifier, testConfig.identifier);
  assert.equal(info.updatesEnabled, productionTest);
  await invoke('connect_journal', { directory: journals });
  await eventually(
    async () => (await invoke('get_snapshot')).connection.status === 'Watching',
    'Read-only journal import',
  );
  await pause(700);
  assert.equal((await history()).length, 0, 'History import generated notifications');
  if (process.env.NOTIFICATION_APP_ONLY === '1') {
    await click('Dashboard');
    const popup = (category) =>
      count(`.unified-notice-layer [data-category="${category}"]`).then((n) => n === 1);
    const gone = () =>
      eventually(
        () => count('.unified-notice-layer').then((n) => n === 0),
        'Popup collapse',
        12000,
      );
    const replacementRoute = route();
    replacementRoute.Route.push({
      StarSystem: 'Synthetic quiet route target',
      SystemAddress: 9999,
      StarPos: [99, 0, 0],
      StarClass: 'G',
    });
    writeFileSync(resolve(journals, 'NavRoute.json'), JSON.stringify(replacementRoute));
    await eventually(
      async () =>
        (await invoke('get_snapshot')).state.commanders['EXPLORER-QA:Live'].explorer.route.Route.at(
          -1,
        )?.StarSystem === 'Synthetic quiet route target',
      'Route update preserved',
    );
    await pause(500);
    assert.equal(await count('.unified-notice-layer'), 0, 'Route update produced a popup');
    assert.equal((await history()).length, 0, 'Route update produced a history notice');
    checks.push('Route recalculation updates the route without a notification');
    const discoveryStarted = Date.now();
    append({
      event: 'ScanOrganic',
      ScanType: 'Log',
      SystemAddress: 1,
      Body: 1,
      Species: '$Codex_Ent_Stratum_07_Name;',
      Species_Localised: 'Stratum Tectonicas',
      Genus: '$Codex_Ent_Stratum_Genus_Name;',
    });
    await eventually(() => popup('exobiology'), 'Exobiology app delivery');
    await eventually(
      () => count('.discovery-panel[data-category="exobiology"] article').then((n) => n > 0),
      'Exobiology dashboard delivery without popup expiry',
    );
    const discoveryLatency = Date.now() - discoveryStarted;
    assert.ok(await popup('exobiology'), 'Dashboard waited for the Exobiology popup to expire');
    assert.ok(discoveryLatency < 3000, `Exobiology discovery took ${discoveryLatency} ms`);
    checks.push(
      `Journal append to Exobiology popup and dashboard: ${discoveryLatency} ms (synthetic local fixture)`,
    );
    assert.ok(await has('19,010,800'));
    await gone();
    await pause(3500);
    const resize = spawnSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-ExecutionPolicy',
        'Bypass',
        '-WindowStyle',
        'Hidden',
        '-File',
        resolve('scripts/preview-window.ps1'),
        '-Executable',
        app,
        '-Width',
        '1080',
        '-Height',
        '960',
      ],
      { encoding: 'utf8', windowsHide: true },
    );
    if (resize.status) throw Error(resize.stderr);
    await eventually(
      () => execute('return innerWidth===1064&&innerHeight===921'),
      'Native WebView resize commit',
    );
    await pause(350);
    append({
      event: 'FSSSignalDiscovered',
      SystemAddress: 1,
      SignalName: 'Synthetic HGE',
      USSType: '$USS_Type_VeryValuableSalvage;',
      TimeRemaining: 600,
    });
    await eventually(() => popup('hge'), 'HGE app delivery');
    mkdirSync(resolve('docs/screenshots/unified-notifications'), { recursive: true });
    const capture = spawnSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-ExecutionPolicy',
        'Bypass',
        '-WindowStyle',
        'Hidden',
        '-File',
        resolve('scripts/preview-window.ps1'),
        '-Executable',
        app,
        '-Screenshot',
        resolve('docs/screenshots/unified-notifications/native-app-1080x960.png'),
      ],
      { encoding: 'utf8', windowsHide: true },
    );
    if (capture.status) throw Error(capture.stderr);
    measurements.push({
      kind: 'native-main-window',
      geometry: JSON.parse(capture.stdout.trim().split(/\r?\n/).at(-1)),
      viewport: await execute(
        'return {width:innerWidth,height:innerHeight,horizontalOverflow:document.documentElement.scrollWidth>innerWidth}',
      ),
      popup: await execute(
        'const r=document.querySelector(".unified-notice-layer .unified-notice")?.getBoundingClientRect();return r?{x:r.x,y:r.y,width:r.width,height:r.height}:null',
      ),
    });
    await gone();
    append({
      event: 'Scan',
      SystemAddress: 1,
      BodyID: 9,
      BodyName: 'Synthetic Alpha 9',
      PlanetClass: 'Gas giant',
      ReserveLevel: 'PristineResources',
      Rings: [
        {
          Name: 'Synthetic Alpha 9 A Ring',
          RingClass: 'eRingClass_Metallic',
          MassMT: 1,
          InnerRad: 1,
          OuterRad: 2,
        },
      ],
    });
    append({
      event: 'SAASignalsFound',
      SystemAddress: 1,
      BodyID: 10,
      BodyName: 'Synthetic Alpha 9 A Ring',
      Signals: [
        { Type: 'Platinum', Count: 2 },
        { Type: 'Painite', Count: 1 },
      ],
    });
    await eventually(() => popup('mining'), 'Mining app delivery');
    await gone();
    const firstMining = (await history()).filter((r) => r.category === 'mining');
    assert.equal(firstMining.length, 1);
    assert.equal(firstMining[0].miningFindings.length, 2);
    append({
      event: 'Scan',
      SystemAddress: 1,
      BodyID: 9,
      BodyName: 'Synthetic Alpha 9',
      PlanetClass: 'Gas giant',
      ReserveLevel: 'PristineResources',
      Rings: ['A', 'B'].map((letter) => ({
        Name: `Synthetic Alpha 9 ${letter} Ring`,
        RingClass: 'eRingClass_Metallic',
        MassMT: 1,
        InnerRad: 1,
        OuterRad: 2,
      })),
    });
    append({
      event: 'SAASignalsFound',
      SystemAddress: 1,
      BodyID: 11,
      BodyName: 'Synthetic Alpha 9 B Ring',
      Signals: [{ Type: 'Tritium', Count: 3 }],
    });
    await eventually(
      async () =>
        (await history()).find((r) => r.id === firstMining[0].id)?.miningFindings?.length === 3,
      'Later ring merged into same mining card',
    );
    await pause(700);
    assert.equal((await history()).filter((r) => r.category === 'mining').length, 1);
    assert.equal(await count('.unified-notice-layer'), 0, 'Later ring repeated a mining popup');
    checks.push(
      'Multi-resource mining discovery queues one body popup; later ring updates the same persisted card silently',
    );
    append({ event: 'Powerplay', Power: 'Aisling Duval', Rank: 2, Merits: 1000 });
    await pause(500);
    const noticesBeforeMerits = (await history()).length;
    append({
      event: 'PowerplayMerits',
      Power: 'Aisling Duval',
      MeritsGained: 250,
      TotalMerits: 1250,
    });
    await eventually(
      async () =>
        (await invoke('get_snapshot')).state.commanders['EXPLORER-QA:Live'].powerplay.merits ===
        1250,
      'Merit ledger update',
    );
    await pause(500);
    assert.equal(await count('.unified-notice-layer'), 0, 'Merit update produced a popup');
    assert.equal(
      (await history()).length,
      noticesBeforeMerits,
      'Merit update produced a history notice',
    );
    checks.push(
      'Merit ledger updates without a popup/history notice; subsequent rank notice remains enabled',
    );
    append({
      event: 'PowerplayRank',
      Power: 'Aisling Duval',
      Rank: 3,
    });
    await eventually(() => popup('powerplay'), 'Powerplay app delivery');
    await gone();
    const archive = await history();
    assert.ok(
      ['exobiology', 'hge', 'mining', 'powerplay'].every((k) =>
        archive.some((r) => r.category === k),
      ),
    );
    assert.equal(new Set(archive.map((r) => r.id)).size, archive.length);
    checks.push(
      'All four categories reached the same packaged app popup/history through real synthetic journal ingestion; values, verification and unique IDs preserved',
    );
    await eventually(
      () =>
        count('.current-system-history article').then(
          (n) =>
            n ===
            archive.filter((r) => !['powerplay', 'exobiology'].includes(r.category)).length + 1,
        ),
      'All current system cards',
    );
    assert.equal(await count('.discovery-panel'), 3);
    const categories = await execute(
      'return Array.from(document.querySelectorAll(".discovery-panel")).map(p=>p.getAttribute("data-category"))',
    );
    assert.deepEqual(categories, ['mining', 'hge', 'exobiology']);
    await execute('document.querySelector(".dashboard-discoveries").scrollIntoView({block:"end"})');
    await pause(300);
    const panelCapture = spawnSync(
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
        resolve(shots, 'three-discovery-panels-1080x960.png'),
      ],
      { windowsHide: true, encoding: 'utf8' },
    );
    assert.equal(panelCapture.status, 0, panelCapture.stderr);
    const panelCounts = await execute(
      'return Array.from(document.querySelectorAll(".discovery-panel")).map(p=>({category:p.getAttribute("data-category"),count:p.querySelectorAll("article").length,scrollHeight:p.querySelector(".current-system-history").clientHeight}))',
    );
    for (const { category, count: total } of panelCounts)
      assert.equal(
        total,
        category === 'exobiology' ? 1 : archive.filter((r) => r.category === category).length,
      );
    const exoSummary = await execute(
      'return document.querySelector(".discovery-exobiology-summary")?.textContent',
    );
    assert.ok(
      exoSummary.includes('Possible exobiology in this system') &&
        exoSummary.includes('Synthetic Alpha'),
    );
    assert.ok(!exoSummary.includes('19,010,800') && !exoSummary.includes('Genetic'));
    checks.push(
      'Mining/HGE retain current-visit details; Exobiology shows one system possibility without sample/value lists; Powerplay popup/archive behavior is preserved',
    );
    append({
      event: 'FSDJump',
      StarSystem: 'Synthetic Beta',
      SystemAddress: 2,
      StarPos: [10, 0, 0],
    });
    await eventually(
      async () =>
        (await invoke('get_snapshot')).state.commanders['EXPLORER-QA:Live'].system.SystemAddress ===
        2,
      'System jump',
    );
    await eventually(
      () => count('.current-system-history article').then((n) => n === 0),
      'Old system cards cleared',
    );
    assert.equal(await count('.unified-notice-layer'), 0, 'Arrival status produced a popup');
    checks.push(
      'All current-visit cards are available; jumping hides every previous-system card without an arrival notice',
    );
    await invoke('start_demo');
    await pause(500);
    assert.equal(await count('.unified-notice-layer'), 0);
    await invoke('connect_journal', { directory: journals });
    await pause(700);
    assert.equal(await count('.unified-notice-layer'), 0);
    checks.push('Replay/reconnect baselines do not replay notifications');
    const before = (await history()).length;
    await stop();
    await start();
    await pause(1200);
    assert.equal(await count('.unified-notice-layer'), 0);
    assert.equal((await history()).length, before);
    checks.push('Packaged restart preserves SQLite history without re-presenting notices');
    assert.ok(readFileSync(log).subarray(0, initialJournal.length).equals(initialJournal));
    assert.equal(existsSync(resolve(root, 'production-must-not-be-used')), false);
    checks.push(
      'Synthetic journals unchanged except test-writer appends; production data directory untouched',
    );
    const report = {
      passed: true,
      scope:
        'Packaged application journal/persistence acceptance; foreground overlay acceptance remains partial',
      version: info.version,
      identity: info.identifier,
      checks,
      measurements,
      records: archive.map((r) => ({
        category: r.category,
        verification: r.verification,
        severity: r.severity,
        title: r.title,
      })),
      root,
      overlayAcceptance:
        'Not claimed: this run validates packaged in-app delivery only; game foreground/live-game modes require manual verification',
    };
    writeFileSync(resolve(root, 'report.json'), JSON.stringify(report, null, 2));
    writeFileSync(
      '.tools/unified-notifications/latest-native-report.json',
      JSON.stringify(report, null, 2),
    );
    console.log(JSON.stringify(report));
  } else {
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
        resolve('scripts/notification-overlay-target.ps1'),
        '-Output',
        root,
        '-Executable',
        app,
      ],
      { windowsHide: true, stdio: 'ignore' },
    );
    await eventually(() => existsSync(resolve(root, 'os-state.json')), 'Synthetic game surface');
    await configure('both');
    await click('Dashboard');
    await focusGame();
    append({
      event: 'ScanOrganic',
      ScanType: 'Log',
      SystemAddress: 1,
      Body: 1,
      Species: '$Codex_Ent_Stratum_07_Name;',
      Species_Localised: 'Stratum Tectonicas',
      Genus: '$Codex_Ent_Stratum_Genus_Name;',
    });
    await eventually(() => visible(), 'Journal-triggered unified overlay');
    const begun = os().shownAt,
      first = assertWindow();
    await eventually(
      () => execute('return !!document.querySelector(".unified-notice-layer")'),
      'Same application popup',
    );
    const appID = await execute(
      'return document.querySelector(".unified-notice-layer [data-notification-id]")?.dataset.notificationId',
    );
    assert.ok(appID);
    const records = await history();
    const firstRecord = records.find((r) => r.id === appID);
    assert.ok(firstRecord);
    assert.equal(firstRecord.category, 'exobiology');
    assert.equal(firstRecord.estimatedValue.credits, 19010800);
    await capture('native-exobiology-both');
    for (let i = 0; i < 4; i++) await invoke('get_snapshot');
    await eventually(() => !visible(), 'Native expiry', 10000);
    measurements.push({
      kind: 'exobiology',
      visibleMs: os().eventVisibleMs,
      bounds: first.bounds,
      style: first.style,
      focusPreserved: true,
    });
    // Allow any distinct sampling entry queued by the same journal event to finish.
    await pause(3800);
    checks.push(
      'Real synthetic journal → unified manager → same app/game ID → one persistent record per event; native style, focus, value, IPC and deadline',
    );
    for (const [duration, position, size] of [
      ['3', 'top-centre', 'compact'],
      ['5', 'bottom-centre', 'normal'],
      ['8', 'centre', 'large'],
    ]) {
      await configure('game', duration, position, size);
      await click('Test overlay');
      await focusGame();
      await eventually(() => visible(), 'Explicit settings overlay test');
      const t = os().shownAt,
        v = assertWindow();
      await capture(`test-${duration}-${position}`);
      await eventually(() => !visible(), 'Selected duration expiry', 12000);
      const elapsed = os().eventVisibleMs;
      const interrupted = os().hideForeground !== os().target;
      assert.ok(
        interrupted ||
          (elapsed >= Number(duration) * 1000 - 700 && elapsed <= Number(duration) * 1000 + 700),
        'Uninterrupted duration mismatch ' + elapsed,
      );
      if (interrupted)
        checks.push(
          `Duration ${duration}s interrupted by foreground change; uninterrupted game acceptance remains manual`,
        );
      measurements.push({
        kind: 'test',
        duration: Number(duration),
        position,
        size,
        visibleMs: elapsed,
        interrupted,
        bounds: v.bounds,
      });
    }
    assert.ok(
      (await history()).every((r) => !r.test),
      'Test notification leaked into live history',
    );
    checks.push(
      'Three/five/eight-second settings exercises, centre/top/bottom, all sizes; interruption status is recorded per measurement; test labels excluded from history',
    );
    await configure('game', '8');
    await click('Test overlay');
    await focusGame();
    await eventually(() => visible(), 'Move/focus test');
    control('move-target');
    await eventually(() => {
      const v = os();
      return (
        v.game.x === 128 &&
        v.bounds.x >= v.game.x &&
        v.bounds.x + v.bounds.width <= v.game.x + v.game.width + 2
      );
    }, 'Follow moved client');
    assertWindow();
    control('focus-main');
    await eventually(() => !visible(), 'Hide over unrelated foreground');
    assert.notEqual(os().foreground, os().overlay);
    control('focus-target');
    await eventually(() => visible(), 'Return within same deadline');
    control('minimize-target');
    await eventually(() => os().targetMinimized && !visible(), 'Hide minimized game');
    await pause(8500);
    control('restore-target');
    await focusGame();
    await pause(500);
    assert.equal(visible(), false, 'Expired notice replayed on restore');
    checks.push(
      'Event-driven movement, foreground changes, minimization and hard deadline with no delayed replay',
    );
    await configure('game');
    await click('Dashboard');
    await focusGame();
    control('minimize-main');
    await eventually(() => os().mainMinimized, 'App minimized');
    append({
      event: 'FSSSignalDiscovered',
      SystemAddress: 1,
      SignalName: 'Synthetic HGE',
      USSType: '$USS_Type_VeryValuableSalvage;',
      TimeRemaining: 600,
    });
    await eventually(() => visible(), 'HGE while main minimized');
    assertWindow();
    await capture('native-hge-minimized');
    await eventually(
      async () =>
        (await history()).some((r) => r.category === 'hge' && r.verification === 'journal'),
      'HGE history',
    );
    await pause(3500);
    append({
      event: 'Scan',
      SystemAddress: 1,
      BodyID: 9,
      BodyName: 'Synthetic Alpha 9',
      PlanetClass: 'Gas giant',
      ReserveLevel: 'PristineResources',
      Rings: [
        {
          Name: 'Synthetic Alpha 9 A Ring',
          RingClass: 'eRingClass_Metallic',
          MassMT: 1,
          InnerRad: 1,
          OuterRad: 2,
        },
      ],
    });
    append({
      event: 'SAASignalsFound',
      SystemAddress: 1,
      BodyID: 10,
      BodyName: 'Synthetic Alpha 9 A Ring',
      Signals: [{ Type: 'Platinum', Count: 2 }],
    });
    await eventually(
      async () => (await history()).some((r) => r.category === 'mining'),
      'Mining history',
    );
    await eventually(() => visible(), 'Pristine mining overlay');
    assertWindow();
    await capture('native-mining');
    await pause(6500);
    append({ event: 'Powerplay', Power: 'Aisling Duval', Rank: 2, Merits: 1000 });
    await pause(500);
    append({
      event: 'PowerplayRank',
      Power: 'Aisling Duval',
      Rank: 3,
    });
    await eventually(
      async () => (await history()).some((r) => r.category === 'powerplay'),
      'Powerplay history',
    );
    await eventually(() => visible(), 'Powerplay overlay');
    assertWindow();
    await capture('native-powerplay');
    await pause(3500);
    checks.push(
      'HGE, pristine mining and Powerplay journal events use the shared game surface while main app is minimized',
    );
    const archive = await history();
    assert.ok(
      ['exobiology', 'hge', 'mining', 'powerplay'].every((k) =>
        archive.some((r) => r.category === k),
      ),
    );
    append({
      event: 'FSDJump',
      StarSystem: 'Synthetic Beta',
      SystemAddress: 2,
      StarPos: [10, 0, 0],
    });
    await pause(600);
    assert.equal(visible(), false);
    await invoke('start_demo');
    await pause(500);
    assert.equal(visible(), false);
    await invoke('connect_journal', { directory: journals });
    await pause(700);
    assert.equal(visible(), false);
    checks.push('Jump, replay and reconnect isolation');
    await configure('app');
    await click('Dashboard');
    control('focus-main');
    const shot = resolve('docs/screenshots/unified-notifications/native-app-1080x960.png');
    const resized = spawnSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-ExecutionPolicy',
        'Bypass',
        '-WindowStyle',
        'Hidden',
        '-File',
        resolve('scripts/preview-window.ps1'),
        '-Executable',
        app,
        '-Width',
        '1080',
        '-Height',
        '960',
      ],
      { encoding: 'utf8', windowsHide: true },
    );
    if (resized.status) throw Error(resized.stderr);
    await pause(400);
    append({
      event: 'FSSSignalDiscovered',
      SystemAddress: 2,
      SignalName: 'Synthetic second HGE',
      USSType: '$USS_Type_VeryValuableSalvage;',
      TimeRemaining: 600,
    });
    await eventually(() => count('.unified-notice-layer').then((n) => n === 1), 'Native app popup');
    await pause(300);
    const captured = spawnSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-ExecutionPolicy',
        'Bypass',
        '-WindowStyle',
        'Hidden',
        '-File',
        resolve('scripts/preview-window.ps1'),
        '-Executable',
        app,
        '-Screenshot',
        shot,
      ],
      { encoding: 'utf8', windowsHide: true },
    );
    if (captured.status) throw Error(captured.stderr);
    measurements.push({
      kind: 'native-main-window',
      geometry: JSON.parse(captured.stdout.trim().split(/\r?\n/).at(-1)),
      screenshot: shot,
    });
    await pause(3500);
    const before = await history();
    await stop();
    await start();
    await pause(1000);
    assert.equal(visible(), false);
    const after = await history();
    assert.equal(after.length, before.length);
    assert.ok(after.every((r) => r.finishedAt));
    checks.push('SQLite history and settings survive packaged restart without replay');
    assert.ok(
      readFileSync(log).subarray(0, initialJournal.length).equals(initialJournal),
      'Journal modified',
    );
    assert.equal(existsSync(resolve(root, 'production-must-not-be-used')), false);
    await stop();
    await eventually(() => !visible(), 'Overlay cleanup');
    const report = {
      version: info.version,
      identity: info.identifier,
      passed: true,
      checks,
      measurements,
      history: after.map((r) => ({
        id: r.id,
        category: r.category,
        verification: r.verification,
        severity: r.severity,
      })),
      root,
      limitations: [
        'Synthetic Win32 target only; actual Elite Dangerous windowed/borderless gameplay acceptance remains manual',
        'Physical multi-monitor and DPI changes not performed; negative origins and scaling covered by Rust geometry tests',
        'Exclusive fullscreen unverified',
      ],
    };
    writeFileSync(resolve(root, 'report.json'), JSON.stringify(report, null, 2));
    writeFileSync(
      '.tools/unified-notifications/latest-native-report.json',
      JSON.stringify(report, null, 2),
    );
    console.log(JSON.stringify(report));
  }
} catch (e) {
  console.error(e.stack, logs.slice(-1600));
  writeFileSync(
    resolve(root, 'failure.json'),
    JSON.stringify({ error: String(e), checks, measurements }, null, 2),
  );
  process.exitCode = 1;
} finally {
  if (session)
    try {
      await stop();
    } catch {}
  control('stop-target');
  await pause(500);
  helper?.kill();
  driver.kill();
}
