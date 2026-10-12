import { spawn } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

// Verify journal -> Rust/SQLite -> stored module filters and transfer times.
// Only isolated synthetic journal/app data is written; no provider calls are made.
const app = resolve('src-tauri/target/release/frameshift-command.exe');
const dataDir = resolve(`.tools/stored-modules-smoke-${Date.now()}`);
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
const storedItems = [
  {
    StorageSlot: 1,
    Name: 'int_hyperdrive_size5_class5',
    Name_Localised: 'Frame Shift Drive',
    StarSystem: 'Sol',
    TransferCost: 9000,
    TransferTime: 300,
  },
  {
    StorageSlot: 2,
    Name: '$Int_Hyperdrive_Overcharge_Size5_Class5_name;',
    StarSystem: 'Sirius',
    TransferCost: 14000,
    TransferTime: 3661,
  },
  {
    StorageSlot: 3,
    Name: 'int_cargorack_size6_class1',
    StarSystem: 'Achenar',
    TransferCost: 45000,
    TransferTime: 90060,
  },
  { StorageSlot: 4, Name: 'int_cargorack_size8_class1', StarSystem: 'Sol' },
  {
    StorageSlot: 5,
    Name: 'int_shieldgenerator_size6_class3',
    Name_Localised: '6c Shield Generator',
    StarSystem: 'Sol',
    TransferCost: 0,
    TransferTime: 0,
  },
  {
    StorageSlot: 6,
    Name: '$smallcombat01_nx_armour_grade3_name;',
    StarSystem: 'Sol',
    TransferCost: 1234,
    TransferTime: 3599,
  },
  { StorageSlot: 7, Name: 'int_futuremodule', Name_Localised: 'New module', TransferTime: -1 },
  { StorageSlot: 8, Name: 'Hpt_ShieldBooster_Size0_Class5', StarSystem: 'Sol', TransferTime: 30 },
];
appendFileSync(
  journal,
  JSON.stringify({
    timestamp: '2026-10-12T08:00:00Z',
    event: 'StoredModules',
    Items: storedItems,
  }) + '\n',
);
const selector = 'select[aria-label="Stored module type"]';
const chooseType = (type) =>
  execute(
    'const select=document.querySelector(arguments[0]); select.value=arguments[1]; select.dispatchEvent(new Event("change",{bubbles:true}));',
    [selector, type],
  );
const rowTexts = () =>
  execute('return Array.from(document.querySelectorAll("tbody tr")).map(r=>r.innerText)');
const chooseSize = (size) =>
  execute(
    'const select=document.querySelector(arguments[0]); select.value=arguments[1]; select.dispatchEvent(new Event("change",{bubbles:true}));',
    ['select[aria-label="Stored module size"]', size],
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
      (await invoke('get_snapshot')).state.commanders['DEMO:Live']?.stored_modules.length === 8,
    'Stored snapshot ingestion',
  );
  await click('Ships & Builds', 'nav button');
  await click('Stored modules');
  await eventually(
    () => execute('return document.querySelectorAll("tbody tr").length===8'),
    'Stored module rows',
  );
  assert.deepEqual(
    await execute('return Array.from(document.querySelectorAll("th")).map(t=>t.textContent)'),
    ['Module', 'Location', 'Transfer cost', 'Transfer time'],
  );
  assert.deepEqual(
    await execute(
      'return Array.from(document.querySelectorAll("tbody tr")).map(r=>r.cells[0].textContent)',
    ),
    [
      '5A Frame Shift Drive',
      '5A Frame Shift Drive (SCO)',
      '6E Cargo Rack',
      '8E Cargo Rack',
      '6C Shield Generator',
      'Military Grade Composite',
      'New module',
      '0A Shield Booster',
    ],
  );
  await chooseType('Cargo racks');
  await eventually(
    () => execute('return document.querySelectorAll("tbody tr").length===2'),
    'Cargo rack filter',
  );
  let rows = await rowTexts();
  assert.ok(rows[0].includes('6E Cargo Rack') && rows[0].includes('25h 1m'));
  assert.ok(rows[1].includes('8E Cargo Rack') && rows[1].includes('Unknown'));
  await chooseSize('6');
  await eventually(
    () => execute('return document.querySelectorAll("tbody tr").length===1'),
    'Cargo racks plus size 6',
  );
  assert.ok((await rowTexts())[0].includes('6E Cargo Rack'));
  await chooseSize('8');
  await eventually(
    () =>
      execute(
        'return document.querySelectorAll("tbody tr").length===1 && document.querySelector("tbody")?.innerText.includes("8E Cargo Rack")',
      ),
    'Cargo racks plus size 8',
  );
  await chooseSize('5');
  await eventually(
    () =>
      execute('return document.body.innerText.includes("No stored modules match these filters")'),
    'Empty type and size combination',
  );
  await chooseSize('all');
  await chooseType('Frame shift drives (FSD)');
  await eventually(
    () => execute('return document.querySelectorAll("tbody tr").length===2'),
    'FSD variants grouped',
  );
  rows = await rowTexts();
  assert.ok(rows[0].includes('0h 5m'));
  assert.ok(rows[1].includes('Frame Shift Drive (SCO)') && rows[1].includes('1h 2m'));
  await chooseType('Armour / bulkheads');
  await eventually(
    () => execute('return document.querySelectorAll("tbody tr").length===1'),
    'Armour filter',
  );
  assert.ok(
    (await rowTexts())[0].includes('Military Grade Composite') &&
      (await rowTexts())[0].includes('1h 0m'),
  );
  await chooseType('Unknown type');
  await eventually(
    () => execute('return document.querySelectorAll("tbody tr").length===1'),
    'Unknown types remain selectable',
  );
  assert.ok(
    (await rowTexts())[0].includes('New module') && (await rowTexts())[0].includes('Unknown'),
  );
  await chooseType('Shield Generator');
  await eventually(
    () => execute('return document.querySelectorAll("tbody tr").length===1'),
    'Shield filter',
  );
  assert.ok((await rowTexts())[0].includes('0h 0m'));
  await chooseType('All types');
  await chooseSize('0');
  await eventually(
    () => execute('return document.querySelectorAll("tbody tr").length===1'),
    'Utility size filter',
  );
  assert.ok((await rowTexts())[0].includes('Shield Booster'));
  await chooseSize('unknown');
  await eventually(
    () =>
      execute(
        'return document.querySelectorAll("tbody tr").length===1 && document.querySelector("tbody")?.innerText.includes("New module")',
      ),
    'Unknown size filter',
  );
  await chooseSize('hull');
  await eventually(
    () =>
      execute(
        'return document.querySelectorAll("tbody tr").length===1 && document.querySelector("tbody")?.innerText.includes("Military Grade Composite")',
      ),
    'Hull-specific armour filter',
  );
  await chooseSize('all');
  await request('POST', `/session/${session}/window/rect`, { width: 760, height: 1100 });
  assert.equal(await execute('return document.documentElement.scrollWidth<=innerWidth'), true);
  await screenshot('desktop-stored-modules.png');
  await chooseType('Cargo racks');
  await screenshot('desktop-stored-modules-filtered.png');
  await chooseSize('8');
  appendFileSync(
    journal,
    JSON.stringify({
      timestamp: '2026-10-12T08:00:01Z',
      event: 'StoredModules',
      Items: [storedItems[0]],
    }) + '\n',
  );
  await eventually(
    () =>
      execute('return document.body.innerText.includes("No stored modules match these filters")'),
    'Live snapshot removes selected type without hiding filter',
  );
  await click('Clear filters');
  await eventually(
    () => execute('return document.querySelectorAll("tbody tr").length===1'),
    'Clear filters restores current snapshot',
  );
  const diagnostics = await invoke('diagnostics');
  assert.equal(diagnostics.errors.length, 0);
  writeFileSync(
    'docs/stored-modules-verification.json',
    JSON.stringify(
      {
        verifiedAt: new Date().toISOString(),
        app,
        assertions: [
          'Journal snapshot renders stored modules',
          'Module type filters cargo racks, standard/SCO FSDs, shields, armour and unknown types',
          'Storage slot column removed',
          'Size column removed; names consistently include class/rating without duplicated localized prefixes or fabricated armour designations',
          'Type and size filters combine, with clear empty states and utility/unknown/hull-specific options',
          'Transfer times show hours/minutes, with rounding carry and durations above 24h',
          'Zero time stays zero; missing or negative estimates remain unknown',
          'Regular cargo rack keeps its base name despite duplicate variant identifiers',
          'Portrait layout has no horizontal page overflow',
          'Live snapshots preserve a disappeared selection and offer All types recovery',
        ],
        parseErrors: diagnostics.errors.length,
      },
      null,
      2,
    ),
  );
  console.log(
    'Stored modules native verification passed: type filtering, hidden storage slot and hours/minutes.',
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
