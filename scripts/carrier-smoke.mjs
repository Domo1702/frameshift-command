// Packaged Windows acceptance: synthetic, read-only journals and isolated Preview data.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const root = resolve('.tools/carrier/native-' + Date.now()),
  journals = resolve(root, 'journals');
fs.mkdirSync(journals, { recursive: true });
fs.mkdirSync('docs/screenshots/carrier', { recursive: true });
const file = resolve(journals, 'Journal.SyntheticCarrier.log');
const start = Date.now();
const initial = [
  { event: 'Fileheader', Odyssey: true, gameversion: '4.0' },
  {
    event: 'LoadGame',
    FID: 'CARRIER-OTHER',
    Commander: 'SYNTHETIC SECOND COMMANDER',
    Credits: 777,
  },
  {
    event: 'LoadGame',
    FID: 'CARRIER-QA',
    Commander: 'SYNTHETIC CARRIER QA',
    Credits: 123456789,
    Ship: 'Anaconda',
    ShipID: 1,
  },
  {
    event: 'Location',
    StarSystem: 'Shinrarta Dezhra',
    StarPos: [0, 0, 0],
    SystemAddress: 1,
    Docked: true,
    StationType: 'FleetCarrier',
    MarketID: 42,
    StationName: 'SYNTHETIC STARBOUND',
  },
  {
    event: 'CarrierStats',
    CarrierID: 42,
    Name: 'SYNTHETIC STARBOUND',
    Callsign: 'X7Q-2VN',
    FuelLevel: 742,
    SpaceUsage: { FreeSpace: 8420 },
    DockingAccess: 'all',
    Crew: [
      ...['Repair', 'Refuel', 'Rearm', 'Shipyard', 'Commodities'].map((CrewRole) => ({
        CrewRole,
        Activated: true,
        Enabled: true,
      })),
      { CrewRole: 'Outfitting', Activated: true, Enabled: false },
    ],
  },
  {
    event: 'CarrierJumpRequest',
    CarrierID: 42,
    SystemName: 'LHS 20',
    DepartureTime: new Date(start + 522000).toISOString(),
  },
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
const driver = spawn(
  process.env.TAURI_DRIVER || 'F:\\AI Tools\\Creator\\.tools\\cargo\\bin\\tauri-driver.exe',
  [
    '--port',
    '4499',
    '--native-port',
    '4500',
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
  main,
  overlay,
  logs = '';
driver.stdout.on('data', (b) => (logs += b));
driver.stderr.on('data', (b) => (logs += b));
const report = {
  passed: false,
  syntheticData: true,
  installerExecuted: false,
  checks: {},
  layouts: [],
  screenshots: [],
  liveGameAcceptance: false,
};
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function request(method, path, body) {
  const r = await fetch('http://127.0.0.1:4499' + path, {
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
async function switchTo(handle) {
  await request('POST', `/session/${session}/window`, { handle });
}
async function screenshot(name) {
  const path = `docs/screenshots/carrier/native-${name}.png`;
  fs.writeFileSync(
    path,
    Buffer.from(await request('GET', `/session/${session}/screenshot`), 'base64'),
  );
  report.screenshots.push(path);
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
  main = await request('GET', `/session/${session}/window`);
  await until(() => execute('return !!document.querySelector(".sidebar")'), 'app');
}
async function findOverlay() {
  const handles = await request('GET', `/session/${session}/window/handles`);
  for (const h of handles) {
    await switchTo(h);
    if (await execute('return !!document.querySelector(".carrier-floating")')) {
      overlay = h;
      return;
    }
  }
  throw Error('Carrier overlay handle not found');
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
  await invoke('connect_journal', { directory: journals });
  await until(
    async () => (await invoke('get_carrier_state')).carrier?.name === 'SYNTHETIC STARBOUND',
    'carrier import',
  );
  let state = await invoke('get_carrier_state');
  assert.equal(state.carrier.location, 'Shinrarta Dezhra');
  assert.equal(state.carrier.jump.destination, 'LHS 20');
  report.checks.loginLocationBeforeStats = true;
  await execute(
    'Array.from(document.querySelectorAll(".sidebar button")).find(b=>b.textContent.trim()==="Fleet Carrier").click();',
  );
  await until(
    () => execute('return !!document.querySelector(".carrier-workspace")'),
    'carrier tab',
  );
  for (const [width, height] of [
    [1080, 960],
    [1920, 1080],
    [560, 600],
  ]) {
    const webdriverRect = await request('POST', `/session/${session}/window/rect`, {
      width,
      height,
    });
    const viewport = await execute(
      'return {width:innerWidth,height:innerHeight,overflow:document.documentElement.scrollWidth>innerWidth};',
    );
    const nativeOuter = await invoke('plugin:window|outer_size', { label: 'main' });
    assert.equal(viewport.overflow, false);
    report.layouts.push({ requested: { width, height }, webdriverRect, nativeOuter, viewport });
    await screenshot(`${width}x${height}`);
  }
  await request('POST', `/session/${session}/window/rect`, { width: 1080, height: 960 });
  await invoke('configure_carrier_overlay', {
    value: { visible: true, width: 420, services: true, opacity: 0.94, scale: 1 },
  });
  await findOverlay();
  await until(
    () => execute('return document.querySelector(".carrier-destination")?.textContent==="LHS 20"'),
    'overlay render',
  );
  assert.equal(await invoke('plugin:window|is_always_on_top', { label: 'carrier-overlay' }), true);
  assert.equal(await invoke('plugin:window|is_visible', { label: 'carrier-overlay' }), true);
  report.checks.nativeTopmostVisible = true;
  const fit = await execute(
    'const e=document.querySelector(".carrier-floating");return {width:innerWidth,height:innerHeight,fit:e.scrollWidth<=e.clientWidth&&e.scrollHeight<=e.clientHeight};',
  );
  assert.equal(fit.fit, true);
  report.overlayViewport = fit;
  await screenshot('overlay-420');
  await invoke('carrier_overlay_action', { action: 'top-right' });
  await pause(250);
  const position = await invoke('get_preference', { key: 'carrier_overlay_position' });
  assert.ok(position);
  report.position = position;
  assert.deepEqual(
    await invoke('plugin:window|outer_position', { label: 'carrier-overlay' }),
    position,
  );
  await switchTo(main);
  const configured = await invoke('configure_carrier_overlay', {
    value: {
      ...state.settings,
      visible: true,
      clickThrough: true,
      width: 380,
      scale: 1.15,
      opacity: 0.6,
    },
  });
  assert.equal(configured.settings.locked, true);
  await assert.rejects(() => invoke('carrier_overlay_action', { action: 'drag' }), /Unlock/);
  await invoke('carrier_overlay_action', { action: 'recover' });
  state = await invoke('get_carrier_state');
  assert.equal(state.settings.clickThrough, false);
  assert.equal(state.settings.locked, false);
  report.checks.clickThroughAndRecovery = true;
  await invoke('configure_carrier_overlay', {
    value: { ...state.settings, width: 420, scale: 1, opacity: 0.94 },
  });
  const game = await invoke('notification_overlay_status');
  report.gameDetectedDuringTest = game.gameDetected;
  await invoke('disconnect_journal');
  await switchTo(overlay);
  const before = await execute('return document.querySelector(".carrier-clock").textContent;');
  await pause(2100);
  const after = await execute('return document.querySelector(".carrier-clock").textContent;');
  assert.notEqual(before, after);
  report.checks.countdownWithoutJournalWatcher = true;
  report.checks.gameClosed = game.gameDetected === false;
  await switchTo(main);
  await invoke('connect_journal', { directory: journals });
  append({
    event: 'CarrierJumpRequest',
    CarrierID: 42,
    SystemName: 'Deciat',
    DepartureTime: new Date(Date.now() + 1500).toISOString(),
  });
  await until(
    async () => (await invoke('get_carrier_state')).carrier.jump.destination === 'Deciat',
    'reschedule',
  );
  await switchTo(overlay);
  await until(
    () =>
      execute(
        'return document.querySelector(".carrier-jump-label")?.textContent==="Awaiting confirmation"',
      ),
    'deadline',
  );
  assert.equal((await invoke('get_carrier_state')).carrier.jump.status, 'scheduled');
  report.checks.deadlineDoesNotConfirmJump = true;
  await switchTo(main);
  append({ event: 'CarrierJumpCancelled', CarrierID: 42 });
  await until(
    async () => (await invoke('get_carrier_state')).carrier.jump.status === 'cancelled',
    'cancel',
  );
  report.checks.cancellation = true;
  await invoke('select_commander', { id: 'CARRIER-OTHER:Live' });
  assert.equal((await invoke('get_carrier_state')).carrier, null);
  report.checks.commanderIsolation = true;
  await invoke('select_commander', { id: 'CARRIER-QA:Live' });
  await pause(10);
  append({
    event: 'CarrierJumpRequest',
    CarrierID: 42,
    SystemName: 'Sirius',
    DepartureTime: new Date(Date.now() + 600000).toISOString(),
  });
  await until(
    async () => (await invoke('get_carrier_state')).carrier.jump.destination === 'Sirius',
    'second schedule',
  );
  await pause(10);
  append({
    event: 'CarrierJump',
    StationType: 'FleetCarrier',
    MarketID: 42,
    StarSystem: 'Sirius',
    SystemAddress: 2,
    StarPos: [1, 0, 0],
    Docked: true,
  });
  await until(
    async () => (await invoke('get_carrier_state')).carrier.jump.status === 'completed',
    'confirmed jump',
  );
  report.checks.completion = true;
  await invoke('start_demo');
  assert.equal((await invoke('get_carrier_state')).demo, true);
  assert.equal((await invoke('get_carrier_state')).carrier, null);
  report.checks.replayIsolation = true;
  await invoke('connect_journal', { directory: journals });
  await until(async () => !(await invoke('get_carrier_state')).demo, 'leave replay');
  const original = fs.readFileSync(file);
  await invoke('carrier_overlay_action', { action: 'top-right' });
  const savedPosition = await invoke('get_preference', { key: 'carrier_overlay_position' });
  await request('DELETE', `/session/${session}`);
  session = undefined;
  await open();
  await until(
    async () => (await invoke('get_carrier_state')).carrier?.jump.status === 'completed',
    'restart',
  );
  state = await invoke('get_carrier_state');
  assert.equal(state.settings.visible, true);
  assert.equal(state.carrier.location, 'Sirius');
  await findOverlay();
  assert.equal(await invoke('plugin:window|is_visible', { label: 'carrier-overlay' }), true);
  assert.deepEqual(
    await invoke('plugin:window|outer_position', { label: 'carrier-overlay' }),
    savedPosition,
  );
  assert.deepEqual(fs.readFileSync(file), original);
  report.checks.restartAndReadOnly = true;
  report.passed = true;
  fs.writeFileSync('docs/carrier-native-verification.json', JSON.stringify(report, null, 2) + '\n');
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
