import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, appendFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
// Native acceptance uses only synthetic journals and isolated preview storage.
const app = resolve(
  process.env.MARKET_TEST_APP || '.tools/mining-preview/FrameShift-Command-Mining-Preview.exe',
);
const root = resolve('.tools/mining-console-native-' + Date.now()),
  journals = resolve(root, 'journals'),
  shots = resolve('docs/screenshots/mining-compact/native');
mkdirSync(journals, { recursive: true });
mkdirSync(shots, { recursive: true });
const journal = resolve(journals, 'Journal.SyntheticTrading.log');
let tick = 0;
const stamp = () => new Date(Date.now() + tick++).toISOString();
const append = (e) => appendFileSync(journal, JSON.stringify({ timestamp: stamp(), ...e }) + '\n');
append({ event: 'Fileheader', gameversion: '4.0', Odyssey: true });
append({
  event: 'LoadGame',
  FID: 'TRADING-QA',
  Commander: 'SYNTHETIC MINING QA',
  Ship: 'Anaconda',
  ShipID: 1,
  Credits: 10000000,
});
append({
  event: 'Loadout',
  Ship: 'Anaconda',
  ShipID: 1,
  ShipName: 'Synthetic Hull',
  CargoCapacity: 192,
  MaxJumpRange: 30,
  Modules: [],
});
append({
  event: 'Location',
  StarSystem: 'Sol',
  SystemAddress: 10477373803,
  StarPos: [0, 0, 0],
  Docked: true,
  StationName: 'Synthetic Trading QA Port',
  StationType: 'Coriolis',
  MarketID: 99999999999,
  StationFaction: { Name: 'Synthetic QA Faction' },
  StationGovernment_Localised: 'Democracy',
  StationServices: ['commodities', 'shipyard', 'outfitting', 'missions'],
  LandingPads: { Large: 8, Medium: 8, Small: 12 },
  DistFromStarLS: 422,
});
append({
  event: 'Cargo',
  Vessel: 'Ship',
  Inventory: [
    { Name: 'gold', Count: 10 },
    { Name: 'platinum', Count: 20 },
  ],
});
const marketPath = resolve(journals, 'Market.json');
writeFileSync(
  marketPath,
  JSON.stringify({
    event: 'Market',
    timestamp: stamp(),
    StarSystem: 'Sol',
    StationName: 'Synthetic Trading QA Port',
    MarketID: 99999999999,
    Items: ['gold', 'platinum', 'painite', 'bertrandite', 'indite', 'gallite'].map((Name, i) => ({
      Name,
      BuyPrice: 10000 + i * 1000,
      SellPrice: 9000 + i * 1000,
      Stock: 4000,
      Demand: 1200,
    })),
  }),
);
const digest = (b) => createHash('sha256').update(b).digest('hex');
const original = readFileSync(journal),
  originalMarket = readFileSync(marketPath);
const driver = spawn(
  process.env.TAURI_DRIVER || 'F:\\AI Tools\\Creator\\.tools\\cargo\\bin\\tauri-driver.exe',
  [
    '--port',
    '4465',
    '--native-port',
    '4466',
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
  const r = await fetch('http://127.0.0.1:4465' + path, {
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
const text = () => execute('return document.body.innerText');
const click = (label, selector = 'button') =>
  execute(
    'const b=Array.from(document.querySelectorAll(arguments[1])).find(e=>e.textContent.trim()===arguments[0]||e.getAttribute("aria-label")===arguments[0]);if(!b)throw Error("Missing "+arguments[0]);b.click();',
    [label, selector],
  );
async function value(label, value) {
  await execute(
    'const e=document.querySelector(`[aria-label="${arguments[0]}"]`);if(!e)throw Error("Missing field "+arguments[0]);Object.getOwnPropertyDescriptor(e instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype,"value").set.call(e,String(arguments[1]));e.dispatchEvent(new Event("input",{bubbles:true}));e.dispatchEvent(new Event("change",{bubbles:true}));',
    [label, value],
  );
}
async function screenshot(name) {
  writeFileSync(
    resolve(shots, name + '.png'),
    Buffer.from(await request('GET', `/session/${session}/screenshot`), 'base64'),
  );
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
  await eventually(
    () => execute('return !!window.__TAURI_INTERNALS__&&!!document.querySelector("nav")'),
    'Application startup',
  );
}
async function stop() {
  if (session) {
    await request('DELETE', `/session/${session}`);
    session = undefined;
  }
}
for (let i = 1; i <= 8; i++) {
  append({
    event: 'Scan',
    SystemAddress: 10477373803,
    BodyName: `Sol A ${i}`,
    PlanetClass: 'Gas giant',
    Rings: [{ Name: `Sol A ${i} A Ring`, RingClass: 'eRingClass_Metalic' }],
    ReserveLevel: i % 2 ? 'PristineResources' : 'MajorResources',
  });
  append({
    event: 'SAASignalsFound',
    SystemAddress: 10477373803,
    BodyName: `Sol A ${i} A Ring`,
    Signals: [{ Type: 'Platinum', Count: 1 + (i % 3) }],
  });
}
append({
  event: 'Scan',
  SystemAddress: 10477373803,
  BodyName: 'Sol B 1',
  PlanetClass: 'Rocky body',
  Landable: true,
  SurfaceGravity: 2.941995,
});
append({
  event: 'SAASignalsFound',
  SystemAddress: 10477373803,
  BodyName: 'Sol B 1',
  Signals: [
    {
      Type: '$SAA_SignalType_PlanetaryMining;',
      Type_Localised: 'Planetary Mining Location',
      Count: 4,
    },
  ],
});
const baselineJournal = readFileSync(journal),
  baselineMarket = readFileSync(marketPath);
const clickTab = (label) =>
  execute(
    `const tab=Array.from(document.querySelectorAll('[role="tab"]')).find(e=>e.textContent.trim().startsWith(arguments[0]));if(!tab)throw Error('Tab missing');tab.click();`,
    [label],
  );
const report = {
  version: '0.7.0-preview.1',
  fixture: 'Synthetic journals only; live provider probe is separately sourced',
  checks: [],
  measurements: [],
};
const visible = (label) =>
  execute(`return document.body.innerText.includes(arguments[0])`, [label]);
async function resize(width, height) {
  const r = spawnSync(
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
      String(width),
      '-Height',
      String(height),
    ],
    { encoding: 'utf8', windowsHide: true },
  );
  if (r.status) throw Error('Native resize failed');
  await pause(250);
  const layout = await execute(
    `return {width:innerWidth,height:innerHeight,overflow:document.documentElement.scrollWidth>innerWidth}`,
  );
  assert.equal(layout.overflow, false);
  report.measurements.push({
    requested: { width, height },
    ...JSON.parse(r.stdout),
    clientLayout: layout,
  });
}
try {
  await eventually(() => fetch('http://127.0.0.1:4465/status').then((r) => r.ok), 'Driver');
  await start();
  const info = await invoke('get_build_info');
  assert.equal(info.identifier, 'com.frameshift.command.mining-preview');
  assert.equal(info.preview, true);
  assert.equal(info.updatesEnabled, false);
  await invoke('connect_journal', { directory: journals });
  await eventually(() => visible('SYNTHETIC MINING QA'), 'Synthetic import');
  await click('Mining', 'nav button');
  await eventually(
    () => execute('return document.querySelectorAll(".mining-table tbody tr").length===8'),
    'Mapped rows',
  );
  assert.equal(
    await execute('return document.querySelectorAll(".mining-operations form").length'),
    1,
  );
  for (const [width, height] of [
    [1200, 960],
    [1080, 960],
    [1366, 768],
    [1600, 900],
    [1920, 1080],
  ]) {
    await resize(width, height);
    await screenshot(`asteroid-reported-${width}x${height}`);
  }
  await resize(1200, 960);
  await execute('document.querySelector(".mining-table tbody button").click()');
  await eventually(
    () => execute('return !!document.querySelector("dialog[open]")'),
    'Centered modal',
  );
  assert.equal(
    await execute(
      'const r=document.querySelector("dialog").getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.top>=0&&r.bottom<=innerHeight&&Math.abs(r.left+r.width/2-document.documentElement.clientWidth/2)<2&&Math.abs(r.top+r.height/2-innerHeight/2)<2',
    ),
    true,
  );
  await click('Add to Favorites');
  const ready = resolve(root, 'clipboard-ready'),
    finish = resolve(root, 'clipboard-finish'),
    passed = resolve(root, 'clipboard-passed');
  const psQuote = (value) => "'" + value.replaceAll("'", "''") + "'";
  const guardScript = `Add-Type -AssemblyName System.Windows.Forms
$original=[System.Windows.Forms.Clipboard]::GetDataObject()
$backup=New-Object System.Windows.Forms.DataObject
if($null -ne $original){foreach($format in $original.GetFormats($false)){$backup.SetData($format,$false,$original.GetData($format,$false))}}
try {
 [IO.File]::WriteAllText(${psQuote(ready)},'ready')
 $deadline=[DateTime]::UtcNow.AddSeconds(40)
 while(-not [IO.File]::Exists(${psQuote(finish)}) -and [DateTime]::UtcNow -lt $deadline){Start-Sleep -Milliseconds 100}
 if([System.Windows.Forms.Clipboard]::GetText() -eq 'Sol'){[IO.File]::WriteAllText(${psQuote(passed)},'passed')}
}finally{if($null -ne $original){[System.Windows.Forms.Clipboard]::SetDataObject($backup,$true)}else{[System.Windows.Forms.Clipboard]::Clear()}}`;
  const guard = spawn(
    'powershell.exe',
    [
      '-NoProfile',
      '-STA',
      '-EncodedCommand',
      Buffer.from(guardScript, 'utf16le').toString('base64'),
    ],
    { windowsHide: true, stdio: 'ignore' },
  );
  try {
    await eventually(() => Promise.resolve(existsSync(ready)), 'Clipboard guard');
    const button = await request('POST', `/session/${session}/element`, {
      using: 'css selector',
      value: 'dialog footer button:first-child',
    });
    await request(
      'POST',
      `/session/${session}/element/${button['element-6066-11e4-a52e-4f735466cecf']}/click`,
      {},
    );
    await eventually(() => visible('System name copied'), 'Copy feedback');
  } finally {
    writeFileSync(finish, 'done');
    await new Promise((resolve) => guard.once('exit', resolve));
  }
  assert.ok(existsSync(passed), 'System-only clipboard content');
  await screenshot('location-details');
  await click('Close mining location details');
  await clickTab('Prospect Locations');
  await value('Mining resource', 'Osmium');
  await eventually(() => visible('PROSPECT — SURVEY REQUIRED'), 'Ring candidates');
  await screenshot('asteroid-prospects');
  await clickTab('Rhino Surface Mining');
  await eventually(
    () => visible('NO VERIFIED PROSPECT CANDIDATES AVAILABLE'),
    'Honest Rhino prospect state',
  );
  await screenshot('rhino-prospects-unavailable');
  await clickTab('Reported Sites');
  await eventually(
    () =>
      execute(
        'return document.querySelector(".mining-table tbody")?.innerText.includes("Site commodities unknown")',
      ),
    'Rhino local sites',
  );
  await screenshot('rhino-reported');
  await clickTab('Asteroid Mining');
  await value('Mining resource', 'Platinum');
  await click('Open Commodities → Sell');
  await eventually(
    () => execute('return !!document.querySelector(".commodities-page")'),
    'Commodities navigation',
  );
  assert.equal(
    await execute(`return document.querySelector('[aria-label="Search commodities"]').value`),
    'Platinum',
  );
  assert.equal(
    await execute(`return document.querySelector('[aria-label="Market cargo amount"]').value`),
    '20',
  );
  await screenshot('commodities-sell-handoff');
  await click('Mining', 'nav button');
  await value('Mining search radius', '250');
  await stop();
  await start();
  await click('Mining', 'nav button');
  await eventually(
    () =>
      execute(
        `return document.querySelector('[aria-label="Mining search radius"]')?.value==='250'`,
      ),
    'Radius after restart',
  );
  assert.ok(
    await execute(
      'return document.querySelector(".mining-table tbody")?.innerText.includes("Saved")',
    ),
  );
  await click('Engineering Materials');
  await eventually(
    () =>
      execute(
        'return !!document.querySelector(".materials-page")||document.querySelector("h1")?.textContent==="Materials"',
      ),
    'Materials shortcut',
  );
  await invoke('set_preference', { key: 'spansh_opt_in', value: true });
  const live = await invoke('query_spansh', {
    search: { kind: 'rings', system: 'Sol', radius: 250, mineral: 'Platinum', page: 0 },
    refresh: false,
  });
  assert.equal(live.provider, 'Spansh');
  assert.ok(Array.isArray(live.data.results));
  report.liveProvider = {
    kind: 'rings',
    classification: live.classification,
    count: live.data.count,
    loaded: live.data.results.length,
  };
  assert.equal(digest(baselineJournal), digest(readFileSync(journal)));
  assert.equal(digest(baselineMarket), digest(readFileSync(marketPath)));
  assert.ok(
    (await invoke('diagnostics')).database_path.toLowerCase().startsWith(root.toLowerCase()),
  );
  assert.ok(!existsSync(resolve(root, 'production-must-not-be-used', 'frameshift.sqlite')));
  report.checks.push(
    'Isolated Mining Preview identity and updater disabled; eight journal hotspots; five native outer sizes without body overflow; centered popup; copy feedback and Favorites; asteroid ring prospects; Rhino reported unknown ore; unavailable Rhino prospect mode; commodity and recorded cargo Sell handoff; radius/Favorites after restart; Materials shortcut; live Spansh ring-candidate backend probe; journal and companion bytes unchanged',
  );
  report.verifiedAt = new Date().toISOString();
  writeFileSync(
    'docs/mining-compact-native-verification.json',
    JSON.stringify(report, null, 2) + '\n',
  );
  console.log(
    'PASS: native compact mining modes, details, handoffs, five sizes, restart and live provider backend',
  );
} catch (e) {
  console.error(e.stack);
  if (session) {
    try {
      await screenshot('failure');
      console.error((await text()).slice(-1500));
    } catch {}
  }
  console.error(logs.slice(-700));
  process.exitCode = 1;
} finally {
  try {
    await stop();
  } catch {}
  driver.kill();
}
