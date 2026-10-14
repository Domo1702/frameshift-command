import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, appendFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import { fixtureReport } from '../tests/dashboard-fixture.mjs';

// Packaged Windows application, synthetic journals, isolated SQLite + WebView.
// Synthetic reports are seeded in the real cache: actual IPC, queries, journal
// ingestion and storage run. Future test throttle prevents outbound requests.
const app = resolve('.tools/phase2-build/FrameShift-Command-Preview.exe');
assert.ok(existsSync(app), 'Build the preview first with scripts/build-preview.ps1');
const dataDir = resolve('.tools/phase2-native-' + Date.now());
const productionSentinel = resolve(dataDir, 'production-override-must-be-ignored');
const journals = resolve(dataDir, 'journals');
const webview = resolve(dataDir, 'webview');
mkdirSync(journals, { recursive: true });
mkdirSync(productionSentinel);
const journal = resolve(journals, 'Journal.2026-10-14T120000.01.log');
writeFileSync(journal, readFileSync('fixtures/demo.jsonl'));
const digest = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
let journalHash = digest(journal);
let tick = 0;
function append(event) {
  appendFileSync(
    journal,
    JSON.stringify({ ...event, timestamp: new Date(Date.now() + tick++).toISOString() }) + '\n',
  );
  journalHash = digest(journal);
}
append({
  event: 'Location',
  StarSystem: 'Karama',
  SystemAddress: 123,
  StarPos: [72.34, -103.5, 67.88],
  SystemFaction: { Name: "Aisling's Angels" },
  SystemGovernment_Localised: 'Patronage',
  SystemEconomy_Localised: 'Industrial',
  Population: 10441334,
});
append({
  event: 'Docked',
  StarSystem: 'Karama',
  SystemAddress: 123,
  StationName: 'i Sola Ring',
  StationType: 'Ocellus',
  StationServices: ['Refuel', 'Repair', 'Outfitting'],
});
const corvette = {
  event: 'Loadout',
  Ship: 'federation_corvette',
  ShipID: 20,
  ShipName: 'Starbound',
  MaxJumpRange: 30.3,
  Modules: [
    {
      Slot: 'SmallHardpoint1',
      Item: 'hpt_beamlaser_fixed_small',
      Engineering: { Modifiers: [{ Label: 'DamagePerSecond', Value: 30.4 }] },
    },
  ],
};
append(corvette);
append({
  event: 'FSSSignalDiscovered',
  SystemAddress: 123,
  SignalName: '$USS_Type_VeryValuableSalvage;',
  SignalName_Localised: 'High Grade Emissions',
  SignalType: 'USS',
  TimeRemaining: 900,
});
append({
  event: 'Scan',
  SystemAddress: 123,
  BodyName: 'Karama 2',
  ReserveLevel: 'PristineResources',
  Rings: [{ Name: 'Karama 2 A Ring', RingClass: 'eRingClass_Metallic' }],
});
append({
  event: 'SAASignalsFound',
  SystemAddress: 123,
  BodyName: 'Karama 2 A Ring',
  Signals: [{ Type: 'Platinum', Count: 2 }],
});

const driver = spawn(
  process.env.TAURI_DRIVER || 'F:\\AI Tools\\Creator\\.tools\\cargo\\bin\\tauri-driver.exe',
  [
    '--port',
    '4457',
    '--native-port',
    '4458',
    '--native-driver',
    process.env.EDGE_DRIVER || 'F:\\AI Tools\\Creator\\.tools\\edgedriver\\msedgedriver.exe',
  ],
  {
    windowsHide: true,
    env: {
      ...process.env,
      FRAMESHIFT_PREVIEW_DATA_DIR: dataDir,
      FRAMESHIFT_DATA_DIR: productionSentinel,
    },
  },
);
let session,
  driverLog = '';
driver.stdout.on('data', (value) => {
  driverLog += value;
});
driver.stderr.on('data', (value) => {
  driverLog += value;
});
const pause = (ms) => new Promise((done) => setTimeout(done, ms));
async function request(method, path, body) {
  const response = await fetch('http://127.0.0.1:4457' + path, {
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
async function eventually(check, label, timeout = 40000) {
  const deadline = Date.now() + timeout;
  let last;
  while (Date.now() < deadline) {
    try {
      if (await check()) return;
    } catch (e) {
      last = e;
    }
    await pause(150);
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
const click = (label) =>
  execute(
    'const button=[...document.querySelectorAll("button")].find(el=>el.getAttribute("aria-label")===arguments[0] || el.textContent.trim()===arguments[0]);if(!button)throw new Error("Missing "+arguments[0]);button.click();',
    [label],
  );
const select = (label, value) =>
  execute(
    'const el=[...document.querySelectorAll("select")].find(el=>el.getAttribute("aria-label")===arguments[0]);if(!el)throw new Error("Missing select "+arguments[0]);el.value=arguments[1];el.dispatchEvent(new Event("change",{bubbles:true}));',
    [label, value],
  );
const text = (selector) =>
  execute('return document.querySelector(arguments[0])?.innerText || "";', [selector]);
async function installReports() {
  const db = new DatabaseSync(resolve(dataDir, 'frameshift.sqlite'));
  try {
    const hge = JSON.parse(readFileSync('data/hge-rules.json', 'utf8')).map((row) => row.material);
    const mining = JSON.parse(readFileSync('data/mining.json', 'utf8'))
      .commodities.filter((row) => row.hotspot)
      .map((row) => row.name);
    const insert = db.prepare(
      'INSERT INTO external_cache(key,provider,retrieved,expires,data) VALUES(?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET retrieved=excluded.retrieved,expires=excluded.expires,data=excluded.data',
    );
    for (const system of ['Karama', 'Sirius', 'Sol'])
      for (const radius of [100, 250, 500, 1000, 5000]) {
        for (const [kind, materials] of [
          ['hge', hge],
          ['hotspots', mining],
          ['pristine', ['']],
        ])
          for (const mineral of materials) {
            const search = {
              kind,
              system,
              radius,
              category: '',
              state: '',
              allegiances: [],
              mineral,
              large_pad: false,
              exclude_planetary: false,
              exclude_permit: kind === 'hge',
              page: 0,
            };
            const result = fixtureReport(search);
            if (kind === 'hge' && system === 'Karama' && mineral === 'Imperial Shielding') {
              result.data.results[0].name = 'Karama';
              result.data.results[0].id64 = 123;
              result.data.results[0].distance = 0;
            }
            insert.run(
              'Spansh:' + JSON.stringify(search),
              'Spansh',
              result.retrieved_at,
              result.expires_at,
              JSON.stringify(result),
            );
          }
      }
  } finally {
    db.close();
  }
  await invoke('set_preference', { key: 'spansh_last_request', value: Date.now() + 3600000 });
}
async function screenshot(name) {
  const png = await request('GET', `/session/${session}/screenshot`);
  writeFileSync(resolve('docs/screenshots', name), Buffer.from(png, 'base64'));
}
async function verifyClipboard(expected, selector) {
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
  $deadline=[DateTime]::UtcNow.AddSeconds(45)
  while (-not [IO.File]::Exists(${quote(finish)}) -and [DateTime]::UtcNow -lt $deadline) { Start-Sleep -Milliseconds 100 }
  if ([System.Windows.Forms.Clipboard]::GetText() -eq ${quote(expected)}) { [IO.File]::WriteAllText(${quote(passed)},'verified') }
} finally {
  if ($null -ne $original) { [System.Windows.Forms.Clipboard]::SetDataObject($backup,$true) } else { [System.Windows.Forms.Clipboard]::Clear() }
}`;
  const guard = spawn(
    'powershell.exe',
    ['-NoProfile', '-STA', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')],
    { windowsHide: true, stdio: 'ignore' },
  );
  try {
    await eventually(() => Promise.resolve(existsSync(ready)), 'Clipboard guard');
    const element = await request('POST', `/session/${session}/element`, {
      using: 'css selector',
      value: selector,
    });
    await request(
      'POST',
      `/session/${session}/element/${element['element-6066-11e4-a52e-4f735466cecf']}/click`,
      {},
    );
    writeFileSync(finish, 'check');
    await eventually(() => Promise.resolve(existsSync(passed)), 'Actual Windows clipboard');
  } finally {
    if (!existsSync(finish)) writeFileSync(finish, 'finish');
    await new Promise((done) => (guard.exitCode === null ? guard.once('exit', done) : done()));
  }
}
const sizes = [
  [1920, 1080],
  [1600, 900],
  [1366, 768],
  [1080, 1920],
  [1080, 960],
  [900, 900],
  [760, 1000],
  [576, 639], // Existing supported client minimum: 560×600 plus native frame.
];
const measurements = [];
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
  if (screenshot) args.push('-Screenshot', resolve('docs/screenshots', screenshot));
  const result = spawnSync('powershell.exe', args, {
    windowsHide: true,
    encoding: 'utf8',
    timeout: 30000,
  });
  if (result.status !== 0) throw new Error(result.stderr || 'Native window measurement failed');
  return JSON.parse(result.stdout.trim());
}
const report = {
  fixture: 'Synthetic journal and provider reports; no user journal data',
  checks: [],
  measurements,
};
try {
  await eventually(() => fetch('http://127.0.0.1:4457/status').then((r) => r.ok), 'Driver startup');
  await start();
  const build = await invoke('get_build_info');
  assert.equal(build.preview, true);
  assert.equal(build.version, '0.3.0-preview.1');
  assert.equal(build.identifier, 'com.frameshift.command.preview');
  assert.equal(build.updatesEnabled, false);
  assert.ok(build.defaultDataDirectory.endsWith('com.frameshift.command.preview'));
  assert.ok(build.webviewDataDirectory.endsWith('com.frameshift.command.preview'));
  const diagnostics = await invoke('diagnostics');
  assert.equal(
    diagnostics.database_path.toLowerCase(),
    resolve(dataDir, 'frameshift.sqlite').toLowerCase(),
  );
  assert.equal(existsSync(resolve(productionSentinel, 'frameshift.sqlite')), false);
  report.build = {
    version: build.version,
    identifier: build.identifier,
    preview: build.preview,
    updatesEnabled: build.updatesEnabled,
    defaultDataDirectorySuffix: 'com.frameshift.command.preview',
    webviewDataDirectorySuffix: 'com.frameshift.command.preview',
  };
  report.startupWindow = nativeWindow();
  assert.deepEqual(
    { width: report.startupWindow.outer.width, height: report.startupWindow.outer.height },
    { width: 1080, height: 960 },
  );
  report.checks.push(
    'Preview identifier, data/WebView defaults and ignored production data override',
  );
  let updaterRejected = false;
  try {
    await invoke('plugin:updater|check');
  } catch (e) {
    updaterRejected = /not found|not allowed|denied|unknown/i.test(e.message);
  }
  assert.ok(updaterRejected, 'Updater plugin must be unavailable');
  await click('Settings');
  assert.ok(
    (await text('main')).includes('automatic updates and update installation are disabled'),
  );
  report.checks.push('No native updater plugin; Settings explicitly disables update installation');
  await installReports();
  await invoke('connect_journal', { directory: journals });
  await click('Dashboard');
  await eventually(
    () => text('.commander-banner').then((value) => value.includes('Starbound')),
    'Real journal loadout',
  );
  assert.equal(digest(journal), journalHash, 'Importer must not change journal files');
  await click('Settings');
  await execute(
    'const label=[...document.querySelectorAll("label")].find(el=>el.textContent.includes("Allow Spansh nearby searches"));label.querySelector("input").click();',
  );
  await click('Dashboard');
  await eventually(
    () => execute('return document.querySelectorAll(".hge-candidate-location").length===8'),
    'Eight HGE candidates',
  );
  await eventually(
    () => execute('return document.querySelectorAll(".mining-candidate-location").length===30'),
    'Thirty mining reports',
    70000,
  );
  assert.ok((await text('.banner-ship-stats')).includes('30.4'));
  assert.ok((await text('.hge-candidate-row:first-child')).includes('Pinpointed'));
  assert.ok((await text('.mining-candidate-row:first-child')).includes('Mapped'));
  console.log(
    'Native packaged preview loaded actual synthetic journals and populated opportunity cards.',
  );
  for (const [width, height] of sizes) {
    const actual = nativeWindow(width, height);
    const outer = actual.outer;
    await execute('window.scrollTo(0,0);document.querySelector("main").scrollTop=0;');
    await pause(180);
    const geometry = await execute(`
      const widgets=[...document.querySelectorAll('.command-grid > .widget')].map(el=>el.getBoundingClientRect());
      const controls=[...document.querySelectorAll('.command-grid button,.command-grid select')].filter(el=>{const r=el.getBoundingClientRect(),p=el.closest('.widget').getBoundingClientRect();return r.width && (r.left<p.left-1 || r.right>p.right+1 || el.scrollWidth>el.clientWidth+2)}).map(el=>el.getAttribute('aria-label')||el.textContent);
      const covered=document.querySelector('.commander-banner-information').getBoundingClientRect().bottom>document.querySelector('.banner-ship-stats').getBoundingClientRect().top;
      return { viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio},overflow:document.documentElement.scrollWidth>innerWidth,
        overlaps:widgets.some((a,i)=>widgets.slice(i+1).some(b=>Math.min(a.right,b.right)>Math.max(a.left,b.left)+1 && Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top)+1)),
        clippedControls:controls,identityCovered:covered,rowOverflow:[...document.querySelectorAll('.opportunity-row')].some(el=>el.scrollWidth>el.clientWidth+2),
        hgeFont:parseFloat(getComputedStyle(document.querySelector('.hge-candidate-location')).fontSize),miningFont:parseFloat(getComputedStyle(document.querySelector('.mining-candidate-location')).fontSize),
        sideBySide:widgets[2].y===widgets[3].y,firstOpportunityBottom:Math.max(...[...document.querySelectorAll('.hge-candidate-row:first-child,.mining-candidate-row:first-child')].map(el=>el.getBoundingClientRect().bottom))};
    `);
    assert.equal(geometry.overflow, false, `${width}x${height} horizontal overflow`);
    assert.equal(geometry.overlaps, false);
    assert.deepEqual(geometry.clippedControls, []);
    assert.equal(geometry.identityCovered, false);
    assert.equal(geometry.rowOverflow, false);
    assert.ok(geometry.hgeFont >= 14 && geometry.miningFont >= 14);
    if (width === 1080 && height === 960) {
      assert.equal(geometry.sideBySide, true);
      assert.ok(
        geometry.firstOpportunityBottom < geometry.viewport.height,
        'First HGE and mining destinations must both fit',
      );
    }
    const file = `phase2-native-${width}x${height}.png`;
    await screenshot(file);
    if (width !== 560)
      assert.deepEqual({ width: outer.width, height: outer.height }, { width, height });
    assert.equal(Math.round(geometry.viewport.width * geometry.viewport.dpr), actual.client.width);
    assert.equal(
      Math.round(geometry.viewport.height * geometry.viewport.dpr),
      actual.client.height,
    );
    const windowFile = `phase2-native-${width}x${height}-window.png`;
    nativeWindow(undefined, undefined, windowFile);
    measurements.push({
      requestedOuter: { width, height },
      actualOuter: outer,
      actualClient: actual.client,
      ...geometry,
      screenshot: file,
      windowScreenshot: windowFile,
    });
    console.log(
      `Native window ${outer.width}×${outer.height}: client ${geometry.viewport.width}×${geometry.viewport.height}, no clipping/overlap.`,
    );
  }
  report.checks.push(
    'All eight native window sizes: no horizontal overflow, overlapping cards, clipped controls or covered banner text',
  );
  nativeWindow(1080, 960);
  await verifyClipboard('Karama', '.widget-system button[aria-label="Copy system Karama"]');
  report.checks.push(
    'System Copy writes the real Windows clipboard and the test restores its previous contents',
  );
  await select('Dashboard mining commodity', 'Platinum');
  await eventually(
    () => execute('return document.querySelectorAll(".mining-candidate-row").length===1'),
    'Commodity filter',
  );
  await click('View All Mining Opportunities');
  await eventually(
    () => execute('return document.querySelector("main h1")?.textContent.trim()==="Mining"'),
    'View All opens the Mining page',
  );
  await click('Dashboard');
  await click('Customize');
  await click('Hide Engineers');
  await click('Resize Predicted HGE Candidates');
  await click('Save layout');
  await click('Done');
  await select('Dashboard HGE search radius', '250');
  await select('Dashboard mining search radius', '500');
  const saved = await execute('return JSON.parse(localStorage.getItem("frameshift-ui-v1")).state;');
  assert.deepEqual(saved.searchRadii, { hge: 250, mining: 500 });
  assert.ok(saved.savedLayout.hidden.includes('engineers'));
  assert.equal(saved.savedLayout.sizes.candidates, 'wide');
  report.checks.push(
    'Commodity filter, View All navigation, independent range settings and saved custom layout',
  );

  // Live journal changes and actual profile selection remain independent.
  const before = await invoke('get_snapshot');
  const originalId = before.state.active;
  const originalCredits = before.state.commanders[originalId].credits;
  append({ event: 'MarketSell', TotalSale: 1000 });
  await eventually(
    () =>
      text('.commander-credit').then((value) =>
        value.includes((originalCredits + 1000).toLocaleString('en-US')),
      ),
    'Credit increase',
  );
  append({ event: 'PayFines', Amount: 100 });
  await eventually(
    () =>
      text('.commander-credit').then((value) =>
        value.includes((originalCredits + 900).toLocaleString('en-US')),
      ),
    'Credit decrease',
  );
  append({
    event: 'LoadGame',
    FID: 'QA_SECOND',
    Commander: 'Second Preview Commander',
    Credits: 77,
    Ship: 'anaconda',
    ShipID: 99,
    ShipName: 'Recorded Explorer',
  });
  append({ event: 'Location', StarSystem: 'Sirius', SystemAddress: 456, StarPos: [8, -2, 3] });
  await eventually(
    () => text('.commander-banner').then((value) => value.includes('Second Preview Commander')),
    'Commander switch',
  );
  await eventually(
    () =>
      execute(
        'return document.querySelector(".commander-artwork").getAttribute("src")==="/ships/artwork/anaconda.webp"',
      ),
    'Anaconda artwork',
  );
  await select('Commander profile', originalId);
  await eventually(
    () => text('.commander-banner').then((value) => value.includes('Starbound')),
    'Selected historic profile',
  );
  assert.ok(
    (await text('.commander-credit')).includes((originalCredits + 900).toLocaleString('en-US')),
  );
  assert.equal(
    await execute('return document.querySelector(".commander-artwork").getAttribute("src")'),
    '/ships/artwork/federalcorvette.webp',
  );
  await select('Commander profile', 'QA_SECOND:Live');
  append({
    event: 'Loadout',
    Ship: 'sidewinder',
    ShipID: 1,
    ShipName: 'Engineering QA',
    MaxJumpRange: 25.5,
    UnladenMass: 50,
    Modules: [
      { Slot: 'FrameShiftDrive', Item: 'int_hyperdrive_size2_class5', On: true },
      {
        Slot: 'SmallHardpoint1',
        Item: 'hpt_beamlaser_fixed_small',
        On: true,
        Engineering: {
          BlueprintName: 'Weapon_Efficient',
          Level: 5,
          Modifiers: [{ Label: 'DamagePerSecond', Value: 30.4 }],
        },
      },
      {
        Slot: 'Slot01_Size1',
        Item: 'int_shieldgenerator_size1_class1',
        On: true,
        Engineering: {
          BlueprintName: 'ShieldGenerator_Reinforced',
          Level: 5,
          ExperimentalEffect: 'special_shield_health',
          Modifiers: [{ Label: 'ShieldGenStrength', Value: 120, OriginalValue: 80 }],
        },
      },
      {
        Slot: 'TinyHardpoint1',
        Item: 'hpt_shieldbooster_size0_class5',
        On: true,
        Engineering: {
          BlueprintName: 'ShieldBooster_Thermic',
          Level: 5,
          Modifiers: [{ Label: 'DefenceModifierShieldMultiplier', Value: 26 }],
        },
      },
    ],
  });
  append({ event: 'Status', Fuel: { FuelMain: 2, FuelReservoir: 0.1 }, Cargo: 0, Flags: 1 << 24 });
  await eventually(
    () =>
      text('.banner-ship-stats').then(
        (value) => value.includes('30.4') && value.includes('60.5 MJ'),
      ),
    'Engineered DPS and shield capacity',
  );
  const lightRange = await execute(
    'return document.querySelector(".banner-ship-stats dd").textContent;',
  );
  append({ event: 'Status', Fuel: { FuelMain: 2, FuelReservoir: 0.1 }, Cargo: 20, Flags: 1 << 24 });
  await eventually(
    () =>
      execute('return document.querySelector(".banner-ship-stats dd").textContent;').then(
        (value) => value !== lightRange,
      ),
    'Cargo changes current jump range',
  );
  await select('Commander profile', originalId);
  report.checks.push(
    'Journal credit increases/decreases, profile selection, active hull art and unknown telemetry',
  );
  report.checks.push(
    'Actual engineered burst DPS/shield capacity and fuel/cargo-dependent jump range update',
  );
  await invoke('start_demo');
  await eventually(
    () => text('.demo-banner').then((value) => value.toLowerCase().includes('simulated')),
    'Replay banner',
  );
  const demo = await invoke('get_snapshot');
  assert.equal(demo.demo, true);
  await invoke('advance_demo');
  await invoke('connect_journal', { directory: journals });
  const live = await invoke('get_snapshot');
  assert.equal(live.demo, false);
  assert.equal(live.state.commanders[originalId].credits, originalCredits + 900);
  assert.equal(
    live.state.commanders[originalId].materials.iron.count,
    before.state.commanders[originalId].materials.iron.count,
  );
  assert.equal(digest(journal), journalHash);
  report.checks.push(
    'Replay is memory-isolated; live credits/materials unchanged; journal hashes unchanged by reads',
  );
  await click('Dashboard');
  // Disable consent before restart to prevent fixture searches from reaching providers.
  await invoke('set_preference', { key: 'spansh_opt_in', value: false });
  await stop();
  await start();
  await eventually(
    () => text('.commander-banner').then((value) => value.includes('Starbound')),
    'Profile persisted after native restart',
  );
  const restarted = await execute(
    'return JSON.parse(localStorage.getItem("frameshift-ui-v1")).state;',
  );
  assert.deepEqual(restarted.layout, saved.layout);
  assert.deepEqual(restarted.savedLayout, saved.savedLayout);
  assert.deepEqual(restarted.searchRadii, saved.searchRadii);
  assert.equal(await execute('return document.querySelectorAll(".widget-engineers").length'), 0);
  assert.equal(existsSync(resolve(productionSentinel, 'frameshift.sqlite')), false);
  assert.equal(digest(journal), journalHash);
  report.checks.push(
    'Actual native shutdown/restart preserves layouts, search radii and selected commander',
  );
  writeFileSync(
    'docs/screenshots/phase2-native-verification.json',
    JSON.stringify(report, null, 2) + '\n',
  );
  console.log(
    'PASS: native preview identity, updater isolation, responsive layouts, journal updates, replay and restart persistence.',
  );
} catch (error) {
  if (session) {
    try {
      await screenshot('phase2-native-failure.png');
    } catch {}
  }
  writeFileSync(resolve(dataDir, 'failure.txt'), String(error.stack) + '\n' + driverLog);
  throw error;
} finally {
  await stop().catch(() => {});
  driver.kill();
}
