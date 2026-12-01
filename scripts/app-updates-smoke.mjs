import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
// Real signed updater feed with isolated synthetic data. No installation is executed.
const app = resolve(
  process.env.UPDATE_TEST_APP || '.tools/update-verification/0.1.25/frameshift-command.exe',
);
const dataDir = resolve('.tools/app-updates-' + Date.now());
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
  {
    windowsHide: true,
    env: {
      ...process.env,
      FRAMESHIFT_DATA_DIR: dataDir,
      WEBVIEW2_USER_DATA_FOLDER: resolve(dataDir, 'webview'),
    },
  },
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

const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
const evidence = {
  version,
  fromVersion: null,
  isolatedData: true,
  realPublicFeed: true,
  installerExecuted: false,
  measurements: [],
};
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
  evidence.fromVersion = (await invoke('get_build_info')).version;
  await invoke('connect_journal', { directory: journals });
  if (process.argv.includes('--current')) {
    await click('Settings', 'nav button');
    if (await execute('return !!document.querySelector(".settings-workspace")')) {
      await click('Data & Updates', '.settings-sections button');
      await execute(
        `const button=document.querySelector('.settings-category button[aria-label="Application Updates"]');if(button.getAttribute('aria-expanded')==='false')button.click();`,
      );
    }
    await pause(3500);
    await click('Check for updates');
    await eventually(
      () => execute('return document.body.innerText.includes("up to date.")'),
      'No update for current version',
    );
    assert.equal(await invoke('plugin:updater|check', { timeout: 30000 }), null);
    assert.equal(await execute('return !!document.querySelector(".app-update-banner")'), false);
    const previous = JSON.parse(readFileSync('docs/app-updates-verification.json', 'utf8'));
    writeFileSync(
      'docs/app-updates-verification.json',
      JSON.stringify(
        { ...previous, currentVersionCheck: { version, nativeCheckNull: true, noBanner: true } },
        null,
        2,
      ) + '\n',
    );
    console.log('Current packaged version correctly reports up to date.');
  } else {
    await eventually(
      () =>
        execute(
          'return document.querySelector(".app-update-banner")?.innerText.includes(arguments[0])',
          [version],
        ),
      'Automatic real update notice',
    );
    evidence.automaticCheck = true;
    await execute('document.querySelector(".app-update-banner summary").click()');
    const expectedNotes = readFileSync(`docs/release-notes-${version}.txt`, 'utf8').trim();
    assert.equal(
      await execute('return document.querySelector(".release-notes").innerText'),
      expectedNotes,
    );
    for (const [width, height] of [
      [1080, 1920],
      [560, 1000],
      [1440, 1000],
    ]) {
      await request('POST', '/session/' + session + '/window/rect', { width, height });
      const bounds = await execute(
        'const b=document.querySelector(".app-update-banner").getBoundingClientRect();return {overflow:document.documentElement.scrollWidth>innerWidth,buttonsFit:Array.from(document.querySelectorAll(".app-update-banner button")).every(e=>{const r=e.getBoundingClientRect();return r.left>=b.left&&r.right<=b.right}),font:parseFloat(getComputedStyle(document.querySelector(".update-copy strong")).fontSize)}',
      );
      assert.equal(bounds.overflow, false);
      assert.equal(bounds.buttonsFit, true);
      assert.ok(bounds.font >= 18);
      evidence.measurements.push({ width, height, ...bounds });
      if (width !== 560) await screenshot('desktop-app-update-' + width + '.png');
    }
    await execute('document.querySelector(arguments[0]).click()', [
      'button[aria-label="Remind me later"]',
    ]);
    assert.equal(await execute('return !!document.querySelector(".app-update-banner")'), false);
    await click('Settings', 'nav button');
    if (await execute('return !!document.querySelector(".settings-workspace")')) {
      await click('Data & Updates', '.settings-sections button');
      await execute(
        `const button=document.querySelector('.settings-category button[aria-label="Application Updates"]');if(button.getAttribute('aria-expanded')==='false')button.click();`,
      );
    }
    await click('Check for updates');
    await eventually(
      () => execute('return !!document.querySelector(".app-update-banner")'),
      'Manual notice',
    );
    await execute(
      'const label=Array.from(document.querySelectorAll("label")).find(e=>e.textContent.includes("Automatically check for updates"));label.querySelector("input").click()',
    );
    assert.equal(await execute('return localStorage.getItem("frameshift-updates-v1")'), 'false');
    await request('POST', '/session/' + session + '/refresh', {});
    await eventually(() => execute('return !!document.querySelector("nav")'), 'Refreshed app');
    await pause(3500);
    assert.equal(await execute('return !!document.querySelector(".app-update-banner")'), false);
    await click('Settings', 'nav button');
    if (await execute('return !!document.querySelector(".settings-workspace")')) {
      await click('Data & Updates', '.settings-sections button');
      await execute(
        `const button=document.querySelector('.settings-category button[aria-label="Application Updates"]');if(button.getAttribute('aria-expanded')==='false')button.click();`,
      );
    }
    assert.equal(
      await execute(
        'return Array.from(document.querySelectorAll("label")).find(e=>e.textContent.includes("Automatically check for updates")).querySelector("input").checked',
      ),
      false,
    );
    evidence.preferencePersisted = true;
    await click('Check for updates');
    await eventually(
      () => execute('return !!document.querySelector(".app-update-banner")'),
      'Manual check while opted out',
    );
    // Call only check/download; never click Update now or invoke install during this smoke.
    await execute(
      'window.__updateSmoke={downloadVerified:false,events:[]};window.__TAURI_INTERNALS__.invoke("plugin:updater|check",{timeout:30000}).then(async update=>{if(!update)throw new Error("Expected newer release");const callbackId=window.__TAURI_INTERNALS__.transformCallback(packet=>{if(packet.message)window.__updateSmoke.events.push(packet.message);},false);try{const bytesRid=await window.__TAURI_INTERNALS__.invoke("plugin:updater|download",{rid:update.rid,onEvent:"__CHANNEL__:"+callbackId,timeout:180000});window.__updateSmoke.downloadVerified=true;await window.__TAURI_INTERNALS__.invoke("plugin:resources|close",{rid:bytesRid});await window.__TAURI_INTERNALS__.invoke("plugin:resources|close",{rid:update.rid});}finally{window.__TAURI_INTERNALS__.unregisterCallback(callbackId);}}).catch(error=>window.__updateSmoke.error=String(error));',
    );
    await eventually(
      () =>
        execute(
          'if(window.__updateSmoke.error)throw new Error(window.__updateSmoke.error);return window.__updateSmoke.downloadVerified',
        ),
      'Actual signed download',
    );
    evidence.signedDownloadVerified = true;
    assert.ok(await execute('return window.__updateSmoke.events.some(e=>e.event==="Progress")'));
    assert.equal(
      (await invoke('get_snapshot')).state.commanders['DEMO:Live'].system.StarSystem,
      'Sol',
    );
    evidence.journalStateUnchanged = true;
    writeFileSync(
      'docs/app-updates-verification.json',
      JSON.stringify({ ...evidence, verifiedAt: new Date().toISOString() }, null, 2) + '\n',
    );
    console.log(
      'Native updater verified: real version detection, release notes, portrait/wide notice, preference persistence and signature-verified download. Installation deliberately not executed.',
    );
  }
} catch (error) {
  console.error(error.message);
  if (session)
    try {
      console.error((await execute('return document.body.innerText')).slice(0, 2500));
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
