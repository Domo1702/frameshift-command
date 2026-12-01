import { spawn, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, appendFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
// Native acceptance uses only synthetic journals and isolated preview storage.
const app = resolve(
  process.env.MARKET_TEST_APP || '.tools/trading-preview/FrameShift-Trading-Preview.exe',
);
const root = resolve('.tools/navigation-preview-native-' + Date.now()),
  journals = resolve(root, 'journals'),
  shots = resolve('docs/screenshots/navigation/native-preview2');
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
const report = { version: '0.6.0-preview.2', checks: [], windows: [] };
try {
  await pause(1000);
  await start();
  await eventually(() => text().then((t) => t.includes('0.6.0-preview.2')), 'Preview version');
  await invoke('connect_journal', { directory: journals });
  await eventually(
    () => text().then((t) => t.includes('SYNTHETIC TRADING QA')),
    'Synthetic journal connection',
  );
  const expected = [
    'Dashboard',
    'System Search',
    'HGE Finder',
    'Missions',
    'Traders',
    'Materials',
    'Commodities',
    'Engineering',
    'Ships & Builds',
    'Mining',
    'Components',
    'Fleet Carrier',
    'AI Search',
    'Market Alerts',
    'Galaxy Map',
    'Settings',
  ];
  assert.deepEqual(
    await execute(
      'return Array.from(document.querySelectorAll("nav .nav-item > span:first-of-type")).map(e=>e.textContent.trim())',
    ),
    expected,
  );
  await click('Settings', 'nav button');
  await click('Data & Updates', '.settings-sections button');
  await execute(
    `document.querySelector('.settings-category button[aria-label="Database & Diagnostics"]').click()`,
  );
  await click('Read diagnostics');
  await eventually(() => text().then((t) => t.includes('Full diagnostics')), 'Data diagnostics');
  const diagnostics = await invoke('diagnostics');
  assert.ok(diagnostics.database_path.toLowerCase().startsWith(root.toLowerCase()));
  await click('Full diagnostics', 'summary');
  await screenshot('settings-data');
  await click('Display & Replay', '.settings-sections button');
  await click('Interface', '.settings-category button');
  for (const [width, height] of [
    [1448, 1086],
    [1080, 960],
    [560, 600],
  ]) {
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
      { encoding: 'utf8', windowsHide: true },
    );
    if (result.status) throw Error('Native resize failed');
    await pause(350);
    const dimensions = JSON.parse(result.stdout);
    const layout = await execute(
      'return {client:{width:innerWidth,height:innerHeight},sidebar:document.querySelector(".sidebar").getBoundingClientRect().width,overflow:document.documentElement.scrollWidth>innerWidth}',
    );
    assert.equal(layout.sidebar, width > 1100 ? 154 : 66);
    assert.equal(layout.overflow, false);
    report.windows.push({ requested: { width, height }, ...dimensions, ...layout });
    await screenshot(`settings-${width}x${height}`);
  }
  await value('Navigation layout', 'rail');
  await pause(250);
  await stop();
  await start();
  await click('Settings', 'nav button');
  await click('Display & Replay', '.settings-sections button');
  await click('Interface', '.settings-category button');
  await eventually(
    () =>
      execute(
        `return document.querySelector('[aria-label="Navigation layout"]')?.value === "rail"`,
      ),
    'Rail preference after restart',
  );
  assert.equal(digest(original), digest(readFileSync(journal)));
  assert.equal(digest(originalMarket), digest(readFileSync(marketPath)));
  assert.ok(!existsSync(resolve(root, 'production-must-not-be-used', 'frameshift.sqlite')));
  report.checks.push(
    'Packaged preview version; exact sidebar ordering; Settings Data diagnostics and full details; isolated database; native wide/half-portrait/minimum layouts without body overflow; rail preference after native restart; read-only synthetic journal and Market.json',
  );
  report.verifiedAt = new Date().toISOString();
  writeFileSync(
    'docs/navigation-preview2-native-verification.json',
    JSON.stringify(report, null, 2) + '\n',
  );
  console.log(
    'PASS: packaged preview sidebar, Data tab, three native sizes, isolated data and restart persistence',
  );
} catch (e) {
  console.error(e.stack);
  if (session) {
    try {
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
