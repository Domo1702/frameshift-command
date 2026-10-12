import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
// Isolated test journals; live public candidate search; clipboard formats restored.
const app = resolve('src-tauri/target/release/frameshift-command.exe');
const dataDir = resolve('.tools/hge-automatic-' + Date.now());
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

const journal = resolve(journals, 'Journal.2026-10-12T120000.01.log');
function cacheFor(system) {
  const db = new DatabaseSync(resolve(dataDir, 'frameshift.sqlite'), { readOnly: true });
  try {
    return db
      .prepare("select key,data from external_cache where provider='Spansh'")
      .all()
      .filter((r) => {
        const q = JSON.parse(r.key.slice(7));
        return q.kind === 'hge' && q.system === system;
      })
      .map((r) => ({ query: JSON.parse(r.key.slice(7)), report: JSON.parse(r.data) }));
  } finally {
    db.close();
  }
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
    () => execute('return document.querySelectorAll(".hge-candidate-row").length===8'),
    'Eight dashboard material rows',
  );
  assert.equal(await execute('return !!document.querySelector(".nearby-signals")'), false);
  assert.ok(
    (await execute('return document.querySelector(".hge-candidates-list").innerText')).includes(
      'Enable Spansh searches',
    ),
  );
  await click('Settings', 'nav button');
  await execute(
    'const label=Array.from(document.querySelectorAll("label")).find(e=>e.textContent.includes("Allow Spansh nearby searches"));label.querySelector("input").click();',
  );
  await eventually(
    () => cacheFor('Sol').length === 6,
    'Six automatic grouped searches in background',
  );
  await click('Dashboard', 'nav button');
  await eventually(
    () =>
      execute(
        'return document.querySelectorAll(".hge-candidate-row .hge-system-name").length===8 && !document.querySelector(".widget-system").innerText.includes("Scanning all HGE materials")',
      ),
    'Eight nearest live candidates',
  );
  const candidates = await execute(
    'return Array.from(document.querySelectorAll(".hge-candidate-row")).map(e=>({material:e.querySelector("strong").innerText,system:e.querySelector(".hge-system-name span")?.textContent,text:e.innerText}));',
  );
  assert.equal(new Set(candidates.map((r) => r.material)).size, 8);
  assert.ok(candidates.every((r) => r.system && r.text.includes('LY · Predicted')));
  const solCache = cacheFor('Sol');
  assert.ok(solCache.every((r) => r.query.radius === 5000 && r.query.state === ''));
  for (const cached of solCache) {
    const rows = cached.report.data.results;
    assert.ok(rows.every((r) => r.distance >= 0 && r.distance <= 5000 && r.needs_permit === false));
    assert.ok(rows.every((r, i) => i === 0 || r.distance >= rows[i - 1].distance));
  }
  const selectedSystem = candidates[0].system;
  const rowSelector = '.hge-candidate-row:first-child';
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
  if ([System.Windows.Forms.Clipboard]::GetText() -eq ${quote(selectedSystem)}) { [System.IO.File]::WriteAllText(${quote(passed)}, 'verified') }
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
      execute(
        'return document.querySelector(arguments[0]).innerText.includes("System name copied")',
        [rowSelector],
      ),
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

  for (const [width, height, label] of [
    [1440, 1000, 'wide'],
    [760, 1400, 'portrait'],
  ]) {
    await request('POST', '/session/' + session + '/window/rect', { width, height });
    assert.equal(await execute('return document.documentElement.scrollWidth<=innerWidth'), true);
    const scroll = await execute(
      'const el=document.querySelector(".hge-candidates-list");el.scrollTop=el.scrollHeight;return {scroll:el.scrollHeight,height:el.clientHeight,top:el.scrollTop};',
    );
    assert.ok(scroll.scroll > scroll.height && scroll.top > 0);
    await execute('document.querySelector(".hge-candidates-list").scrollTop=0');
    await screenshot('desktop-predicted-hge-' + label + '.png');
  }
  await click('Materials', 'nav button');
  appendFileSync(
    journal,
    JSON.stringify({
      event: 'FSDJump',
      timestamp: new Date().toISOString(),
      StarSystem: 'Sirius',
      SystemAddress: 121569805492,
      StarPos: [6.25, -1.28, -5.75],
    }) + '\n',
  );
  await eventually(
    () => cacheFor('Sirius').length === 6,
    'Jump triggers background scan on another page',
  );
  await click('Dashboard', 'nav button');
  await eventually(
    () =>
      execute(
        'return document.querySelector(".hge-candidate-context").innerText.includes("Sirius") && document.querySelectorAll(".hge-candidate-row .hge-system-name").length===8 && !document.querySelector(".widget-system").innerText.includes("Scanning all HGE materials")',
      ),
    'New origin fills all materials',
  );
  await click('Settings', 'nav button');
  await execute(
    'const label=Array.from(document.querySelectorAll("label")).find(e=>e.textContent.includes("Allow Spansh nearby searches"));label.querySelector("input").click();',
  );
  await click('Dashboard', 'nav button');
  await eventually(
    () =>
      execute(
        'return document.querySelectorAll(".hge-candidate-row .hge-system-name").length===0 && document.querySelector(".hge-candidates-list").innerText.includes("Enable Spansh searches")',
      ),
    'Consent revocation hides provider results',
  );
  await invoke('start_demo');
  await eventually(
    () =>
      execute(
        'return document.querySelector(".hge-candidates-list").innerText.includes("Replay · Searches off")',
      ),
    'Replay remains offline',
  );
  writeFileSync(
    'docs/predicted-hge-verification.json',
    JSON.stringify(
      {
        verifiedAt: new Date().toISOString(),
        version: '0.1.18',
        localData: 'Isolated synthetic journals',
        provider: 'Live public Spansh',
        radius: 5000,
        solCandidates: candidates.map(({ material, system }) => ({ material, system })),
        assertions: [
          'Eight materials with exactly one nearest candidate each',
          'Six shared canonical condition searches from live origin',
          'Automatic background scan on FSDJump while Materials is open',
          'New jump context replaces old location results',
          'Real system copy button writes exact name; original clipboard restored',
          'Scrollable panel in wide and portrait layouts',
          'Consent revocation and simulated replay prevent searches',
        ],
      },
      null,
      2,
    ),
  );
  console.log(
    'Automatic HGE dashboard verified: all materials, live nearest candidates, jump/background refresh, copy and consent.',
  );
} catch (error) {
  console.error(error);
  console.error(output.slice(-1500));
  if (session)
    console.error(await execute('return document.body.innerText.slice(0,3000)').catch(() => ''));
  process.exitCode = 1;
} finally {
  if (session) await request('DELETE', '/session/' + session).catch(() => {});
  driver.kill();
}
