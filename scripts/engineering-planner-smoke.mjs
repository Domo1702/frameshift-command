import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, appendFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
const stable = process.env.ENGINEERING_TEST_STABLE === '1';
const testVersion = stable
  ? JSON.parse(readFileSync('package.json', 'utf8')).version
  : '0.3.0-preview.2';
const screenshots = stable
  ? `docs/screenshots/release-${testVersion}`
  : 'docs/screenshots/engineering';
const app = resolve(
  process.env.ENGINEERING_TEST_APP ||
    '.tools/engineering-build/FrameShift-Command-Engineering-Preview.exe',
);
assert.ok(existsSync(app), 'Build the engineering preview first');
const dataDir = resolve('.tools/engineering-native-' + Date.now()),
  journals = resolve(dataDir, 'journals'),
  webview = resolve(dataDir, 'webview'),
  sentinel = resolve(dataDir, 'production-override-must-be-ignored');
mkdirSync(journals, { recursive: true });
mkdirSync(sentinel);
mkdirSync(screenshots, { recursive: true });
const journal = resolve(journals, 'Journal.2026-10-14T140000.01.log');
writeFileSync(journal, readFileSync('fixtures/demo.jsonl'));
const digest = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
let expectedJournal = digest(journal),
  tick = 0;
function append(event) {
  appendFileSync(
    journal,
    JSON.stringify({ ...event, timestamp: new Date(Date.now() + tick++).toISOString() }) + '\n',
  );
  expectedJournal = digest(journal);
}
append({
  event: 'EngineerProgress',
  EngineerID: 300100,
  Engineer: 'Felicity Farseer',
  Progress: 'Invited',
  Rank: 0,
});
append({
  event: 'Statistics',
  Exploration: { Greatest_Distance_From_Start: 1200 },
  Mining: { Quantity_Mined: 200 },
});
const driver = spawn(
  process.env.TAURI_DRIVER || 'F:\\AI Tools\\Creator\\.tools\\cargo\\bin\\tauri-driver.exe',
  [
    '--port',
    '4467',
    '--native-port',
    '4468',
    '--native-driver',
    process.env.EDGE_DRIVER || 'F:\\AI Tools\\Creator\\.tools\\edgedriver\\msedgedriver.exe',
  ],
  {
    windowsHide: true,
    env: {
      ...process.env,
      FRAMESHIFT_PREVIEW_DATA_DIR: stable ? sentinel : dataDir,
      FRAMESHIFT_DATA_DIR: stable ? dataDir : sentinel,
    },
  },
);
let session,
  driverLog = '';
driver.stdout.on('data', (b) => (driverLog += b));
driver.stderr.on('data', (b) => (driverLog += b));
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
async function request(method, path, body) {
  const response = await fetch('http://127.0.0.1:4467' + path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(45000),
  });
  const value = await response.json();
  if (!response.ok || value.value?.error) throw new Error(JSON.stringify(value));
  return value.value;
}
const execute = (script, args = []) =>
  request('POST', `/session/${session}/execute/sync`, { script, args });
async function invoke(name, args = {}) {
  const response = await request('POST', `/session/${session}/execute/async`, {
    script:
      'const done=arguments[arguments.length-1];window.__TAURI_INTERNALS__.invoke(arguments[0],arguments[1]).then(value=>done({value}),error=>done({error:String(error)}));',
    args: [name, args],
  });
  if (response.error) throw new Error(response.error);
  return response.value;
}
async function eventually(check, label, timeout = 45000) {
  const deadline = Date.now() + timeout;
  let last;
  while (Date.now() < deadline) {
    try {
      if (await check()) return;
    } catch (e) {
      last = e;
    }
    await pause(120);
  }
  throw new Error(label + ': ' + (last?.message || 'timed out'));
}
async function start() {
  const created = await request('POST', '/session', {
    capabilities: {
      alwaysMatch: {
        'tauri:options': { application: app, webviewOptions: { userDataFolder: webview } },
      },
    },
  });
  session = created.sessionId;
  await eventually(() => execute('return !!document.querySelector("nav")'), 'Startup');
}
async function stop() {
  if (session) {
    await request('DELETE', '/session/' + session);
    session = null;
  }
}
const click = (label, selector = 'button') =>
  execute(
    'const el=[...document.querySelectorAll(arguments[1])].find(el=>el.getAttribute("aria-label")===arguments[0]||el.textContent.trim()===arguments[0]);if(!el)throw new Error("Missing "+arguments[0]);el.click();',
    [label, selector],
  );
const text = (selector) =>
  execute('return document.querySelector(arguments[0])?.innerText||""', [selector]);
const field = (label, value, scope) =>
  execute(
    'const root=arguments[2]?document.querySelector(arguments[2]):document;const el=[...root.querySelectorAll("label")].find(el=>el.textContent.trim().startsWith(arguments[0]))?.querySelector("input,select");if(!el)throw new Error("Missing field "+arguments[0]);if(el.tagName==="INPUT"){Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(el,arguments[1]);el.dispatchEvent(new Event("input",{bubbles:true}));}else{el.value=arguments[1];el.dispatchEvent(new Event("change",{bubbles:true}));}',
    [label, value, scope],
  );
const profile = (id) =>
  execute(
    'const el=[...document.querySelectorAll("select")].find(e=>e.getAttribute("aria-label")==="Commander profile");el.value=arguments[0];el.dispatchEvent(new Event("change",{bubbles:true}));',
    [id],
  );
function nativeWindow(width, height, screenshot) {
  const args = [
    '-NoProfile',
    '-ExecutionPolicy',
    'Bypass',
    '-File',
    resolve('scripts/preview-window.ps1'),
    '-Executable',
    app,
  ];
  if (width) args.push('-Width', String(width), '-Height', String(height));
  if (screenshot) args.push('-Screenshot', resolve(screenshots, screenshot));
  const result = spawnSync('powershell.exe', args, {
    windowsHide: true,
    encoding: 'utf8',
    timeout: 30000,
  });
  if (result.status !== 0) throw new Error(result.stderr || 'Native window measurement failed');
  return JSON.parse(result.stdout.trim());
}
async function clipboardCopy() {
  const ready = resolve(dataDir, 'clipboard-ready'),
    finish = resolve(dataDir, 'clipboard-check'),
    passed = resolve(dataDir, 'clipboard-passed');
  const quote = (value) => "'" + value.replaceAll("'", "''") + "'";
  const script = `Add-Type -AssemblyName System.Windows.Forms
$original = [System.Windows.Forms.Clipboard]::GetDataObject()
$backup = New-Object System.Windows.Forms.DataObject
if ($null -ne $original) { foreach ($format in $original.GetFormats($false)) { $backup.SetData($format,$false,$original.GetData($format,$false)) } }
try {
  [IO.File]::WriteAllText(${quote(ready)}, 'ready')
  $deadline=[DateTime]::UtcNow.AddSeconds(40)
  while (-not [IO.File]::Exists(${quote(finish)}) -and [DateTime]::UtcNow -lt $deadline) { Start-Sleep -Milliseconds 100 }
  if ([System.Windows.Forms.Clipboard]::GetText() -eq 'Deciat') { [IO.File]::WriteAllText(${quote(passed)},'verified') }
} finally { if ($null -ne $original) { [System.Windows.Forms.Clipboard]::SetDataObject($backup,$true) } else { [System.Windows.Forms.Clipboard]::Clear() } }`;
  const guard = spawn(
    'powershell.exe',
    ['-NoProfile', '-STA', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')],
    { windowsHide: true, stdio: 'ignore' },
  );
  try {
    await eventually(() => Promise.resolve(existsSync(ready)), 'Clipboard guard');
    await execute(
      'document.querySelector(".engineering-detail-panel .hge-system-name button").scrollIntoView({block:"center"});',
    );
    await pause(150);
    const el = await request('POST', `/session/${session}/element`, {
      using: 'css selector',
      value: '.engineering-detail-panel button[aria-label="Copy system Deciat"]',
    });
    await request('POST', `/session/${session}/element/${Object.values(el)[0]}/click`, {});
    writeFileSync(finish, 'check');
    await new Promise((done) => guard.once('exit', done));
    assert.ok(existsSync(passed), 'Native system Copy');
  } finally {
    if (!existsSync(finish)) writeFileSync(finish, 'restore');
  }
}
const report = {
  fixture: 'Synthetic journals only; no user journal data',
  version: testVersion,
  checks: [],
  measurements: [],
};
try {
  await eventually(() => fetch('http://127.0.0.1:4467/status').then((r) => r.ok), 'Driver');
  await start();
  const info = await invoke('get_build_info');
  assert.equal(info.version, report.version);
  assert.equal(
    info.identifier,
    stable ? 'com.frameshift.command' : 'com.frameshift.command.engineering-preview',
  );
  assert.equal(info.preview, !stable);
  assert.equal(info.updatesEnabled, stable);
  assert.ok(info.defaultDataDirectory.endsWith(info.identifier));
  assert.ok(info.webviewDataDirectory.endsWith(info.identifier));
  assert.equal(existsSync(resolve(sentinel, 'frameshift.sqlite')), false);
  assert.equal(
    (await invoke('diagnostics')).database_path.toLowerCase(),
    resolve(dataDir, 'frameshift.sqlite').toLowerCase(),
  );
  report.checks.push(
    stable
      ? 'Production identity with isolated synthetic SQLite/WebView and ignored preview override'
      : 'Engineering preview identity, data/WebView isolation, ignored production override',
  );
  if (stable) {
    assert.equal(await invoke('plugin:updater|check', { timeout: 30000 }), null);
    report.checks.push(
      'Production updater available and correctly reports no newer public version',
    );
  } else {
    let updater = false;
    try {
      await invoke('plugin:updater|check');
    } catch {
      updater = true;
    }
    assert.equal(updater, true);
    report.checks.push('Updater plugin unavailable');
  }
  await invoke('connect_journal', { directory: journals });
  await click('Engineers', 'nav button');
  await click('Engineering Planner', '.engineering-tabs button');
  await eventually(
    () =>
      execute(
        'return document.querySelector(".engineering-detail-panel")?.innerText.includes("Invited")',
      ),
    'Journal access',
  );
  for (const [width, height] of [
    [1920, 1080],
    [1600, 900],
    [1366, 768],
    [1080, 1920],
    [1080, 960],
    [900, 900],
    [760, 1000],
    [576, 639],
  ]) {
    const actual = nativeWindow(width, height);
    await pause(150);
    await execute('document.querySelector("main").scrollTop=0');
    const geometry = await execute(
      'const panels=[...document.querySelectorAll(".engineering-columns>.panel")].map(el=>el.getBoundingClientRect());return {viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio},overflow:document.documentElement.scrollWidth>innerWidth,overlap:panels.some((a,i)=>panels.slice(i+1).some(b=>Math.min(a.right,b.right)>Math.max(a.left,b.left)+1&&Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top)+1)),clipped:[...document.querySelectorAll(".engineering-workbench button,.engineering-workbench input,.engineering-workbench select")].filter(el=>el.getBoundingClientRect().width>0&&!el.closest(".engineering-graph")&&el.scrollWidth>el.clientWidth+3).map(el=>el.getAttribute("aria-label")||el.textContent)};',
    );
    assert.equal(geometry.overflow, false);
    assert.equal(geometry.overlap, false);
    assert.deepEqual(geometry.clipped, []);
    assert.deepEqual({ width: actual.outer.width, height: actual.outer.height }, { width, height });
    assert.equal(Math.round(geometry.viewport.width * geometry.viewport.dpr), actual.client.width);
    assert.equal(
      Math.round(geometry.viewport.height * geometry.viewport.dpr),
      actual.client.height,
    );
    nativeWindow(undefined, undefined, `planner-${width}x${height}.png`);
    await click('Unlock Tree', '.engineering-tabs button');
    await execute('document.querySelector("main").scrollTop=0');
    nativeWindow(undefined, undefined, `tree-${width}x${height}.png`);
    if (width === 1920 || (width === 1080 && height === 960)) {
      await execute(
        'document.querySelector(".engineering-detail-panel").scrollIntoView({block:"start"});',
      );
      nativeWindow(undefined, undefined, `tree-details-${width}x${height}.png`);
    }
    await click('Engineering Planner', '.engineering-tabs button');
    if (width === 1920 || (width === 1080 && height === 960)) {
      await execute(
        'document.querySelector(".engineering-upgrade").scrollIntoView({block:"start"});',
      );
      nativeWindow(undefined, undefined, `planner-budget-${width}x${height}.png`);
    }
    report.measurements.push({
      requestedOuter: { width, height },
      actualOuter: actual.outer,
      actualClient: actual.client,
      ...geometry,
    });
    console.log(
      `Native ${width}×${height}: client ${geometry.viewport.width}×${geometry.viewport.height}; controls fit.`,
    );
  }
  report.checks.push(
    'All 8 native sizes: no horizontal page overflow, overlapping columns or clipped controls',
  );
  nativeWindow(1080, 960);
  await field('Goal name', 'Native FSD expedition');
  await click('Save engineering goal');
  await eventually(
    () => text('.engineering-goals').then((t) => t.includes('Native FSD expedition')),
    'Saved upgrade goal',
  );
  const key = 'engineering_goals:local:DEMO:Live';
  let plan = await invoke('get_preference', { key });
  assert.equal(plan.goals.length, 1);
  assert.equal(plan.goals[0].moduleSource, 'ship:42:FrameShiftDrive');
  await click('Save manual blueprint pin');
  await eventually(
    () =>
      invoke('get_preference', { key: 'engineer_plan:local:DEMO:Live' }).then(
        (v) => !!v?.felicityfarseer,
      ),
    'Pin',
  );
  await clipboardCopy();
  report.checks.push(
    'Native SQLite goal, existing manual pins and real Windows Copy; clipboard restored',
  );
  await click('Unlock Tree', '.engineering-tabs button');
  await execute(
    'const row=[...document.querySelectorAll(".engineering-requirement")].find(el=>el.getAttribute("aria-label")==="Requirement 1 Meta Alloy");row.querySelector("details").open=true;',
  );
  const requirement = '.engineering-requirement[aria-label="Requirement 1 Meta Alloy"]';
  await field('Local completion', 'yes', requirement);
  await field('Recorded amount', '1', requirement);
  await click('Save manual record', requirement + ' button');
  await eventually(
    () => text('.engineering-requirements').then((t) => t.includes('Manually recorded')),
    'Manual check',
  );
  append({
    event: 'EngineerContribution',
    EngineerID: 300100,
    Engineer: 'Felicity Farseer',
    Type: 'Commodity',
    Commodity: 'metaalloy',
    Quantity: 0,
    TotalQuantity: 0,
  });
  await eventually(
    () => text('.engineering-requirements').then((t) => t.includes('conflicts')),
    'Evidence contradiction',
  );
  append({
    event: 'EngineerProgress',
    EngineerID: 300100,
    Engineer: 'Felicity Farseer',
    Progress: 'Unlocked',
    Rank: 3,
  });
  append({
    event: 'EngineerProgress',
    EngineerID: 300100,
    Engineer: 'Felicity Farseer',
    Rank: 4,
    RankProgress: 20,
  });
  await eventually(
    () => text('.engineering-profile').then((t) => t.includes('Unlocked') && t.includes('G4')),
    'Live rank-only update preserves access',
  );
  assert.equal(
    (await invoke('get_snapshot')).state.commanders['DEMO:Live'].engineers['300100'].Progress,
    'Unlocked',
  );
  append({
    event: 'Loadout',
    ShipID: 42,
    Ship: 'python',
    Modules: [
      {
        Slot: 'FrameShiftDrive',
        Item: 'int_hyperdrive_size5_class5',
        Engineering: { BlueprintName: 'FSD_LongRange', Level: 3, Quality: 0.4 },
      },
    ],
  });
  append({
    event: 'EngineerCraft',
    EngineerID: 300100,
    Engineer: 'Felicity Farseer',
    Slot: 'FrameShiftDrive',
    Module: 'int_hyperdrive_size5_class5',
    BlueprintName: 'FSD_LongRange',
    Level: 3,
    Quality: 0.8,
    Ingredients: [],
  });
  await eventually(
    () =>
      text('.engineering-goals').then(
        (t) => t.includes('Journal engineering activity') && t.includes('80.0%'),
      ),
    'Goal recomputes from matching engineering event',
  );
  report.checks.push(
    'Manual evidence preserved, contradictions exposed, contribution and rank-only live updates, goal module activity',
  );
  await click('Engineering Planner', '.engineering-tabs button');
  await click('Pause', '.engineering-goal button');
  await eventually(() => text('.engineering-goal').then((t) => t.includes('paused')), 'Pause');
  await click('Resume', '.engineering-goal button');
  await click('Mark locally complete', '.engineering-goal button');
  await eventually(
    () => text('.engineering-goal').then((t) => t.includes('Locally complete')),
    'Local complete',
  );
  await click('Reopen', '.engineering-goal button');
  append({ event: 'LoadGame', FID: 'OTHER', Commander: 'Other Synthetic Commander', Credits: 77 });
  await eventually(
    () => invoke('get_snapshot').then((s) => s.state.active === 'OTHER:Live'),
    'Other commander',
  );
  await eventually(
    () => execute('return !!document.querySelector(".engineering-tabs")'),
    'Other page',
  );
  await click('Engineering Planner', '.engineering-tabs button');
  await eventually(
    () => execute('return document.querySelectorAll(".engineering-goal").length===0'),
    'Commander isolation',
  );
  append({ event: 'Fileheader', gameversion: '3.8' });
  append({ event: 'LoadGame', FID: 'DEMO', Commander: 'Synthetic Legacy', Credits: 100 });
  await eventually(
    () => invoke('get_snapshot').then((s) => s.state.active === 'DEMO:Legacy'),
    'Legacy profile',
  );
  await click('Engineering Planner', '.engineering-tabs button');
  assert.equal(await execute('return document.querySelectorAll(".engineering-goal").length'), 0);
  await profile('DEMO:Live');
  await click('Engineering Planner', '.engineering-tabs button');
  await eventually(
    () => execute('return document.querySelectorAll(".engineering-goal").length===1'),
    'Historical profile goals',
  );
  const beforeReplay = await invoke('get_preference', { key });
  await invoke('start_demo');
  await eventually(() => invoke('get_snapshot').then((s) => s.demo), 'Replay');
  await click('Engineering Planner', '.engineering-tabs button');
  await eventually(
    () => execute('return document.querySelectorAll(".engineering-goal").length===0'),
    'Replay goal isolation',
  );
  await click('Save focus goal');
  await eventually(
    () =>
      invoke('get_preference', { key: 'engineering_goals:simulated:DEMO:Live' }).then(
        (v) => v?.goals.length === 1,
      ),
    'Replay scoped goal',
  );
  assert.deepEqual(await invoke('get_preference', { key }), beforeReplay);
  report.checks.push('Multiple profiles, Live/Legacy and same-ID replay have independent goals');
  await invoke('connect_journal', { directory: journals });
  await profile('DEMO:Live');
  await click('Engineering Planner', '.engineering-tabs button');
  await eventually(
    () => execute('return document.querySelectorAll(".engineering-goal").length===1'),
    'Return live',
  );
  const persisted = await invoke('get_preference', { key });
  await stop();
  await start();
  await click('Engineers', 'nav button');
  await click('Engineering Planner', '.engineering-tabs button');
  await eventually(
    () => text('.engineering-goals').then((t) => t.includes('Native FSD expedition')),
    'Native process restart',
  );
  assert.deepEqual(await invoke('get_preference', { key }), persisted);
  assert.equal(digest(journal), expectedJournal);
  assert.equal(existsSync(resolve(sentinel, 'frameshift.sqlite')), false);
  report.checks.push(
    'Actual native shutdown/restart preserves goals, manual checks and pins; test journal bytes unchanged',
  );
  report.verifiedAt = new Date().toISOString();
  writeFileSync(
    stable
      ? `docs/release-${testVersion}-native-verification.json`
      : 'docs/engineering-native-verification.json',
    JSON.stringify(report, null, 2) + '\n',
  );
  console.log(
    'PASS: packaged engineering planning, journal updates, safe storage, copy, profile/replay isolation and restart.',
  );
} catch (error) {
  if (session) {
    try {
      nativeWindow(undefined, undefined, 'failure.png');
    } catch {}
  }
  writeFileSync(resolve(dataDir, 'failure.txt'), String(error.stack) + '\n' + driverLog);
  throw error;
} finally {
  await stop().catch(() => {});
  driver.kill();
}
