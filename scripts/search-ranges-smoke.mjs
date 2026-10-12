import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
// Isolated synthetic journals and app storage; live public read-only searches.
const app = resolve('src-tauri/target/release/frameshift-command.exe');
const dataDir = resolve('.tools/search-ranges-' + Date.now());
const journals = resolve(dataDir, 'journals');
mkdirSync(journals, { recursive: true });
writeFileSync(
  resolve(journals, 'Journal.2026-10-12T120000.01.log'),
  readFileSync('fixtures/demo.jsonl'),
);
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

const choose = (label, value) =>
  execute(
    'const e=document.querySelector(arguments[0]); if(!e) throw new Error("Missing select"); e.value=arguments[1]; e.dispatchEvent(new Event("change",{bubbles:true}));',
    ['select[aria-label="' + label + '"]', String(value)],
  );
function cache(kind, radius) {
  const db = new DatabaseSync(resolve(dataDir, 'frameshift.sqlite'), { readOnly: true });
  try {
    return db
      .prepare("select key,data from external_cache where provider='Spansh'")
      .all()
      .map((r) => ({ query: JSON.parse(r.key.slice(7)), report: JSON.parse(r.data) }))
      .filter(
        (r) => r.query.kind === kind && r.query.radius === radius && r.query.system === 'Sol',
      );
  } finally {
    db.close();
  }
}
const panelScript =
  'const p=Array.from(document.querySelectorAll(".panel")).find(p=>p.querySelector("h2")?.textContent.trim()===arguments[0]);if(!p) throw new Error("Panel missing");';
const panelRows = (title) =>
  execute(
    panelScript +
      'return Array.from(p.querySelectorAll("tbody tr")).map(r=>Array.from(r.querySelectorAll("td")).map(c=>c.innerText));',
    [title],
  );
const age = (d) => {
  const t = Date.parse(d);
  return !Number.isFinite(t) || t > Date.now() + 300000
    ? 50
    : Math.min(30, Math.max(0, Math.floor((Date.now() - t) / 86400000)));
};
const compare = (a, b, field) =>
  a.distance + age(a[field]) - b.distance - age(b[field]) || a.distance - b.distance;
const options = [100, 250, 500, 1000, 5000];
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
    'Startup',
  );
  await invoke('connect_journal', { directory: journals });
  await eventually(
    () =>
      execute(
        'return !!document.querySelector("select[aria-label=\'Dashboard HGE search radius\']")',
      ),
    'Dashboard',
  );
  assert.equal(
    await execute(
      'return document.querySelector("select[aria-label=\'Dashboard HGE search radius\']").value',
    ),
    '100',
  );
  assert.deepEqual(
    await execute(
      'return Array.from(document.querySelector("select[aria-label=\'Dashboard HGE search radius\']").options).map(o=>Number(o.value))',
    ),
    options,
  );
  await click('Settings', 'nav button');
  await execute(
    'const l=Array.from(document.querySelectorAll("label")).find(e=>e.textContent.includes("Allow Spansh nearby searches"));l.querySelector("input").click();',
  );
  await eventually(() => cache('hge', 100).length === 6, 'Default six background searches');
  await click('Dashboard', 'nav button');
  await choose('Dashboard HGE search radius', 500);
  await eventually(() => cache('hge', 500).length === 6, 'Selected range background searches');
  await eventually(
    () =>
      execute(
        'return document.querySelectorAll(".hge-candidate-row .hge-system-name").length===8 && !document.querySelector(".widget-system").innerText.includes("Scanning all HGE materials")',
      ),
    'Selected range results',
  );
  const candidates = await execute(
    'return Array.from(document.querySelectorAll(".hge-candidate-row")).map(r=>({material:r.querySelector("strong").innerText,system:r.querySelector(".hge-system-name span")?.textContent}));',
  );
  const rules = JSON.parse(readFileSync('data/hge-rules.json'));
  for (const row of candidates) {
    const rule = rules.find((r) => r.material === row.material);
    const group = cache('hge', 500).find((r) => {
      const other = rules.find((x) => x.material === r.query.mineral);
      return (
        JSON.stringify(other.states) === JSON.stringify(rule.states) &&
        JSON.stringify(other.allegiances) === JSON.stringify(rule.allegiances)
      );
    });
    const rows = group.report.data.results;
    assert.ok(rows.every((r) => r.distance >= 0 && r.distance <= 500 && r.needs_permit === false));
    const sorted = [...rows].sort((a, b) => compare(a, b, 'updated_at'));
    assert.equal(row.system, sorted[0].name);
  }
  await request('POST', '/session/' + session + '/window/rect', { width: 760, height: 1400 });
  assert.equal(await execute('return document.documentElement.scrollWidth<=innerWidth'), true);
  await screenshot('desktop-search-ranges-dashboard.png');
  await click('Mining', 'nav button');
  assert.equal(
    await execute(
      'return document.querySelector("select[aria-label=\'Nearby Reported Hotspots radius\']").value',
    ),
    '100',
  );
  await choose('Nearby Reported Hotspots radius', 1000);
  // Automatic HGE requests share the backend's provider throttle with manual searches.
  await pause(1700);
  assert.equal(
    await execute(
      'return document.querySelector("select[aria-label=\'Nearby Selling Markets radius\']").value',
    ),
    '1000',
  );
  await execute(panelScript + 'p.querySelector("button[type=submit]").click();', [
    'Nearby Reported Hotspots',
  ]);
  await eventually(
    async () =>
      cache('hotspots', 1000).length === 1 &&
      (await panelRows('Nearby Reported Hotspots')).length > 0,
    'Hotspot search results',
  );
  const hot = cache('hotspots', 1000)[0];
  const rings = hot.report.data.results
    .flatMap((b) =>
      (b.rings ?? []).flatMap((r) =>
        (r.signals ?? [])
          .filter((s) => s.name === 'Platinum' && s.count > 0)
          .map((s) => ({
            system: b.system_name,
            ring: r.name,
            distance: b.distance,
            observed: r.signals_updated_at,
          })),
      ),
    )
    .sort((a, b) => compare(a, b, 'observed'));
  assert.ok(rings.every((r) => r.distance >= 0 && r.distance <= 1000));
  const hotUI = await panelRows('Nearby Reported Hotspots');
  assert.equal(hotUI.length, rings.length);
  hotUI.forEach((r, i) => assert.equal(r[0], rings[i].system + '\n' + rings[i].ring));
  await pause(1700);
  await execute(panelScript + 'p.querySelector("button[type=submit]").click();', [
    'Nearby Selling Markets',
  ]);
  await eventually(
    async () =>
      cache('markets', 1000).length === 1 && (await panelRows('Nearby Selling Markets')).length > 0,
    'Selling market search results',
  );
  const market = cache('markets', 1000)[0];
  const markets = market.report.data.results
    .flatMap((r) =>
      (r.market ?? [])
        .filter(
          (m) =>
            m.demand > 0 &&
            m.sell_price > 0 &&
            Number.isFinite(Date.parse(r.market_updated_at)) &&
            Date.parse(r.market_updated_at) <= Date.now() + 300000 &&
            Date.now() - Date.parse(r.market_updated_at) <= 86400000,
        )
        .map((m) => ({ ...r, ...m })),
    )
    .sort((a, b) => compare(a, b, 'market_updated_at') || b.sell_price - a.sell_price);
  const marketUI = await panelRows('Nearby Selling Markets');
  assert.equal(marketUI.length, markets.length);
  marketUI.forEach((r, i) => {
    assert.equal(r[0], markets[i].name + '\n' + markets[i].system_name);
    assert.ok(markets[i].distance <= 1000);
  });
  assert.equal(await execute('return document.documentElement.scrollWidth<=innerWidth'), true);
  await screenshot('desktop-search-ranges-mining.png');
  await request('POST', '/session/' + session + '/refresh', {});
  await eventually(() => execute('return !!document.querySelector("nav")'), 'Reload');
  await click('Mining', 'nav button');
  assert.equal(
    await execute(
      'return document.querySelector("select[aria-label=\'Nearby Selling Markets radius\']").value',
    ),
    '1000',
  );
  await click('Dashboard', 'nav button');
  assert.equal(
    await execute(
      'return document.querySelector("select[aria-label=\'Dashboard HGE search radius\']").value',
    ),
    '500',
  );
  writeFileSync(
    'docs/search-ranges-verification.json',
    JSON.stringify(
      {
        version: '0.1.19',
        verifiedAt: new Date().toISOString(),
        localData: 'Isolated synthetic journals and application data',
        provider: 'Live public Spansh',
        defaultRadius: 100,
        options,
        selectedHgeRadius: 500,
        selectedMiningRadius: 1000,
        hotspotRows: rings.length,
        marketRows: markets.length,
        assertions: [
          'Default range generates six 100 LY automatic HGE queries',
          'Range change generates six 500 LY queries and replaces dashboard results',
          'HGE choices match distance and record-age ranking',
          'Mining tab shares range across hotspot and selling searches',
          'Hotspot rows match reported Platinum signals, radius bounds and signal-age ranking',
          'Selling rows match positive demand/price, 24-hour observation filter and proximity-age ranking',
          'Independent HGE and mining preferences survive reload',
          'Portrait dashboard and Mining page contain horizontal overflow',
        ],
      },
      null,
      2,
    ),
  );
  console.log(
    'Native ranges verified: default100, HGE500, mining1000, true source dates, ranked results, persistence and portrait.',
  );
} catch (error) {
  console.error(error);
  console.error(output.slice(-1500));
  if (session)
    console.error(await execute('return document.body.innerText.slice(0,3000)').catch(() => ''));
  process.exitCode = 1;
} finally {
  if (session) await request('DELETE', '/session/' + session).catch(() => {});
  driver.kill();
}
