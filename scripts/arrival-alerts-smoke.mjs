import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
// Isolated synthetic journals and app storage; live public read-only searches.
const app = resolve('src-tauri/target/release/frameshift-command.exe');
const dataDir = resolve('.tools/arrival-alerts-' + Date.now());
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
      .filter((r) => r.query.system === system);
  } finally {
    db.close();
  }
}
const journal = resolve(journals, 'Journal.2026-10-12T120000.01.log');
const append = (event) =>
  appendFileSync(journal, JSON.stringify({ ...event, timestamp: new Date().toISOString() }) + '\n');
const visible = () => execute('return !!document.querySelector(".arrival-alert-card")');
const notifyText = () =>
  execute('return document.querySelector(".arrival-alert-card")?.innerText ?? ""');
const geometry = () =>
  execute(
    'const r=document.querySelector(".arrival-alert-card").getBoundingClientRect();return {width:r.width,height:r.height,x:r.x,y:r.y,innerWidth:document.documentElement.clientWidth,innerHeight,focus:document.activeElement.getAttribute("aria-label")};',
  );
const alertPreference = () =>
  execute(
    'const l=Array.from(document.querySelectorAll("label")).find(e=>e.textContent.includes("Show confirmed opportunity alerts"));l.querySelector("input").click();',
  );
const results = [];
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
  await pause(1200);
  assert.equal(await visible(), false, 'Imported history must not notify');
  await execute(
    'window.alertHistory=[];let previous=false;new MutationObserver(()=>{const card=document.querySelector(".arrival-alert-card");if(!!card!==previous){window.alertHistory.push({visible:!!card,time:Date.now(),text:card?.innerText});previous=!!card;}}).observe(document.body,{subtree:true,childList:true});',
  );
  await click('Materials', 'nav button');
  await execute(
    'const input=Array.from(document.querySelectorAll("nav button")).find(b=>b.textContent.trim()==="Materials");if(!input)throw new Error("Missing control");input.setAttribute("aria-label","Existing focus");input.focus();if(document.activeElement!==input)throw new Error("Focus baseline missing");',
  );
  const hgeEvent = {
    event: 'FSSSignalDiscovered',
    SystemAddress: 10477373803,
    SignalName: '$USS_Type_VeryValuableSalvage;',
    USSType: '$USS_Type_VeryValuableSalvage;',
    TimeRemaining: 300,
  };
  append(hgeEvent);
  await eventually(visible, 'Live HGE alert');
  assert.match(await notifyText(), /Confirmed/);
  assert.doesNotMatch(await notifyText(), /Predicted|Pristine mining/);
  assert.equal((await geometry()).focus, 'Existing focus');
  await request('POST', '/session/' + session + '/window/rect', { width: 1440, height: 1000 });
  await pause(250);
  const wide = await geometry();
  assert.ok(Math.abs(wide.x + wide.width / 2 - wide.innerWidth / 2) < 1, JSON.stringify(wide));
  assert.ok(Math.abs(wide.y + wide.height / 2 - wide.innerHeight / 2) < 1);
  await screenshot('desktop-arrival-hge-wide.png');
  append({ event: 'Rank', Combat: 1 });
  await eventually(async () => !(await visible()), 'Five second dismissal');
  const history = await execute('return window.alertHistory');
  const lifetime = history[1].time - history[0].time;
  assert.ok(lifetime >= 4900 && lifetime <= 5400, 'Timer must not restart: ' + lifetime);
  append(hgeEvent);
  await pause(1200);
  assert.equal(await visible(), false, 'No repeated HGE alert on this visit');
  results.push({
    check: 'Native HGE, exact centre, focus preserved across pages, once per visit',
    lifetimeMs: lifetime,
    wide,
  });

  append({
    event: 'FSDJump',
    StarSystem: 'Synthetic Ring Test',
    SystemAddress: 777,
    StarPos: [10, 10, 10],
  });
  await eventually(async () => {
    const s = await invoke('get_snapshot');
    return s.state.commanders[s.state.active].system.StarSystem === 'Synthetic Ring Test';
  }, 'Local mining origin');
  await pause(300);
  append({
    event: 'Scan',
    SystemAddress: 777,
    BodyName: 'Synthetic Ring Test 1',
    ReserveLevel: 'PristineResources',
    Rings: [{ Name: 'Synthetic Ring Test 1 A Ring', RingClass: 'eRingClass_MetalRich' }],
  });
  await pause(1200);
  assert.equal(await visible(), false, 'Pristine reserves without mapped hotspots stay silent');
  await request('POST', '/session/' + session + '/window/rect', { width: 760, height: 1400 });
  append({
    event: 'SAASignalsFound',
    SystemAddress: 777,
    BodyName: 'Synthetic Ring Test 1 A Ring',
    Signals: [{ Type: 'Platinum', Count: 2 }],
  });
  await eventually(visible, 'Mapped pristine alert');
  await pause(200);
  assert.match(await notifyText(), /Pristine mining hotspots/);
  assert.match(await notifyText(), /Mapped/);
  assert.doesNotMatch(await notifyText(), /High Grade/);
  const portrait = await geometry();
  assert.ok(Math.abs(portrait.x + portrait.width / 2 - portrait.innerWidth / 2) < 1);
  assert.equal(await execute('return document.documentElement.scrollWidth<=innerWidth'), true);
  await screenshot('desktop-arrival-mining-portrait.png');
  await execute('document.querySelector(".arrival-alert-close").click();');
  append({ event: 'Rank', Combat: 2 });
  await pause(1200);
  assert.equal(await visible(), false, 'Manual dismissal remains quiet');
  results.push({
    check: 'Mapped same-ring pristine hotspot; portrait fits and manual dismissal persists',
    portrait,
  });

  await click('Settings', 'nav button');
  await alertPreference();
  assert.equal(
    await execute(
      'return JSON.parse(localStorage.getItem("frameshift-ui-v1")).state.arrivalAlerts',
    ),
    false,
  );
  append({ event: 'FSDJump', StarSystem: 'Sol', SystemAddress: 10477373803, StarPos: [0, 0, 0] });
  await pause(900);
  append(hgeEvent);
  await pause(1200);
  assert.equal(await visible(), false, 'Disabled alerts remain quiet');
  await alertPreference();
  await pause(300);
  assert.equal(await visible(), false, 'Re-enabling does not replay signals');
  await execute(
    'const l=Array.from(document.querySelectorAll("label")).find(e=>e.textContent.includes("Allow Spansh nearby searches"));l.querySelector("input").click();',
  );
  await eventually(
    () => cache('Sol').filter((r) => r.query.kind === 'hge').length === 6,
    'Baseline prediction searches',
  );
  assert.equal(await visible(), false, 'Community HGE candidates never produce alerts');
  append({
    event: 'FSDJump',
    StarSystem: 'LAWD 26',
    SystemAddress: 2587474528619,
    StarPos: [1, 2, 3],
  });
  await eventually(visible, 'Live public mapped pristine report');
  const remoteText = await notifyText();
  assert.match(remoteText, /LAWD 26/);
  assert.match(remoteText, /Reported/);
  assert.match(remoteText, /Rhodplumsite|Serendibite/);
  assert.doesNotMatch(remoteText, /High Grade/);
  await pause(200);
  await screenshot('desktop-arrival-reported-portrait.png');
  const remote = cache('LAWD 26').find((r) => r.query.kind === 'pristine');
  assert.ok(remote);
  assert.ok(
    remote.report.data.results.every(
      (b) => b.system_name === 'LAWD 26' && b.distance === 0 && b.reserve_level === 'Pristine',
    ),
  );
  append({ event: 'FSDJump', StarSystem: 'Sol', SystemAddress: 10477373803, StarPos: [0, 0, 0] });
  await eventually(async () => !(await visible()), 'Leaving clears alert');
  results.push({
    check: 'Live public exact-system Spansh mapping; predictions silent; leaving cancels',
    report: remote.report,
  });
  await invoke('start_demo');
  await pause(1200);
  assert.equal(await visible(), false, 'Replay stays quiet');
  writeFileSync(
    'docs/arrival-alerts-verification.json',
    JSON.stringify(
      {
        version: '0.1.22',
        verifiedAt: new Date().toISOString(),
        localData: 'Isolated synthetic journals and application storage',
        provider: 'Live public Spansh',
        results,
        settings: 'Master toggle persisted; replay and initial history are quiet',
      },
      null,
      2,
    ),
  );
  console.log(
    'Native Tactical Beacon verified: 5 seconds, journal HGEs only, mapped pristine rings, no focus theft, portrait/wide, opt-out and replay.',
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
