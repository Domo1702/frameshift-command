import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, appendFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
// Native acceptance uses only synthetic journals and isolated test storage.
const stable = process.argv.includes('--stable');
const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
const app = resolve(
  process.env.MARKET_TEST_APP ||
    (stable
      ? 'src-tauri/target/release/frameshift-command.exe'
      : '.tools/preview/FrameShift-Command-Preview.exe'),
);
const root = resolve('.tools/commodities-native-' + Date.now()),
  journals = resolve(root, 'journals'),
  shots = resolve(
    stable ? `docs/screenshots/release-${version}/native` : 'docs/screenshots/commodities/native',
  );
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
  Commander: 'SYNTHETIC TRADING QA',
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
    '4455',
    '--native-port',
    '4456',
    '--native-driver',
    process.env.EDGE_DRIVER || 'F:\\AI Tools\\Creator\\.tools\\edgedriver\\msedgedriver.exe',
  ],
  {
    windowsHide: true,
    env: {
      ...process.env,
      FRAMESHIFT_PREVIEW_DATA_DIR: root,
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
  const r = await fetch('http://127.0.0.1:4455' + path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body == null ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(190000),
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
      'const done=arguments[arguments.length-1];window.__TAURI_INTERNALS__.invoke(arguments[0],arguments[1]).then(value=>done({value}),error=>done({problem:JSON.stringify(error)}));',
    args: [name, args],
  });
  if (r.problem) throw Error(r.problem);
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
  await request('POST', '/session/' + session + '/timeouts', { script: 180000 });
  await eventually(
    () => execute('return !!window.__TAURI_INTERNALS__&&!!document.querySelector("nav")'),
    'Application startup',
  );
  await eventually(() => invoke('get_build_info').then(Boolean), 'Runtime ready');
}
async function stop() {
  if (session) {
    await request('DELETE', `/session/${session}`);
    session = undefined;
  }
}
async function resize(width, height) {
  const result = spawnSync(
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
    { encoding: 'utf8', windowsHide: true, timeout: 30000 },
  );
  assert.equal(result.status, 0, result.stderr);
  await pause(250);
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
      resolve(shots, `window-${width}x${height}.png`),
    ],
    { encoding: 'utf8', windowsHide: true, timeout: 30000 },
  );
  assert.equal(capture.status, 0, capture.stderr);
  return JSON.parse(result.stdout.trim());
}
async function idle() {
  await eventually(
    () => execute('return !document.querySelector(".market-search-button")?.disabled'),
    'Market search idle',
    90000,
  );
}
const report = {
  version: stable
    ? version
    : JSON.parse(readFileSync('src-tauri/tauri.preview.conf.json', 'utf8')).version,
  fixture:
    'Synthetic journals and isolated test SQLite/WebView data; external prices are independently sourced community reports',
  checks: [],
  measurements: [],
  liveProvider: null,
};
try {
  await eventually(() => fetch('http://127.0.0.1:4455/status').then((r) => r.ok), 'Driver');
  await start();
  const info = await invoke('get_build_info');
  assert.equal(
    info.identifier,
    stable ? 'com.frameshift.command' : 'com.frameshift.command.preview',
  );
  assert.equal(info.preview, !stable);
  assert.equal(info.updatesEnabled, stable);
  assert.ok(
    (await invoke('diagnostics')).database_path.toLowerCase().startsWith(root.toLowerCase()),
  );
  await invoke('connect_journal', { directory: journals });
  await eventually(() => text().then((t) => t.includes('SYNTHETIC TRADING QA')), 'Journal import');
  await click('Commodities');
  await idle();
  const q = {
    system: 'Sol',
    commodity: 'Gold',
    side: 'buy',
    radius: 100,
    large_pad: true,
    planetary: false,
    max_age: 720,
    min_volume: 1,
    page: 0,
    provider: 'Spansh',
  };
  await assert.rejects(
    () => invoke('query_markets', { search: q, refresh: false }),
    /Enable Spansh/,
  );
  await invoke('set_preference', { key: 'spansh_opt_in', value: true });
  await stop();
  await start();
  await pause(1500);
  await eventually(() => execute('return !!document.querySelector("nav")'), 'Reload consent state');
  const provider = await invoke('query_markets', { search: q, refresh: false });
  assert.equal(provider.provider, 'Spansh');
  assert.ok(provider.data.results.length > 0);
  for (const r of provider.data.results) {
    assert.equal(r.commodity, 'Gold');
    assert.ok(r.buy > 0 && r.supply > 0);
    assert.ok(r.distance <= 100);
    assert.equal(r.pad, 'L');
    assert.equal(r.planetary, false);
    assert.ok(r.observedAt);
  }
  report.liveProvider = {
    provider: provider.provider,
    source: provider.source_id,
    rows: provider.data.results.length,
    retrieved: provider.retrieved_at,
    sourceTimesSeparate: provider.data.results.every((r) => r.observedAt && r.retrievedAt),
    sample: provider.data.results.slice(0, 2),
  };
  const cached = await invoke('query_markets', { search: q, refresh: false });
  assert.equal(cached.classification, 'CACHED');
  assert.equal(cached.data.results[0].observedAt, provider.data.results[0].observedAt);
  // Exercise the real throttle while a refresh is in flight. Its timestamp is app-managed.
  await pause(3100);
  await execute(
    "window.__marketRefresh = window.__TAURI_INTERNALS__.invoke('query_markets',{search:arguments[0],refresh:true}).then(()=>true,()=>false)",
    [q],
  );
  await pause(150);
  const throttled = await invoke('query_markets', { search: q, refresh: true });
  assert.equal(throttled.classification, 'CACHED');
  assert.match(throttled.warning, /throttled/);
  assert.equal(await execute('return window.__marketRefresh'), true);
  await pause(3100);
  report.checks.push(
    `${stable ? 'Production identity/updater enabled' : 'Preview identity/updater disabled'} and isolated test storage; explicit provider consent; real Spansh normalization; bounded radius/pads/planet restrictions; SQLite cache freshness preserved; refresh throttling`,
  );
  await click('Commodities');
  await idle();
  await value('Search commodities', 'Gold');
  await value('Max market age', 720);
  await execute('document.querySelector(".market-provider-options").open=true');
  await value('Market provider', 'Spansh');
  await execute('document.querySelector(".market-provider-options").open=false');
  await value('Market cargo amount', 10);
  await click('Search Markets');
  await idle();
  await eventually(
    () => execute('return document.querySelectorAll(".market-results tbody tr").length>1'),
    'Sourced Buy results',
  );
  for (const [width, height] of [
    [1448, 1086],
    [1200, 960],
    [1080, 960],
    [1920, 1080],
    [1600, 900],
    [1366, 768],
    [900, 900],
    [760, 1000],
    [576, 639],
  ]) {
    await resize(width, height);
    const geometry = await execute(
      'return {width:innerWidth,height:innerHeight,overflow:document.documentElement.scrollWidth>innerWidth,mainColumns:getComputedStyle(document.querySelector(".market-lower-grid")).gridTemplateColumns,brokenImages:Array.from(document.images).filter(i=>!i.complete||!i.naturalWidth).map(i=>i.src)}',
    );
    assert.equal(geometry.overflow, false);
    assert.deepEqual(geometry.brokenImages, []);
    report.measurements.push({ requested: { width, height }, client: geometry });
    await screenshot(`buy-${width}x${height}`);
  }
  await resize(1448, 1086);
  await execute('document.querySelector("main").scrollTop=0');
  await click('Sell', '[role=tab]');
  await click('Search Markets');
  await idle();
  await eventually(() => text().then((t) => t.toLowerCase().includes('sell price')), 'Sell table');
  await screenshot('sell');
  await click('Trade Routes', '[role=tab]');
  await pause(3500);
  await click('Search Routes');
  await idle();
  await eventually(
    () => execute('return !!document.querySelector(".market-routes tbody tr td:nth-child(2)")'),
    'Route estimates',
  );
  await execute('document.querySelector(".market-routes tbody tr").click()');
  await click('Add to Route Planner');
  await screenshot('routes');
  await click('My Cargo', '[role=tab]');
  assert.ok((await text()).includes('10 t'));
  await screenshot('cargo');
  writeFileSync(
    resolve(journals, 'Cargo.json'),
    JSON.stringify({
      event: 'Cargo',
      Vessel: 'Ship',
      timestamp: stamp(),
      Inventory: [
        { Name: 'gold', Count: 12 },
        { Name: 'platinum', Count: 20 },
      ],
    }),
  );
  await eventually(
    () =>
      invoke('get_snapshot').then(
        (s) =>
          s.state.commanders['TRADING-QA:Live'].cargo.Inventory.find((r) => r.Name === 'gold')
            ?.Count === 12,
      ),
    'Authoritative Cargo.json update',
  );
  await value('Market question', 'Where can I sell 10t of Gold within 100 LY?');
  await click('Search commodity question');
  await idle();
  await eventually(
    () =>
      execute(
        'return document.querySelector(".market-answer").innerText.includes("Reported buyers")',
      ),
    'Factual shared-service assistant',
  );
  await screenshot('assistant');
  await execute('document.querySelector(".market-lower-grid").scrollIntoView({block:"start"})');
  await screenshot('lower-panels');
  await click('Buy', '[role=tab]');
  await execute(
    'let e=document.querySelector(".commodities-page");while(e){e.scrollTop=0;e=e.parentElement;}window.scrollTo(0,0)',
  );
  await screenshot('populated-reference-1448x1086');
  await execute('document.querySelector(".market-provider-options").open=true');
  await click('Save search alert');
  await click('Market Alerts');
  await eventually(
    () => execute('return !!document.querySelector(".market-alert-editor")'),
    'Saved market alert',
  );
  await screenshot('alerts');
  const prefs = await invoke('get_preference', { key: 'market-workspace:live:TRADING-QA:Live' });
  assert.equal(prefs.alerts.length, 1);
  assert.equal(prefs.routes.length, 1);
  await stop();
  await start();
  await click('Market Alerts');
  await eventually(
    () => execute('return document.querySelectorAll(".market-alert-editor").length===1'),
    'Alert survives restart',
  );
  await click('Commodities');
  await idle();
  append({ event: 'Undocked', StationName: 'Synthetic Trading QA Port', MarketID: 99999999999 });
  await eventually(
    () => text().then((t) => t.includes('No current docked station')),
    'Undocking clears local market',
  );
  append({
    event: 'LoadGame',
    FID: 'TRADING-QA-2',
    Commander: 'SECOND SYNTHETIC QA',
    Ship: 'Mamba',
    ShipID: 2,
    Credits: 500,
  });
  append({
    event: 'Location',
    StarSystem: 'Achenar',
    SystemAddress: 2,
    StarPos: [5, 0, 0],
    Docked: false,
  });
  await eventually(() => text().then((t) => t.includes('SECOND SYNTHETIC QA')), 'Second Commander');
  assert.equal((await invoke('get_snapshot')).state.commanders['TRADING-QA-2:Live'].cargo, null);
  await click('Market Alerts');
  await eventually(
    () => text().then((t) => t.includes('No saved alerts for this Commander')),
    'Alert profile isolation',
  );
  await invoke('start_demo');
  await assert.rejects(() => invoke('query_markets', { search: q, refresh: false }), /replay/);
  assert.equal(
    await invoke('get_preference', { key: 'market-workspace:live:TRADING-QA:Live' }).then(
      (v) => v.routes.length,
    ),
    1,
  );
  assert.equal(digest(original), digest(readFileSync(journal).subarray(0, original.length)));
  assert.equal(digest(originalMarket), digest(readFileSync(marketPath)));
  assert.ok(!existsSync(resolve(root, 'production-must-not-be-used', 'frameshift.sqlite')));
  report.checks.push(
    'All four UI views; nine native sizes; local Market.json and Cargo journal data; Buy/Sell handoffs; constrained routes and saved planner; factual market questions; saved alert restart; undocking clears current market; Commander separation; replay blocks external queries; source journals/Market.json unchanged except explicit synthetic fixture appends',
  );
  report.verifiedAt = new Date().toISOString();
  writeFileSync(
    stable
      ? `docs/release-${version}-native-verification.json`
      : 'docs/commodities-native-verification.json',
    JSON.stringify(report, null, 2) + '\n',
  );
  console.log(
    'PASS: native commodity provider, cache, four tabs, nine sizes, routes, cargo, assistant, alerts and profile/replay isolation',
  );
} catch (e) {
  console.error(e.stack);
  if (session) {
    try {
      console.error((await text()).slice(-5000));
      await screenshot('failure');
    } catch {}
  }
  console.error(logs.slice(-1000));
  process.exitCode = 1;
} finally {
  try {
    await stop();
  } catch {}
  driver.kill();
}
