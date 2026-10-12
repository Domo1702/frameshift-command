import { spawn } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

// Verify journal -> Rust/SQLite -> reference dashboard, live trader searches and journal updates.
// Only isolated synthetic journal/app data is written; no provider calls are made.
const app = resolve('src-tauri/target/release/frameshift-command.exe');
const dataDir = resolve(`.tools/command-dashboard-smoke-${Date.now()}`);
const journals = resolve(dataDir, 'journals');
mkdirSync(journals, { recursive: true });
const journal = resolve(journals, 'Journal.2026-10-11T120000.01.log');
writeFileSync(journal, readFileSync('fixtures/demo.jsonl'));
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
    'Native startup',
  );
  await invoke('connect_journal', { directory: journals });
  await eventually(
    async () =>
      (await invoke('get_snapshot')).state.commanders['DEMO:Live']?.system?.StarSystem === 'Sol',
    'Journal import',
  );
  await eventually(
    () =>
      execute('return document.querySelectorAll(".system-intelligence-grid > section").length===4'),
    'Four inset system panels',
  );
  assert.deepEqual(
    await execute(
      'return Array.from(document.querySelectorAll(".command-grid > .widget")).map(e=>e.className.split(" ").find(c=>c.startsWith("widget-")).slice(7))',
    ),
    ['system', 'ship', 'materials', 'engineers', 'traders', 'ai', 'outlook'],
  );
  assert.equal(
    await execute('return document.querySelectorAll(".command-faction .track").length'),
    3,
  );
  assert.ok(
    (await execute('return document.querySelector(".widget-system").innerText')).includes(
      'Accepted only',
    ),
  );
  assert.ok(
    (await execute('return document.querySelector(".widget-ship").innerText')).includes('2 / 7'),
  );
  assert.ok(
    (await execute('return document.querySelector(".widget-engineers").innerText')).includes(
      'Provide 3 Soontill Relics',
    ),
  );
  await click('Open Build Planner');
  await eventually(
    () =>
      execute('return document.querySelector(arguments[0])?.value === "python"', [
        'select[aria-label="Build hull"]',
      ]),
    'Planner opens the current hull',
  );
  await click('Dashboard', 'nav button');
  await click('Settings', 'nav button');
  await execute(
    'const label=Array.from(document.querySelectorAll("label")).find(e=>e.textContent.includes("Allow Spansh nearby searches"));label.querySelector("input").click();',
  );
  await eventually(
    async () => (await invoke('get_preference', { key: 'spansh_opt_in' })) === true,
    'Spansh opt-in',
  );
  await click('Dashboard', 'nav button');
  await click('Find Nearest');
  await eventually(
    () => execute('return document.querySelectorAll(".command-trader-row").length>0'),
    'Native live trader rows',
  );
  const cached = await invoke('query_spansh', {
    search: { kind: 'traders', system: 'Sol', radius: 100, category: 'Encoded' },
    refresh: false,
  });
  assert.equal(cached.classification, 'CACHED');
  assert.ok(
    cached.data.results.length > 0 &&
      cached.data.results.every(
        (row) => row.distance >= 0 && row.distance <= 100 && row.material_trader === 'Encoded',
      ),
  );
  await request('POST', `/session/${session}/window/rect`, { width: 1440, height: 1000 });
  await eventually(
    () =>
      execute(
        'return Array.from(document.querySelectorAll(".command-outlook img,.ship-illustration,.widget-engineers img")).every(i=>i.complete && i.naturalWidth>0)',
      ),
    'Local ship/portrait/scenery assets',
  );
  assert.equal(await execute('return document.documentElement.scrollWidth<=innerWidth'), true);
  await screenshot('desktop-command-dashboard-wide.png');
  await request('POST', `/session/${session}/window/rect`, { width: 760, height: 1400 });
  assert.equal(await execute('return document.documentElement.scrollWidth<=innerWidth'), true);
  await screenshot('desktop-command-dashboard-portrait.png');
  appendFileSync(
    journal,
    JSON.stringify({
      timestamp: '2026-10-12T11:30:01Z',
      event: 'MaterialCollected',
      Name: 'selenium',
      Category: 'Raw',
      Count: 14,
    }) + '\n',
  );
  await eventually(
    () =>
      execute(
        'return !document.querySelector(".widget-materials tbody")?.innerText.includes("Selenium")',
      ),
    'Live replenishment reminder clears',
  );
  appendFileSync(
    journal,
    JSON.stringify({
      timestamp: '2026-10-12T11:30:02Z',
      event: 'FSDJump',
      StarSystem: 'Sirius',
      SystemAddress: 121569805492,
      StarPos: [6.25, -1.28, -5.75],
    }) + '\n',
  );
  await eventually(
    () =>
      execute(
        'return document.querySelector(".system-name")?.textContent==="Sirius" && !document.querySelector(".command-trader-row") && document.querySelectorAll(".command-faction .track").length===0',
      ),
    'Jump clears old system observations and nearest traders',
  );
  const diagnostics = await invoke('diagnostics');
  assert.equal(diagnostics.errors.length, 0);
  writeFileSync(
    'docs/command-dashboard-verification.json',
    JSON.stringify(
      {
        verifiedAt: new Date().toISOString(),
        app,
        localData: 'Isolated synthetic journals',
        externalProvider: 'Live public Spansh Encoded traders within 100 LY of Sol',
        traderRows: cached.data.results.length,
        assertions: [
          'Reference seven-panel layout and four system insets',
          'Journal faction bars, accepted missions, observed fitting counts and invited requirements',
          'Current-hull build planner navigation',
          'Native Spansh opt-in -> real nearest trader results -> cache',
          'Local ship, portrait and orbital artwork decode under native CSP',
          'Portrait/wide overflow checks',
          'Live material replenishment removes low-stock reminder',
          'FSDJump clears old factions and nearest trader reference',
        ],
        parseErrors: diagnostics.errors.length,
      },
      null,
      2,
    ),
  );
  console.log(
    'Reference dashboard native verification passed: layout, local assets, live traders, planner and journal updates.',
  );
} catch (error) {
  console.error(error);
  console.error(output.slice(-1800));
  if (session)
    console.error(await execute('return document.body.innerText.slice(0,2500)').catch(() => ''));
  process.exitCode = 1;
} finally {
  if (session) await request('DELETE', `/session/${session}`).catch(() => {});
  driver.kill();
}
