import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
// Isolated synthetic journals, SQLite and WebView storage. No installer is invoked.
const app = resolve('src-tauri/target/release/frameshift-command.exe');
const dataDir = resolve('.tools/dashboard-layout-' + Date.now());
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
      execute(
        'return !!document.querySelector(".current-ship-banner img") && document.querySelector(".system-name")?.textContent==="Sol"',
      ),
    'Imported ship and system',
  );
  assert.equal(
    await execute('return document.querySelector(".current-ship-banner img").getAttribute("alt")'),
    'Python hull illustration',
  );
  assert.equal(
    await execute(
      'return document.querySelectorAll(".widget-ship,.intel-missions, .current-ship-banner canvas, .current-ship-banner button").length',
    ),
    0,
  );
  assert.equal(
    await execute('return document.querySelectorAll(".system-intelligence-grid > section").length'),
    3,
  );
  // Live mission updates, unknown deadline/reward, retained expired status and more than four rows.
  append({
    event: 'MissionAccepted',
    MissionID: 100,
    LocalisedName: 'Transport supplies',
    DestinationSystem: 'Sirius',
    DestinationStation: 'Patterson Enterprise',
    Reward: 2400000,
    Expiry: new Date(Date.now() + 7200000).toISOString(),
  });
  for (let i = 101; i < 106; i++)
    append({
      event: 'MissionAccepted',
      MissionID: i,
      LocalisedName: 'Survey ' + i,
      ...(i === 101 ? { Expiry: new Date(Date.now() - 10000).toISOString() } : {}),
    });
  await eventually(
    () => execute('return document.querySelectorAll(".dashboard-mission-row").length===7'),
    'All active missions',
  );
  assert.equal(
    await execute(
      'return document.querySelector(".dashboard-mission-list").innerText.includes("2,400,000 Cr")',
    ),
    true,
  );
  assert.equal(
    await execute(
      'return document.querySelector(".dashboard-mission-list").innerText.includes("Reported deadline elapsed") && document.querySelector(".dashboard-mission-list").innerText.includes("Reward unknown")',
    ),
    true,
  );
  append({
    event: 'MissionRedirected',
    MissionID: 100,
    NewDestinationSystem: 'Achenar',
    NewDestinationStation: 'Dawes Hub',
  });
  append({ event: 'MissionCompleted', MissionID: 105 });
  await eventually(
    () =>
      execute(
        'return document.querySelectorAll(".dashboard-mission-row").length===6 && document.querySelector(".dashboard-mission-list").innerText.includes("Achenar") && document.querySelector(".dashboard-mission-list").innerText.includes("Dawes Hub")',
      ),
    'Redirect and completion',
  );
  append({ event: 'Loadout', ShipID: 77, Ship: 'anaconda', ShipName: 'Long Journey', Modules: [] });
  await eventually(
    () =>
      execute(
        'return document.querySelector(".current-ship-banner img")?.getAttribute("alt")==="Anaconda hull illustration"',
      ),
    'Current hull watcher update',
  );
  assert.equal(
    await execute(
      'return document.querySelector(".current-ship-banner figcaption").innerText.includes("Long Journey")',
    ),
    true,
  );
  for (const [width, height] of [
    [1440, 1000],
    [1250, 900],
    [1080, 1920],
    [760, 1400],
    [560, 1000],
  ]) {
    await request('POST', '/session/' + session + '/window/rect', { width, height });
    await execute('document.querySelector("main").scrollTop=0');
    const bounds = await execute(
      `const widgets=Array.from(document.querySelectorAll('.command-grid > .widget'));const s=widgets.find(e=>e.classList.contains('widget-system')).getBoundingClientRect(),m=widgets.find(e=>e.classList.contains('widget-missions')).getBoundingClientRect();const d=document.querySelector('.command-system-details').getBoundingClientRect(),n=document.querySelector('.system-name').getBoundingClientRect();return {overflow:document.documentElement.scrollWidth>innerWidth,missionsBelow:m.top>=s.bottom,fullWidth:Math.abs(m.width-s.width)<1,detailsBelow:d.top>=n.bottom,heroHeight:document.querySelector('.command-system-banner').getBoundingClientRect().height,hullLoaded:document.querySelector('.current-ship-banner img').naturalWidth>0,scrollable:document.querySelector('.dashboard-mission-list').scrollHeight>document.querySelector('.dashboard-mission-list').clientHeight};`,
    );
    assert.equal(bounds.overflow, false);
    assert.equal(bounds.missionsBelow, true);
    assert.equal(bounds.fullWidth, true);
    assert.equal(bounds.detailsBelow, true);
    assert.equal(bounds.hullLoaded, true);
    assert.equal(bounds.scrollable, true);
    measurements.push({ width, height, ...bounds });
    if (width === 1440 || width === 1080)
      await screenshot('desktop-dashboard-layout-' + width + '.png');
    await execute('document.querySelector(".widget-missions").scrollIntoView({block:"center"})');
    if (width === 1440 || width === 1080)
      await screenshot('desktop-dashboard-missions-' + width + '.png');
  }
  await execute('document.querySelector(".widget-missions .command-widget-link").click()');
  await eventually(
    () => execute('return document.querySelector("h1")?.textContent==="Missions"'),
    'Missions navigation',
  );
  await click('Ships & Builds', 'nav button');
  await click('Build planner');
  assert.equal(
    await execute(
      'return Array.from(document.querySelectorAll("select")).some(e=>e.getAttribute("aria-label")==="Build hull")',
    ),
    true,
  );
  writeFileSync(
    'docs/dashboard-layout-verification.json',
    JSON.stringify(
      {
        version: '0.2.2',
        verifiedAt: new Date().toISOString(),
        isolatedData: true,
        measurements,
        assertions: [
          'Exactly three system insets',
          'Separate full-width missions directly below Current System',
          'Static 2D hull and actual current ship update from watcher',
          'All active missions, redirected destination and completed row removal',
          'Unknown reward/deadline and elapsed deadline retained as active',
          'Scrollable long mission list',
          'Portrait/wide geometry and always visible system details',
          'Missions navigation and retained Ships & Builds planner',
        ],
      },
      null,
      2,
    ) + '\n',
  );
  console.log(
    'Approved dashboard layout verified in the native app using isolated synthetic journals.',
  );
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
