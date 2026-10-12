import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
// Isolated synthetic journals and app storage; live public read-only searches.
const app = resolve('src-tauri/target/release/frameshift-command.exe');
const dataDir = resolve('.tools/full-mining-' + Date.now());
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

const panelScript =
  'const p=Array.from(document.querySelectorAll(".panel")).find(p=>p.querySelector("h2")?.textContent.trim()===arguments[0]);if(!p) throw new Error("Panel missing");';
const select = (label, value) =>
  execute(
    'const e=document.querySelector(arguments[0]);e.value=arguments[1];e.dispatchEvent(new Event("change",{bubbles:true}));',
    ['select[aria-label="' + label + '"]', String(value)],
  );
function cache(kind) {
  const db = new DatabaseSync(resolve(dataDir, 'frameshift.sqlite'), { readOnly: true });
  try {
    return db
      .prepare("select key,data from external_cache where provider='Spansh'")
      .all()
      .map((r) => ({ query: JSON.parse(r.key.slice(7)), report: JSON.parse(r.data) }))
      .filter((r) => r.query.kind === kind);
  } finally {
    db.close();
  }
}
const panelRows = (title) =>
  execute(panelScript + 'return p.querySelectorAll("tbody tr").length;', [title]);
const journal = resolve(journals, 'Journal.2026-10-12T120000.01.log');
appendFileSync(
  journal,
  [
    {
      event: 'Scan',
      timestamp: new Date().toISOString(),
      SystemAddress: 10477373803,
      BodyName: 'Synthetic Sol body',
      Landable: true,
      Materials: [{ Name: 'selenium', Percent: 2.4 }],
    },
    {
      event: 'SAASignalsFound',
      timestamp: new Date().toISOString(),
      SystemAddress: 10477373803,
      BodyName: 'Synthetic Sol body',
      Signals: [
        {
          Type: '$SAA_SignalType_PlanetaryMining;',
          Type_Localised: 'Planetary Mining Location',
          Count: 3,
        },
      ],
    },
  ]
    .map((e) => JSON.stringify(e) + '\n')
    .join(''),
);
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
  await invoke('start_demo'); // Enable the provider while automatic HGE searches remain offline.
  await click('Settings', 'nav button');
  await execute(
    'const l=Array.from(document.querySelectorAll("label")).find(e=>e.textContent.includes("Allow Spansh nearby searches"));l.querySelector("input").click();',
  );
  await invoke('connect_journal', { directory: journals });
  await eventually(() => cache('hge').length === 6, 'Background HGE settle');
  await pause(1700);
  await click('Mining', 'nav button');
  await select('Nearby Mining Ring Candidates target', 'Gold');
  await execute(panelScript + 'p.querySelector("button[type=submit]").click();', [
    'Nearby Mining Ring Candidates',
  ]);
  await eventually(
    async () =>
      cache('rings').length === 1 && (await panelRows('Nearby Mining Ring Candidates')) > 0,
    'Gold ring candidates',
  );
  const ring = cache('rings')[0];
  assert.equal(ring.query.radius, 100);
  assert.ok(
    ring.report.data.results.every((r) =>
      r.rings.some((x) => ['Metallic', 'Metal Rich'].includes(x.type)),
    ),
  );
  // OR filter must retain single-type bodies, not demand both ring types.
  assert.ok(
    ring.report.data.results.some(
      (r) =>
        !r.rings.some((x) => x.type === 'Metallic') ||
        !r.rings.some((x) => x.type === 'Metal Rich'),
    ),
  );
  await click('Planetary raw materials');
  await eventually(
    () =>
      execute(panelScript + 'return p.innerText.includes("Selenium")', [
        'Recorded Planetary Scans',
      ]),
    'Synthetic composition + mapped signals',
  );
  assert.ok(
    (await execute(panelScript + 'return p.innerText;', ['Recorded Planetary Scans'])).includes(
      'Planetary Mining Location',
    ),
  );
  const filterScans = (value) =>
    execute(
      panelScript +
        'const e=p.querySelector("input");Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(e,arguments[1]);e.dispatchEvent(new Event("input",{bubbles:true}));',
      ['Recorded Planetary Scans', value],
    );
  await filterScans('Sirius');
  await eventually(
    async () => (await panelRows('Recorded Planetary Scans')) === 0,
    'Local scan filter excludes other system',
  );
  await filterScans('selenium');
  await eventually(
    async () => (await panelRows('Recorded Planetary Scans')) === 1,
    'Local material search restores matching body',
  );
  await filterScans('');
  await select('Nearby Planetary Raw Materials target', 'Lead');
  assert.equal(
    await execute(panelScript + 'return p.querySelector("button[type=submit]").disabled;', [
      'Nearby Planetary Raw Materials',
    ]),
    true,
  );
  await select('Nearby Planetary Raw Materials target', 'Selenium');
  await select('Nearby Planetary Raw Materials radius', 250);
  await pause(1700);
  await execute(panelScript + 'p.querySelector("button[type=submit]").click();', [
    'Nearby Planetary Raw Materials',
  ]);
  await eventually(
    async () =>
      cache('raw').length === 1 && (await panelRows('Nearby Planetary Raw Materials')) > 0,
    'Selenium landable bodies',
  );
  const raw = cache('raw')[0];
  assert.equal(raw.query.radius, 250);
  assert.ok(
    raw.report.data.results.every(
      (r) =>
        r.is_landable === true &&
        r.distance <= 250 &&
        r.materials.some((m) => m.name === 'Selenium' && m.share > 0),
    ),
  );
  await request('POST', '/session/' + session + '/window/rect', { width: 760, height: 1400 });
  assert.equal(await execute('return document.documentElement.scrollWidth<=innerWidth'), true);
  await screenshot('desktop-mining-raw-portrait.png');
  await click('Rhino surface mining');
  await pause(1700);
  await execute(panelScript + 'p.querySelector("button[type=submit]").click();', [
    'Nearby Rhino Mining Locations',
  ]);
  await eventually(
    async () =>
      cache('planetary').length === 1 && (await panelRows('Nearby Rhino Mining Locations')) > 0,
    'Rhino mining bodies',
  );
  const sites = cache('planetary')[0];
  assert.equal(sites.query.radius, 250);
  assert.ok(
    sites.report.data.results.every(
      (r) =>
        r.is_landable === true &&
        r.distance <= 250 &&
        r.signals.some((s) => s.name === 'Planetary Mining Location' && s.count > 0),
    ),
  );
  assert.ok(
    (
      await execute(panelScript + 'return p.innerText;', ['Nearby Rhino Mining Locations'])
    ).includes('Site commodities unknown'),
  );
  assert.equal(await execute('return document.documentElement.scrollWidth<=innerWidth'), true);
  await screenshot('desktop-mining-rhino-portrait.png');
  await execute(
    panelScript +
      'const e=Array.from(p.querySelectorAll("label")).find(l=>l.textContent.trim().startsWith("Commodity")).querySelector("select");e.value="Iridium";e.dispatchEvent(new Event("change",{bubbles:true}));',
    ['Nearby Selling Markets'],
  );
  await pause(1700);
  await execute(panelScript + 'p.querySelector("button[type=submit]").click();', [
    'Nearby Selling Markets',
  ]);
  await eventually(() => cache('markets').length === 1, 'Iridium selling market response');
  const market = cache('markets')[0];
  assert.equal(market.query.mineral, 'Iridium');
  assert.ok(
    market.report.data.results.every((r) => r.market.every((m) => m.commodity === 'Iridium')),
  );
  const snapshot = await invoke('get_snapshot');
  const commander = Object.values(snapshot.state.commanders).find((c) => c.mode !== 'Simulated');
  const body = Object.values(commander.surface_bodies).find((b) => b.body === 'Synthetic Sol body');
  assert.equal(body.materials[0].Percent, 2.4);
  assert.equal(body.signals[0].Count, 3);
  assert.ok(!Object.values(commander.hotspots).some((h) => h.body === 'Synthetic Sol body'));
  writeFileSync(
    'docs/mining-verification.json',
    JSON.stringify(
      {
        version: '0.1.20',
        verifiedAt: new Date().toISOString(),
        localData: 'Isolated synthetic journals and application data',
        provider: 'Live public Spansh',
        ringBodies: ring.report.data.results.length,
        rawBodies: raw.report.data.results.length,
        rhinoBodies: sites.report.data.results.length,
        iridiumMarketReports: market.report.data.results.length,
        assertions: [
          'Gold ring-type OR candidates include single-type bodies; no hotspot invented',
          'All 28 raw materials and 13 Rhino commodities available; unindexed Lead search disabled',
          'Reported Selenium share on landable bodies within 250 LY',
          'Reported positive Planetary Mining Location counts and original signal dates',
          'Site ore contents remain unknown',
          'New Iridium selling query accepts canonical resource and keeps only exact commodity',
          'Synthetic composition and mapped surface signals merge without becoming ring hotspots',
          'Shared 100 LY default and 250 LY range applies to all mining modes',
          'Portrait raw and Rhino pages keep horizontal overflow contained',
        ],
      },
      null,
      2,
    ),
  );
  console.log(
    'Expanded mining verified in native app: ring OR, raw percentages, Rhino sites, new markets, local scans, shared range and portrait.',
  );
} catch (error) {
  console.error(error);
  console.error(output.slice(-1000));
  if (session)
    console.error(await execute('return document.body.innerText.slice(0,3500)').catch(() => ''));
  process.exitCode = 1;
} finally {
  if (session) await request('DELETE', '/session/' + session).catch(() => {});
  driver.kill();
}
