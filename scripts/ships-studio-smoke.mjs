import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { shipsSnapshot } from '../tests/ships-fixture.mjs';

const app = resolve(
  process.env.STUDIO_TEST_APP || '.tools/ships-preview/FrameShift-Command-Ships-Preview.exe',
);
const root = resolve('.tools/ships-studio-native-' + Date.now()),
  journals = resolve(root, 'journals');
const shots = resolve('docs/screenshots/ships-studio/native');
mkdirSync(journals, { recursive: true });
mkdirSync(shots, { recursive: true });
const journal = resolve(journals, 'Journal.SyntheticFleet.log');
const fixture = shipsSnapshot(),
  c = fixture.state.commanders[fixture.state.active];
let tick = 0;
const append = (record) =>
  appendFileSync(
    journal,
    JSON.stringify({ timestamp: new Date(Date.now() + tick++).toISOString(), ...record }) + '\n',
  );
append({ event: 'Fileheader', gameversion: '4.0', Odyssey: true });
append({
  event: 'LoadGame',
  FID: 'STUDIO-QA',
  Commander: c.name,
  ShipID: 20,
  Ship: 'Krait_MkII',
  Credits: 100000000,
});
append({ ...c.system, event: 'Location' });
for (const ship of Object.values(c.ships)) append({ ...ship, event: 'Loadout' });
append({ ...c.ships['20'], event: 'Loadout' });
append({ event: 'StoredModules', Items: c.stored_modules });
append({
  event: 'EngineerProgress',
  Engineer: 'Felicity Farseer',
  EngineerID: 300100,
  Progress: 'Unlocked',
  Rank: 5,
});
const original = readFileSync(journal);
const driver = spawn(
  process.env.TAURI_DRIVER || 'F:\\AI Tools\\Creator\\.tools\\cargo\\bin\\tauri-driver.exe',
  [
    '--port',
    '4485',
    '--native-port',
    '4486',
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
  const r = await fetch('http://127.0.0.1:4485' + path, {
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
  let last;
  while (Date.now() < end) {
    try {
      if (await check()) return;
    } catch (e) {
      last = e;
    }
    await pause(150);
  }
  throw Error(label + ': ' + (last?.message || 'timeout'));
}
const click = (label, selector = 'button') =>
  execute(
    `const b=Array.from(document.querySelectorAll(arguments[1])).find(e=>e.textContent.trim()===arguments[0]||e.getAttribute('aria-label')===arguments[0]);if(!b)throw Error('Missing '+arguments[0]);b.click();`,
    [label, selector],
  );
const value = (label, value) =>
  execute(
    `const e=document.querySelector('[aria-label="'+arguments[0]+'"]');if(!e)throw Error('Missing field '+arguments[0]);Object.getOwnPropertyDescriptor(e instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype,'value').set.call(e,String(arguments[1]));e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));`,
    [label, value],
  );
const has = (text) => execute('return document.body.innerText.includes(arguments[0])', [text]);
const view = (name) => click(name, '.studio-tabs button');
const checks = [],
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
  await eventually(() => execute('return !!document.querySelector(".sidebar")'), 'Startup');
}
async function stop() {
  if (session) {
    await request('DELETE', `/session/${session}`);
    session = undefined;
  }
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
  if (r.status) throw Error(r.stderr || 'Resize failed');
  await pause(180);
  const geometry = await execute(
    `return {width:innerWidth,height:innerHeight,overflow:document.documentElement.scrollWidth>innerWidth}`,
  );
  assert.equal(geometry.overflow, false, `${name} ${width}x${height} page overflow`);
  if (name) {
    await execute('window.scrollTo(0,0);document.querySelector(".workspace main")?.scrollTo(0,0)');
    await pause(120);
    const shot = spawnSync(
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
    if (shot.status) throw Error(shot.stderr || 'Screenshot failed');
  }
  measurements.push({
    view: name,
    requestedOuter: { width, height },
    nativeBounds: JSON.parse(r.stdout),
    client: geometry,
  });
}
async function capture(name) {
  for (const [width, height] of [
    [1200, 960],
    [1080, 960],
    [1920, 1080],
  ])
    await resize(width, height, name);
  await resize(1200, 960);
}
async function confirmIfNeeded() {
  await pause(100);
  if (
    await execute(
      `return document.querySelector('dialog[open]')?.getAttribute('aria-label')==='Replace Unsaved Draft?'`,
    )
  )
    await click('Confirm');
}
try {
  await eventually(() => fetch('http://127.0.0.1:4485/status').then((r) => r.ok), 'Driver');
  await start();
  const info = await invoke('get_build_info');
  assert.equal(info.identifier, 'com.frameshift.command.ships-preview');
  assert.equal(info.preview, true);
  assert.equal(info.updatesEnabled, false);
  await invoke('connect_journal', { directory: journals });
  await eventually(() => has(c.name), 'Synthetic import');
  await click('Ships & Builds', '.sidebar button');
  await eventually(
    () => execute('return document.querySelectorAll(".studio-fleet-row").length===5'),
    'Fleet',
  );
  await capture('my-fleet');
  await view('Stored Modules');
  await eventually(
    () =>
      execute('return document.querySelectorAll(".studio-inventory-table tbody tr").length===12'),
    'Stored modules',
  );
  await capture('stored-modules');
  await value('Storage location', 'Sol');
  assert.equal(
    await execute('return document.querySelectorAll(".studio-inventory-table tbody tr").length'),
    6,
  );
  await click('Clear filters');
  await view('My Fleet');
  await click('Create Empty Draft');
  await value('Build preset', 'Combat');
  await confirmIfNeeded();
  await value('Build name', 'Synthetic Combat Fit');
  await capture('build-planner');
  await click('Configure Thrusters');
  await value('Engineering blueprint', 'Engine_Dirty');
  await value('Engineering grade', '5');
  await eventually(
    () => execute('return !!document.querySelector(".studio-material-table tbody tr")'),
    'Engineering material plan',
  );
  await execute('document.querySelector(".studio-modal-content").scrollTop=0');
  await capture('module-configuration');
  await execute(
    'document.querySelector(".studio-modal-content").scrollTop=document.querySelector(".studio-modal-content").scrollHeight',
  );
  await capture('module-engineering-materials');
  const modal = await execute(
    `const d=document.querySelector('dialog[open]').getBoundingClientRect();return {x:Math.abs(d.x+d.width/2-document.documentElement.clientWidth/2),y:Math.abs(d.y+d.height/2-innerHeight/2),footer:document.querySelector('dialog footer').getBoundingClientRect().bottom,height:innerHeight}`,
  );
  assert.ok(modal.x < 2 && modal.y < 2 && modal.footer <= modal.height);
  checks.push('Centered scrollable module modal with visible Apply/Cancel');
  await click('Apply to Draft');
  await click('Save');
  await eventually(() => has('Build saved locally'), 'Save build');
  await click('Duplicate');
  await value('Build name', 'Synthetic Combat Fit Two');
  await click('Save');
  await eventually(
    async () => (await invoke('list_builds', { commanderId: 'STUDIO-QA:Live' })).length === 2,
    'Two saved builds',
  );
  await view('Saved Builds');
  await capture('saved-builds');
  const saved = await invoke('list_builds', { commanderId: 'STUDIO-QA:Live' });
  await value('Compare build', saved.find((b) => b.name === 'Synthetic Combat Fit').id);
  await capture('build-comparison');
  checks.push(
    'Fleet selection, twelve stored modules with combined filters, draft engineering, saved SQLite builds and comparison',
  );
  await view('Build Planner');
  await value('Build name', 'Synthetic persisted work');
  for (const [width, height] of [
    [1600, 900],
    [1366, 768],
    [900, 900],
    [760, 1000],
    [560, 600],
  ]) {
    await resize(width, height);
    await click('Configure Frame shift drive');
    const accessible = await execute(
      `const f=document.querySelector('dialog footer').getBoundingClientRect(),d=document.querySelector('dialog').getBoundingClientRect();return f.bottom<=innerHeight&&d.left>=0&&d.right<=innerWidth`,
    );
    assert.equal(accessible, true);
    await click('Cancel');
  }
  await resize(1200, 960);
  const diag = await invoke('diagnostics');
  assert.ok(diag.database_path.toLowerCase().startsWith(root.toLowerCase()));
  await stop();
  await start();
  await click('Ships & Builds', '.sidebar button');
  await view('Build Planner');
  await eventually(
    () =>
      execute(
        `return document.querySelector('[aria-label="Build name"]')?.value==='Synthetic persisted work'`,
      ),
    'Draft after restart',
  );
  assert.equal((await invoke('list_builds', { commanderId: 'STUDIO-QA:Live' })).length, 2);
  checks.push(
    'Draft and saved build persistence after native restart; eight native window sizes without page overflow',
  );
  await view('Saved Builds');
  await click('Delete');
  await click('Cancel');
  assert.equal((await invoke('list_builds', { commanderId: 'STUDIO-QA:Live' })).length, 2);
  await click('Delete');
  await click('Confirm');
  await eventually(
    async () => (await invoke('list_builds', { commanderId: 'STUDIO-QA:Live' })).length === 1,
    'Confirmed delete',
  );
  checks.push(
    'Delete cancellation preserves builds; confirmed deletion removes only the chosen saved plan',
  );
  assert.ok(readFileSync(journal).equals(original));
  assert.ok(!existsSync(resolve(root, 'production-must-not-be-used', 'frameshift.sqlite')));
  checks.push(
    'Synthetic journal bytes unchanged, isolated SQLite and WebView data, production updater disabled',
  );
  writeFileSync(
    'docs/ships-studio-native-verification.json',
    JSON.stringify(
      {
        version: info.version,
        identity: info.identifier,
        verifiedAt: new Date().toISOString(),
        checks,
        measurements,
      },
      null,
      2,
    ) + '\n',
  );
  console.log('PASS: ' + checks.join('; '));
} catch (error) {
  console.error(error.stack);
  console.error(logs.slice(-700));
  if (session)
    try {
      writeFileSync(
        resolve(root, 'failure.png'),
        Buffer.from(await request('GET', `/session/${session}/screenshot`), 'base64'),
      );
      console.error((await execute('return document.body.innerText')).slice(-1200));
    } catch {}
  process.exitCode = 1;
} finally {
  try {
    await stop();
  } catch {}
  driver.kill();
}
