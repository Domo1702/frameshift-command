import { spawn } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

// Verify journal -> Rust/SQLite -> engineer portraits and invited unlock requirements.
// Only isolated synthetic journal/app data is written; no provider calls are made.
const app = resolve('src-tauri/target/release/frameshift-command.exe');
const dataDir = resolve(`.tools/engineer-distances-ships-${Date.now()}`);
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
const photos = JSON.parse(readFileSync('data/ship-media.json'));
const systems = JSON.parse(readFileSync('data/engineer-systems.json'));
const append = (event) =>
  appendFileSync(journal, JSON.stringify({ ...event, timestamp: new Date().toISOString() }) + '\n');
append({
  event: 'EngineerProgress',
  Engineers: [
    ...media.portraits.map((p) => ({
      Engineer: p.name,
      EngineerID:
        {
          'Felicity Farseer': 300100,
          'Elvira Martuuk': 300200,
          "Tod 'The Blaster' McQuinn": 300300,
          'Tod "The Blaster" McQuinn': 300300,
        }[p.name] ?? 400000 + p.inaraId,
      Progress: p.name === 'Elvira Martuuk' ? 'Invited' : 'Unlocked',
      Rank: 3,
    })),
    { Engineer: 'Unknown future engineer', EngineerID: 999999, Progress: 'Known' },
  ],
});
const first = (selector) =>
  execute('return document.querySelector(arguments[0]).getAttribute("aria-label")', [selector]);
const photoVisible = () =>
  execute(
    'const i=document.querySelector(".ship-photo");return !!i && !i.hidden && i.naturalWidth>0',
  );
const evidence = [];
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
    () => execute('return document.querySelectorAll(".widget-engineers article").length===39'),
    'All recorded engineers',
  );
  assert.equal(await first('.widget-engineers article'), 'Dashboard engineer Colonel Bris Dekker');
  assert.equal(
    await execute(
      'return document.querySelector(".widget-engineers article .engineer-distance").innerText',
    ),
    '0 LY · Sol',
  );
  assert.equal(
    await execute(
      'return Array.from(document.querySelectorAll(".widget-engineers .engineer-group-heading")).at(-1).textContent',
    ),
    'Distance unavailable',
  );
  assert.equal(
    await execute(
      'const e=document.querySelector(".engineer-summary");return e.scrollHeight>e.clientHeight',
    ),
    true,
  );
  await request('POST', '/session/' + session + '/window/rect', { width: 1440, height: 1000 });
  await execute('document.querySelector(".widget-engineers").scrollIntoView({block:"center"})');
  await screenshot('desktop-engineer-distances-widget-wide.png');
  await click('Engineers', 'nav button');
  await eventually(
    () => execute('return !!document.querySelector(".engineer-distance-groups")'),
    'Engineer tab',
  );
  assert.equal(await first('[aria-label^="Progress for"]'), 'Progress for Colonel Bris Dekker');
  assert.equal(await first('[aria-label^="Reference for"]'), 'Reference for Colonel Bris Dekker');
  assert.equal(
    await execute(
      'return document.querySelectorAll(".engineer-distance-groups")[1].querySelectorAll("article").length',
    ),
    38,
  );
  await screenshot('desktop-engineer-distances-tab-wide.png');
  const target = systems.systems.find((s) => s.name === 'Deciat');
  append({
    event: 'FSDJump',
    StarSystem: 'Deciat',
    SystemAddress: target.id64,
    StarPos: [target.coords.x, target.coords.y, target.coords.z],
  });
  await eventually(
    async () => (await first('[aria-label^="Progress for"]')) === 'Progress for Felicity Farseer',
    'Live distance reorder',
  );
  assert.equal(await first('[aria-label^="Reference for"]'), 'Reference for Felicity Farseer');
  await request('POST', '/session/' + session + '/window/rect', { width: 760, height: 1400 });
  assert.equal(await execute('return document.documentElement.scrollWidth<=innerWidth'), true);
  await screenshot('desktop-engineer-distances-tab-portrait.png');
  await click('Dashboard', 'nav button');
  await eventually(
    async () =>
      (await first('.widget-engineers article')) === 'Dashboard engineer Felicity Farseer',
    'Dashboard live reorder',
  );
  await execute('document.querySelector(".widget-engineers").scrollIntoView({block:"center"})');
  await screenshot('desktop-engineer-distances-widget-portrait.png');
  evidence.push(
    '39 recorded engineers scroll in nearest-first groups; unknown last; all 38 reference locations grouped; real watcher jump resorts both views; portrait fits',
  );

  const decode = await request('POST', '/session/' + session + '/execute/async', {
    script:
      'const done=arguments[arguments.length-1];Promise.all(arguments[0].map(src=>new Promise(resolve=>{const i=new Image();i.onload=()=>resolve({src,width:i.naturalWidth,height:i.naturalHeight});i.onerror=()=>resolve({src,error:true});i.src=src}))).then(done);',
    args: [photos.photos.map((p) => p.local)],
  });
  assert.equal(decode.length, 48);
  assert.ok(decode.every((p) => p.width > 0 && p.height > 0));
  await execute('document.querySelector(".widget-ship").scrollIntoView({block:"center"})');
  await eventually(
    () => execute('return !!document.querySelector(".ship-slideshow-controls")'),
    'Photo controls',
  );
  // Explicit pause/resume starts a known real 30-second timer without changing app timing.
  await execute('document.querySelector(".ship-slideshow-controls button:last-child").click()');
  const start = await execute(
    'document.querySelector(".ship-slideshow-controls button:last-child").click();return Date.now()',
  );
  assert.equal(await photoVisible(), false);
  await pause(29000);
  assert.equal(await photoVisible(), false, 'Photo must not appear before 30 seconds');
  await eventually(photoVisible, 'Thirty-second photo switch');
  const elapsed = Date.now() - start;
  assert.ok(elapsed >= 30000 && elapsed < 32000);
  assert.equal(
    await execute('return document.querySelector(".ship-photo").getAttribute("src")'),
    '/ships/photos/python.webp',
  );
  await screenshot('desktop-ship-photo-portrait.png');
  await request('POST', '/session/' + session + '/window/rect', { width: 1440, height: 1000 });
  await execute('document.querySelector(".widget-ship").scrollIntoView({block:"center"})');
  await screenshot('desktop-ship-photo-wide.png');
  await eventually(async () => !(await photoVisible()), 'Automatic switch back at 60 seconds');
  evidence.push({
    check: 'Native local photos decode; slideshow alternates at 30 seconds and back at 60 seconds',
    photos: decode.length,
    firstSwitchMs: elapsed,
  });
  append({ event: 'Loadout', Ship: 'anaconda', ShipID: 42, Modules: [] });
  await eventually(
    () => execute('return document.querySelector(".ship-visual").dataset.hull==="anaconda"'),
    'Current ship changed',
  );
  assert.equal(await photoVisible(), false);
  await execute(
    'Array.from(document.querySelectorAll(".ship-slideshow-controls button")).find(b=>b.textContent==="Photo").click();document.querySelector(".ship-slideshow-controls button:last-child").click();',
  );
  await eventually(photoVisible, 'Matching new hull image');
  assert.equal(
    await execute('return document.querySelector(".ship-photo").getAttribute("src")'),
    '/ships/photos/anaconda.webp',
  );
  await pause(1500);
  assert.equal(await photoVisible(), true, 'Pause keeps selected photo');
  assert.equal(
    await execute(
      'return performance.getEntriesByType("resource").filter(r=>/^https?:/.test(r.name)&&!["tauri.localhost","asset.localhost","ipc.localhost","localhost","127.0.0.1"].includes(new URL(r.name).hostname)).length',
    ),
    0,
  );
  const diagnostics = await invoke('diagnostics');
  assert.equal(diagnostics.errors.length, 0);
  writeFileSync(
    'docs/engineer-distances-ships-verification.json',
    JSON.stringify(
      {
        version: '0.1.23',
        verifiedAt: new Date().toISOString(),
        localData: 'Isolated synthetic journals, SQLite and WebView storage',
        externalRequests: 'None during runtime; bundled public reference coordinates/photos',
        evidence,
        decoded: decode,
        parseErrors: 0,
      },
      null,
      2,
    ),
  );
  console.log(
    'Engineer distance grouping and ship photo slideshow verified in native Windows app.',
  );
} catch (error) {
  console.error(error);
  console.error(output.slice(-1000));
  if (session)
    console.error(await execute('return document.body.innerText.slice(0,2500)').catch(() => ''));
  process.exitCode = 1;
} finally {
  if (session) await request('DELETE', '/session/' + session).catch(() => {});
  driver.kill();
}
