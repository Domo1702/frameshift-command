import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, appendFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

// Packaged Windows end-to-end regression, using synthetic journals and isolated data.
const app = resolve(
  process.env.SHIP_TEST_APP || '.tools/mining-preview/FrameShift-Command-Mining-Preview-2.exe',
);
const root = resolve('.tools/ship-readings-native-' + Date.now());
const journals = resolve(root, 'journals');
mkdirSync(journals, { recursive: true });
const journal = resolve(journals, 'Journal.SyntheticShip.log');
let tick = 0;
const append = (record) =>
  appendFileSync(
    journal,
    JSON.stringify({ timestamp: new Date(Date.now() + tick++).toISOString(), ...record }) + '\n',
  );
append({ event: 'Fileheader', gameversion: '4.0', Odyssey: true });
append({
  event: 'LoadGame',
  FID: 'SHIP-QA',
  Commander: 'SYNTHETIC SHIP QA',
  Ship: 'lakonminer',
  ShipID: 10,
  Credits: 10000,
});
const loadout = {
  event: 'Loadout',
  Ship: 'lakonminer',
  ShipID: 10,
  ShipName: 'Synthetic Prospector',
  CargoCapacity: 235,
  FuelCapacity: { Main: 32, Reserve: 0.6 },
  MaxJumpRange: 50.46,
  Modules: [
    { Slot: 'TinyHardpoint2', Item: 'hpt_heatsinklauncher_turret_tiny', On: true },
    { Slot: 'Slot06_Size4', Item: 'int_shieldgenerator_size4_class2', On: true },
  ],
};
append(loadout);
append({ event: 'Location', StarSystem: 'Sol', StarPos: [0, 0, 0], SystemAddress: 10477373803 });
const craft = {
  event: 'EngineerCraft',
  Slot: 'TinyHardpoint2',
  Module: 'hpt_heatsinklauncher_turret_tiny',
  BlueprintName: 'Misc_HeatSinkCapacity',
  Level: 1,
};
const driver = spawn(
  process.env.TAURI_DRIVER || 'F:\\AI Tools\\Creator\\.tools\\cargo\\bin\\tauri-driver.exe',
  [
    '--port',
    '4475',
    '--native-port',
    '4476',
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
  const r = await fetch('http://127.0.0.1:4475' + path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body == null ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(45000),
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
  const end = Date.now() + 45000;
  while (Date.now() < end) {
    try {
      if (await check()) return;
    } catch {}
    await pause(150);
  }
  throw Error('Timeout: ' + label);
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
const stat = (label) =>
  execute(
    `return Array.from(document.querySelectorAll('.reference-ship-stats > div')).find(e=>e.querySelector('dt')?.textContent===arguments[0])?.querySelector('dd')?.textContent`,
    [label],
  );
const matches = async (label, expected) => (await stat(label)) === expected;
const snapshot = async () => {
  const s = await invoke('get_snapshot');
  const c = s.state.commanders[s.state.active];
  return c.ships[c.current_ship];
};
const checks = [];
try {
  await eventually(() => fetch('http://127.0.0.1:4475/status').then((r) => r.ok), 'Driver');
  await start();
  const info = await invoke('get_build_info');
  assert.equal(info.identifier, 'com.frameshift.command.mining-preview');
  assert.equal(info.version, '0.7.0-preview.2');
  assert.equal(info.updatesEnabled, false);
  await invoke('connect_journal', { directory: journals });
  await eventually(() => matches('Cargo Capacity', '235 T'), 'Initial ship');
  const shield = await stat('Shield Strength');
  assert.match(shield, /[\d,.]+ MJ/);
  append(craft);
  await eventually(
    async () => (await snapshot()).loadout_stale_stats?.join(',') === 'range',
    'Live heat-sink craft',
  );
  assert.equal(await stat('Cargo Capacity'), '235 T');
  assert.equal(await stat('Fuel Capacity'), '32 T');
  assert.equal(await stat('Shield Strength'), shield);
  checks.push('Live journal heat-sink engineering preserves cargo, fuel, shield and ship identity');
  const databasePath = (await invoke('diagnostics')).database_path;
  assert.ok(databasePath.toLowerCase().startsWith(root.toLowerCase()));
  await stop();
  const seed = spawnSync(
    'python',
    [
      '-c',
      `import sqlite3,json,sys
db=sqlite3.connect(sys.argv[1]); s=json.loads(db.execute('select data from projection where id=1').fetchone()[0])
s['commanders'][s['active']]['ships']['10'].pop('loadout_stale_stats',None)
db.execute('update projection set data=? where id=1',(json.dumps(s),))
db.execute("update preferences set data='0' where key='ship_readings_projection_version'")
db.commit(); db.close()`,
      databasePath,
    ],
    { encoding: 'utf8', windowsHide: true },
  );
  if (seed.status) throw Error(seed.stderr);
  await start();
  await eventually(() => matches('Cargo Capacity', '235 T'), 'Cached repair');
  assert.deepEqual((await snapshot()).loadout_stale_stats, ['range']);
  assert.equal(await stat('Shield Strength'), shield);
  checks.push('Startup repairs an old cached loadout from retained history without reimport');
  append({ ...craft, Slot: 'Slot06_Size4', Module: 'int_shieldgenerator_size4_class2' });
  await eventually(() => matches('Shield Strength', 'Unavailable'), 'Shield-specific invalidation');
  assert.equal(await stat('Cargo Capacity'), '235 T');
  append(loadout);
  await eventually(() => matches('Shield Strength', shield), 'Fresh loadout recovery');
  checks.push('Shield engineering invalidates shield only; a fresh Loadout restores it');
  const journalBytes = readFileSync(journal);
  append({ event: 'ShipyardSwap', ShipID: 11, ShipType: 'federation_corvette' });
  await eventually(() => matches('Cargo Capacity', 'Unavailable'), 'Ship switch');
  assert.equal(await stat('Shield Strength'), 'Unavailable');
  checks.push('Ship switch cannot borrow previous ship capacity or shield');
  assert.ok(readFileSync(journal).subarray(0, journalBytes.length).equals(journalBytes));
  writeFileSync(
    'docs/ship-readings-native-verification.json',
    JSON.stringify(
      {
        version: info.version,
        identity: info.identifier,
        updatesEnabled: false,
        verifiedAt: new Date().toISOString(),
        syntheticJournals: true,
        checks,
      },
      null,
      2,
    ) + '\n',
  );
  console.log('PASS: ' + checks.join('; '));
} catch (error) {
  console.error(error.stack);
  console.error(logs.slice(-600));
  process.exitCode = 1;
} finally {
  try {
    await stop();
  } catch {}
  driver.kill();
}
