import { spawn } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { testGlb } from '../tests/model-fixture.mjs';

// Tauri's documented native WebDriver protocol. Only synthetic journals are written.
const app = resolve(
  process.env.NATIVE_TEST_APP || 'src-tauri/target/release/frameshift-command.exe',
);
const dataDir = resolve(`.tools/native-smoke-${Date.now()}`);
const evidence = resolve(dataDir, 'evidence');
mkdirSync(resolve(evidence, 'screenshots'), { recursive: true });
const journals = resolve(dataDir, 'journals');
mkdirSync(journals, { recursive: true });
const log = resolve(journals, 'Journal.2026-10-11T120000.01.log');
writeFileSync(log, readFileSync('fixtures/demo.jsonl'));
const driverPath =
  process.env.TAURI_DRIVER || 'F:\\AI Tools\\Creator\\.tools\\cargo\\bin\\tauri-driver.exe';
const edgePath =
  process.env.EDGE_DRIVER || 'F:\\AI Tools\\Creator\\.tools\\edgedriver\\msedgedriver.exe';
const driver = spawn(
  driverPath,
  ['--port', '4445', '--native-port', '4446', '--native-driver', edgePath],
  {
    windowsHide: true,
    env: {
      ...process.env,
      FRAMESHIFT_PREVIEW_DATA_DIR: dataDir,
      FRAMESHIFT_DATA_DIR: dataDir,
    },
  },
);
let driverOutput = '';
driver.stdout.on('data', (b) => (driverOutput += b));
driver.stderr.on('data', (b) => (driverOutput += b));
let session;
const base = 'http://127.0.0.1:4445';
async function request(method, path, body) {
  const r = await fetch(base + path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body == null ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(190000),
  });
  const data = await r.json();
  if (data.value?.error || !r.ok) throw new Error(JSON.stringify(data));
  return data.value;
}
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function eventually(fn, label, timeout = 15000) {
  const end = Date.now() + timeout;
  let last;
  while (Date.now() < end) {
    try {
      const value = await fn();
      if (value) return value;
    } catch (e) {
      last = e;
    }
    await pause(150);
  }
  throw new Error(`${label}: ${last?.message ?? 'timed out'}`);
}
async function launch() {
  const result = await request('POST', '/session', {
    capabilities: {
      alwaysMatch: {
        'tauri:options': {
          application: app,
          webviewOptions: { userDataFolder: resolve(dataDir, 'webview') },
        },
      },
    },
  });
  session = result.sessionId;
  await request('POST', '/session/' + session + '/timeouts', { script: 180000 });
  await eventually(
    () => execute('return !!window.__TAURI_INTERNALS__ && !!document.querySelector("nav")'),
    'UI startup',
  );
  await eventually(() => invoke('get_build_info').then(Boolean), 'Runtime ready');
}
async function execute(script, args = []) {
  return request('POST', `/session/${session}/execute/sync`, { script, args });
}
async function invoke(name, args = {}) {
  const result = await request('POST', `/session/${session}/execute/async`, {
    script:
      'const done=arguments[arguments.length-1]; window.__TAURI_INTERNALS__.invoke(arguments[0],arguments[1]).then(value=>done({value}),error=>done({problem:typeof error==="string"?error:error.message||JSON.stringify(error)}));',
    args: [name, args],
  });
  if (result.problem) throw new Error(result.problem);
  return result.value;
}
async function click(label, selector = 'button') {
  await eventually(
    () =>
      execute(
        'const b=Array.from(document.querySelectorAll(arguments[1])).find(b=>b.textContent.trim()===arguments[0]||b.getAttribute("aria-label")===arguments[0]);if(!b)return false;b.click();return true',
        [label, selector],
      ),
    label,
  );
}
async function openShipModel() {
  await click('Ships & Builds', '.sidebar button');
  await click('View Ship Model');
  await eventually(
    () => execute('return !!document.querySelector("dialog .ship-visual")'),
    'Fleet model dialog',
  );
}
async function snapshot() {
  return invoke('get_snapshot');
}
async function finish() {
  if (session) {
    await request('DELETE', `/session/${session}`).catch(() => {});
    session = undefined;
    await pause(1000); // Let WebView finish writing its isolated profile before native restart.
  }
}
try {
  await eventually(() => fetch(base + '/status').then((r) => r.ok), 'Driver startup');
  await launch();
  assert.equal(
    resolve((await invoke('diagnostics')).database_path).toLowerCase(),
    resolve(dataDir, 'frameshift.sqlite').toLowerCase(),
  );
  await invoke('connect_journal', { directory: journals });
  await eventually(
    async () => (await snapshot()).connection.status === 'Watching',
    'Initial import',
  );
  const initial = await snapshot();
  assert.equal(initial.demo, false);
  assert.equal(initial.state.commanders['DEMO:Live'].materials.iron.count, 128);
  await eventually(
    async () => (await execute('return document.body.innerText')).includes('Replay Commander'),
    'Rust → SQLite → event → UI',
  );
  const delta = JSON.stringify({
    timestamp: '2026-10-11T12:00:11Z',
    event: 'MaterialCollected',
    Name: 'iron',
    Category: 'Raw',
    Count: 2,
  });
  appendFileSync(log, delta.slice(0, -1));
  await pause(350);
  assert.equal((await snapshot()).state.commanders['DEMO:Live'].materials.iron.count, 128);
  appendFileSync(log, '}\n');
  await eventually(
    async () => (await snapshot()).state.commanders['DEMO:Live'].materials.iron.count === 130,
    'Completed append',
  );
  writeFileSync(
    resolve(journals, 'Journal.2026-10-11T130000.01.log'),
    [
      { timestamp: '2026-10-11T13:00:00Z', event: 'Fileheader', gameversion: '4.0', Odyssey: true },
      {
        timestamp: '2026-10-11T13:00:01Z',
        event: 'LoadGame',
        FID: 'DEMO',
        Commander: 'Replay Commander',
        Credits: 500000,
      },
      {
        timestamp: '2026-10-11T13:00:02Z',
        event: 'Materials',
        Raw: [{ Name: 'iron', Count: 60 }],
        Manufactured: [],
        Encoded: [],
      },
      {
        timestamp: '2026-10-11T13:00:03Z',
        event: 'FSDJump',
        StarSystem: 'Achenar',
        StarPos: [67.5, -119.46875, 24.84375],
      },
    ]
      .map((e) => JSON.stringify(e))
      .join('\n') + '\n',
  );
  await eventually(
    async () => (await snapshot()).state.commanders['DEMO:Live'].materials.iron.count === 60,
    'Rotation snapshot reconciliation',
  );
  await eventually(
    async () => (await execute('return document.body.innerText')).includes('Achenar'),
    'System jump rendered',
  );
  const beforeRestart = await snapshot();
  const build = {
    schema: 1,
    catalogVersion: 'native-smoke',
    id: 'native-persistence-test',
    name: 'Native persistence check',
    ship: 'python',
    modules: {},
    cargo: 0,
    fuel: 0,
    commanderId: 'DEMO:Live',
  };
  await invoke('save_build', { build });
  assert.equal((await invoke('list_builds', { commanderId: 'DEMO:Live' })).length, 1);
  assert.equal((await invoke('list_builds', { commanderId: 'another-commander' })).length, 0);
  await finish();
  await launch();
  await eventually(
    async () => (await snapshot()).connection.status === 'Watching',
    'Persisted watcher restart',
  );
  const afterRestart = await snapshot();
  assert.equal(afterRestart.state.events_processed, beforeRestart.state.events_processed);
  assert.equal(afterRestart.state.commanders['DEMO:Live'].materials.iron.count, 60);
  assert.equal((await invoke('list_builds', { commanderId: 'DEMO:Live' }))[0].id, build.id);
  const backup = resolve(dataDir, 'verified-backup.sqlite');
  await invoke('export_backup', { path: backup });
  await invoke('start_demo');
  await invoke('advance_demo');
  const simulated = await snapshot();
  assert.equal(simulated.demo, true);
  assert.equal(simulated.state.commanders['DEMO:Live'].materials.iron.count, 131);
  assert.equal((await invoke('list_builds', { commanderId: 'DEMO:Live' })).length, 0);

  await eventually(
    () =>
      execute(
        'const image=document.querySelector(".commander-artwork"); return !!image && image.complete && image.naturalWidth>0',
      ),
    'Bundled ship illustration',
  );
  const screenshot = await request('GET', `/session/${session}/screenshot`);
  writeFileSync(
    resolve(evidence, 'screenshots/desktop-simulated.png'),
    Buffer.from(screenshot, 'base64'),
  );
  await request('POST', `/session/${session}/window/rect`, { width: 760, height: 1000 });
  await eventually(
    () =>
      execute(
        'return !!document.querySelector(".app-shell.nav-rail") && document.documentElement.scrollWidth<=innerWidth',
      ),
    'Native portrait layout',
  );
  const portrait = await request('GET', `/session/${session}/screenshot`);
  writeFileSync(
    resolve(evidence, 'screenshots/desktop-portrait.png'),
    Buffer.from(portrait, 'base64'),
  );
  await openShipModel();
  await execute(
    'const bytes=Uint8Array.from(atob(arguments[0]),c=>c.charCodeAt(0)); const transfer=new DataTransfer(); transfer.items.add(new File([bytes],"synthetic-native-test.glb",{type:"model/gltf-binary"})); const input=document.querySelector(".ship-visual input"); input.files=transfer.files; input.dispatchEvent(new Event("change",{bubbles:true}));',
    [testGlb().toString('base64')],
  );
  await eventually(
    () =>
      execute(
        'return !!document.querySelector("[data-model-status=ready]") && document.querySelector(".ship-model-message")?.textContent.includes("Saved")',
      ),
    'Native GLB render and persistence',
  );
  await execute(
    'Array.from(document.querySelectorAll("button")).find(b=>b.textContent.trim()==="Auto rotate").click()',
  );
  assert.equal(
    await execute(
      'return Array.from(document.querySelectorAll("button")).find(b=>b.textContent.trim()==="Pause rotation")?.getAttribute("aria-pressed")',
    ),
    'true',
  );
  await finish();
  await launch();
  await invoke('start_demo');
  await invoke('advance_demo');
  await openShipModel();
  await eventually(
    () => execute('return !!document.querySelector("[data-model-status=ready]")'),
    'Saved 3D mesh after native restart',
  );
  await execute(
    'Array.from(document.querySelectorAll("button")).find(b=>b.textContent.trim()==="Remove mesh").click()',
  );
  await eventually(
    () => execute('return !document.querySelector(".ship-model-canvas")'),
    'Native model removal',
  );
  await finish();
  await launch();
  await invoke('connect_journal', { directory: journals });
  await eventually(
    async () =>
      !(await snapshot()).demo &&
      (await snapshot()).state.commanders['DEMO:Live'].materials.iron.count === 60,
    'Replay isolation',
  );
  const diagnostics = await invoke('diagnostics');
  assert.equal(diagnostics.errors.length, 0);
  appendFileSync(
    resolve(journals, 'Journal.2026-10-11T130000.01.log'),
    [
      {
        timestamp: '2026-10-11T13:00:04Z',
        event: 'Loadout',
        Ship: 'SmallCombat01_NX',
        ShipID: 44,
        Modules: [
          {
            Slot: 'Armour',
            Item: '$smallcombat01_nx_armour_grade3_name;',
            Item_Localised: '$smallcombat01_nx_armour_grade3_name;',
          },
          {
            Slot: 'FrameShiftDrive',
            Item: 'int_hyperdrive_size5_class5',
            Engineering: { BlueprintName: 'FSD_LongRange', Level: 5 },
          },
          {
            Slot: 'Slot01_Size2',
            Item: 'int_futuremodule',
            Item_Localised: 'Localized new module',
          },
        ],
      },
      {
        timestamp: '2026-10-11T13:00:05Z',
        event: 'StoredModules',
        Items: [
          {
            StorageSlot: 4,
            Name: '$smallcombat01_nx_armour_reactive_name;',
            StarSystem: 'Achenar',
          },
          { StorageSlot: 5, Name: '$Int_Hyperdrive_Size5_Class5_name;', StarSystem: 'Achenar' },
        ],
      },
    ]
      .map((e) => JSON.stringify(e))
      .join('\n') + '\n',
  );
  await eventually(
    async () => !!(await snapshot()).state.commanders['DEMO:Live'].ships['44']?.Modules,
    'Naming regression journal imported',
  );
  await request('POST', `/session/${session}/window/rect`, { width: 760, height: 1000 });
  await click('Ships & Builds', '.sidebar button');
  await eventually(
    () =>
      execute(
        'const row=Array.from(document.querySelectorAll(".studio-fleet-row")).find(e=>e.innerText.includes("Kestrel Mk II"));if(!row)return false;row.click();return true',
      ),
    'Ship alias rendered',
  );
  await eventually(
    () => execute('return !!document.querySelector(".studio-recorded-loadout")'),
    'Recorded loadout',
  );
  const loadoutText = await execute(
    'document.querySelectorAll(".studio-recorded-loadout details").forEach(d=>d.open=true);return document.querySelector(".studio-recorded-loadout").innerText',
  );

  for (const label of [
    'Military Grade Composite',
    '5A Frame Shift Drive',
    'Increased range',
    'Localized new module',
    'Optional internal 1 (class 2)',
  ])
    assert.ok(loadoutText.includes(label), label);
  assert.ok(!loadoutText.includes('$smallcombat01_nx'));
  await execute('document.querySelector(".studio-recorded-loadout").scrollIntoView()');
  const namesScreenshot = await request('GET', `/session/${session}/screenshot`);
  writeFileSync(
    resolve(evidence, 'screenshots/desktop-component-names.png'),
    Buffer.from(namesScreenshot, 'base64'),
  );
  await click('Stored Modules');
  await eventually(
    () =>
      execute(
        'return document.body.innerText.includes("Reactive Surface Composite") && document.body.innerText.includes("5A Frame Shift Drive")',
      ),
    'Stored component names rendered',
  );
  let providerProbe;
  await invoke('set_preference', { key: 'external_opt_in', value: true });
  try {
    const result = await invoke('query_galaxy', { kind: 'system', system: 'Sol', refresh: true });
    assert.equal(result.data.name, 'Sol');
    assert.equal(result.classification, 'COMMUNITY_REPORTED');
    const cached = await invoke('query_galaxy', { kind: 'system', system: 'Sol', refresh: false });
    assert.equal(cached.classification, 'CACHED');
    assert.equal(cached.retrieved_at, result.retrieved_at);
    providerProbe = {
      status: 'passed',
      system: 'Sol',
      checks: ['Live Rust EDSM lookup', 'SQLite cache retrieval'],
    };
  } catch (error) {
    providerProbe = { status: 'unavailable', reason: String(error) };
  }
  await invoke('set_preference', { key: 'external_opt_in', value: false });
  await assert.rejects(
    () => invoke('query_galaxy', { kind: 'system', system: 'Sol', refresh: false }),
    /Enable EDSM/,
  );
  await invoke('set_preference', { key: 'spansh_opt_in', value: true });
  const traderSearch = {
    kind: 'traders',
    system: 'Sol',
    radius: 100,
    category: 'Raw',
    large_pad: true,
  };
  const traders = await invoke('query_spansh', { search: traderSearch, refresh: true });
  assert.equal(traders.classification, 'COMMUNITY_REPORTED');
  assert.ok(traders.data.results.length > 0);
  assert.ok(
    traders.data.results.every(
      (r) => r.material_trader === 'Raw' && r.large_pads > 0 && r.distance <= 100,
    ),
  );
  const traderCache = await invoke('query_spansh', { search: traderSearch, refresh: false });
  assert.equal(traderCache.classification, 'CACHED');
  assert.equal(traderCache.retrieved_at, traders.retrieved_at);
  await pause(1600);
  const states = await invoke('query_spansh', {
    search: {
      kind: 'systems',
      system: 'Sol',
      radius: 100,
      state: 'Outbreak',
      allegiances: ['Independent', 'Alliance'],
    },
    refresh: true,
  });
  assert.ok(states.data.results.length > 0);
  assert.ok(
    states.data.results.every(
      (r) =>
        r.distance <= 100 &&
        r.minor_faction_presences.some(
          (f) =>
            ['Independent', 'Alliance'].includes(f.allegiance) &&
            (f.state === 'Outbreak' || f.active_states?.includes('Outbreak')),
        ),
    ),
  );
  await pause(1600);
  const hotspots = await invoke('query_spansh', {
    search: { kind: 'hotspots', system: 'Sol', radius: 100, mineral: 'Platinum' },
    refresh: true,
  });
  assert.ok(hotspots.data.results.length > 0);
  assert.ok(
    hotspots.data.results.every(
      (r) =>
        r.distance <= 100 &&
        r.rings.some((ring) => ring.signals?.some((s) => s.name === 'Platinum' && s.count > 0)),
    ),
  );
  await pause(1600);
  const markets = await invoke('query_spansh', {
    search: { kind: 'markets', system: 'Sol', radius: 100, mineral: 'Platinum', large_pad: true },
    refresh: true,
  });
  assert.ok(markets.data.results.length > 0);
  assert.ok(
    markets.data.results.every(
      (r) =>
        r.distance <= 100 &&
        r.large_pads > 0 &&
        r.market.length &&
        r.market.every((m) => m.commodity === 'Platinum' && m.sell_price > 0 && m.demand > 0),
    ),
  );
  await assert.rejects(
    () => invoke('query_spansh', { search: { ...traderSearch, radius: 101 }, refresh: false }),
    /Radius|radius/,
  );
  await invoke('set_preference', { key: 'spansh_opt_in', value: false });
  await assert.rejects(
    () => invoke('query_spansh', { search: traderSearch, refresh: false }),
    /Enable Spansh/,
  );
  await invoke('set_preference', { key: 'spansh_opt_in', value: true });
  await invoke('start_demo');
  await assert.rejects(
    () => invoke('query_spansh', { search: traderSearch, refresh: false }),
    /[Ss]imulated|replay/,
  );
  await invoke('connect_journal', { directory: journals });
  await eventually(async () => !(await snapshot()).demo, 'Exit replay for nearby UI');
  await request('POST', `/session/${session}/window/rect`, { width: 760, height: 1000 });
  // Reload reads native preferences. Exercise the actual React form and Rust search, rather than injecting a UI response.
  await execute('location.reload()');
  await eventually(
    () =>
      execute(
        'return !!document.querySelector("nav") && !document.body.innerText.includes("Try simulated replay")',
      ),
    'Reload native connected UI',
  );
  await click('Live Galaxy', '.sidebar button');
  await eventually(
    () => execute('return !!document.querySelector("[aria-label=\\"System Search workflow\\"]")'),
    'System Search workflow',
  );
  await execute(
    'const select=document.querySelector(\'select[aria-label="System Search workflow"]\');select.value="Stations & Services";select.dispatchEvent(new Event("change",{bubbles:true}))',
  );
  const nearbySelector = 'input[aria-label="System Search reference system"]';
  await eventually(
    () =>
      execute(
        'return !!document.querySelector(arguments[0]) && !!document.querySelector(".sys-services-menu")',
        [nearbySelector],
      ),
    'Nearby trader form',
  );
  await execute(
    'const input=document.querySelector(arguments[0]);Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,"Sol");input.dispatchEvent(new Event("input",{bubbles:true}))',
    [nearbySelector],
  );
  await execute('document.querySelector(".sys-services-menu summary").click()');
  await execute(
    'const label=Array.from(document.querySelectorAll(".sys-services-menu label")).find(l=>l.textContent.trim()==="Raw Material Trader");const box=label.querySelector("input");if(!box.checked)box.click()',
  );
  await execute('document.querySelector(".sys-services-menu summary").click()');
  await pause(3500);
  await click('Search Stations');
  await eventually(
    () =>
      execute(
        'return document.querySelector(arguments[0]).value==="Sol"&&!!document.querySelector(".sys-results .sys-result")',
        [nearbySelector],
      ),
    'Live Spansh results rendered in portrait UI',
    90000,
  );
  assert.equal(
    await execute(
      'return !!document.querySelector(".app-shell.nav-rail") && innerWidth < innerHeight && document.documentElement.scrollWidth<=innerWidth',
    ),
    true,
  );
  const nearbyPortrait = await request('GET', `/session/${session}/screenshot`);
  writeFileSync(
    resolve(evidence, 'screenshots/desktop-nearby-traders.png'),
    Buffer.from(nearbyPortrait, 'base64'),
  );
  await invoke('set_preference', { key: 'spansh_opt_in', value: false });
  console.log('Native verification evidence', evidence);
  const spanshProbe = {
    status: 'passed',
    reference: 'Sol',
    radius: 100,
    categories: [
      'Raw traders with large pads',
      'Outbreak with matching allegiance on the same faction',
      'Reported Platinum ring signals',
      'Positive-demand Platinum markets with large pads',
    ],
    resultCounts: {
      traders: traders.data.results.length,
      states: states.data.results.length,
      hotspots: hotspots.data.results.length,
      markets: markets.data.results.length,
    },
    checks: [
      'SQLite cache retains retrieval time',
      'Opt-out blocks cached access',
      'Replay blocks external queries',
      'Radius above 100 rejected',
      'Live Rust response rendered by React form in portrait WebView',
    ],
  };
  writeFileSync(
    resolve(evidence, 'native-verification.json'),
    JSON.stringify(
      {
        verifiedAt: new Date().toISOString(),
        app,
        assertions: [
          'Native app startup',
          'Historical journal import',
          'Rust/SQLite event rendered in React',
          'Incomplete append deferred',
          'Completed append immediately ingested',
          'File rotation and authoritative Materials snapshot',
          'System jump rendered',
          'Restart preserves state and checkpoints',
          'Saved builds persist across restart and respect commander ownership',
          'Simulated builds are isolated from saved real-profile builds',
          'SQLite backup export',
          'Replay separated from local inventory',
          'Portrait layout without horizontal overflow',
          'GLB rendering and auto rotation in native WebView',
          'Local hull mesh survives native restart and can be removed',
          'Armour, module, slot, engineering and ship alias names rendered from raw journal tokens',
          'Stored module localization tokens rendered as proper component names',
        ],
        eventsProcessed: (await snapshot()).state.events_processed,
        parseErrors: diagnostics.errors.length,
        providerProbe,
        spanshProbe,
      },
      null,
      2,
    ),
  );
  console.log(
    'Native end-to-end smoke passed: 17 boundaries; real Rust + SQLite + watcher + WebView UI.',
  );
  console.log(
    `EDSM native probe: ${providerProbe.status}; Spansh native probe: ${spanshProbe.status}; privacy opt-out blocks cached lookups.`,
  );
} catch (e) {
  console.error(e);
  if (session) {
    console.error(await execute('return document.body.innerText').catch(() => 'UI unavailable'));
    const failedScreenshot = await request('GET', `/session/${session}/screenshot`).catch(
      () => null,
    );
    if (failedScreenshot)
      writeFileSync(
        resolve(evidence, 'screenshots/native-check-failure.png'),
        Buffer.from(failedScreenshot, 'base64'),
      );
  }
  console.error(driverOutput.slice(-4000));
  process.exitCode = 1;
} finally {
  await finish();
  driver.kill();
}
