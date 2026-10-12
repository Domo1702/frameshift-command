import { spawn } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';

// Verify journal -> Rust/SQLite -> component filters and live Spansh seller queries.
// Only isolated synthetic journal/app data is written; public read-only provider queries are made.
const app = resolve('src-tauri/target/release/frameshift-command.exe');
const dataDir = resolve(`.tools/components-smoke-${Date.now()}`);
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
const catalog = JSON.parse(readFileSync('data/catalog.json'));
const fsd = catalog.modules.find((m) => m.edID === 128064122);
const sco = catalog.modules.find((m) => m.edID === 129030592);
const choose = (label, value) =>
  execute(
    'const e=document.querySelector(arguments[0]);e.value=arguments[1];e.dispatchEvent(new Event("change",{bubbles:true}));',
    [`select[aria-label="${label}"]`, value],
  );
const rowSelector = `tr[data-module-id="${fsd.id}"]`;
let verifiedSeller;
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
  await request('POST', `/session/${session}/timeouts`, { script: 40000 });
  await eventually(
    () => execute('return !!window.__TAURI_INTERNALS__ && !!document.querySelector("nav")'),
    'Native startup',
  );
  await invoke('connect_journal', { directory: journals });
  await eventually(
    async () =>
      (await invoke('get_snapshot')).state.commanders['DEMO:Live']?.system?.StarSystem === 'Sol',
    'Journal position',
  );
  const search = { kind: 'outfitting', system: 'Sol', radius: 100, module_id: fsd.id };
  await assert.rejects(() => invoke('query_spansh', { search, refresh: false }), /Enable Spansh/);
  await click('Settings', 'nav button');
  await execute(
    'const label=Array.from(document.querySelectorAll("label")).find(e=>e.textContent.includes("Allow Spansh nearby searches"));label.querySelector("input").click();',
  );
  await eventually(
    async () => (await invoke('get_preference', { key: 'spansh_opt_in' })) === true,
    'Provider consent',
  );
  await click('Components', 'nav button');
  assert.ok(
    !(
      await execute('return Array.from(document.querySelectorAll("th")).map(t=>t.textContent)')
    ).includes('Category'),
  );
  await choose('Component category', 'Cargo racks');
  await choose('Component module size', '6');
  await eventually(
    () =>
      execute(
        'return Array.from(document.querySelectorAll("tbody tr td:first-child strong")).every(e=>/^6E .*Cargo Rack$/.test(e.textContent))',
      ),
    'Cargo type and size',
  );
  await choose('Component category', 'Frame shift drives (FSD)');
  await choose('Component module size', '5');
  await eventually(
    () => execute('return !!document.querySelector(arguments[0])', [rowSelector]),
    'Exact FSD row',
  );
  await execute('document.querySelector(arguments[0]).querySelector("button").click();', [
    rowSelector,
  ]);
  await eventually(
    () =>
      execute('return !!document.querySelector(arguments[0]).querySelector(".component-system")', [
        rowSelector,
      ]),
    'Live seller query from component row',
  );
  verifiedSeller = await execute(
    'const row=document.querySelector(arguments[0]);return {system:row.querySelector(".component-system strong").textContent,text:row.innerText};',
    [rowSelector],
  );
  assert.ok(
    verifiedSeller.system &&
      verifiedSeller.text.includes('LY') &&
      verifiedSeller.text.includes('Stock reported') &&
      verifiedSeller.text.includes('Spansh'),
  );
  const cached = await invoke('query_spansh', {
    search: { ...search, large_pad: false, page: 0 },
    refresh: false,
  });
  assert.equal(cached.classification, 'CACHED');
  assert.equal(cached.data.results[0].system_name, verifiedSeller.system);
  assert.equal(cached.data.results[0].module.ed_symbol.toLowerCase(), fsd.symbol.toLowerCase());
  assert.ok(cached.data.results.every((r) => r.distance >= 0 && r.distance <= 100));
  assert.ok(
    Date.parse(cached.expires_at) - Date.parse(cached.retrieved_at) <= 15 * 60 * 1000 + 1000,
  );

  // Preserve the Windows clipboard's formats in memory, verify the real button,
  // then restore it. Neither previous clipboard contents nor journals are logged.
  const ready = resolve(dataDir, 'clipboard-ready'),
    finish = resolve(dataDir, 'clipboard-check'),
    passed = resolve(dataDir, 'clipboard-passed');
  const quote = (value) => `'${value.replaceAll("'", "''")}'`;
  const ps = `Add-Type -AssemblyName System.Windows.Forms
$original = [System.Windows.Forms.Clipboard]::GetDataObject()
$backup = New-Object System.Windows.Forms.DataObject
if ($null -ne $original) { foreach ($format in $original.GetFormats($false)) { $backup.SetData($format, $false, $original.GetData($format, $false)) } }
try {
  [System.IO.File]::WriteAllText(${quote(ready)}, 'ready')
  $deadline = [DateTime]::UtcNow.AddSeconds(45)
  while (-not [System.IO.File]::Exists(${quote(finish)}) -and [DateTime]::UtcNow -lt $deadline) { Start-Sleep -Milliseconds 100 }
  if ([System.Windows.Forms.Clipboard]::GetText() -eq ${quote(verifiedSeller.system)}) { [System.IO.File]::WriteAllText(${quote(passed)}, 'verified') }
} finally { if ($null -ne $original) { [System.Windows.Forms.Clipboard]::SetDataObject($backup, $true) } else { [System.Windows.Forms.Clipboard]::Clear() } }`;
  const guard = spawn(
    'powershell.exe',
    ['-NoProfile', '-STA', '-EncodedCommand', Buffer.from(ps, 'utf16le').toString('base64')],
    { windowsHide: true, stdio: 'ignore' },
  );
  await eventually(
    () => Promise.resolve(import('node:fs').then((fs) => fs.existsSync(ready))),
    'Clipboard guard startup',
  );
  const copyElement = await request('POST', `/session/${session}/element`, {
    using: 'css selector',
    value: `${rowSelector} button[aria-label^="Copy system"]`,
  });
  await request(
    'POST',
    `/session/${session}/element/${copyElement['element-6066-11e4-a52e-4f735466cecf']}/click`,
    {},
  );
  await eventually(
    () =>
      execute('return document.querySelector(arguments[0]).innerText.includes("System copied")', [
        rowSelector,
      ]),
    'Clipboard user action',
  );
  writeFileSync(finish, 'check');
  await eventually(
    async () => (await import('node:fs')).existsSync(passed),
    'Windows clipboard system name',
  );
  await new Promise((resolve) =>
    guard.exitCode === null ? guard.once('exit', resolve) : resolve(),
  );

  await execute(
    'const input=document.querySelector(".search-input input");Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(input,arguments[0]);input.dispatchEvent(new Event("input",{bubbles:true}));',
    [fsd.symbol],
  );
  await eventually(
    () => execute('return document.querySelectorAll("tbody tr").length===2'),
    'Search combines with type/size',
  );
  await request('POST', `/session/${session}/window/rect`, { width: 760, height: 1400 });
  assert.equal(await execute('return document.documentElement.scrollWidth<=innerWidth'), true);
  assert.equal(
    await execute(
      'return document.querySelector(arguments[0]).querySelector(".component-seller").getBoundingClientRect().right<=innerWidth',
      [rowSelector],
    ),
    true,
  );
  await screenshot('desktop-component-sellers-portrait.png');
  await request('POST', `/session/${session}/window/rect`, { width: 1440, height: 1000 });
  await screenshot('desktop-component-sellers.png');
  appendFileSync(
    journal,
    JSON.stringify({
      timestamp: '2026-10-12T10:00:00Z',
      event: 'FSDJump',
      StarSystem: 'Sirius',
      SystemAddress: 121569805492,
      StarPos: [6.25, -1.28, -5.75],
    }) + '\n',
  );
  await eventually(
    () =>
      execute(
        'return document.querySelector(".component-origin").innerText.includes("Sirius") && !document.querySelector(".component-system")',
      ),
    'Live jump invalidates nearest result',
  );
  await pause(1600);
  const scoResult = await invoke('query_spansh', {
    search: { ...search, module_id: sco.id },
    refresh: false,
  });
  assert.ok(scoResult.data.results.length > 0);
  assert.equal(scoResult.data.results[0].module.ed_symbol.toLowerCase(), sco.symbol.toLowerCase());
  await invoke('set_preference', { key: 'spansh_opt_in', value: false });
  await assert.rejects(
    () =>
      invoke('query_spansh', { search: { ...search, large_pad: false, page: 0 }, refresh: false }),
    /Enable Spansh/,
  );
  await invoke('start_demo');
  await assert.rejects(
    () => invoke('query_spansh', { search, refresh: false }),
    /simulated replay/,
  );
  const diagnostics = await invoke('diagnostics');
  assert.equal(diagnostics.errors.length, 0);
  writeFileSync(
    'docs/components-verification.json',
    JSON.stringify(
      {
        verifiedAt: new Date().toISOString(),
        app,
        provider: 'Live public Spansh',
        localData: 'Isolated synthetic journals',
        seller: cached.data.results[0],
        assertions: [
          'Combined module type/size filters; Category removed',
          'Journal reference -> native provider -> exact stock identity -> system/distance/source dates',
          'Standard and SCO identities remain distinct',
          '15-minute cache and opt-out/replay guards including cached access',
          'Real copy button writes only the system name to Windows clipboard; prior formats restored',
          'Journal jump clears old nearest seller without resetting filters',
          'Portrait page has no horizontal overflow',
        ],
        parseErrors: diagnostics.errors.length,
      },
      null,
      2,
    ),
  );
  console.log(
    'Component native verification passed: filters, live exact stock, clipboard, caching and jump invalidation.',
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
