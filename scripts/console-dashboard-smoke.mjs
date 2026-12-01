import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync, appendFileSync, readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';

// Native acceptance against synthetic journals only. No production app/database is opened.
const stable = process.env.CONSOLE_TEST_STABLE === '1';
const config = JSON.parse(
  readFileSync(
    stable ? 'src-tauri/tauri.conf.json' : 'src-tauri/tauri.console-preview.conf.json',
    'utf8',
  ),
);
const app = resolve(
  process.env.CONSOLE_TEST_APP ||
    (stable
      ? 'src-tauri/target/release/frameshift-command.exe'
      : '.tools/console-preview/FrameShift-Command-Console-Preview.exe'),
);
const root = resolve('.tools/console-native-' + Date.now()),
  journals = resolve(root, 'journals'),
  webview = resolve(root, 'webview');
const shots = resolve(
  stable
    ? `docs/screenshots/release-${config.version}/console`
    : 'docs/screenshots/notification-history/native',
);
mkdirSync(journals, { recursive: true });
mkdirSync(shots, { recursive: true });
const journal = resolve(journals, 'Journal.2026-10-15T080000.01.log');
let tick = 0;
const stamp = () => new Date(Date.now() + tick++).toISOString();
function append(record) {
  appendFileSync(journal, JSON.stringify({ ...record, timestamp: stamp() }) + '\n');
}
const station = {
  StationName: 'Synthetic Console Orbital',
  StationType: 'Ocellus',
  MarketID: 42,
  StationFaction: { Name: 'Synthetic Station Authority' },
  StationGovernment_Localised: 'Democracy',
  StationAllegiance: 'Independent',
  StationEconomy_Localised: 'High Tech',
  DistFromStarLS: 422,
  LandingPads: { Small: 12, Medium: 8, Large: 8 },
  StationServices: [
    'repair',
    'refuel',
    'rearm',
    'outfitting',
    'shipyard',
    'commodities',
    'missions',
    'contacts',
    'exploration',
    'crewlounge',
    'materialtrader',
    'techbroker',
  ],
};
function location(name = 'Sol', docked = true) {
  return {
    event: 'Location',
    StarSystem: name,
    SystemAddress: name === 'Sol' ? 1 : 2,
    StarPos: name === 'Sol' ? [0, 0, 0] : [1, 2, 3],
    SystemFaction: { Name: 'Synthetic System Authority' },
    SystemGovernment_Localised: 'Democracy',
    SystemAllegiance: 'Independent',
    SystemSecurity_Localised: 'High Security',
    SystemEconomy_Localised: 'High Tech',
    Population: 1000000,
    Factions: [
      { Name: 'Synthetic Faction A', Influence: 0.68 },
      { Name: 'Synthetic Faction B', Influence: 0.22 },
      { Name: 'Synthetic Faction C', Influence: 0.1 },
    ],
    Docked: docked,
    ...(docked ? station : {}),
  };
}
append({ event: 'Fileheader', gameversion: '4.0', Odyssey: true });
append({
  event: 'LoadGame',
  FID: 'CONSOLE-A',
  Commander: 'Synthetic Console A',
  Credits: 500000,
  Ship: 'anaconda',
  ShipID: 1,
  ShipName: 'Test Hull A',
});
append({ event: 'Materials', Raw: [{ Name: 'iron', Count: 17 }], Manufactured: [], Encoded: [] });
append(location());
append({
  event: 'Loadout',
  Ship: 'anaconda',
  ShipID: 1,
  ShipName: 'Test Hull A',
  MaxJumpRange: 34.2,
  CargoCapacity: 192,
  FuelCapacity: { Main: 32, Reserve: 1 },
  HullHealth: 0.95,
  Rebuy: 1200000,
  Modules: [{ Slot: 'Slot01_Size7', Item: 'int_shieldgenerator_size7_class5' }],
});
append({
  event: 'LoadGame',
  FID: 'CONSOLE-B',
  Commander: 'Synthetic Console B',
  Credits: 100000,
  Ship: 'krait_mkii',
  ShipID: 2,
});
append({
  ...location('Sirius'),
  StationName: 'Synthetic Surface Base',
  StationType: 'OnFootSettlement',
  MarketID: 77,
});
append({
  event: 'LoadGame',
  FID: 'CONSOLE-A',
  Commander: 'Synthetic Console A',
  Credits: 500000,
  Ship: 'anaconda',
  ShipID: 1,
  ShipName: 'Test Hull A',
});
append(location());
const driver = spawn(
  process.env.TAURI_DRIVER || 'F:\\AI Tools\\Creator\\.tools\\cargo\\bin\\tauri-driver.exe',
  [
    '--port',
    '4497',
    '--native-port',
    '4498',
    '--native-driver',
    process.env.EDGE_DRIVER || 'F:\\AI Tools\\Creator\\.tools\\edgedriver\\msedgedriver.exe',
  ],
  {
    windowsHide: true,
    env: {
      ...process.env,
      FRAMESHIFT_PREVIEW_DATA_DIR: stable ? resolve(root, 'production-must-not-be-used') : root,
      FRAMESHIFT_DATA_DIR: stable ? root : resolve(root, 'production-must-not-be-used'),
    },
  },
);
let session,
  logs = '';
driver.stdout.on('data', (b) => (logs += b));
driver.stderr.on('data', (b) => (logs += b));
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function request(method, path, body) {
  const r = await fetch('http://127.0.0.1:4497' + path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(40000),
  });
  const v = await r.json();
  if (!r.ok || v.value?.error) throw Error(JSON.stringify(v));
  return v.value;
}
const execute = (script, args = []) =>
  request('POST', `/session/${session}/execute/sync`, { script, args });
async function invoke(name, args = {}) {
  const r = await request('POST', `/session/${session}/execute/async`, {
    script:
      'const done=arguments[arguments.length-1];window.__TAURI_INTERNALS__.invoke(arguments[0],arguments[1]).then(value=>done({value}),error=>done({error:String(error)}));',
    args: [name, args],
  });
  if (r?.error) throw Error(r.error);
  return r?.value;
}
async function eventually(fn, label) {
  const end = Date.now() + 20000;
  let last;
  while (Date.now() < end) {
    try {
      if (await fn()) return;
    } catch (e) {
      last = e;
    }
    await pause(100);
  }
  throw Error(label + ': ' + (last?.message ?? 'timed out'));
}
const body = () => execute('return document.body.innerText');
const click = (name) =>
  execute(
    'const e=[...document.querySelectorAll("button")].find(e=>e.getAttribute("aria-label")===arguments[0]||e.textContent.trim()===arguments[0]);if(!e)throw Error("Missing "+arguments[0]);e.click();',
    [name],
  );
const select = (label, value) =>
  execute(
    'const s=document.querySelector("select[aria-label="+JSON.stringify(arguments[0])+"]");if(!s)throw Error("Missing select");s.value=arguments[1];s.dispatchEvent(new Event("change",{bubbles:true}));',
    [label, value],
  );
const commander = async () => {
  const snapshot = await invoke('get_snapshot');
  return snapshot.state.commanders['CONSOLE-A:Live'];
};
const art = () =>
  execute('return document.querySelector(".commander-system-background")?.getAttribute("src")');
async function screen(name) {
  writeFileSync(
    resolve(shots, name),
    Buffer.from(await request('GET', `/session/${session}/screenshot`), 'base64'),
  );
}
async function start() {
  const r = await request('POST', '/session', {
    capabilities: {
      alwaysMatch: {
        'tauri:options': { application: app, webviewOptions: { userDataFolder: webview } },
      },
    },
  });
  session = r.sessionId;
  await eventually(() => execute('return !!document.querySelector("nav")'), 'Startup');
}
async function stop() {
  if (session) {
    await request('DELETE', '/session/' + session);
    session = null;
  }
}
async function resize(width, height, capture = false) {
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
  const r = spawnSync('powershell.exe', args, {
    encoding: 'utf8',
    windowsHide: true,
    timeout: 30000,
  });
  assert.equal(r.status, 0, r.stderr);
  const actual = JSON.parse(r.stdout);
  await eventually(
    () =>
      execute('return innerWidth===arguments[0]&&innerHeight===arguments[1]', [
        actual.client.width,
        actual.client.height,
      ]),
    'Native viewport resize',
  );
  await execute(
    'let n=document.querySelector(".widget-banner");while(n){n.scrollTop=0;n=n.parentElement;}window.scrollTo(0,0);',
  );
  if (capture) {
    await pause(200);
    const captured = spawnSync(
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
        resolve(shots, 'window-' + width + 'x' + height + '.png'),
      ],
      { encoding: 'utf8', windowsHide: true, timeout: 30000 },
    );
    assert.equal(captured.status, 0, captured.stderr);
  }
  return actual;
}
const report = {
  version: config.version,
  fixture: 'Isolated synthetic journal data; no real journals or production database',
  checks: [],
  measurements: [],
};
try {
  await eventually(() => fetch('http://127.0.0.1:4497/status').then((r) => r.ok), 'Driver');
  await start();
  const info = await invoke('get_build_info');
  assert.equal(info.identifier, config.identifier);
  assert.equal(info.version, config.version);
  assert.equal(info.preview, !stable);
  assert.equal(info.updatesEnabled, stable);
  assert.equal(
    (await invoke('diagnostics')).database_path.toLowerCase(),
    resolve(root, 'frameshift.sqlite').toLowerCase(),
  );
  await invoke('connect_journal', { directory: journals });
  await eventually(
    () =>
      body().then(
        (t) => t.includes('CMDR Synthetic Console A') && t.includes('Synthetic Console Orbital'),
      ),
    'Imported Commander/docked location',
  );
  await eventually(
    () =>
      execute(
        'return [...document.querySelectorAll(".commander-artwork,.commander-system-background,.docked-location-art")].every(i=>i.complete&&i.naturalWidth>0)',
      ),
    'Bundled artwork',
  );
  assert.deepEqual(
    await execute(
      'return [...document.querySelectorAll(".console-grid>.widget")].map(e=>e.className.match(/widget-(\\w+)/)[1])',
    ),
    ['banner', 'system', 'station', 'ai'],
  );
  assert.equal(
    (await commander()).companion.StationLocation.StationFaction.Name,
    station.StationFaction.Name,
  );
  assert.ok((await body()).includes('Material Trader — type unknown'));
  append({ event: 'Rank', Combat: 8 });
  append({ event: 'PowerplayJoin', Power: 'Synthetic Test Power' });
  append({ event: 'SquadronStartup', SquadronName: 'Synthetic Test Squadron' });
  append({ event: 'FSSDiscoveryScan', SystemAddress: 1, BodyCount: 20 });
  await eventually(
    () =>
      body().then(
        (t) =>
          t.includes('Synthetic Test Squadron') && t.includes('20 BODIES') && t.includes('192 T'),
      ),
    'Commander membership, loadout and surveyed body total',
  );
  assert.equal(
    await execute(
      'return document.querySelectorAll(".arrival-alert-layer .arrival-alert-card").length',
    ),
    0,
  );
  report.checks.push(
    `${stable ? 'Production identity with isolated synthetic test storage and updater enabled' : 'Separate preview identity/storage and updater disabled'}; historical import quiet; all four sections and offline artwork present`,
  );
  for (const [width, height] of [
    [1920, 1080],
    [1600, 900],
    [1366, 768],
    [1200, 960],
    [1080, 960],
    [900, 900],
    [760, 1000],
    [1080, 1920],
    [576, 639],
  ]) {
    const capture = [
      [1920, 1080],
      [1600, 900],
      [1366, 768],
      [1200, 960],
      [1080, 960],
    ].some(([w, h]) => width === w && height === h);
    const actual = await resize(width, height, capture);
    const geometry = await execute(
      'const widgets=[...document.querySelectorAll(".console-grid>.widget")].map(e=>e.getBoundingClientRect());return {width:innerWidth,height:innerHeight,overflow:document.documentElement.scrollWidth>innerWidth,ordered:widgets.every((r,i)=>!i||r.top>=widgets[i-1].bottom),aiBottom:document.querySelector(".widget-ai").getBoundingClientRect().bottom,clipped:[...document.querySelectorAll(".console-grid button,.console-grid input")].filter(e=>{const r=e.getBoundingClientRect(),p=e.closest(".widget").getBoundingClientRect();return r.width&&(r.left<p.left-1||r.right>p.right+1||e.scrollWidth>e.clientWidth+2)}).map(e=>e.getAttribute("aria-label")||e.textContent)}',
    );
    assert.equal(geometry.overflow, false);
    assert.equal(geometry.ordered, true);
    assert.deepEqual(geometry.clipped, []);
    await execute('document.querySelector(".widget-ai input").scrollIntoView({block: "center"});');
    assert.ok(
      await execute(
        'const r=document.querySelector(".widget-ai input").getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight;',
      ),
    );
    await execute(
      'let n=document.querySelector(".widget-banner");while(n){n.scrollTop=0;n=n.parentElement;}window.scrollTo(0,0);',
    );
    report.measurements.push({ requested: { width, height }, actual, geometry });
    await screen('client-' + width + 'x' + height + '.png');
  }
  await resize(1200, 960);
  // Copy UI exercises the exact string through a local clipboard stub, preserving the user's OS clipboard.
  await execute(
    'Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:async text=>{window.__consoleCopied=text}}})',
  );
  await click('Copy system Sol');
  assert.equal(await execute('return window.__consoleCopied'), 'Sol');
  const initialArt = await art();
  assert.ok(initialArt.includes('/system-'));
  assert.ok(
    await execute(
      'const a=document.querySelector(".commander-system-background").getBoundingClientRect(),b=document.querySelector(".commander-banner").getBoundingClientRect();return Math.abs(a.width-b.width)<1',
    ),
  );
  append({ event: 'ModuleBuy', BuyPrice: 25 });
  await eventually(() => commander().then((c) => c.credits === 499975), 'Live credit transaction');
  assert.equal(await art(), initialArt);
  append({ event: 'Undocked' });
  await eventually(
    () => body().then((t) => t.includes('CURRENT LOCATION — NOT DOCKED')),
    'Compact undocked state',
  );
  assert.equal(await execute('return !!document.querySelector(".docked-location-content")'), false);
  append({ ...location('Sirius', false), event: 'FSDJump', Factions: [] });
  await eventually(() => art().then((src) => src !== initialArt), 'System art transition');
  const jumpedArt = await art();
  append({ ...location('Sirius', false), Factions: [] });
  await eventually(
    () => commander().then((c) => c.system.event === 'Location'),
    'Same-system refresh',
  );
  assert.equal(await art(), jumpedArt);
  append({ event: 'ShipyardSwap', ShipID: 9, ShipType: 'federation_corvette' });
  await eventually(
    () =>
      execute(
        'return document.querySelector(".commander-artwork")?.getAttribute("alt")?.includes("Federal Corvette")',
      ),
    'Journal ship swap artwork',
  );
  assert.equal((await commander()).credits, 499975);
  assert.equal(await art(), jumpedArt);
  report.checks.push(
    'All nine native sizes without clipping/overflow; AI accessible through vertical scrolling; exact copy action; live credits and real hull switch; art stable on ordinary refresh and changed only with system',
  );
  append({
    event: 'FSSSignalDiscovered',
    SystemAddress: 2,
    SignalName: 'USS',
    USSType: '$USS_Type_VeryValuableSalvage;',
    TimeRemaining: 600,
  });
  await eventually(
    () =>
      execute(
        'return !!document.querySelector(".arrival-alert-layer [data-alert-kind=hge-confirmed]")',
      ),
    'Confirmed HGE banner',
  );
  assert.ok((await body()).includes('Journal Confirmed'));
  assert.ok(
    await execute(
      'const r=document.querySelector(".arrival-alert-layer").getBoundingClientRect();return Math.abs(r.left+r.width/2-innerWidth/2)<2&&Math.abs(r.top+r.height/2-innerHeight/2)<2;',
    ),
  );
  await screen('hge-confirmed.png');
  await execute(
    'document.querySelector(".arrival-alert-layer [data-alert-kind=hge-confirmed] .arrival-notice-open").click()',
  );
  await eventually(
    () => execute('return document.querySelector("h1")?.innerText==="HGE Finder"'),
    'Confirmed HGE navigation',
  );
  assert.ok((await body()).includes('Confirmed Local Signals'));
  await click('Dashboard');
  append({
    event: 'FSSSignalDiscovered',
    SystemAddress: 2,
    SignalName: 'USS',
    USSType: '$USS_Type_VeryValuableSalvage;',
    TimeRemaining: 700,
  });
  await eventually(
    () =>
      execute(
        'return !!document.querySelector(".arrival-alert-layer [data-alert-kind=hge-confirmed]")',
      ),
    'Distinct second HGE same category',
  );
  const opened = Date.now();
  await pause(3100);
  assert.equal(
    await execute(
      'return document.querySelectorAll(".arrival-alert-layer .arrival-alert-card").length',
    ),
    0,
  );
  assert.ok(Date.now() - opened >= 3000);
  assert.ok(
    await execute(
      'return document.querySelectorAll(".system-notification-history [role=article]").length>=2',
    ),
  );
  assert.ok(
    await execute(
      'return document.querySelector(".system-notification-history").getBoundingClientRect().top>=document.querySelector(".widget-ai").getBoundingClientRect().bottom',
    ),
  );
  await execute(
    'document.querySelector(".system-notification-history").scrollIntoView({block:"center"})',
  );
  await screen('below-ai-history.png');
  append({
    event: 'Scan',
    SystemAddress: 2,
    BodyName: 'Sirius 1',
    ReserveLevel: 'PristineResources',
    Rings: [{ Name: 'Sirius 1 A Ring', RingClass: 'eRingClass_Metallic' }],
  });
  await eventually(
    () =>
      commander().then(
        (c) => c.surface_bodies?.['2:Sirius 1']?.reserve_level === 'PristineResources',
      ),
    'Reserve-only observation',
  );
  assert.equal(
    await execute(
      'return document.querySelectorAll(".arrival-alert-layer [data-alert-kind=mining-pristine]").length',
    ),
    0,
  );
  append({
    event: 'Scan',
    SystemAddress: 2,
    BodyName: 'Sirius 1',
    ReserveLevel: 'MajorResources',
    Rings: [{ Name: 'Sirius 1 A Ring', RingClass: 'eRingClass_Metallic' }],
  });
  append({
    event: 'SAASignalsFound',
    SystemAddress: 2,
    BodyName: 'Sirius 1 A Ring',
    Signals: [{ Type: 'Platinum', Count: 2 }],
  });
  await eventually(
    () =>
      execute(
        'return !!document.querySelector(".arrival-alert-layer [data-alert-kind=mining-info]")',
      ),
    'Ordinary hotspot amber',
  );
  assert.equal(
    await execute(
      'return document.querySelectorAll(".arrival-alert-layer [data-alert-kind=mining-pristine]").length',
    ),
    0,
  );
  await screen('mining-information.png');
  await pause(3100);
  append({
    event: 'Scan',
    SystemAddress: 2,
    BodyName: 'Sirius 1',
    ReserveLevel: 'PristineResources',
    Rings: [{ Name: 'Sirius 1 A Ring', RingClass: 'eRingClass_Metallic' }],
  });
  await eventually(
    () =>
      execute(
        'return !!document.querySelector(".arrival-alert-layer [data-alert-kind=mining-pristine]")',
      ),
    'Validated pristine reserve + known hotspot red',
  );
  await screen('mining-pristine.png');
  await execute(
    'document.querySelector(".arrival-alert-layer [data-alert-kind=mining-pristine] .arrival-notice-open").click()',
  );
  await eventually(
    () => execute('return document.querySelector("h1")?.innerText==="Mining"'),
    'Mining navigation',
  );
  await click('Dashboard');
  append({
    event: 'FSDJump',
    StarSystem: 'Synthetic Opportunity',
    SystemAddress: 3,
    StarPos: [2, 3, 4],
    Factions: [
      { Name: 'Synthetic Independent', Allegiance: 'Independent', FactionState: 'Outbreak' },
    ],
  });
  await eventually(
    () =>
      execute('return !!document.querySelector(".arrival-alert-layer [data-alert-kind=hge-info]")'),
    'Predicted HGE amber',
  );
  await screen('hge-predicted.png');
  await execute(
    'document.querySelector(".arrival-alert-layer [data-alert-kind=hge-info] .arrival-notice-open").click()',
  );
  await eventually(
    () =>
      body().then(
        (t) => t.includes('Predicted HGE Candidates') && t.includes('Pharmaceutical Isolators'),
      ),
    'Predicted HGE context',
  );
  await click('Dashboard');
  report.checks.push(
    'Actual appended FSS detection produces red HGE notice; distinct later HGE still notifies; three-second centre popup to below-AI history; ordinary hotspot amber; reserve alone not promoted; matching Pristine + hotspot red; all banners navigate with context',
  );
  append({
    event: 'Docked',
    ...station,
    StationName: 'Synthetic Surface Base',
    StationType: 'OnFootSettlement',
    MarketID: 88,
    StarSystem: 'Synthetic Opportunity',
    SystemAddress: 3,
    Taxi: true,
  });
  await eventually(
    () =>
      execute(
        'return document.querySelector(".docked-location-art")?.getAttribute("src")?.includes("/surface-")',
      ),
    'Surface facility artwork',
  );
  assert.equal((await commander()).companion.StationLocation.Taxi, true);
  const surfaceArt = await execute(
    'return document.querySelector(".docked-location-art").getAttribute("src")',
  );
  append({
    event: 'Disembark',
    OnPlanet: true,
    StationName: 'Synthetic Surface Base',
    MarketID: 88,
  });
  await eventually(
    () => body().then((t) => t.includes('CURRENT LOCATION — ON FOOT')),
    'On-foot settlement context',
  );
  assert.equal(
    await execute('return document.querySelector(".docked-location-art").getAttribute("src")'),
    surfaceArt,
  );
  await screen('settlement-on-foot.png');
  append({ event: 'Embark', OnStation: true, StationName: 'Synthetic Surface Base', MarketID: 88 });
  await eventually(() => body().then((t) => t.includes('STATION DOCKED AT')), 'Embark context');
  await select('Commander profile', 'CONSOLE-B:Live');
  await eventually(
    () => body().then((t) => t.includes('CMDR Synthetic Console B')),
    'Commander B selection',
  );
  assert.ok((await body()).includes('100,000 Cr'));
  await select('Commander profile', 'CONSOLE-A:Live');
  await eventually(
    () => body().then((t) => t.includes('CMDR Synthetic Console A')),
    'Commander A restoration',
  );
  const savedArt = await art(),
    savedStation = await execute(
      'return document.querySelector(".docked-location-art").getAttribute("src")',
    );
  await click('Customize');
  await select('Dashboard spacing', 'comfortable');
  await click('Save layout');
  await click('Done');
  const journalBefore = readFileSync(journal),
    digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
  await stop();
  await start();
  await eventually(
    () =>
      body().then(
        (t) => t.includes('CMDR Synthetic Console A') && t.includes('Synthetic Surface Base'),
      ),
    'Native restart state',
  );
  assert.equal(await art(), savedArt);
  assert.equal(
    await execute('return document.querySelector(".docked-location-art").getAttribute("src")'),
    savedStation,
  );
  assert.equal(
    await execute(
      'return document.querySelector(".ship-console").classList.contains("density-comfortable")',
    ),
    true,
  );
  assert.equal(
    await execute(
      'return document.querySelectorAll(".arrival-alert-layer .arrival-alert-card").length',
    ),
    0,
  );
  await click('Customize');
  await click('Reset default');
  await click('Load saved');
  assert.equal(
    await execute(
      'return document.querySelector(".ship-console").classList.contains("density-comfortable")',
    ),
    true,
  );
  await click('Reset default');
  await click('Done');
  const liveBefore = JSON.stringify((await invoke('get_snapshot')).state);
  await invoke('start_demo');
  await eventually(
    () => body().then((t) => t.includes('CMDR Replay Commander')),
    'Replay isolation',
  );
  assert.equal(
    await execute('return !!document.querySelector(".arrival-alert-layer .arrival-alert-card")'),
    false,
  );
  assert.equal(
    await execute(
      'return document.querySelector(".widget-station").innerText.includes("Synthetic Surface Base")',
    ),
    false,
  );
  await invoke('connect_journal', { directory: journals });
  await eventually(
    () => body().then((t) => t.includes('CMDR Synthetic Console A')),
    'Return to live',
  );
  const liveAfter = (await invoke('get_snapshot')).state;
  assert.equal(JSON.stringify(liveAfter), liveBefore);
  assert.equal(liveAfter.commanders['CONSOLE-A:Live'].materials.iron.count, 17);
  assert.equal(liveAfter.commanders['CONSOLE-A:Live'].credits, 499975);
  assert.equal(digest(readFileSync(journal)), digest(journalBefore));
  assert.ok(!existsSync(resolve(root, 'production-must-not-be-used', 'frameshift.sqlite')));
  report.checks.push(
    'Orbital/surface type-safe artwork; taxi and on-foot transitions; two Commander profiles; persisted artwork/spacing and saved-layout reset/restore after restart; historical alerts quiet; replay does not expose live docked details or alter live balances/stock; journals unchanged',
  );
  report.journalSha256 = digest(journalBefore);
  report.liveStateBytes = liveBefore.length;
  report.verifiedAt = new Date().toISOString();
  writeFileSync(
    stable
      ? `docs/release-${config.version}-console-verification.json`
      : 'docs/dashboard-notification-history-native-verification.json',
    JSON.stringify(report, null, 2) + '\n',
  );
  console.log(
    'PASS: native console, nine window sizes, docking/ship/system synchronization, four alert classes, restart and replay isolation',
  );
} catch (error) {
  console.error(error.stack);
  if (session) {
    try {
      console.error((await body()).slice(-4500));
      await screen('failure.png');
    } catch {}
  }
  console.error(logs.slice(-1500));
  process.exitCode = 1;
} finally {
  try {
    await stop();
  } catch {}
  driver.kill();
}
