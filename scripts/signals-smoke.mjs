import { spawn } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
// Isolated synthetic journals only. No provider requests or game-file writes.
const app = resolve('src-tauri/target/release/frameshift-command.exe');
const dataDir = resolve('.tools/signals-smoke-' + Date.now());
const journals = resolve(dataDir, 'journals');
mkdirSync(journals, { recursive: true });
const journal = resolve(journals, 'Journal.2026-10-12T120000.01.log');
const fixture = readFileSync('fixtures/demo.jsonl', 'utf8').trim().split('\n').map(JSON.parse);
const location = fixture.find((e) => e.event === 'Location');
// Match real game ordering: discoveries can precede the session's Location record.
writeFileSync(
  journal,
  fixture
    .filter((e) => e.event !== 'Location')
    .map((e) => JSON.stringify(e))
    .join('\n') + '\n',
);
const address = 10477373803;
const emit = (event) =>
  appendFileSync(journal, JSON.stringify({ timestamp: new Date().toISOString(), ...event }) + '\n');
const names = [
  'High Grade Emissions',
  'Encoded Emissions',
  'Degraded Emissions',
  'Weapons Fire',
  'Distress Call',
  'Convoy Dispersal Pattern',
  'Non-Human Signal Source',
  'Mission Signal Source',
  'Combat Aftermath',
  'Ceremonial Comms',
  'Private Data Beacon',
  'Dispersed Convoy',
  'Pirate Activity',
  'Unknown Signal',
];
for (const [i, name] of names.entries())
  emit({
    event: 'FSSSignalDiscovered',
    SystemAddress: address,
    SignalName: 'USS',
    SignalName_Localised: name,
    USSType: i === 0 ? '$USS_Type_VeryValuableSalvage;' : '$USS_Type_Test;',
    TimeRemaining: 1200 + i,
    ThreatLevel: i % 5,
  });
emit({
  event: 'FSSSignalDiscovered',
  SystemAddress: address,
  SignalName: 'Galileo',
  IsStation: true,
});
emit({
  event: 'FSSSignalDiscovered',
  SystemAddress: address,
  SignalName: 'Test Carrier ABC-123',
  SignalType: 'FleetCarrier',
});
emit({
  event: 'FSSSignalDiscovered',
  SystemAddress: address,
  SignalName: 'Already expired',
  USSType: '$USS_Type_Test;',
  TimeRemaining: 0,
});
emit({ event: 'FSSSignalDiscovered', SystemAddress: 999, SignalName: 'Wrong system' });
emit({ ...location, timestamp: new Date().toISOString() });
emit({ event: 'NavBeaconScan', SystemAddress: address, NumBodies: 10 });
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
    'Startup',
  );
  await invoke('connect_journal', { directory: journals });
  await eventually(
    () => execute('return document.querySelectorAll(".nearby-signal").length===16'),
    'All signal types imported',
  );
  const text = await execute('return document.querySelector(".nearby-signals").innerText');
  for (const name of [...names, 'Galileo', 'Test Carrier ABC-123'])
    assert.ok(text.includes(name), name);
  assert.ok(!text.includes('Already expired'));
  assert.ok(!text.includes('Wrong system'));
  assert.ok(text.includes('Threat 4'));
  assert.ok(text.includes('No expiry reported'));
  assert.ok(
    (await execute('return document.querySelector(".widget-system").innerText')).includes(
      'Nav Beacon scanned',
    ),
  );
  const observed = (await invoke('get_snapshot')).state.commanders['DEMO:Live'];
  assert.equal(Object.keys(observed.signals).length, 17);
  assert.ok(observed.signal_scan.evidence.observed_at);
  for (const [width, height, label] of [
    [1440, 1000, 'wide'],
    [760, 1400, 'portrait'],
  ]) {
    await request('POST', '/session/' + session + '/window/rect', { width, height });
    const metrics = await execute(
      'const el=document.querySelector(".nearby-signals"); el.focus(); return {height:el.clientHeight,scroll:el.scrollHeight,overflow:getComputedStyle(el).overflowY,tabIndex:el.tabIndex,focused:document.activeElement===el,pageFits:document.documentElement.scrollWidth<=innerWidth};',
    );
    assert.ok(metrics.scroll > metrics.height);
    assert.equal(metrics.overflow, 'auto');
    assert.equal(metrics.tabIndex, 0);
    assert.equal(metrics.focused, true);
    assert.equal(metrics.pageFits, true);
    await request('POST', '/session/' + session + '/actions', {
      actions: [
        {
          type: 'key',
          id: 'keyboard',
          actions: [
            { type: 'keyDown', value: '\uE00F' },
            { type: 'keyUp', value: '\uE00F' },
          ],
        },
      ],
    });
    await eventually(
      () => execute('return document.querySelector(".nearby-signals").scrollTop>0'),
      'Keyboard scroll',
    );
    await execute('document.querySelector(".nearby-signals").scrollTop=0');
    await screenshot('desktop-nearby-signals-' + label + '.png');
  }
  await click('HGE Finder', 'nav button');
  await eventually(
    () => execute('return document.querySelectorAll(".signal-item").length===1'),
    'HGE Finder remains HGE only',
  );
  assert.ok(
    (await execute('return document.querySelector(".signal-list").innerText')).includes(
      'High Grade Emissions',
    ),
  );
  await click('Dashboard', 'nav button');
  const beforeFlight = (await invoke('get_snapshot')).state.commanders['DEMO:Live'];
  emit({ event: 'SupercruiseEntry', StarSystem: 'Sol', SystemAddress: address });
  await eventually(
    () =>
      execute(
        'return document.querySelector(".nearby-signal-tabs button[aria-pressed=true]")?.innerText.startsWith("USS") && document.querySelectorAll(".nearby-signal").length===14',
      ),
    'Beacon to supercruise selects USS',
  );
  const afterFlight = (await invoke('get_snapshot')).state.commanders['DEMO:Live'];
  assert.deepEqual(afterFlight.system, beforeFlight.system);
  assert.deepEqual(afterFlight.signal_scan, beforeFlight.signal_scan);
  assert.ok(
    !(await execute('return document.querySelector(".nearby-signals").innerText')).includes(
      'Galileo',
    ),
  );
  emit({
    event: 'FSSSignalDiscovered',
    SystemAddress: address,
    SignalName: 'USS',
    SignalName_Localised: 'Unidentified signal source',
    USSType: '$USS_Type_ValuableSalvage;',
    USSType_Localised: 'Fresh Encoded Emissions',
    TimeRemaining: 600,
    ThreatLevel: 2,
  });
  await eventually(
    () =>
      execute(
        'return document.querySelector(".nearby-signals").innerText.includes("Fresh Encoded Emissions")',
      ),
    'New supercruise emission arrives',
  );
  await execute('document.querySelectorAll(".nearby-signal-tabs button")[1].click()');
  await eventually(
    () =>
      execute(
        'return document.querySelectorAll(".nearby-signal").length===17 && document.querySelector(".nearby-signals").innerText.includes("Galileo")',
      ),
    'All retains beacon objects and emissions',
  );
  await execute('document.querySelectorAll(".nearby-signal-tabs button")[0].click()');
  await screenshot('desktop-supercruise-signals-portrait.png');
  emit({
    event: 'FSSSignalDiscovered',
    SystemAddress: address,
    SignalName: 'Live short-lived signal',
    SignalName_Localised: 'Live short-lived signal',
    USSType: '$USS_Type_Test;',
    TimeRemaining: 8,
    ThreatLevel: 3,
  });
  await eventually(
    () =>
      execute(
        'return document.querySelector(".nearby-signals").innerText.includes("Live short-lived signal")',
      ),
    'Watcher live signal appears',
  );
  await eventually(
    () =>
      execute(
        'return !document.querySelector(".nearby-signals").innerText.includes("Live short-lived signal")',
      ),
    'Expiry removes signal',
  );
  emit({ event: 'SupercruiseExit', StarSystem: 'Sol', SystemAddress: address });
  await eventually(
    () =>
      execute(
        'return document.querySelector(".nearby-signal-tabs button[aria-pressed=true]")?.innerText.startsWith("All") && document.querySelectorAll(".nearby-signal").length===17',
      ),
    'Exit returns to All without losing signals',
  );
  emit({
    event: 'FSDJump',
    StarSystem: 'Sirius',
    SystemAddress: 121569805492,
    StarPos: [6.25, -1.28, -5.75],
  });
  await eventually(
    () =>
      execute(
        'return document.querySelector(".system-name").innerText==="Sirius" && document.querySelectorAll(".nearby-signal").length===0',
      ),
    'Jump clears signals',
  );
  emit({ event: 'FSDJump', StarSystem: 'Sol', SystemAddress: address, StarPos: [0, 0, 0] });
  await eventually(
    () =>
      execute(
        'return document.querySelector(".system-name").innerText==="Sol" && document.querySelectorAll(".nearby-signal").length===0',
      ),
    'Return does not resurrect old signals',
  );
  assert.ok(
    !(await execute('return document.querySelector(".widget-system").innerText')).includes(
      'Nav Beacon scanned',
    ),
  );
  const diagnostics = await invoke('diagnostics');
  assert.equal(diagnostics.errors.length, 0);
  writeFileSync(
    'docs/signals-verification.json',
    JSON.stringify(
      {
        verifiedAt: new Date().toISOString(),
        version: '0.1.16',
        app,
        localData: 'Isolated synthetic journals',
        externalRequests: 0,
        assertions: [
          'All USS, station and carrier observations reported before Location survive startup and NavBeaconScan',
          'Current-system address and original expiry respected',
          'Fixed-height list scrolls with keyboard in wide and portrait layouts',
          'HGE Finder shows only HGE observations',
          'Supercruise after beacon auto-selects USS and merges later localized emission entries',
          'All restores object observations; supercruise exit preserves the current visit and system metadata',
          'Live watcher adds a signal and expiry removes it',
          'Jump and return clear old observations and beacon marker',
          'Zero parser errors',
        ],
        parseErrors: 0,
      },
      null,
      2,
    ),
  );
  console.log(
    'Native signals verification passed: import, all types, scrolling, HGE filtering, live expiry and visit reset.',
  );
} catch (error) {
  console.error(error);
  console.error(output.slice(-1800));
  if (session)
    console.error(await execute('return document.body.innerText.slice(0,2500)').catch(() => ''));
  process.exitCode = 1;
} finally {
  if (session) await request('DELETE', '/session/' + session).catch(() => {});
  driver.kill();
}
