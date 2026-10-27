import { spawn, spawnSync } from 'node:child_process';
import { appendFileSync, readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import assert from 'node:assert/strict';
import { powerplaySnapshot } from '../tests/powerplay-fixture.mjs';
const portraitMedia = JSON.parse(readFileSync('data/powerplay-media.json', 'utf8'));
// Synthetic journals only, using actual packaged Tauri IPC, SQLite and Windows screenshots.
const app = resolve(
  process.env.POWERPLAY_TEST_APP || '.tools/preview/FrameShift-Command-Preview.exe',
);
const root = resolve('.tools/powerplay/native-' + Date.now()),
  journals = resolve(root, 'journals'),
  shots = resolve('.tools/powerplay/native/screenshots');
mkdirSync(journals, { recursive: true });
mkdirSync(shots, { recursive: true });
const journal = resolve(journals, 'Journal.SyntheticPowerplay.log');
let tick = 0;
const append = (e) =>
  appendFileSync(
    journal,
    JSON.stringify({ timestamp: new Date(Date.now() + tick++).toISOString(), ...e }) + '\n',
  );
append({ event: 'Fileheader', gameversion: '4.4', Odyssey: true });
append({
  event: 'LoadGame',
  FID: 'POWERPLAY-SECOND',
  Commander: 'SECOND SYNTHETIC POWERPLAY QA',
  Credits: 100,
});
append({ event: 'PowerplayLeave', Power: 'Aisling Duval' });
append({
  event: 'LoadGame',
  FID: 'POWERPLAY-QA',
  Commander: 'SYNTHETIC POWERPLAY QA',
  Ship: 'Krait_MkII',
  ShipID: 1,
  Credits: 1000000,
});
for (let i = 0; i < 1000; i++)
  append({
    event: 'FSDJump',
    StarSystem: `Synthetic History ${i}`,
    StarPos: [1000 + i, 0, 0],
    SystemAddress: 10000 + i,
  });
const fixture = powerplaySnapshot(),
  seed = fixture.state.commanders[fixture.state.active];
for (const row of Object.values(seed.powerplay.systems))
  if (row.coords)
    append({
      event: 'FSDJump',
      StarSystem: row.name,
      StarPos: row.coords,
      SystemAddress: Number(row.id),
      ControllingPower: row.power,
      PowerplayState: row.state,
      PowerplayStateControlProgress: row.control_progress,
      PowerplayStateReinforcement: row.reinforcement,
      PowerplayStateUndermining: row.undermining,
      Powers: row.powers,
      timestamp: row.observed_at,
    });
append({
  event: 'Location',
  StarSystem: 'Synthetic Anchor',
  StarPos: [0, 0, 0],
  SystemAddress: 1,
  ControllingPower: 'Aisling Duval',
  PowerplayState: 'Stronghold',
  PowerplayStateControlProgress: 0.4,
  PowerplayStateReinforcement: 1234,
  PowerplayStateUndermining: 0,
});
append({
  event: 'Scan',
  SystemAddress: 1,
  BodyID: 1,
  BodyName: 'Synthetic Anchor 1',
  PlanetClass: 'Rocky body',
  Landable: true,
  Radius: 1000000,
  SurfaceTemperature: 200,
});
append({
  event: 'SAASignalsFound',
  SystemAddress: 1,
  BodyID: 1,
  BodyName: 'Synthetic Anchor 1',
  Signals: [{ Type: '$SAA_SignalType_Biological;', Type_Localised: 'Biological', Count: 2 }],
});
append({
  event: 'ScanOrganic',
  ScanType: 'Log',
  SystemAddress: 1,
  Body: 1,
  Species: '$Codex_Ent_Stratum_07_Name;',
  Species_Localised: 'Stratum Tectonicas',
  Genus: '$Codex_Ent_Stratum_Genus_Name;',
});
append({ event: 'Powerplay', Power: 'Aisling Duval', Rank: 34, Merits: 247000 });
for (let i = 1; i <= 300; i++)
  append({
    event: 'PowerplayMerits',
    Power: 'Aisling Duval',
    TotalMerits: 247000 + i * 10,
    MeritsGained: 50,
  });
append({
  event: 'PowerplayCollect',
  Power: 'Aisling Duval',
  Type: 'Synthetic test commodity',
  Count: 100,
});
append({
  event: 'PowerplayDeliver',
  Power: 'Aisling Duval',
  Type: 'Synthetic test commodity',
  Count: 100,
});
const original = readFileSync(journal);
const driver = spawn(
  process.env.TAURI_DRIVER || 'tauri-driver.exe',
  [
    '--port',
    '4497',
    '--native-port',
    '4498',
    '--native-driver',
    process.env.EDGE_DRIVER || 'msedgedriver.exe',
  ],
  {
    windowsHide: true,
    env: {
      ...process.env,
      FRAMESHIFT_PREVIEW_DATA_DIR: root,
      FRAMESHIFT_DATA_DIR: resolve(root, 'production-must-not-be-used'),
      WEBVIEW2_USER_DATA_FOLDER: resolve(root, 'webview'),
    },
  },
);
let session,
  logs = '';
driver.stdout.on('data', (b) => (logs += b));
driver.stderr.on('data', (b) => (logs += b));
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
async function request(method, path, body) {
  const r = await fetch('http://127.0.0.1:4497' + path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body == null ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(60000),
  });
  const data = await r.json();
  if (!r.ok || data.value?.error) throw Error(JSON.stringify(data));
  return data.value;
}
const execute = (script, args = []) =>
  request('POST', `/session/${session}/execute/sync`, { script, args });
async function invoke(name, args = {}) {
  const r = await request('POST', `/session/${session}/execute/async`, {
    script:
      'const done=arguments[arguments.length-1];window.__TAURI_INTERNALS__.invoke(arguments[0],arguments[1]).then(value=>done({value}),error=>done({error:String(error)}));',
    args: [name, args],
  });
  if (r.error) throw Error(r.error);
  return r.value;
}
async function eventually(check, label, timeout = 45000) {
  const end = Date.now() + timeout;
  let last;
  while (Date.now() < end) {
    try {
      if (await check()) return;
    } catch (e) {
      last = e;
    }
    await pause(150);
  }
  throw Error(label + ': ' + (last?.message ?? 'timeout'));
}
const has = (text) => execute('return document.body.innerText.includes(arguments[0])', [text]);
async function click(label, selector = 'button') {
  const element = await execute(
    'const e=Array.from(document.querySelectorAll(arguments[1])).find(e=>e.textContent.trim()===arguments[0]||e.getAttribute("aria-label")===arguments[0]);if(!e)throw Error("Missing "+arguments[0]);e.scrollIntoView({block:"center",inline:"nearest"});return e;',
    [label, selector],
  );
  await request(
    'POST',
    `/session/${session}/element/${element['element-6066-11e4-a52e-4f735466cecf']}/click`,
    {},
  );
}
const value = (label, value) =>
  execute(
    'const e=document.querySelector(`[aria-label="${arguments[0]}"]`);if(!e)throw Error("Missing "+arguments[0]);Object.getOwnPropertyDescriptor(e instanceof HTMLSelectElement?HTMLSelectElement.prototype:e instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,"value").set.call(e,String(arguments[1]));e.dispatchEvent(new Event("input",{bubbles:true}));e.dispatchEvent(new Event("change",{bubbles:true}));',
    [label, value],
  );
const mode = (name) => value('System Search workflow', name);
const checks = [],
  tabSwitches = [],
  measurements = [];
async function start() {
  session = (
    await request('POST', '/session', {
      capabilities: {
        alwaysMatch: {
          'tauri:options': {
            application: app,
            webviewOptions: { userDataFolder: resolve(root, 'webview') },
          },
        },
      },
    })
  ).sessionId;
  await eventually(
    () => execute('return !!window.__TAURI_INTERNALS__&&!!document.querySelector("nav")'),
    'Startup',
  );
}
async function stop() {
  if (session) {
    await request('DELETE', `/session/${session}`);
    session = undefined;
  }
}
async function paint() {
  await request('POST', `/session/${session}/execute/async`, {
    script:
      'const done=arguments[arguments.length-1];Promise.all(Array.from(document.querySelectorAll(".sys-console img")).map(e=>e.decode().catch(()=>{}))).then(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))));',
    args: [],
  });
}
async function resize(width, height, name) {
  const args = [
    '-NoProfile',
    '-ExecutionPolicy',
    'Bypass',
    '-File',
    resolve('scripts/preview-window.ps1'),
    '-Executable',
    app,
    '-Width',
    String(width),
    '-Height',
    String(height),
  ];
  const r = spawnSync('powershell.exe', args, { encoding: 'utf8', windowsHide: true });
  if (r.status) throw Error(r.stderr);
  await pause(180);
  await paint();
  const geometry = await execute(
    'return {width:innerWidth,height:innerHeight,overflow:document.documentElement.scrollWidth>innerWidth}',
  );
  if (geometry.overflow) {
    const offenders = await execute(
      'return Array.from(document.querySelectorAll("body *")).map(e=>({tag:e.tagName,cls:e.className,left:e.getBoundingClientRect().left,right:e.getBoundingClientRect().right})).filter(r=>r.right>innerWidth+1||r.left< -1).slice(0,12)',
    );
    throw Error(`${name} ${width} overflow: ${JSON.stringify(offenders)}`);
  }
  const modal = await execute(
    'const d=document.querySelector("dialog[open]");if(!d)return null;const r=d.getBoundingClientRect(),f=d.querySelector("footer")?.getBoundingClientRect();return {centered:Math.abs(r.x+r.width/2-document.documentElement.clientWidth/2)<2&&Math.abs(r.y+r.height/2-innerHeight/2)<2,footerVisible:!f||f.bottom<=innerHeight,within:r.left>=0&&r.right<=innerWidth}',
  );
  if (modal) {
    assert.ok(modal.centered);
    assert.ok(modal.footerVisible);
    assert.ok(modal.within);
  }
  if (name) {
    await execute('window.scrollTo(0,0);document.querySelector(".workspace main")?.scrollTo(0,0)');
    await pause(80);
    const s = spawnSync(
      'powershell.exe',
      [
        '-NoProfile',
        '-ExecutionPolicy',
        'Bypass',
        '-File',
        resolve('scripts/preview-window.ps1'),
        '-Executable',
        app,
        '-Screenshot',
        resolve(shots, `${name}-${width}x${height}.png`),
      ],
      { encoding: 'utf8', windowsHide: true },
    );
    if (s.status) throw Error(s.stderr);
  }
  measurements.push({
    view: name,
    requestedOuter: { width, height },
    nativeBounds: JSON.parse(r.stdout),
    client: geometry,
    modal,
  });
}
async function capture(name) {
  for (const [w, h] of [
    [1200, 960],
    [1080, 960],
    [1920, 1080],
  ])
    await resize(w, h, name);
  await resize(1200, 960);
}

try {
  await eventually(() => fetch('http://127.0.0.1:4497/status').then((r) => r.ok), 'Driver');
  await start();
  console.log('Native preview started');
  const info = await invoke('get_build_info');
  assert.equal(
    info.version,
    JSON.parse(readFileSync('src-tauri/tauri.preview.conf.json', 'utf8')).version,
  );
  assert.equal(info.identifier, 'com.frameshift.command.preview');
  assert.equal(info.updatesEnabled, false);
  await click('Powerplay');
  await eventually(() => has('Pledge unknown'), 'No journal state');
  await resize(1200, 960, 'No-Journal');
  await invoke('set_preference', { key: 'spansh_opt_in', value: false });
  await invoke('set_preference', { key: 'external_opt_in', value: false });
  await invoke('connect_journal', { directory: journals });
  await eventually(
    () =>
      invoke('get_snapshot').then(
        (s) =>
          s.connection.status === 'Watching' &&
          s.state.commanders['POWERPLAY-QA:Live']?.powerplay.merits === 250000,
      ),
    'Journal import',
  );
  const snapshot = await invoke('get_snapshot'),
    p = snapshot.state.commanders['POWERPLAY-QA:Live'].powerplay;
  assert.equal(p.observed_change, 3000);
  assert.equal(p.rank, 34);
  assert.ok(
    Object.keys(snapshot.state.commanders['POWERPLAY-QA:Live'].explorer.organics).length > 0,
  );
  await click('Explorer');
  await eventually(() => has('Explorer & Exobiology'), 'Combined Explorer workspace');
  assert.ok(Object.keys(p.systems).length >= 1007);
  await click('Powerplay');
  await eventually(() => has('250,000'), 'My Power');
  console.log('Journal import and exact merit balance passed');
  if (process.env.POWERPLAY_PORTRAITS_ONLY === '1') {
    const portraits = [];
    for (const portrait of portraitMedia.portraits) {
      append({ event: 'Powerplay', Power: portrait.name, Rank: 34, Merits: 250000 });
      await eventually(
        () =>
          execute(
            'const img=document.querySelector(".pp-pledge-identity img");return !!img&&img.getAttribute("src")===arguments[0]&&img.alt===arguments[1]&&img.complete&&img.naturalWidth>100',
            [portrait.local, `${portrait.name} portrait`],
          ),
        `${portrait.name} bundled portrait`,
      );
      portraits.push(portrait.name);
    }
    append({ event: 'Powerplay', Power: 'Aisling Duval', Rank: 34, Merits: 250000 });
    await eventually(
      () =>
        execute(
          'return document.querySelector(".pp-pledge-identity img")?.alt==="Aisling Duval portrait"',
        ),
      'Primary pledge restored',
    );
    await resize(1080, 960, 'Portrait-Pledge');
    await value('Commander profile', 'POWERPLAY-SECOND:Live');
    await eventually(
      () =>
        execute(
          'return !!document.querySelector(".pp-pledge-identity")&&!document.querySelector(".pp-pledge-identity img")',
        ),
      'Unpledged Commander fallback',
    );
    await value('Commander profile', 'POWERPLAY-QA:Live');
    await eventually(
      () =>
        execute(
          'return document.querySelector(".pp-pledge-identity img")?.alt==="Aisling Duval portrait"',
        ),
      'Commander portrait restored',
    );
    for (const [width, height] of [
      [1920, 1080],
      [1080, 960],
      [760, 1000],
      [560, 600],
    ])
      await resize(width, height, 'Portrait-layout');
    const beforeRestart = readFileSync(journal);
    await stop();
    await pause(1000);
    await start();
    await click('Powerplay');
    await eventually(
      () =>
        execute(
          'return document.querySelector(".pp-pledge-identity img")?.alt==="Aisling Duval portrait"',
        ),
      'Portrait restored after restart',
    );
    assert.ok(readFileSync(journal).equals(beforeRestart));
    assert.ok(beforeRestart.subarray(0, original.length).equals(original));
    assert.equal(existsSync(resolve(root, 'production-must-not-be-used')), false);
    const report = {
      version: info.version,
      identity: info.identifier,
      passed: true,
      portraits,
      commanderSwitch: true,
      unpledgedFallback: true,
      restart: true,
      journalsReadOnly: true,
      productionPathUnused: true,
      updatesDisabled: true,
      measurements,
      verifiedAt: new Date().toISOString(),
    };
    writeFileSync(
      'docs/powerplay-portraits-native-verification.json',
      JSON.stringify(report, null, 2) + '\n',
    );
    writeFileSync(
      resolve(root, 'report.json'),
      JSON.stringify({ ...report, root }, null, 2) + '\n',
    );
    console.log(
      JSON.stringify({
        passed: true,
        version: info.version,
        portraits: portraits.length,
        measurements: measurements.length,
        root,
      }),
    );
  } else {
    await capture('My-Power');
    await click('View all / filter');
    await eventually(
      () => execute('return !!document.querySelector("dialog[open]")'),
      'History modal',
    );
    const history = await invoke('powerplay_history', {
      commander: 'POWERPLAY-QA:Live',
      filters: { event: 'PowerplayMerits' },
    });
    assert.equal(history.count, 300);
    assert.equal(history.rows.length, 50);
    assert.equal(history.rows[0].delta, 10);
    assert.equal(history.rows[0].system, null);
    await click('Close Powerplay merit history');
    for (const view of ['Systems', 'Targets', 'Strategy']) {
      await click(view);
      await eventually(
        () =>
          execute(
            'return document.querySelector(`[aria-label="Powerplay workspace views"] button[aria-pressed="true"]`)?.textContent===arguments[0]',
            [view],
          ),
        view,
      );
      await capture(view);
      console.log(`Captured ${view}`);
    }
    await click('Systems');
    await click('Full intelligence');
    await resize(1200, 960, 'System-Detail-Modal');
    await click('Close Powerplay system intelligence');
    await click('Save target');
    await click('Targets');
    await value('Powerplay target type', 'Saved');
    await click('Search targets');
    await eventually(
      () => execute('return !!document.querySelector(`[aria-label="Target notes"]`)'),
      'Saved target',
    );
    await value('Target notes', 'SYNTHETIC persistent Powerplay plan');
    await value('Saved target priority', 'High');
    await click('Save notes');
    await eventually(() => has('Notes saved locally.'), 'Notes persisted');
    console.log('Saved target notes persisted');
    await capture('Saved-Target');
    const pref = await invoke('get_preference', {
      key: 'powerplay_workspace:live:POWERPLAY-QA:Live',
    });
    assert.equal(pref.targets[0].note, 'SYNTHETIC persistent Powerplay plan');
    await resize(1200, 960, 'No-External-Provider');
    append({
      event: 'FSDJump',
      StarSystem: 'Synthetic Rival',
      SystemAddress: 5,
      StarPos: [40, 0, 0],
      ControllingPower: 'Jerome Archer',
      PowerplayState: 'Fortified',
    });
    append({
      event: 'PowerplayMerits',
      Power: 'Aisling Duval',
      TotalMerits: 250100,
      MeritsGained: 999,
    });
    await eventually(
      () =>
        invoke('get_snapshot').then(
          (s) => s.state.commanders['POWERPLAY-QA:Live'].powerplay.merits === 250100,
        ),
      'Live merit update',
    );
    const current = (await invoke('get_snapshot')).state.commanders['POWERPLAY-QA:Live'];
    assert.equal(current.powerplay.power, 'Aisling Duval');
    assert.equal(current.powerplay.systems['5'].power, 'Jerome Archer');
    assert.equal(current.powerplay.observed_change, 3100);
    await assert.rejects(
      () => invoke('set_powerplay_workspace', { scope: 'live:POWERPLAY-UNKNOWN:Live', value: {} }),
      /Unknown Commander/,
    );
    await value('Commander profile', 'POWERPLAY-SECOND:Live');
    await click('Powerplay');
    await eventually(() => has('Not pledged'), 'No pledge profile');
    await resize(1200, 960, 'No-Pledge');
    await value('Commander profile', 'POWERPLAY-QA:Live');
    await eventually(
      () =>
        execute(
          'return document.querySelector(`[aria-label="Target notes"]`)?.value===arguments[0]',
          ['SYNTHETIC persistent Powerplay plan'],
        ),
      'Target scope restored',
    );
    await invoke('start_demo');
    await assert.rejects(
      () =>
        invoke('set_powerplay_workspace', {
          scope: 'live:POWERPLAY-QA:Live',
          value: { targets: [] },
        }),
      /mode changed/,
    );
    await assert.rejects(
      () => invoke('powerplay_history', { commander: 'POWERPLAY-QA:Live', filters: {} }),
      /Select a recorded/,
    );
    await invoke('connect_journal', { directory: journals });
    await value('Commander profile', 'POWERPLAY-QA:Live');
    await click('Powerplay');
    await eventually(
      () =>
        execute(
          'return document.querySelector(`[aria-label="Target notes"]`)?.value===arguments[0]',
          ['SYNTHETIC persistent Powerplay plan'],
        ),
      'Replay return',
    );
    const beforeRestart = readFileSync(journal);
    await stop();
    await pause(1600);
    await start();
    await click('Powerplay');
    await eventually(
      () =>
        execute(
          'return document.querySelector(`[aria-label="Target notes"]`)?.value===arguments[0]',
          ['SYNTHETIC persistent Powerplay plan'],
        ),
      'Restart persistence',
    );
    assert.ok(readFileSync(journal).equals(beforeRestart));
    assert.ok(beforeRestart.subarray(0, original.length).equals(original));
    assert.equal(existsSync(resolve(root, 'production-must-not-be-used')), false);
    console.log('Journal updates, restart, profile and replay isolation passed');
    for (const [width, height] of [
      [1920, 1080],
      [1600, 900],
      [1366, 768],
      [1200, 960],
      [1080, 960],
      [900, 900],
      [760, 1000],
      [560, 600],
    ]) {
      for (const view of ['My Power', 'Systems', 'Targets', 'Strategy']) {
        await click(view);
        await resize(width, height, `${view.replaceAll(' ', '-')}-layout`);
      }
      console.log(`Native ${width}x${height}: four views fit`);
    }
    const db = new DatabaseSync(resolve(root, 'frameshift.sqlite'), { readOnly: true });
    assert.ok(db.prepare('SELECT count(*) n FROM powerplay_activity').get().n >= 304);
    db.close();
    assert.equal(
      (await invoke('get_snapshot')).state.commanders['POWERPLAY-QA:Live'].powerplay.merits,
      250100,
    );
    assert.ok(
      Object.keys(
        (await invoke('get_snapshot')).state.commanders['POWERPLAY-QA:Live'].explorer.organics,
      ).length > 0,
    );
    checks.push(
      'Combined Explorer/Exobiology and Powerplay operate on the same profile and survive restart',
      'Packaged preview identity, isolated data and disabled production updater',
      '1000-system and 300-merit-event journal import, exact balance reconciliation and indexed paged history',
      'Four native views, detail modal, saved target, no-pledge/no-journal/provider states and all requested outer window sizes',
      'Live merits and system controller update without changing pledge',
      'Profile/replay guards, notes and selected view after restart, unchanged journal bytes and unused production path',
    );
    const report = {
      version: info.version,
      identity: info.identifier,
      checks,
      measurements,
      verifiedAt: new Date().toISOString(),
    };
    writeFileSync(
      'docs/powerplay-native-verification.json',
      JSON.stringify(report, null, 2) + '\n',
    );
    writeFileSync(resolve(root, 'report.json'), JSON.stringify({ ...report, root }, null, 2));
    console.log(
      JSON.stringify({
        version: report.version,
        identity: report.identity,
        checks,
        nativeMeasurements: measurements.length,
        root,
      }),
    );
  }
} catch (e) {
  console.error(e.stack);
  console.error(logs.slice(-1600));
  process.exitCode = 1;
} finally {
  try {
    await stop();
  } catch {}
  driver.kill();
}
