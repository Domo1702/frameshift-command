// Packaged Preview acceptance. All journal and WebView data here is synthetic and isolated.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const root = resolve('.tools/operations/native-' + Date.now()),
  journals = resolve(root, 'journals');
fs.mkdirSync(journals, { recursive: true });
const screenshotDirectory = process.env.OPERATIONS_SCREENSHOTS || 'docs/screenshots/operations';
fs.mkdirSync(screenshotDirectory, { recursive: true });
const file = resolve(journals, 'Journal.SyntheticOperations.log'),
  start = Date.now();
const initial = [
  { event: 'Fileheader', Odyssey: true, gameversion: '4.0' },
  {
    event: 'LoadGame',
    FID: 'OPS-OTHER',
    Commander: 'SYNTHETIC SECOND COMMANDER',
    Credits: 777,
    Ship: 'python',
    ShipID: 2,
  },
  {
    event: 'LoadGame',
    FID: 'OPS-QA',
    Commander: 'SYNTHETIC OPERATIONS QA',
    Credits: 123456789,
    Ship: 'federation_corvette',
    ShipID: 1,
  },
  {
    event: 'Location',
    StarSystem: 'SYNTHETIC SOL',
    SystemAddress: 1,
    StarPos: [0, 0, 0],
    Docked: false,
  },
  {
    event: 'Loadout',
    Ship: 'federation_corvette',
    ShipID: 1,
    ShipName: 'SIMULATED STARBOUND',
    HullHealth: 0.8,
    CargoCapacity: 192,
    FuelCapacity: { Main: 32 },
    Modules: [
      { Slot: 'LargeHardpoint1', Item: 'hpt_mininglaser_fixed_medium', On: true },
      { Slot: 'Slot01_Size6', Item: 'int_refinery_size4_class5', On: true },
      { Slot: 'LargeHardpoint2', Item: 'hpt_beamlaser_fixed_large', On: true },
      {
        Slot: 'HugeHardpoint1',
        Item: 'hpt_multicannon_gimbal_huge',
        On: true,
        AmmoInClip: 90,
        AmmoInHopper: 2010,
      },
      {
        Slot: 'HugeHardpoint2',
        Item: 'hpt_multicannon_gimbal_huge',
        On: true,
        AmmoInClip: 90,
        AmmoInHopper: 2010,
      },
    ],
  },
  {
    event: 'Scan',
    BodyName: 'SYNTHETIC SOL A 2',
    BodyID: 2,
    SystemAddress: 1,
    PlanetClass: 'Rocky body',
    ReserveLevel: 'PristineResources',
  },
  { event: 'SupercruiseExit', Body: 'SYNTHETIC SOL A 2', BodyType: 'Planet', SystemAddress: 1 },
  {
    event: 'ProspectedAsteroid',
    Materials: [
      { Name: 'platinum', Proportion: 28 },
      { Name: 'painite', Proportion: 14 },
    ],
    Content: '$AsteroidMaterialContent_High;',
    Remaining: 42,
  },
  { event: 'MiningRefined', Type: 'platinum' },
  {
    event: 'Cargo',
    Vessel: 'Ship',
    Inventory: [
      { Name: 'platinum', Count: 22 },
      { Name: 'drones', Count: 8 },
    ],
  },
  {
    event: 'ShipTargeted',
    TargetLocked: true,
    Ship: 'krait_mkii',
    ScanStage: 3,
    PilotName: 'SYNTHETIC Rogue Seven',
    PilotRank: 'Dangerous',
    LegalStatus: 'Wanted',
    Faction: 'QA Pirates',
    Bounty: 230000,
    ShieldHealth: 72,
    HullHealth: 48,
  },
  { event: 'Bounty', TotalReward: 230000 },
  { event: 'FactionKillBond', Reward: 350000 },
  { event: 'RedeemVoucher', Type: 'bounty', Amount: 100000 },
];
fs.writeFileSync(
  file,
  initial
    .map((e, i) =>
      JSON.stringify({ timestamp: new Date(start - 60000 + i * 1000).toISOString(), ...e }),
    )
    .join('\n') + '\n',
);
const append = (e) =>
  fs.appendFileSync(file, JSON.stringify({ timestamp: new Date().toISOString(), ...e }) + '\n');
const status = (changes = {}) =>
  fs.writeFileSync(
    resolve(journals, 'Status.json'),
    JSON.stringify({
      timestamp: new Date().toISOString(),
      event: 'Status',
      Flags: 2 ** 24 + 8 + 64,
      Pips: [8, 4, 0],
      FireGroup: 2,
      Fuel: { FuelMain: 13.2 },
      Cargo: 30,
      ...changes,
    }),
  );
const driver = spawn(
  process.env.TAURI_DRIVER || 'F:\\AI Tools\\Creator\\.tools\\cargo\\bin\\tauri-driver.exe',
  [
    '--port',
    '4519',
    '--native-port',
    '4520',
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
const report = {
  passed: false,
  previewVersion: JSON.parse(fs.readFileSync('src-tauri/tauri.preview.conf.json', 'utf8')).version,
  syntheticData: true,
  installerExecuted: false,
  liveGameAcceptance: false,
  checks: {},
  layouts: [],
  screenshots: [],
};
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function request(method, path, body) {
  const r = await fetch('http://127.0.0.1:4519' + path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(25000),
  });
  const d = await r.json();
  if (!r.ok || d.value?.error) throw Error(JSON.stringify(d));
  return d.value;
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
const snapshot = () => invoke('get_snapshot');
const commander = async () => (await snapshot()).state.commanders['OPS-QA:Live'];
async function nav(name) {
  await execute(
    'Array.from(document.querySelectorAll(".sidebar button")).find(b=>b.textContent.trim()===arguments[0]).click();',
    [name],
  );
  await until(
    () =>
      execute(
        'if(!document.querySelector(".operations-cockpit")){const b=[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==="Live Mining");if(b)b.click();}return !!document.querySelector(".operations-cockpit");',
      ),
    'cockpit',
  );
}
async function shot(name) {
  const path = `${screenshotDirectory}/native-${name}.png`;
  fs.writeFileSync(
    path,
    Buffer.from(await request('GET', `/session/${session}/screenshot`), 'base64'),
  );
  report.screenshots.push(path);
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
  report.build = await invoke('get_build_info');
  assert.equal(report.build.identifier, 'com.frameshift.command.preview');
  assert.equal(report.build.updatesEnabled, false);
  assert.equal(report.build.version, report.previewVersion);
  await invoke('connect_journal', { directory: journals });
  await until(
    async () => (await commander())?.operations?.prospector?.Remaining === 42,
    'historical import',
  );
  status();
  await until(async () => (await commander()).companion.Status?.Cargo === 30, 'Status watcher');
  let c = await commander();
  assert.equal(c.operations.mining.counts.refined, 1);
  assert.equal(c.operations.combat.counts.bounty_credits, 230000);
  assert.equal(c.operations.combat.counts.bounty_redeemed, 100000);
  assert.equal(c.operations.combat.counts.bond_credits, 350000);
  assert.equal(
    c.operations.recent.every((r) => r.historical),
    true,
  );
  report.checks.historicalImportAndSeparateTotals = true;
  await nav('Mining');
  report.actualWindowLayouts = [];
  for (const kind of ['Mining', 'Combat Operations']) {
    await nav(kind);
    if (kind === 'Combat Operations') {
      await until(
        () =>
          execute(
            'const a=document.querySelector(".ops-own-combat img"), b=document.querySelector(".ops-loadout-hull img"); return !!a && !!b && a.complete && b.complete && a.naturalWidth>100 && b.naturalWidth>100 && a.src.includes("federation_corvette-cutout-ai.png") && b.src.includes("federation_corvette-schematic-ai.png");',
          ),
        'Combat cut-out and schematic paint',
      );
      report.checks.combatCutoutAndSchematicArtwork = true;
      const commandPanel = await execute(
        `const e=document.querySelector('.ops-own-combat'),g=e.closest('.ops-combat-layout');return {first:g.firstElementChild.contains(e),full:Math.abs(e.getBoundingClientRect().width-g.clientWidth)<2,ammo:e.querySelector('.ops-hardpoint-summary').textContent}`,
      );
      assert.equal(commandPanel.first, true);
      assert.equal(commandPanel.full, true);
      assert.match(commandPanel.ammo, /90 \/ 2,010 each/);
      assert.match(commandPanel.ammo, /Last recorded/);
      assert.match(commandPanel.ammo, /No ammunition/);
      status({ Flags: 2 ** 24 + 8 + 32 + 1024 + 65536 + 1048576 });
      await until(
        () =>
          execute(
            'return document.querySelector(".ops-ship-state-strip").textContent.includes("Mass lockLOCKED")',
          ),
        'live status chips',
      );
      assert.equal(
        await execute(
          'return document.querySelector(".ops-hardpoint-summary").textContent.includes("90 / 2,010 each")',
        ),
        true,
      );
      status();
      report.checks.fullWidthShipRecordedAmmoAndLiveFlags = true;
    }
    const nativeOuter = await invoke('plugin:window|outer_size', { label: 'main' });
    const viewport = await execute(
      'return {width:innerWidth,height:innerHeight,overflow:document.documentElement.scrollWidth>innerWidth};',
    );
    assert.deepEqual(nativeOuter, { width: 1080, height: 960 });
    assert.equal(viewport.overflow, false);
    report.actualWindowLayouts.push({ kind, nativeOuter, viewport });
    await shot('actual-window-' + (kind === 'Mining' ? 'mining' : 'combat'));
  }
  report.layoutMeasurementNote =
    'Actual startup outer size is checked separately. WebDriver matrix resizes the embedded view, not the Windows host; physical multi-monitor and DPI acceptance remains manual.';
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
    const webdriverRect = await request('POST', `/session/${session}/window/rect`, {
      width,
      height,
    });
    for (const kind of ['Mining', 'Combat Operations']) {
      await nav(kind);
      const viewport = await execute(
        'return {width:innerWidth,height:innerHeight,overflow:document.documentElement.scrollWidth>innerWidth,clipped:[...document.querySelectorAll(".operations-cockpit button,.operations-cockpit select")].some(e=>{const r=e.getBoundingClientRect();return r.width>0&&(r.left<0||r.right>innerWidth+1)})};',
      );
      assert.equal(viewport.overflow, false);
      assert.equal(viewport.clipped, false);
      const nativeOuter = await invoke('plugin:window|outer_size', { label: 'main' });
      report.layouts.push({
        kind,
        requested: { width, height },
        webdriverRect,
        nativeOuter,
        viewport,
      });
      if ((width === 1080 && height === 960) || width === 1920 || width === 560)
        await shot(`${kind === 'Mining' ? 'mining' : 'combat'}-${width}x${height}`);
    }
  }
  await request('POST', `/session/${session}/window/rect`, { width: 1080, height: 960 });
  await nav('Mining');
  let then = Date.now();
  append({
    event: 'ProspectedAsteroid',
    Materials: [{ Name: 'gold', Proportion: 9 }],
    MotherlodeMaterial: 'opal',
  });
  await until(
    async () => (await commander()).operations.prospector?.MotherlodeMaterial === 'opal',
    'new prospector',
  );
  report.checks.prospectorUpdateLatencyMs = Date.now() - then;
  c = await commander();
  assert.equal(c.operations.prospector.Remaining, undefined);
  assert.equal(c.operations.prospector.Materials.length, 1);
  assert.match(
    await execute('return document.querySelector(".ops-asteroid").textContent'),
    /Void Opal/,
  );
  append({ event: 'MiningRefined', Type: 'gold' });
  append({ event: 'CollectCargo', Type: 'gold' });
  append({ event: 'Cargo', Vessel: 'Ship', Inventory: [{ Name: 'gold', Count: 10 }] });
  await until(async () => (await commander()).operations.mining.refined.gold === 1, 'refined');
  c = await commander();
  assert.equal(c.operations.mining.counts.refined, 2);
  assert.equal(c.operations.mining.counts.unknown_pickup_quantity, 1);
  report.checks.refinementAndCargoNoDoubleCount = true;
  const prefs = { ...c.operations.mining_settings, estimates: true, hidden: ['loadout'] };
  await invoke('operations_control', {
    commanderId: c.id,
    demo: false,
    kind: 'mining',
    action: 'settings',
    settings: prefs,
  });
  await until(
    () =>
      execute(
        'return document.querySelector(".ops-session").textContent.includes("Value unavailable")',
      ),
    'missing prices',
  );
  await invoke('operations_control', {
    commanderId: c.id,
    demo: false,
    kind: 'mining',
    action: 'reset',
  });
  append({ event: 'MiningRefined', Type: 'gold' });
  await until(async () => (await commander()).operations.mining.counts.refined === 1, 'reset');
  report.checks.resetAndPreferences = true;
  const burstStart = Date.now();
  fs.appendFileSync(
    file,
    Array.from({ length: 25 }, () =>
      JSON.stringify({ event: 'MiningRefined', timestamp: new Date().toISOString(), Type: 'gold' }),
    ).join('\n') + '\n',
  );
  await until(
    async () => (await commander()).operations.mining.counts.refined === 26,
    'rapid refinement burst',
  );
  report.checks.rapid25EventBurstMs = Date.now() - burstStart;
  await nav('Combat Operations');
  const layoutKey = 'operations_combat_layout:live:OPS-QA:Live';
  const layoutOrder = () =>
    execute('return [...document.querySelectorAll(".ops-layout-panel")].map(e=>e.dataset.panelId)');
  await until(
    () =>
      execute(
        'return [...document.querySelectorAll("button")].some(b=>b.textContent.trim()==="Arrange panels" && !b.disabled)',
      ),
    'layout ready',
  );
  await execute(
    '[...document.querySelectorAll("button")].find(b=>b.textContent.trim()==="Arrange panels").click()',
  );
  const drag = await execute(
    `const a=document.querySelector('button[aria-label="Move Current Scanned Target"]');a.scrollIntoView({block:'center'});const ar=a.getBoundingClientRect(),br=document.querySelector('[data-panel-id="session"]').getBoundingClientRect();return {x:Math.round(ar.x+ar.width/2),y:Math.round(ar.y+ar.height/2),toX:Math.round(br.x+br.width/2),toY:Math.round(br.y+40)};`,
  );
  await request('POST', `/session/${session}/actions`, {
    actions: [
      {
        type: 'pointer',
        id: 'layout-mouse',
        parameters: { pointerType: 'mouse' },
        actions: [
          { type: 'pointerMove', duration: 0, x: drag.x, y: drag.y, origin: 'viewport' },
          { type: 'pointerDown', button: 0 },
          { type: 'pause', duration: 200 },
          { type: 'pointerMove', duration: 150, x: drag.x + 8, y: drag.y + 4, origin: 'viewport' },
          { type: 'pointerMove', duration: 600, x: drag.toX, y: drag.toY, origin: 'viewport' },
          { type: 'pause', duration: 200 },
          { type: 'pointerUp', button: 0 },
        ],
      },
    ],
  });
  const savedOrder = ['ship', 'session', 'target', 'activity', 'history', 'loadout'];
  await until(
    async () => JSON.stringify(await layoutOrder()) === JSON.stringify(savedOrder),
    'native mouse drag',
  );
  await until(
    async () =>
      JSON.stringify((await invoke('get_preference', { key: layoutKey }))?.order) ===
      JSON.stringify(savedOrder),
    'layout saved',
  );
  await execute(
    `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Cockpit settings').click()`,
  );
  await execute(
    `[...document.querySelectorAll('label')].find(b=>b.textContent.trim()==='Show history').querySelector('input').click()`,
  );
  await until(async () => (await layoutOrder()).length === 5, 'hide history compaction');
  assert.equal(
    await execute(
      `const grid=document.querySelector('.ops-combat-layout'),r=[...grid.querySelectorAll('.ops-layout-panel')].map(e=>e.getBoundingClientRect());return Math.abs(r[0].width-grid.clientWidth)<2 && Math.abs(r[3].top-r[4].top)<2`,
    ),
    true,
  );
  await execute(
    `[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Cockpit settings').click();[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Done arranging').click();document.querySelector('.ops-combat-layout').scrollIntoView({block:'start'})`,
  );
  await shot('movable-panels');
  report.checks.nativePanelDragHiddenCompactionAndSave = true;
  const combatBeforeTravel = (await commander()).operations.combat;
  await invoke('operations_control', {
    commanderId: 'OPS-QA:Live',
    demo: false,
    kind: 'combat',
    action: 'start',
  });
  assert.deepEqual((await commander()).operations.combat, combatBeforeTravel);
  append({ event: 'StartJump', JumpType: 'Supercruise' });
  append({ event: 'SupercruiseEntry' });
  append({ event: 'SupercruiseExit', Body: 'SYNTHETIC SOL A 2' });
  append({ event: 'Bounty', TotalReward: 1000 });
  await until(
    async () => (await commander()).operations.combat.counts.bounty_credits === 231000,
    'combat awards across supercruise',
  );
  assert.equal((await commander()).operations.combat.started, combatBeforeTravel.started);
  await until(
    () =>
      execute('return document.querySelector(".ops-session").textContent.includes("231,000 Cr")'),
    'retained bounty total UI',
  );
  const combatTimer = await execute(
    'return document.querySelector(".ops-session header time").textContent',
  );
  assert.notEqual(combatTimer, '00:00:00');
  await until(
    async () =>
      (await execute('return document.querySelector(".ops-session header time").textContent')) !==
      combatTimer,
    'running combat timer',
  );
  await shot('combat-totals-after-travel');
  report.checks.combatTravelStartAndRunningTimer = true;
  // Mining deliberately ends on departure. Seed a new outing for the later
  // restart/pricing checks, rather than expecting its pre-travel totals to survive.
  assert.deepEqual((await commander()).operations.mining.counts, {});
  for (let i = 0; i < 26; i++) append({ event: 'MiningRefined', Type: 'gold' });
  await until(
    async () => (await commander()).operations.mining.counts.refined === 26,
    'new mining outing after departure',
  );
  for (let stage = 0; stage <= 3; stage++) {
    append({
      event: 'ShipTargeted',
      TargetLocked: true,
      Ship: 'anaconda',
      ScanStage: stage,
      PilotName: 'SYNTHETIC Pilot',
      ShieldHealth: 50,
      HullHealth: 70,
      LegalStatus: 'Clean',
      Bounty: 0,
    });
    await until(
      async () => (await commander()).operations.target?.ScanStage === stage,
      'stage ' + stage,
    );
    const t = (await commander()).operations.target;
    assert.equal('PilotName' in t, stage >= 1);
    assert.equal('HullHealth' in t, stage >= 2);
    assert.equal('Bounty' in t, stage >= 3);
  }
  append({ event: 'ShipTargeted', TargetLocked: false });
  await until(async () => (await commander()).operations.target === null, 'target loss');
  await until(
    () =>
      execute(
        'return document.querySelector(".ops-target").textContent.includes("No current target lock")',
      ),
    'target cleared UI',
  );
  report.checks.scanStagesAndLoss = true;
  append({ event: 'HullDamage', Health: 0.6 });
  append({ event: 'HullDamage', Health: 0.2, Fighter: true });
  append({ event: 'ShieldState', ShieldsUp: false });
  await until(async () => (await commander()).operations.shields?.up === false, 'shields down');
  assert.equal((await commander()).operations.hull.value, 0.6);
  await until(
    () =>
      execute(
        'return document.querySelector(".ops-combat-status-values")?.textContent.includes("DOWN")',
      ),
    'shield UI',
  );
  status({ Pips: [3, 5, 4], FireGroup: 1 });
  await until(
    () =>
      execute(
        'return document.querySelector(".ops-combat-status-values")?.textContent.includes("UP")',
      ),
    'Status shields up',
  );
  report.checks.hullFighterIsolationAndShieldState = true;
  append({ event: 'UnderAttack', Target: 'You' });
  await until(
    () =>
      execute(
        'return document.querySelector(".ops-warning")?.textContent.includes("UNDER ATTACK")',
      ),
    'attack warning',
  );
  await until(() => execute('return !document.querySelector(".ops-warning")'), 'warning expiry');
  report.checks.warningExpiry = true;
  await invoke('disconnect_journal');
  await until(
    () =>
      execute(
        'return document.querySelector(".ops-connection").textContent.includes("Disconnected")',
      ),
    'disconnect',
  );
  await invoke('connect_journal', { directory: journals });
  status();
  await until(async () => (await snapshot()).connection.status === 'Watching', 'reconnect');
  report.checks.disconnectReconnect = true;
  await execute(
    `const e=document.querySelector('select[aria-label="Commander profile"]');e.value=arguments[0];e.dispatchEvent(new Event("change",{bubbles:true}));`,
    ['OPS-OTHER:Live'],
  );
  await until(
    () =>
      execute(
        'return document.querySelector(".ops-own").textContent.includes("Python") && document.querySelector(".ops-connection").textContent.includes("Disconnected")',
      ),
    'other commander',
  );
  await execute(
    `const e=document.querySelector('select[aria-label="Commander profile"]');e.value=arguments[0];e.dispatchEvent(new Event("change",{bubbles:true}));`,
    ['OPS-QA:Live'],
  );
  await until(
    () =>
      execute('return document.querySelector(".ops-own").textContent.includes("Federal Corvette")'),
    'selected Commander restored',
  );
  await invoke('start_demo');
  assert.equal((await snapshot()).demo, true);
  await until(
    () =>
      execute(
        'return document.querySelector(".ops-simulation")?.textContent.includes("SIMULATED")',
      ),
    'replay',
  );
  await invoke('connect_journal', { directory: journals });
  await until(async () => (await snapshot()).demo === false, 'live again');
  report.checks.commanderReplayIsolation = true;
  const original = fs.readFileSync(file),
    before = await commander();
  await request('DELETE', `/session/${session}`);
  session = undefined;
  await open();
  await until(
    async () => (await commander())?.operations?.mining?.counts.refined === 26,
    'restart',
  );
  c = await commander();
  assert.equal(c.operations.mining_settings.estimates, true);
  assert.deepEqual(c.operations.mining_settings.hidden, ['loadout']);
  assert.equal(c.credits, before.credits);
  assert.equal(c.operations.combat.counts.bounty_credits, 231000);
  assert.deepEqual(fs.readFileSync(file), original);
  report.checks.restartAndReadOnly = true;
  await nav('Combat Operations');
  await until(
    async () =>
      JSON.stringify(await layoutOrder()) ===
      JSON.stringify(savedOrder.filter((id) => id !== 'history')),
    'layout and visibility restored after restart',
  );
  assert.equal(
    await invoke('get_preference', { key: 'operations_combat_layout:live:OPS-OTHER:Live' }),
    null,
  );
  assert.equal(
    await invoke('get_preference', { key: 'operations_combat_layout:replay:OPS-QA:Live' }),
    null,
  );
  report.checks.panelLayoutRestartAndCommanderIsolation = true;
  await nav('Mining');
  append({
    event: 'Loadout',
    Ship: 'federation_corvette',
    ShipID: 1,
    Modules: [
      { Slot: 'Slot01_Size5', Item: 'int_multidronecontrol_miningv2_size5_class5', On: true },
    ],
  });
  append({ event: 'LaunchDrone', Type: 'Collection' });
  await until(
    async () => (await commander()).operations.collector_launches.length === 1,
    'collector launch',
  );
  await until(
    () =>
      execute(
        'return document.querySelector(".operations-cockpit").textContent.includes("~1 / 14")',
      ),
    'collector estimate UI',
  );
  fs.writeFileSync(
    resolve(journals, 'Market.json'),
    JSON.stringify({
      event: 'Market',
      timestamp: new Date().toISOString(),
      MarketID: 42,
      StationName: 'SYNTHETIC QA MARKET',
      Items: [{ Name: '$gold_name;', SellPrice: 100, MeanPrice: 50 }],
    }),
  );
  await until(
    async () => (await commander()).companion.Market?.Items?.[0]?.SellPrice === 100,
    'market companion',
  );
  await until(
    () => execute('return document.querySelector(".ops-session").textContent.includes("2,600 Cr")'),
    'priced dollar-prefixed session value',
  );
  report.checks.dollarSymbolsMarketCompanionAndCollectorEstimate = true;
  await shot('estimates-collectors-preview2');
  report.passed = true;
  fs.writeFileSync(
    process.env.OPERATIONS_REPORT || 'docs/operations-native-verification.json',
    JSON.stringify(report, null, 2) + '\n',
  );
  console.log(JSON.stringify(report));
} catch (e) {
  fs.writeFileSync(
    resolve(root, 'failure.json'),
    JSON.stringify(
      {
        error: String(e),
        report,
        logs,
        screen: session ? await execute('return document.body.innerText').catch(() => null) : null,
      },
      null,
      2,
    ),
  );
  console.error(String(e), root);
  process.exitCode = 1;
} finally {
  if (session) await request('DELETE', `/session/${session}`).catch(() => {});
  driver.kill();
}
