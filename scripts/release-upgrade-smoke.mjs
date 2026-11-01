import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';

// Real old/new executables; all SQLite, journals and WebView state are synthetic
// and isolated. This never invokes an installer or modifies an installed app.
const oldApp = process.env.UPGRADE_OLD_APP,
  newApp = process.env.UPGRADE_NEW_APP;
if (!oldApp || !newApp) throw Error('Set UPGRADE_OLD_APP and UPGRADE_NEW_APP');
const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
const root = resolve('.tools/release-upgrade-' + Date.now()),
  journals = resolve(root, 'journals');
mkdirSync(journals, { recursive: true });
writeFileSync(
  resolve(journals, 'Journal.SyntheticUpgrade.log'),
  readFileSync('fixtures/demo.jsonl'),
);
const driver = spawn(
  process.env.TAURI_DRIVER || 'tauri-driver.exe',
  [
    '--port',
    '4535',
    '--native-port',
    '4536',
    '--native-driver',
    process.env.EDGE_DRIVER || 'msedgedriver.exe',
  ],
  {
    windowsHide: true,
    env: {
      ...process.env,
      FRAMESHIFT_DATA_DIR: root,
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
  const r = await fetch('http://127.0.0.1:4535' + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body == null ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(60000),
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
async function eventually(fn, label) {
  const end = Date.now() + 45000;
  while (Date.now() < end) {
    try {
      if (await fn()) return;
    } catch {}
    await pause(150);
  }
  throw Error(label + ' timed out');
}
async function start(app) {
  session = (
    await request('POST', '/session', {
      capabilities: {
        alwaysMatch: {
          'tauri:options': {
            application: resolve(app),
            webviewOptions: { userDataFolder: resolve(root, 'webview') },
          },
        },
      },
    })
  ).sessionId;
  await eventually(() => execute('return !!document.querySelector("nav")'), 'startup');
}
async function stop() {
  if (session) {
    await request('DELETE', `/session/${session}`);
    session = undefined;
    await pause(1800);
  }
}
const core = (c) =>
  Object.fromEntries(
    [
      'credits',
      'materials',
      'ships',
      'current_ship',
      'stored_modules',
      'engineers',
      'missions',
    ].map((k) => [k, c[k]]),
  );
function ledger() {
  const db = new DatabaseSync(resolve(root, 'frameshift.sqlite'), { readOnly: true });
  try {
    return {
      events: db.prepare('select count(*) n from journal_events').get().n,
      checkpoints: db.prepare('select * from checkpoints order by source').all(),
    };
  } finally {
    db.close();
  }
}
try {
  await eventually(() => fetch('http://127.0.0.1:4535/status').then((r) => r.ok), 'driver');
  await start(oldApp);
  const oldInfo = await invoke('get_build_info');
  assert.equal(oldInfo.identifier, 'com.frameshift.command');
  await invoke('connect_journal', { directory: journals });
  await eventually(
    async () => (await invoke('get_snapshot')).connection.status === 'Watching',
    'old import',
  );
  await execute(
    'Array.from(document.querySelectorAll(".sidebar button")).find(b=>b.textContent.trim()==="Explorer").click()',
  );
  await execute(
    'Array.from(document.querySelectorAll(".ex-tabs button")).find(b=>b.textContent.trim()==="Active Route").click()',
  );
  await pause(400);
  const before = await invoke('get_snapshot'),
    id = before.state.active;
  const workspaceKey = `explorer_workspace:live:${id}`;
  const workspace = await invoke('get_preference', { key: workspaceKey });
  assert.ok(workspace, 'old Explorer preferences saved');
  await invoke('set_preference', { key: 'exobiology_canonn_opt_in', value: false });
  await invoke('set_preference', {
    key: 'release_upgrade_goal',
    value: { goal: 'Synthetic QA engineering goal', material: 'iron', quantity: 12 },
  });
  await execute('localStorage.setItem("frameshift-updates-v1","false")');
  const ui = await execute('return localStorage.getItem("frameshift-ui-v1")');
  assert.ok(ui, 'layout/UI state');
  const goal = await invoke('get_preference', { key: 'release_upgrade_goal' });
  await stop();
  const beforeLedger = ledger();
  await start(newApp);
  const newInfo = await invoke('get_build_info');
  assert.equal(newInfo.version, version);
  assert.equal(newInfo.identifier, oldInfo.identifier);
  assert.equal(newInfo.updatesEnabled, true);
  assert.equal(newInfo.preview, false);
  await eventually(
    async () => (await invoke('get_snapshot')).connection.status === 'Watching',
    'new reconnect',
  );
  const after = await invoke('get_snapshot');
  assert.equal(after.state.active, id);
  assert.deepEqual(core(after.state.commanders[id]), core(before.state.commanders[id]));
  assert.deepEqual(await invoke('get_preference', { key: workspaceKey }), workspace);
  assert.deepEqual(await invoke('get_preference', { key: 'release_upgrade_goal' }), goal);
  assert.equal(await invoke('get_preference', { key: 'exobiology_canonn_opt_in' }), false);
  assert.equal(await execute('return localStorage.getItem("frameshift-updates-v1")'), 'false');
  const beforeUi = JSON.parse(ui);
  const expectedUi = {
    ...beforeUi,
    state: { ...beforeUi.state, discoveriesHeight: beforeUi.state.discoveriesHeight ?? null },
  };
  assert.deepEqual(
    JSON.parse(await execute('return localStorage.getItem("frameshift-ui-v1")')),
    expectedUi,
  );
  const diagnostic = await invoke('diagnostics');
  assert.ok(diagnostic.database_path.startsWith(root));
  await stop();
  assert.deepEqual(ledger(), beforeLedger);
  const report = {
    passed: true,
    from: oldInfo.version,
    to: newInfo.version,
    identity: newInfo.identifier,
    root,
    balancesInventoryShipsEngineersMissions: true,
    workspaceGoalsConsent: true,
    layoutAndUpdatePreferences: true,
    additiveDiscoveriesHeightDefault: true,
    journalRowsAndOffsets: true,
    journalEventCount: beforeLedger.events,
    checkpointCount: beforeLedger.checkpoints.length,
    installerExecuted: false,
    installedApplicationChanged: false,
    verifiedAt: new Date().toISOString(),
  };
  writeFileSync(
    `docs/release-${version}-upgrade-verification.json`,
    JSON.stringify(report, null, 2) + '\n',
  );
  console.log(JSON.stringify(report));
} catch (error) {
  console.error(String(error));
  console.error(logs.slice(-1000));
  process.exitCode = 1;
} finally {
  try {
    await stop();
  } catch {}
  driver.kill();
}
