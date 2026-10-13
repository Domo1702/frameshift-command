import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
// Isolated synthetic journals and app storage; live public read-only searches.
const app = resolve('src-tauri/target/release/frameshift-command.exe');
const dataDir = resolve('.tools/dashboard-mining-' + Date.now());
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
  const end = Date.now() + 180000;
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

function cache(system, radius = 100) {
  const db = new DatabaseSync(resolve(dataDir, 'frameshift.sqlite'), { readOnly: true });
  try {
    return db
      .prepare("select key,data from external_cache where provider='Spansh'")
      .all()
      .map((r) => ({ query: JSON.parse(r.key.slice(7)), report: JSON.parse(r.data) }))
      .filter(
        (r) =>
          r.query.kind === 'hotspots' && r.query.system === system && r.query.radius === radius,
      );
  } finally {
    db.close();
  }
}

const journal = resolve(journals, 'Journal.2026-10-12T120000.01.log');
const append = (event) =>
  appendFileSync(journal, JSON.stringify({ ...event, timestamp: new Date().toISOString() }) + '\n');
const measurements = [];
try {
  await eventually(() => fetch('http://127.0.0.1:4447/status').then((r) => r.ok), 'Driver');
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
  await eventually(() => execute('return !!document.querySelector("nav")'), 'Startup');
  await invoke('connect_journal', { directory: journals });
  await eventually(
    () =>
      execute('return document.querySelector(".intel-mining")?.innerText.includes("Sol 6 A Ring")'),
    'Immediate mapped hotspots',
  );
  assert.equal(cache('Sol').length, 0);
  append({
    event: 'Scan',
    SystemAddress: 10477373803,
    BodyName: 'Sol 6',
    ReserveLevel: 'PristineResources',
    Rings: [{ Name: 'Sol 6 A Ring', RingClass: 'eRingClass_Metallic' }],
  });
  await eventually(
    () => execute('return document.querySelector(".intel-mining")?.innerText.includes("Pristine")'),
    'Mapped pristine reserves',
  );
  await click('Settings', 'nav button');
  await execute(
    'const l=Array.from(document.querySelectorAll("label")).find(e=>e.textContent.includes("Allow Spansh nearby searches"));l.querySelector("input").click()',
  );
  console.log('Scanning 30 supported hotspot commodities from Sol at 100 LY.');
  await eventually(() => cache('Sol').length === 30, 'All automatic commodity reports');
  console.log('All 30 Sol reports recorded while Settings was open.');
  await click('Dashboard', 'nav button');
  await eventually(
    () =>
      execute(
        'return document.querySelectorAll(".intel-mining .mining-candidate-location").length>2',
      ),
    'Actual reported mining rows',
  );
  const rows = cache('Sol');
  assert.ok(
    rows.every(
      (r) =>
        r.query.radius === 100 &&
        r.report.data.results.every((b) => b.distance >= 0 && b.distance <= 100),
    ),
  );
  for (const [width, height] of [
    [1080, 1920],
    [760, 1400],
    [560, 1000],
    [1440, 1000],
  ]) {
    await request('POST', '/session/' + session + '/window/rect', { width, height });
    await execute('document.querySelector(".intel-mining").scrollIntoView({block:"center"})');
    const bounds = await execute(
      'const p=document.querySelector(".intel-mining"),b=p.getBoundingClientRect(),s=p.querySelector("select").getBoundingClientRect(),l=p.querySelector(".mining-candidates-list");return {overflow:document.documentElement.scrollWidth>innerWidth,rangeFits:s.left>=b.left&&s.right<=b.right,scrollable:l.scrollHeight>l.clientHeight,copyFits:Array.from(p.querySelectorAll("button")).every(e=>e.getBoundingClientRect().right<=b.right),originRepeated:p.querySelector(".mining-candidate-context").innerText.includes("Sol")};',
    );
    assert.equal(bounds.overflow, false);
    assert.equal(bounds.rangeFits, true);
    assert.equal(bounds.scrollable, true);
    assert.equal(bounds.copyFits, true);
    assert.equal(bounds.originRepeated, false);
    measurements.push({ width, height, ...bounds });
    if (width === 1080 || width === 1440)
      await screenshot('desktop-nearby-mining-' + width + '.png');
  }
  const firstRetrieval = rows[0].report.retrieved_at;
  await execute(
    'document.querySelector("button[aria-label="+JSON.stringify(arguments[0])+"]").click()',
    ['Refresh mining hotspots'],
  );
  await eventually(
    () => cache('Sol').some((r) => Date.parse(r.report.retrieved_at) > Date.parse(firstRetrieval)),
    'Manual mining refresh',
  );
  await execute(
    'const s=document.querySelector(".intel-mining select");s.value="250";s.dispatchEvent(new Event("change",{bubbles:true}));',
  );
  await eventually(() => cache('Sol', 250).length >= 1, 'Saved 250 LY reports');
  await request('POST', '/session/' + session + '/refresh', {});
  await eventually(
    () => execute('return document.querySelector(".intel-mining select")?.value==="250"'),
    'Range persists',
  );
  assert.equal(await execute('return document.querySelector(".intel-hge select").value'), '100');
  await click('Materials', 'nav button');
  append({
    event: 'FSDJump',
    StarSystem: 'Deciat',
    SystemAddress: 668117,
    StarPos: [122.625, -0.8125, -47.28125],
    SystemEconomy: '$economy_Industrial;',
    SystemEconomy_Localised: 'Industrial',
  });
  await eventually(() => cache('Deciat', 250).length >= 1, 'Background jump mining scan');
  await click('Dashboard', 'nav button');
  assert.equal(
    await execute('return document.querySelector(".system-name").textContent'),
    'Deciat',
  );
  assert.ok(cache('Deciat', 250).every((r) => r.query.system === 'Deciat'));
  await click('Settings', 'nav button');
  await execute(
    'const l=Array.from(document.querySelectorAll("label")).find(e=>e.textContent.includes("Allow Spansh nearby searches"));l.querySelector("input").click()',
  );
  await click('Dashboard', 'nav button');
  assert.equal(
    await execute(
      'return Array.from(document.querySelectorAll(".intel-mining .mining-candidate-state")).some(e=>e.textContent==="Reported")',
    ),
    false,
  );
  await invoke('start_demo');
  await eventually(
    () => execute('return document.querySelector(".intel-mining").innerText.includes("Replay")'),
    'Replay remains offline',
  );
  writeFileSync(
    'docs/dashboard-mining-verification.json',
    JSON.stringify(
      {
        version: '0.2.1',
        verifiedAt: new Date().toISOString(),
        provider: 'Live public Spansh',
        isolatedData: true,
        initialReports: rows.length,
        materials: rows.map((r) => r.query.mineral),
        measurements,
        assertions: [
          'Mapped local hotspots without consent',
          'Pristine requires matching ring metadata',
          'All 30 commodities searched at startup on Settings',
          'Real ring signals, systems and bounded distances',
          'Fitted portrait/wide controls and scrollable rows',
          'Manual refresh and saved Mining range',
          'Jump rescan while Materials open',
          'Consent withdrawal removes community rows; replay offline',
        ],
      },
      null,
      2,
    ) + '\n',
  );
  console.log('Native dashboard mining verified with live reports and isolated journals.');
} catch (error) {
  console.error(error.message);
  if (session)
    try {
      console.error((await execute('return document.body.innerText')).slice(0, 2200));
    } catch {}
  console.error(output.slice(-1000));
  process.exitCode = 1;
} finally {
  if (session)
    try {
      await request('DELETE', '/session/' + session);
    } catch {}
  driver.kill();
}
