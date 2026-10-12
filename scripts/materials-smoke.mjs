import { spawn } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

// Verify journal -> Rust/SQLite -> Materials cards -> read-only trade planning.
// Only isolated synthetic journal/app data is written; no provider calls are made.
const app = resolve('src-tauri/target/release/frameshift-command.exe');
const dataDir = resolve(`.tools/materials-smoke-${Date.now()}`);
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
  const end = Date.now() + 15000;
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
    'Native UI startup',
  );
  await invoke('connect_journal', { directory: journals });
  await eventually(
    async () => (await invoke('get_snapshot')).connection.status === 'Watching',
    'Journal connection',
  );
  await request('POST', `/session/${session}/window/rect`, { width: 760, height: 1100 });
  await click('Materials', 'nav button');
  await eventually(
    () => execute('return document.querySelectorAll(".material-card").length===9'),
    'Native recorded cards',
  );
  assert.equal(await execute('return document.querySelectorAll(".metrics-row").length'), 0);
  for (const type of ['Raw materials', 'Manufactured materials', 'Encoded materials'])
    assert.ok(await execute('return document.body.innerText.includes(arguments[0])', [type]));
  await execute('document.querySelector("button[aria-label=\\"Grade 5\\"]").click()');
  await eventually(
    () =>
      execute(
        'return document.querySelectorAll(".material-card").length>0 && !document.querySelector(".material-card:not([data-grade=\\"5\\"])")',
      ),
    'Grade 5 filter',
  );
  await click('Raw');
  await eventually(
    () => execute('return document.body.innerText.includes("No matching material records")'),
    'Type plus grade empty state',
  );
  await click('Clear filters');
  const prior = await invoke('get_snapshot');
  assert.equal(prior.state.commanders['DEMO:Live'].materials.iron.count, 128);
  appendFileSync(
    journal,
    JSON.stringify({
      timestamp: new Date().toISOString(),
      event: 'MaterialCollected',
      Name: 'iron',
      Category: 'Raw',
      Count: 2,
    }) + '\n',
  );
  await eventually(
    () =>
      execute(
        'return document.querySelector("article[aria-label=\\"Iron\\"] .material-stock")?.innerText.includes("130")',
      ),
    'Live journal delta in stock card',
  );
  assert.equal(
    (await invoke('get_snapshot')).state.commanders['DEMO:Live'].materials.iron.count,
    130,
  );
  assert.equal(
    await execute(
      'return !!document.querySelector(".app-shell.nav-rail") && document.documentElement.scrollWidth<=innerWidth',
    ),
    true,
  );
  await screenshot('desktop-materials-portrait.png');
  await click('Trade planner');
  await eventually(
    () => execute('return document.body.innerText.includes("Material Trade Planner")'),
    'Trade planner in Materials',
  );
  await execute(
    'const p=Array.from(document.querySelectorAll(".panel")).find(p=>p.querySelector("h2")?.textContent.includes("Material Trade Planner")); const selects=p.querySelectorAll("select"); selects[1].value="iron"; selects[1].dispatchEvent(new Event("change",{bubbles:true}));',
  );
  await execute(
    'const p=Array.from(document.querySelectorAll(".panel")).find(p=>p.querySelector("h2")?.textContent.includes("Material Trade Planner")); const target=p.querySelectorAll("select")[2]; target.value="zinc"; target.dispatchEvent(new Event("change",{bubbles:true})); const input=p.querySelector("input"); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,"2"); input.dispatchEvent(new Event("input",{bubbles:true}));',
  );
  await eventually(
    () =>
      execute(
        'return document.body.innerText.includes("Give 12") && document.body.innerText.includes("118 given material") && document.body.innerText.includes("Unknown target")',
      ),
    'Trade arithmetic from native inventory and unknown target stock',
  );
  assert.equal(
    (await invoke('get_snapshot')).state.commanders['DEMO:Live'].materials.iron.count,
    130,
  );
  await screenshot('desktop-material-trade-planner.png');
  await click('Traders', 'nav button');
  assert.equal(
    await execute(
      'return Array.from(document.querySelectorAll("h2")).some(h=>h.textContent.includes("Material Trade Planner"))',
    ),
    false,
  );
  await click('Materials', 'nav button');
  await click('Inventory');
  await request('POST', `/session/${session}/window/rect`, { width: 1440, height: 1000 });
  assert.equal(await execute('return document.documentElement.scrollWidth<=innerWidth'), true);
  await screenshot('desktop-materials-wide.png');
  const diagnostics = await invoke('diagnostics');
  assert.equal(diagnostics.errors.length, 0);
  writeFileSync(
    'docs/materials-verification.json',
    JSON.stringify(
      {
        verifiedAt: new Date().toISOString(),
        app,
        assertions: [
          'Actual journal records render as grouped material cards',
          'Overall summary cards removed',
          'Grade 5 filter and combined Raw empty state',
          'New journal delta updates displayed stock 128 to 130',
          'Portrait rail without horizontal page overflow',
          'Trade planner accessible in Materials',
          'Trade calculation uses native stock and retains unknown target stock',
          'Trade planning does not mutate inventory',
          'Trade planner removed from Traders',
          'Wide layout without horizontal page overflow',
        ],
        parseErrors: diagnostics.errors.length,
      },
      null,
      2,
    ),
  );
  console.log(
    'Materials native verification passed: journal -> SQLite -> cards -> read-only trade planning.',
  );
} catch (error) {
  console.error(error);
  console.error(output.slice(-2000));
  if (session) console.error(await execute('return document.body.innerText').catch(() => ''));
  process.exitCode = 1;
} finally {
  if (session) await request('DELETE', `/session/${session}`).catch(() => {});
  driver.kill();
}
