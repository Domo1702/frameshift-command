import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
// Isolated synthetic journals, SQLite and WebView storage. No installer is invoked.
const app = resolve('src-tauri/target/release/frameshift-command.exe');
const dataDir = resolve('.tools/engineer-pins-' + Date.now());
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
const preference = 'engineer_plan:local:DEMO:Live';
const pins = () => invoke('get_preference', { key: preference });
const select = (label, value) =>
  execute(
    'const s=Array.from(document.querySelectorAll("select")).find(e=>e.getAttribute("aria-label")===arguments[0]);if(!s)throw new Error("Missing select "+arguments[0]);s.value=arguments[1];s.dispatchEvent(new Event("change",{bubbles:true}));',
    [label, value],
  );
const selected = (label) =>
  execute(
    'return Array.from(document.querySelectorAll("select")).find(e=>e.getAttribute("aria-label")===arguments[0])?.value',
    [label],
  );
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
    async () => !!(await invoke('get_snapshot')).state.commanders['DEMO:Live'],
    'Imported commander',
  );
  await invoke('set_preference', {
    key: preference,
    value: { felicityfarseer: 'FSD_LongRange', thedweller: 'manual:Beam Laser / Efficient' },
  });
  await click('Engineers', 'nav button');
  const farseer = 'Pinned blueprint for Felicity Farseer',
    elvira = 'Pinned blueprint for Elvira Martuuk';
  await eventually(
    async () => (await selected(farseer)) === 'FSD_LongRange',
    'Legacy pin preserved',
  );
  assert.equal(
    await execute(
      'const c=Array.from(document.querySelectorAll("article")).find(e=>e.getAttribute("aria-label")==="Progress for Felicity Farseer");return c.innerText.includes("Frame Shift Drive")&&c.innerText.includes("Thrusters")&&c.innerText.includes("Shield Booster")',
    ),
    true,
  );
  await select(farseer, 'frameshiftdrive:FSD_LongRange');
  await eventually(
    async () => (await pins()).felicityfarseer === 'frameshiftdrive:FSD_LongRange',
    'First pin saved',
  );
  assert.equal(
    await selected('Reference Pinned blueprint for Felicity Farseer'),
    'frameshiftdrive:FSD_LongRange',
  );
  await select(elvira, 'shieldgenerator:ShieldGenerator_Thermic');
  await eventually(
    async () => (await pins()).elviramartuuk === 'shieldgenerator:ShieldGenerator_Thermic',
    'Second engineer saved',
  );
  assert.equal((await pins()).thedweller, 'manual:Beam Laser / Efficient');
  for (const [width, height] of [
    [1440, 1000],
    [1080, 1920],
    [760, 1400],
    [560, 1000],
  ]) {
    await request('POST', '/session/' + session + '/window/rect', { width, height });
    await execute(
      'const c=Array.from(document.querySelectorAll("article")).find(e=>e.getAttribute("aria-label")==="Progress for Felicity Farseer");c.scrollIntoView({block:"center"})',
    );
    const bounds = await execute(
      'const c=Array.from(document.querySelectorAll("article")).find(e=>e.getAttribute("aria-label")==="Progress for Felicity Farseer"),r=c.getBoundingClientRect(),s=c.querySelector("select").getBoundingClientRect();return {overflow:document.documentElement.scrollWidth>innerWidth,cardFits:c.scrollWidth<=c.clientWidth,selectFits:s.left>=r.left&&s.right<=r.right}',
    );
    assert.equal(bounds.overflow, false);
    assert.equal(bounds.cardFits, true);
    assert.equal(bounds.selectFits, true);
    measurements.push({ width, height, ...bounds });
    if (width === 1440 || width === 1080)
      await screenshot('desktop-engineer-pins-' + width + '.png');
  }
  await request('POST', '/session/' + session + '/refresh', {});
  await eventually(() => execute('return !!document.querySelector("nav")'), 'Refresh');
  await click('Engineers', 'nav button');
  await eventually(
    async () => (await selected(farseer)) === 'frameshiftdrive:FSD_LongRange',
    'Pin survives WebView reload',
  );
  await select(farseer, '');
  await eventually(async () => !(await pins()).felicityfarseer, 'Clear pin');
  assert.equal((await pins()).elviramartuuk, 'shieldgenerator:ShieldGenerator_Thermic');
  append({
    event: 'LoadGame',
    FID: 'PIN-OTHER',
    Commander: 'Other test commander',
    Ship: 'python',
    ShipID: 42,
    Credits: 1000,
    Odyssey: true,
  });
  append({
    event: 'EngineerProgress',
    Engineers: [{ Engineer: 'Felicity Farseer', EngineerID: 1, Progress: 'Unlocked', Rank: 1 }],
  });
  await eventually(
    async () => (await invoke('get_snapshot')).state.active === 'PIN-OTHER:Live',
    'New commander active',
  );
  await eventually(async () => (await selected(farseer)) === '', 'Separate commander has no pin');
  await select(farseer, 'frameshiftdrive:FSD_Shielded');
  await eventually(
    async () =>
      (await invoke('get_preference', { key: 'engineer_plan:local:PIN-OTHER:Live' }))
        ?.felicityfarseer === 'frameshiftdrive:FSD_Shielded',
    'Other commander pin',
  );
  assert.equal((await pins()).felicityfarseer, undefined);
  await select('Reference Saved upgrade for Domino Green', 'personal:Extra backpack capacity');
  await eventually(
    async () =>
      (await invoke('get_preference', { key: 'engineer_plan:local:PIN-OTHER:Live' }))
        ?.dominogreen === 'personal:Extra backpack capacity',
    'Specific Odyssey upgrade note',
  );
  await invoke('start_demo');
  await eventually(async () => (await selected(farseer)) === '', 'Replay isolation');
  writeFileSync(
    'docs/engineer-pins-verification.json',
    JSON.stringify(
      {
        version: '0.2.3',
        verifiedAt: new Date().toISOString(),
        isolatedData: true,
        measurements,
        assertions: [
          'Engineering types visible with grades',
          'Legacy plan preserved without inferring module',
          'Module-specific pin saved and synchronized',
          'Other engineer pins retained and individual clear',
          'Native SQLite preferences survive reload',
          'Commander and replay isolation',
          'Specific Odyssey upgrade note',
          'Portrait and landscape controls fit',
        ],
      },
      null,
      2,
    ) + '\n',
  );
  console.log(
    'Native engineer services and manual pins verified with isolated journals and SQLite.',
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
