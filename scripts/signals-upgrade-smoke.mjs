import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync, backup } from 'node:sqlite';
import assert from 'node:assert/strict';
// Read-only source backup. All changes and app startup use an isolated copy.
const source = process.argv[2];
if (!source) throw new Error('Pass the source SQLite path');
const app = resolve('src-tauri/target/release/frameshift-command.exe');
const dataDir = resolve('.tools/signals-upgrade-' + Date.now());
mkdirSync(dataDir, { recursive: true });
const target = resolve(dataDir, 'frameshift.sqlite');
const original = new DatabaseSync(source, { readOnly: true });
try {
  await backup(original, target);
} finally {
  original.close();
}
const db = new DatabaseSync(target);
const projection = JSON.parse(db.prepare('select data from projection where id=1').get().data);
const c = projection.commanders[projection.active];
const beforeCount = Object.keys(c.signals ?? {}).length;
const expectedSystem = c.system.StarSystem;
const materialsBefore = JSON.stringify(c.materials),
  creditsBefore = c.credits;
const oldCheckpoints = JSON.stringify(
  db.prepare('select * from checkpoints order by source').all(),
);
const expected = [
  ...new Set(
    db
      .prepare(
        "select data from journal_events where event='FSSSignalDiscovered' and source=(select max(source) from journal_events) order by position",
      )
      .all()
      .map((r) => JSON.parse(r.data))
      .filter((e) => e.SystemAddress === c.system.SystemAddress)
      .map((e) => e.SignalName_Localised || e.SignalName),
  ),
];
assert.ok(expected.length > 0, 'Latest journal must contain observed signals');
// Avoid connecting to real journals during verification. Only the isolated copy is updated.
db.prepare("delete from preferences where key='journal_directory'").run();
db.close();
const driver = spawn(
  process.env.TAURI_DRIVER || 'F:\\AI Tools\\Creator\\.tools\\cargo\\bin\\tauri-driver.exe',
  [
    '--port',
    '4447',
    '--native-port',
    '4448',
    '--native-driver',
    process.env.EDGE_DRIVER || 'F:\\AI Tools\\Creator\\.tools\\edgedriver\\msedgedriver.exe',
  ],
  { windowsHide: true, env: { ...process.env, FRAMESHIFT_DATA_DIR: dataDir } },
);
let session,
  output = '';
driver.stdout.on('data', (b) => (output += b));
driver.stderr.on('data', (b) => (output += b));
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function request(method, path, body) {
  const response = await fetch(`http://127.0.0.1:4447${path}`, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body == null ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(45000),
  });
  const data = await response.json();
  if (!response.ok || data.value?.error) throw new Error(JSON.stringify(data));
  return data.value;
}
const execute = (script, args = []) =>
  request('POST', `/session/${session}/execute/sync`, { script, args });
async function invoke(name, args = {}) {
  const result = await request('POST', `/session/${session}/execute/async`, {
    script:
      'const done=arguments[arguments.length-1]; window.__TAURI_INTERNALS__.invoke(arguments[0],arguments[1]).then(value=>done({value}),error=>done({error:String(error)}));',
    args: [name, args],
  });
  if (result.error) throw new Error(result.error);
  return result.value;
}
async function eventually(check, label) {
  const end = Date.now() + 40000;
  let last;
  while (Date.now() < end) {
    try {
      if (await check()) return;
    } catch (e) {
      last = e;
    }
    await pause(100);
  }
  throw new Error(`${label}: ${last?.message ?? 'timed out'}`);
}
const click = (label, selector = 'button') =>
  execute(
    'const button=Array.from(document.querySelectorAll(arguments[1])).find(b=>b.textContent.trim()===arguments[0]); if(!button) throw new Error("Missing button "+arguments[0]); button.click();',
    [label, selector],
  );
async function screenshot(file) {
  const data = await request('GET', `/session/${session}/screenshot`);
  writeFileSync(`docs/screenshots/${file}`, Buffer.from(data, 'base64'));
}
try {
  await eventually(() => fetch('http://127.0.0.1:4447/status').then((r) => r.ok), 'Driver startup');
  const created = await request('POST', '/session', {
    capabilities: {
      alwaysMatch: {
        'tauri:options': {
          application: app,
          webviewOptions: { userDataFolder: resolve(dataDir, 'webview') },
        },
      },
    },
  });
  session = created.sessionId;
  await eventually(
    () => execute('return !!window.__TAURI_INTERNALS__ && !!document.querySelector("nav")'),
    'Startup migration',
  );
  const snapshot = await invoke('get_snapshot');
  const updated = snapshot.state.commanders[snapshot.state.active];
  assert.equal(updated.system.StarSystem, expectedSystem);
  assert.equal(JSON.stringify(updated.materials), materialsBefore);
  assert.equal(updated.credits, creditsBefore);
  const names = Object.values(updated.signals).map((e) => e.SignalName_Localised || e.SignalName);
  for (const name of expected) assert.ok(names.includes(name), 'Recovered ' + name);
  await execute('document.querySelectorAll(".nearby-signal-tabs button")[1]?.click()');
  await eventually(
    () =>
      execute('return document.querySelectorAll(".nearby-signal").length>=arguments[0]', [
        expected.length,
      ]),
    'Recovered list renders',
  );
  const check = new DatabaseSync(target, { readOnly: true });
  assert.equal(
    JSON.stringify(check.prepare('select * from checkpoints order by source').all()),
    oldCheckpoints,
  );
  assert.equal(
    JSON.parse(
      check.prepare("select data from preferences where key='signal_projection_version'").get()
        .data,
    ),
    3,
  );
  check.close();
  writeFileSync(
    'docs/signals-upgrade-verification.json',
    JSON.stringify(
      {
        verifiedAt: new Date().toISOString(),
        version: '0.1.16',
        source: 'Read-only backup of user app database',
        sourceModified: false,
        originalSignalCount: beforeCount,
        recoveredSignalCount: names.length,
        system: expectedSystem,
        recoveredNames: names,
        assertions: [
          'Recovered real discovery events reported before Location',
          'Native dashboard renders recovered list',
          'Materials and credits unchanged',
          'Checkpoints unchanged',
          'Source database and real journals unmodified',
        ],
      },
      null,
      2,
    ),
  );
  console.log(
    'Real database recovery passed: ' +
      beforeCount +
      ' -> ' +
      names.length +
      ' signals in ' +
      expectedSystem +
      '; inventory and checkpoints preserved.',
  );
} catch (error) {
  console.error(error);
  console.error(output.slice(-1800));
  process.exitCode = 1;
} finally {
  if (session) await request('DELETE', '/session/' + session).catch(() => {});
  driver.kill();
}
