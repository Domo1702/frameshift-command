// Actual packaged Preview, isolated data, synthetic journals only.
import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

const app = resolve('.tools/preview/FrameShift-Command-Preview.exe');
const config = JSON.parse(readFileSync('src-tauri/tauri.preview.conf.json', 'utf8'));
const root = resolve('.tools/preview/material-collection-' + Date.now());
const journals = resolve(root, 'journals');
mkdirSync(journals, { recursive: true });
const journal = resolve(journals, 'Journal.SyntheticMaterials.log');
let expected = '',
  sequence = 0;
function append(event) {
  const line =
    JSON.stringify({ timestamp: new Date(Date.now() + sequence++).toISOString(), ...event }) + '\n';
  appendFileSync(journal, line);
  expected += line;
}
append({ event: 'Fileheader', gameversion: '4.4', Odyssey: true });
append({
  event: 'LoadGame',
  FID: 'MATERIAL-QA',
  Commander: 'SYNTHETIC MATERIAL QA',
  Credits: 1000000,
  Ship: 'Anaconda',
  ShipID: 1,
});
append({
  event: 'Location',
  StarSystem: 'Synthetic Collection System',
  SystemAddress: 1,
  StarPos: [0, 0, 0],
});
append({
  event: 'Materials',
  Raw: [{ Name: 'iron', Count: 294 }],
  Manufactured: [
    { Name: 'pharmaceuticalisolators', Count: 77 },
    { Name: 'guardian_powercell', Count: 17 },
    { Name: 'tg_causticshard', Name_Localised: 'Caustic Shard', Count: 7 },
  ],
  Encoded: [{ Name: 'ancientbiologicaldata', Count: 11 }],
});
append({ event: 'MaterialCollected', Name: 'iron', Category: 'Raw', Count: 3 });
const driver = spawn(
  process.env.TAURI_DRIVER || 'tauri-driver.exe',
  [
    '--port',
    '4497',
    '--native-port',
    '4498',
    '--native-driver',
    process.env.EDGE_DRIVER || 'msedgedriver.exe',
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
  const response = await fetch('http://127.0.0.1:4497' + path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body == null ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(30000),
  });
  const data = await response.json();
  if (!response.ok || data.value?.error) throw Error(JSON.stringify(data));
  return data.value;
}
const execute = (script, args = []) =>
  request('POST', `/session/${session}/execute/sync`, { script, args });
async function invoke(name, args = {}) {
  const result = await request('POST', `/session/${session}/execute/async`, {
    script:
      'const done=arguments[arguments.length-1];window.__TAURI_INTERNALS__.invoke(arguments[0],arguments[1]).then(value=>done({value}),error=>done({error:String(error)}));',
    args: [name, args],
  });
  if (result.error) throw Error(result.error);
  return result.value;
}
async function eventually(check, label) {
  const end = Date.now() + 30000;
  while (Date.now() < end) {
    if (await check()) return;
    await pause(150);
  }
  throw Error('Timed out: ' + label);
}
const notice = () =>
  execute('return document.querySelector(".material-collection-notice")?.innerText || ""');
try {
  await eventually(
    () =>
      fetch('http://127.0.0.1:4497/status')
        .then((r) => r.ok)
        .catch(() => false),
    'Driver',
  );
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
  await eventually(() => execute('return !!document.querySelector(".console-grid")'), 'Dashboard');
  const info = await invoke('get_build_info');
  assert.equal(info.version, config.version);
  assert.equal(info.identifier, 'com.frameshift.command.preview');
  assert.equal(info.updatesEnabled, false);
  await invoke('set_preference', { key: 'spansh_opt_in', value: false });
  await invoke('set_preference', { key: 'external_opt_in', value: false });
  await invoke('connect_journal', { directory: journals });
  await eventually(async () => {
    const snapshot = await invoke('get_snapshot');
    return (
      snapshot.connection.status === 'Watching' &&
      snapshot.state.commanders['MATERIAL-QA:Live']?.materials.iron.count === 297
    );
  }, 'Historical import');
  await eventually(
    () => execute('return document.body.innerText.includes("CMDR SYNTHETIC MATERIAL QA")'),
    'Commander paint',
  );
  assert.equal(await notice(), '');
  append({ event: 'MaterialCollected', Name: 'iron', Category: 'Raw', Count: 3 });
  append({
    event: 'MaterialCollected',
    Name: 'pharmaceuticalisolators',
    Category: 'Manufactured',
    Count: 3,
  });
  await eventually(async () => {
    const text = await notice();
    return text.includes('FULL') && text.includes('20%');
  }, 'Real watcher pickup notice');
  const liveText = await notice();
  assert.ok(liveText.includes('300 / 300 stored'));
  assert.ok(liveText.includes('80 / 100 stored'));
  const shot =
    process.env.MATERIAL_COLLECTION_SCREENSHOT ||
    'docs/screenshots/material-collection/native-1080x960.png';
  mkdirSync(resolve('docs/screenshots/material-collection'), { recursive: true });
  const resize = spawnSync(
    'powershell.exe',
    [
      '-NoProfile',
      '-ExecutionPolicy',
      'Bypass',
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
  assert.equal(resize.status, 0, resize.stderr);
  // Let WebView process the native WM_SIZE and paint the responsive layout.
  await pause(350);
  const capture = spawnSync(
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
      resolve(shot),
    ],
    { encoding: 'utf8', windowsHide: true },
  );
  assert.equal(capture.status, 0, capture.stderr);
  const geometry = await execute(
    'const el=document.querySelector(".material-collection-notice"),r=el.getBoundingClientRect();return {width:innerWidth,height:innerHeight,overflow:document.documentElement.scrollWidth>innerWidth,visible:r.top>=0&&r.bottom<=innerHeight};',
  );
  assert.equal(geometry.overflow, false);
  assert.equal(geometry.visible, true);
  append({ event: 'MaterialDiscarded', Name: 'iron', Category: 'Raw', Count: 3 });
  await eventually(
    async () => (await notice()).includes('297 / 300 stored'),
    'Live inventory refresh',
  );
  assert.ok((await notice()).includes('1%'));
  await execute('document.querySelector(arguments[0]).click()', [
    '[aria-label="Dismiss material collection notice"]',
  ]);
  await eventually(async () => (await notice()) === '', 'Dismiss');
  append({ event: 'MaterialCollected', Name: 'iron', Category: 'Raw', Count: 1 });
  await eventually(
    async () => (await notice()).includes('298 / 300 stored'),
    'Next pickup after dismiss',
  );
  append({
    event: 'FSDJump',
    StarSystem: 'Next Synthetic System',
    SystemAddress: 2,
    StarPos: [1, 0, 0],
  });
  await eventually(
    () =>
      execute(
        'return document.body.innerText.includes("Next Synthetic System") && !document.querySelector(".material-collection-notice")',
      ),
    'Jump clears notice',
  );
  await execute(
    'Array.from(document.querySelectorAll("nav button")).find(e=>e.textContent.trim()==="Materials").click()',
  );
  await eventually(
    () => execute('return !!document.querySelector(".materials-page")'),
    'Materials page',
  );
  await execute(
    'Array.from(document.querySelectorAll("[role=tab]")).find(e=>e.textContent.trim()==="MANUFACTURED").click()',
  );
  const tile = (name) =>
    execute(
      'return Array.from(document.querySelectorAll(".material-card")).find(e=>e.getAttribute("aria-label")===arguments[0])?.textContent || ""',
      [name],
    );
  await eventually(
    async () =>
      (await tile('Guardian Power Cell')).includes('17 owned') &&
      (await tile('Caustic Shard')).includes('7 owned'),
    'Guardian and journal-only Thargoid stock',
  );
  append({
    event: 'MaterialCollected',
    Name: 'tg_causticshard',
    Name_Localised: 'Caustic Shard',
    Category: 'Manufactured',
    Count: 3,
  });
  await eventually(
    async () => (await tile('Caustic Shard')).includes('10 owned'),
    'Live Thargoid count',
  );
  append({
    event: 'MaterialDiscarded',
    Name: 'tg_causticshard',
    Category: 'Manufactured',
    Count: 2,
  });
  await eventually(
    async () => (await tile('Caustic Shard')).includes('8 owned'),
    'Live Thargoid discard',
  );
  await execute(
    'Array.from(document.querySelectorAll("[role=tab]")).find(e=>e.textContent.trim()==="ENCODED").click()',
  );
  await eventually(
    async () => (await tile('Pattern Alpha Obelisk Data')).includes('11 owned'),
    'Encoded Guardian stock',
  );
  assert.equal(
    readFileSync(journal, 'utf8'),
    expected,
    'Application must not modify journal bytes',
  );
  assert.equal(existsSync(resolve(root, 'production-must-not-be-used')), false);
  const installer = resolve(
    '.tools/preview/delivery',
    `${config.productName}_${config.version}_x64-setup.exe`,
  );
  const bytes = readFileSync(installer);
  const report = {
    version: info.version,
    identity: info.identifier,
    verifiedAt: new Date().toISOString(),
    native: {
      passed: true,
      geometry,
      screenshot: shot,
      checks: [
        'Historical import does not alert',
        'Actual journal watcher drives batched live material notices',
        'Per-material limits, full warning and percentage remaining',
        'Discard updates displayed stock without creating a pickup',
        'Dismiss and next pickup work',
        'System jump clears notice',
        'Guardian owned quantities in Manufactured and Encoded',
        'Journal-only Thargoid material appears and updates after collection/discard',
        'Synthetic journal bytes unchanged',
        'Shared Preview identity, isolated data, production updates disabled',
      ],
    },
    installer: {
      file: installer,
      bytes: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'),
    },
    limitations: [
      'Engineering materials only; cargo and Odyssey backpack have separate storage rules.',
      'No notification without a new pickup while the dashboard is open; totals require a Materials snapshot.',
      'Real in-game collection session remains user acceptance; native test uses synthetic journal events.',
    ],
  };
  writeFileSync(
    process.env.MATERIAL_COLLECTION_REPORT || 'docs/material-collection-verification.json',
    JSON.stringify(report, null, 2) + '\n',
  );
  console.log(JSON.stringify(report));
} catch (error) {
  console.error(error.stack, logs.slice(-1200));
  process.exitCode = 1;
} finally {
  if (session) {
    try {
      await request('DELETE', `/session/${session}`);
    } catch {}
  }
  driver.kill();
}
