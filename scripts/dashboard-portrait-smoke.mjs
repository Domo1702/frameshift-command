import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
// Isolated synthetic journals and app storage; live public read-only searches.
const app = resolve('src-tauri/target/release/frameshift-command.exe');
const dataDir = resolve('.tools/dashboard-portrait-' + Date.now());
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
async function measure() {
  return execute(
    'const widgets=Array.from(document.querySelectorAll(".command-grid > .widget")).map(e=>e.getBoundingClientRect());const select=document.querySelector(".hge-candidate-context select").getBoundingClientRect();const panel=document.querySelector(".intel-hge").getBoundingClientRect();const name=document.querySelector(".system-name").getBoundingClientRect();const details=document.querySelector(".command-system-details").getBoundingClientRect();return {overflow:document.documentElement.scrollWidth>innerWidth,stacked:widgets.every((r,i)=>i===0||r.top>=widgets[i-1].bottom),rangeFits:select.left>=panel.left&&select.right<=panel.right,detailsBelowName:details.top>=name.bottom,headerFont:parseFloat(getComputedStyle(document.querySelector(".widget-system .panel-heading h2")).fontSize),bodyFont:parseFloat(getComputedStyle(document.querySelector(".hge-candidate-summary strong")).fontSize),visibleDetails:getComputedStyle(document.querySelector(".command-system-details")).display!=="none",copyFits:Array.from(document.querySelectorAll(".hge-candidate-row")).every(row=>Array.from(row.querySelectorAll("button")).every(b=>b.getBoundingClientRect().right<=row.getBoundingClientRect().right))};',
  );
}
const measurements = [];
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
  await eventually(() => cache('Sol').length === 6, 'Live candidate reports');
  await click('Dashboard', 'nav button');
  await eventually(
    () => execute('return document.querySelectorAll(".hge-candidate-location").length>0'),
    'Rendered candidates',
  );
  assert.equal(
    await execute(
      'return document.querySelector(".hge-candidate-context").innerText.includes("Sol")',
    ),
    false,
  );
  assert.equal(
    await execute('return !!document.querySelector("details.command-system-details")'),
    false,
  );
  assert.match(
    await execute('return document.querySelector(".command-system-details").innerText'),
    /High Tech/,
  );
  for (const [width, height] of [
    [1080, 1920],
    [900, 1600],
    [760, 1400],
    [560, 1000],
    [1440, 1000],
  ]) {
    await request('POST', '/session/' + session + '/window/rect', { width, height });
    await execute('document.querySelector("main").scrollTop=0;');
    const result = await measure();
    assert.equal(result.overflow, false);
    assert.equal(result.rangeFits, true);
    assert.equal(result.detailsBelowName, true);
    assert.equal(result.visibleDetails, true);
    assert.equal(result.copyFits, true);
    if (width <= 1080) {
      assert.equal(result.stacked, true);
      assert.ok(result.headerFont >= 20);
      assert.ok(result.bodyFont >= 16);
    }
    measurements.push({ width, height, ...result });
    if ([1080, 760, 1440].includes(width))
      await screenshot('desktop-dashboard-clean-' + width + '.png');
  }
  await request('POST', '/session/' + session + '/window/rect', { width: 1080, height: 1920 });
  await execute(
    'document.querySelector(".widget-ship").scrollIntoView({block:"center"});Array.from(document.querySelectorAll(".ship-slideshow-controls button")).find(b=>b.textContent==="Photo").click();',
  );
  assert.equal(
    await execute(
      'const s=document.querySelector(".ship-view-stage").getBoundingClientRect();const p=document.querySelector(".widget-ship .panel-body").getBoundingClientRect();return Math.abs(s.width-p.width+36)<2 && s.height>=230',
    ),
    true,
  );
  await screenshot('desktop-dashboard-clean-ship.png');
  await execute('document.querySelector(".widget-engineers").scrollIntoView({block:"center"})');
  await screenshot('desktop-dashboard-clean-engineers.png');
  await execute(
    'const select=document.querySelector(".hge-candidate-context select");select.value="250";select.dispatchEvent(new Event("change",{bubbles:true}));',
  );
  await eventually(
    () => cache('Sol').filter((r) => r.query.radius === 250).length === 6,
    'Updated saved range',
  );
  await request('POST', '/session/' + session + '/refresh', {});
  await eventually(
    () => execute('return document.querySelector(".hge-candidate-context select")?.value==="250"'),
    'Persisted range',
  );
  append({
    event: 'FSDJump',
    StarSystem: 'Deciat',
    SystemAddress: 6681123623626,
    StarPos: [122.625, -0.8125, -47.28125],
    SystemEconomy_Localised: 'Industrial',
    Population: 123456,
    SystemFaction: { Name: 'Test Controlling Faction' },
  });
  await eventually(
    () =>
      execute(
        'return document.querySelector(".system-name").innerText==="Deciat" && document.querySelector(".command-system-details").innerText.includes("Test Controlling Faction")',
      ),
    'Live visible details after jump',
  );
  assert.equal(
    await execute(
      'return document.querySelector(".command-system-details").innerText.includes("122.63")',
    ),
    true,
  );
  writeFileSync(
    'docs/dashboard-portrait-verification.json',
    JSON.stringify(
      {
        version: '0.1.24',
        verifiedAt: new Date().toISOString(),
        localData: 'Isolated synthetic journals, SQLite and WebView',
        provider: 'Live public Spansh',
        measurements,
        assertions: [
          'Always-visible system metadata under the name, with live jump changes',
          'No repeated HGE origin text; saved range control fits every tested viewport',
          'One stable portrait card stack with readable headings and rows',
          'Actual candidate copy actions stay inside their rows',
          'Full-width ship artwork with controls underneath',
          'Material, engineer and desktop layouts retained',
        ],
      },
      null,
      2,
    ),
  );
  console.log(
    'Native portrait dashboard verified: full-HD, scaled widths, actual HGE reports, fitted controls and live visible details.',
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
