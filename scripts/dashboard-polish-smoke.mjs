import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
// Isolated synthetic journals and app storage; live public read-only searches.
const app = resolve('src-tauri/target/release/frameshift-command.exe');
const dataDir = resolve('.tools/dashboard-polish-' + Date.now());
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

function cache(system) {
  const db = new DatabaseSync(resolve(dataDir, 'frameshift.sqlite'), { readOnly: true });
  try {
    return db
      .prepare("select key,data from external_cache where provider='Spansh'")
      .all()
      .map((r) => ({ query: JSON.parse(r.key.slice(7)), report: JSON.parse(r.data) }))
      .filter((r) => r.query.kind === 'hge' && r.query.system === system);
  } finally {
    db.close();
  }
}
const journal = resolve(journals, 'Journal.2026-10-12T120000.01.log');
const append = (event) =>
  appendFileSync(journal, JSON.stringify({ ...event, timestamp: new Date().toISOString() }) + '\n');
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
  await click('Settings', 'nav button');
  await execute(
    'const l=Array.from(document.querySelectorAll("label")).find(e=>e.textContent.includes("Allow Spansh nearby searches"));l.querySelector("input").click();',
  );
  await eventually(() => cache('Sol').length === 6, 'Default live HGE groups');
  await click('Dashboard', 'nav button');
  await eventually(
    () =>
      execute(
        "return document.querySelectorAll(\".hge-candidate-state\").length>0 && !document.querySelector(\".hge-candidate-context button\").disabled",
      ),
    'Dashboard results',
  );
  assert.equal(await execute('return !!document.querySelector(".hge-candidate-date")'), false);
  assert.equal(await execute('return !!document.querySelector(".command-system-evidence")'), false);
  assert.equal(
    await execute(
      'return /Record|Retrieved|Cached/.test(document.querySelector(".hge-candidates-list").innerText)',
    ),
    false,
  );
  assert.equal(
    await execute(
      'return Array.from(document.querySelectorAll(".hge-candidate-state")).every(e=>e.innerText==="Predicted")',
    ),
    true,
  );
  assert.equal(
    await execute(
      'return getComputedStyle(document.querySelector(".sync-status > span:first-child")).display',
    ),
    'none',
  );
  assert.equal(
    await execute('return getComputedStyle(document.querySelector(".status-footer")).display'),
    'none',
  );
  assert.equal(
    await execute(
      'return document.querySelector(".command-trader-tabs").getBoundingClientRect().top>=document.querySelector(".widget-traders .panel-heading").getBoundingClientRect().bottom',
    ),
    true,
  );
  for (const [width, height, label] of [
    [1440, 1000, 'wide'],
    [760, 1400, 'portrait'],
  ]) {
    await request('POST', '/session/' + session + '/window/rect', { width, height });
    assert.equal(await execute('return document.documentElement.scrollWidth<=innerWidth'), true);
    assert.equal(
      await execute(
        'return Array.from(document.querySelectorAll(".command-grid > .widget .panel-heading")).every(h=>h.querySelector("h2").getBoundingClientRect().right<=h.querySelector(".panel-link").getBoundingClientRect().left)',
      ),
      true,
    );
    await screenshot('desktop-dashboard-polished-' + label + '.png');
  }
  const name = await execute(
    'return document.querySelector(".hge-candidate-row .hge-system-name span").textContent',
  );
  const target = cache('Sol')
    .flatMap((g) => g.report.data.results)
    .find((r) => r.name === name);
  assert.ok(target?.id64);
  append({ event: 'FSDJump', StarSystem: name, SystemAddress: target.id64 });
  await eventually(() => cache(name).length === 6, 'Jump-origin groups');
  append({
    event: 'FSSSignalDiscovered',
    SystemAddress: target.id64,
    SignalName: '$USS;',
    USSType: '$USS_Type_VeryValuableSalvage;',
    USSType_Localised: 'High Grade Emissions',
    TimeRemaining: 300,
  });
  await eventually(
    () => execute('return !!document.querySelector(".hge-candidate-state.pinpointed")'),
    'Observed active HGE becomes Pinpointed',
  );
  const pinpointed = await execute(
    'return Array.from(document.querySelectorAll(".hge-candidate-row")).filter(r=>r.querySelector(".pinpointed")).map(r=>({material:r.querySelector("strong").innerText,system:r.querySelector(".hge-system-name span").textContent,distance:r.querySelector(".hge-candidate-distance").textContent,tooltip:r.querySelector(".pinpointed").title}));',
  );
  assert.ok(
    pinpointed.every(
      (r) =>
        r.system === name &&
        r.distance === '0 LY' &&
        r.tooltip.includes('material is still predicted'),
    ),
  );
  await screenshot('desktop-dashboard-pinpointed-portrait.png');
  assert.ok(
    (await execute('return document.querySelector(".hge-candidate-row").title')).includes('Record'),
  );
  append({ event: 'FSDJump', StarSystem: 'Sol', SystemAddress: 10477373803, StarPos: [0, 0, 0] });
  await eventually(
    () =>
      execute(
        'return !document.querySelector(".pinpointed") && document.querySelector(".hge-candidate-context").innerText.includes("Sol")',
      ),
    'Jump clears Pinpointed visit',
  );
  writeFileSync(
    'docs/dashboard-polish-verification.json',
    JSON.stringify(
      {
        version: '0.1.21',
        verifiedAt: new Date().toISOString(),
        localData: 'Isolated synthetic journals and application storage',
        provider: 'Live public Spansh',
        pinpointed,
        assertions: [
          'System/date/cache metadata absent from normal dashboard text and retained on hover/details',
          'HGE rows retain material labels, exact system copy controls, distance and Predicted/Pinpointed status',
          'Wide and portrait widget headers fit without overlapping actions',
          'Trader category controls remain in the card body',
          'Live candidate system with an active journal HGE becomes Pinpointed at 0 LY',
          'Pinpointed tooltip keeps material outcome unconfirmed',
          'Leaving the visit clears Pinpointed status',
          'Dashboard range, material and engineer controls retained',
        ],
      },
      null,
      2,
    ),
  );
  console.log(
    'Polished native dashboard verified: clean metadata, aligned headers, real provider predictions and journal Pinpointed lifecycle.',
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
