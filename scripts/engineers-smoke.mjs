import { spawn } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

// Verify journal -> Rust/SQLite -> engineer portraits and invited unlock requirements.
// Only isolated synthetic journal/app data is written; no provider calls are made.
const app = resolve('src-tauri/target/release/frameshift-command.exe');
const dataDir = resolve(`.tools/engineers-smoke-${Date.now()}`);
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
const media = JSON.parse(readFileSync('data/engineer-media.json'));
const region = '.engineer-unlock[aria-label="Unlock requirements for Elvira Martuuk"]';
appendFileSync(
  journal,
  JSON.stringify({
    timestamp: '2026-10-12T10:01:00Z',
    event: 'EngineerProgress',
    Engineers: [
      { Engineer: 'Domino Green', EngineerID: 400100, Progress: 'Invited', Rank: 0 },
      { Engineer: 'Future engineer', EngineerID: 999999, Progress: 'Invited', Rank: 0 },
    ],
  }) + '\n',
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
      Object.keys((await invoke('get_snapshot')).state.commanders['DEMO:Live']?.engineers ?? {})
        .length === 5,
    'Engineer journal ingestion',
  );
  const widgetRegion = '.widget-engineers ' + region;
  const widgetPhoto = '.widget-engineers [aria-label="Dashboard engineer Elvira Martuuk"] img';
  await eventually(
    () => execute('return !!document.querySelector(arguments[0])', [widgetRegion]),
    'Dashboard invited requirement',
  );
  assert.ok(
    (
      await execute('return document.querySelector(arguments[0]).innerText', [widgetRegion])
    ).includes('Provide 3 Soontill Relics'),
  );
  assert.equal(
    await execute('return document.querySelector(arguments[0]).getAttribute("src")', [widgetPhoto]),
    '/engineers/2.jpg',
  );
  await request('POST', `/session/${session}/window/rect`, { width: 760, height: 1400 });
  await execute('document.querySelector(".widget-engineers").scrollIntoView({block:"center"})');
  await eventually(
    () =>
      execute(
        'const img=document.querySelector(arguments[0]);return img.complete && img.naturalWidth>0',
        [widgetPhoto],
      ),
    'Dashboard local portrait decoded',
  );
  assert.equal(
    await execute(
      'const widget=document.querySelector(".widget-engineers");return widget.scrollWidth<=widget.clientWidth',
    ),
    true,
  );
  const widgetElement = await request('POST', `/session/${session}/element`, {
    using: 'css selector',
    value: '.widget-engineers',
  });
  const widgetImage = await request(
    'GET',
    `/session/${session}/element/${widgetElement['element-6066-11e4-a52e-4f735466cecf']}/screenshot`,
  );
  writeFileSync(
    'docs/screenshots/desktop-dashboard-engineer-portraits.png',
    Buffer.from(widgetImage, 'base64'),
  );
  await click('Engineers', 'nav button');
  await eventually(
    () => execute('return !!document.querySelector(arguments[0])', [region]),
    'Invited requirement',
  );
  const text = await execute('return document.querySelector(arguments[0]).innerText', [region]);
  assert.ok(
    text.includes('Provide 3 Soontill Relics') &&
      text.includes('Long Sight Base') &&
      text.includes('Khun'),
  );
  assert.ok(text.includes('Partial deliveries and task completion are not confirmed'));
  const domino = await execute('return document.querySelector(arguments[0]).textContent', [
    '.engineer-unlock[aria-label="Unlock requirements for Domino Green"] .engineer-unlock-action',
  ]);
  assert.ok(domino.includes('100 LY') && !domino.includes('Push'));
  assert.equal(
    await execute('return !!document.querySelector(arguments[0])', [
      '[aria-label="Portrait unavailable for Future engineer"]',
    ]),
    true,
  );
  const decode = await request('POST', `/session/${session}/execute/async`, {
    script:
      'const done=arguments[arguments.length-1];Promise.all(arguments[0].map(src=>new Promise(resolve=>{const img=new Image();img.onload=()=>resolve({src,width:img.naturalWidth,height:img.naturalHeight});img.onerror=()=>resolve({src,error:true});img.src=src}))).then(done);',
    args: [media.portraits.map((p) => p.local)],
  });
  assert.equal(decode.length, 38);
  assert.ok(decode.every((image) => !image.error && image.width > 0 && image.height > 0));
  const localSources = await execute(
    'return Array.from(document.querySelectorAll("img.engineer-portrait")).map(i=>i.getAttribute("src"))',
  );
  assert.ok(localSources.every((src) => /^\/engineers\/\d+\.jpg$/.test(src)));
  await request('POST', `/session/${session}/window/rect`, { width: 760, height: 1400 });
  assert.equal(await execute('return document.documentElement.scrollWidth<=innerWidth'), true);
  await screenshot('desktop-engineer-portraits-invited.png');
  await request('POST', `/session/${session}/window/rect`, { width: 1440, height: 1000 });
  await screenshot('desktop-engineer-portraits-wide.png');
  appendFileSync(
    journal,
    JSON.stringify({
      timestamp: '2026-10-12T10:01:01Z',
      event: 'EngineerProgress',
      Engineer: 'Elvira Martuuk',
      EngineerID: 300200,
      Progress: 'Unlocked',
      Rank: 1,
      RankProgress: 0,
    }) + '\n',
  );
  await eventually(
    () =>
      execute(
        'return !document.querySelector(arguments[0]) && document.querySelector(arguments[1]).innerText.includes("Unlocked")',
        [region, '[aria-label="Progress for Elvira Martuuk"]'],
      ),
    'Live Unlocked status removes donation reminder',
  );
  await click('Dashboard', 'nav button');
  await eventually(
    () =>
      execute(
        'return !document.querySelector(arguments[0]) && document.querySelector(arguments[1]).innerText.includes("Unlocked")',
        [widgetRegion, '.widget-engineers [aria-label="Dashboard engineer Elvira Martuuk"]'],
      ),
    'Dashboard reflects live Unlocked status',
  );
  assert.equal(
    await execute('return document.querySelector(arguments[0]).getAttribute("src")', [widgetPhoto]),
    '/engineers/2.jpg',
  );
  const diagnostics = await invoke('diagnostics');
  assert.equal(diagnostics.errors.length, 0);
  writeFileSync(
    'docs/engineers-verification.json',
    JSON.stringify(
      {
        verifiedAt: new Date().toISOString(),
        app,
        localData: 'Isolated synthetic journals',
        externalRequests: 'None; portraits bundled locally',
        portraitCount: decode.length,
        assertions: [
          'All 38 portraits decode inside the native app CSP',
          'Journal EngineerProgress -> native SQLite -> invited donation/location display',
          'Unknown engineer retains fallback portrait and unknown requirement',
          'Odyssey unlock is distinct from onward referral donation',
          'Portrait layout has no horizontal page overflow',
          'Live EngineerProgress Unlocked removes invitation requirements',
          'Dashboard shares local portraits and compact invited donation/location requirements',
          'Dashboard portrait widget fits and updates to Unlocked while keeping its portrait',
        ],
        parseErrors: diagnostics.errors.length,
      },
      null,
      2,
    ),
  );
  console.log(
    'Engineer native verification passed: 38 local portraits, invited requirements, Odyssey distinction and live unlock update.',
  );
} catch (error) {
  console.error(error);
  console.error(output.slice(-2000));
  if (session)
    console.error(await execute('return document.body.innerText.slice(0,2500)').catch(() => ''));
  process.exitCode = 1;
} finally {
  if (session) await request('DELETE', `/session/${session}`).catch(() => {});
  driver.kill();
}
