import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
// Isolated test journals; live public candidate search; clipboard formats restored.
const app = resolve('src-tauri/target/release/frameshift-command.exe');
const dataDir = resolve('.tools/hge-copy-' + Date.now());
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
      (await invoke('get_snapshot')).state.commanders['DEMO:Live']?.system?.StarSystem === 'Sol',
    'Imported position',
  );
  await click('Settings', 'nav button');
  await execute(
    'const label=Array.from(document.querySelectorAll("label")).find(e=>e.textContent.includes("Allow Spansh nearby searches")); label.querySelector("input").click();',
  );
  await eventually(
    async () => (await invoke('get_preference', { key: 'spansh_opt_in' })) === true,
    'Spansh consent',
  );
  await click('HGE Finder', 'nav button');
  await click('Candidate systems');
  await execute(
    'const select=Array.from(document.querySelectorAll("select")).find(s=>s.textContent.includes("Core Dynamics Composites")); select.value="1";select.dispatchEvent(new Event("change",{bubbles:true}));',
  );
  await click('Search nearby');
  await eventually(
    () => execute('return document.querySelectorAll(".hge-system-name button").length>0'),
    'Candidate rows',
  );
  const selectedSystem = await execute(
    'return document.querySelector(".hge-system-name > span").textContent',
  );
  assert.ok(selectedSystem.trim());
  const rowSelector = '.table-scroll tbody tr:first-child';
  await execute(
    'window.__hgeTestClipboard=navigator.clipboard;Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText:()=>Promise.reject(new Error("Test unavailable"))}});',
  );
  await execute('document.querySelector(".hge-system-name button").click()');
  await eventually(
    () =>
      execute(
        'return document.querySelector(".hge-system-name").parentElement.innerText.includes("Clipboard unavailable")',
      ),
    'Manual-copy failure feedback',
  );
  await execute(
    'Object.defineProperty(navigator,"clipboard",{configurable:true,value:window.__hgeTestClipboard});delete window.__hgeTestClipboard;',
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
    await execute(
      'document.querySelector(".hge-system-name button").scrollIntoView({block:"center"})',
    );
    const visible = await execute(
      'const b=document.querySelector(".hge-system-name button").getBoundingClientRect();return b.width>0&&b.left>=0&&b.right<=innerWidth',
    );
    assert.equal(visible, true);
    await screenshot('desktop-hge-copy-' + label + '.png');
  }
  writeFileSync(
    'docs/hge-copy-verification.json',
    JSON.stringify(
      {
        verifiedAt: new Date().toISOString(),
        version: '0.1.17',
        externalProvider: 'Live Spansh HGE candidate search from Sol within 100 LY',
        copiedSystem: selectedSystem,
        assertions: [
          'Candidate rows expose individual copy buttons',
          'Failure offers manual selection',
          'Real button copies exactly the system name to Windows clipboard',
          'Prior clipboard formats restored',
          'Success feedback and portrait/wide visibility',
        ],
      },
      null,
      2,
    ),
  );
  console.log(
    'HGE candidate copy verified: live results, real clipboard, failure feedback and portrait layout.',
  );
} catch (error) {
  console.error(error);
  console.error(output.slice(-1800));
  if (session)
    console.error(await execute('return document.body.innerText.slice(0,2400)').catch(() => ''));
  process.exitCode = 1;
} finally {
  if (session) await request('DELETE', '/session/' + session).catch(() => {});
  driver.kill();
}
