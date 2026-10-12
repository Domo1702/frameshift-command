import { spawn } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

// Verify journal -> Rust/SQLite -> Materials cards -> read-only trade planning.
// Only isolated synthetic journal/app data is written; no provider calls are made.
const app = resolve('src-tauri/target/release/frameshift-command.exe');
const dataDir = resolve(`.tools/dashboard-materials-smoke-${Date.now()}`);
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
const widget = '.widget-materials';
const clickType = (type) => click(type, widget + ' button');
const widgetText = () =>
  execute('return document.querySelector(arguments[0])?.innerText', [widget]);
const setThreshold = (value) =>
  execute(
    'const input=document.querySelector(arguments[0]); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,String(arguments[1])); input.dispatchEvent(new Event("input",{bubbles:true}));',
    ['.widget-materials input[aria-label="Replenishment threshold percent"]', value],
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
    'Native startup',
  );
  await invoke('connect_journal', { directory: journals });
  await eventually(
    async () =>
      (await invoke('get_snapshot')).state.commanders['DEMO:Live']?.materials.selenium.count === 24,
    'Materials ingestion',
  );
  await eventually(
    () =>
      execute(
        'return document.querySelector(".widget-materials tbody")?.innerText.includes("Selenium")',
      ),
    'Low-stock widget from journal',
  );
  assert.ok((await widgetText()).includes('Target 38') && (await widgetText()).includes('Get 14'));
  assert.ok(
    !(await execute(
      'return document.querySelector(".widget-materials tbody").innerText.includes("Iron")',
    )),
  );
  appendFileSync(
    journal,
    [
      {
        timestamp: new Date().toISOString(),
        event: 'MaterialCollected',
        Name: 'selenium',
        Category: 'Raw',
        Count: 14,
      },
      {
        timestamp: new Date().toISOString(),
        event: 'MaterialCollected',
        Name: 'futurewidget',
        Category: 'Raw',
        Count: 3,
      },
    ]
      .map((e) => JSON.stringify(e))
      .join('\n') + '\n',
  );
  await eventually(
    () =>
      execute(
        'return !document.querySelector(".widget-materials tbody")?.innerText.includes("Selenium") && document.querySelector(".widget-materials")?.innerText.includes("1 record has unknown")',
      ),
    'Replenished material clears; unknown threshold stays unassessed',
  );
  assert.equal(
    (await invoke('get_snapshot')).state.commanders['DEMO:Live'].materials.selenium.count,
    38,
  );
  await clickType('Manufactured');
  await eventually(
    async () =>
      (await widgetText()).includes('Pharmaceutical Isolators') &&
      (await widgetText()).includes('Get 22'),
    'Manufactured target',
  );
  await setThreshold(50);
  await eventually(
    async () => (await widgetText()).includes('Get 47'),
    'Changed threshold updates top-up quantity',
  );
  await clickType('Encoded');
  await eventually(async () => (await widgetText()).includes('Get 38'), 'Encoded stock assessment');
  await execute('location.reload()');
  await eventually(
    () =>
      execute(
        'return document.querySelector(arguments[0])?.value==="50" && Array.from(document.querySelectorAll(".widget-materials button")).find(b=>b.textContent==="Encoded")?.getAttribute("aria-pressed")==="true"',
        ['.widget-materials input[aria-label="Replenishment threshold percent"]'],
      ),
    'Saved type and threshold after reload',
  );
  await clickType('Raw');
  await setThreshold(25);
  await execute('document.querySelector(".widget-materials input[type=checkbox]").click()');
  await eventually(
    async () =>
      (await widgetText()).includes('Iron') &&
      (await widgetText()).includes('futurewidget') &&
      (await widgetText()).includes('Target unknown'),
    'All-stock mode includes unknowns',
  );
  assert.equal(
    (await invoke('get_snapshot')).state.commanders['DEMO:Live'].materials.futurewidget.count,
    3,
  );
  await execute('document.querySelector(".widget-materials input[type=checkbox]").click()');
  await request('POST', `/session/${session}/window/rect`, { width: 760, height: 1100 });
  await execute('document.querySelector(".widget-materials").scrollIntoView({block:"center"})');
  assert.equal(await execute('return document.documentElement.scrollWidth<=innerWidth'), true);
  await screenshot('desktop-dashboard-materials.png');
  const diagnostics = await invoke('diagnostics');
  assert.equal(diagnostics.errors.length, 0);
  writeFileSync(
    'docs/dashboard-materials-verification.json',
    JSON.stringify(
      {
        verifiedAt: new Date().toISOString(),
        app,
        defaultThresholdPercent: 25,
        assertions: [
          'Journal stock drives default low-stock list; sufficient stock is excluded',
          'Selenium 24 requires 14 to reach 38; a journal collection to 38 removes the reminder',
          'Raw, Manufactured and Encoded types switch with their own records',
          'Changing target percentage recalculates quantities; G5 3/100 needs 22 at 25% and 47 at 50%',
          'Type and threshold preferences survive WebView reload',
          'Unknown capacities stay unassessed, remain visible in all-stock mode and do not imply zero',
          'Portrait layout has no horizontal page overflow',
        ],
        parseErrors: diagnostics.errors.length,
      },
      null,
      2,
    ),
  );
  console.log(
    'Dashboard materials native verification passed: low-stock classification, live journal replenishment and saved settings.',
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
