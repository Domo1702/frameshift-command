import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
// Isolated synthetic journals, SQLite and WebView storage. No installer is invoked.
const app = resolve('src-tauri/target/release/frameshift-command.exe');
const dataDir = resolve('.tools/arrival-banner-' + Date.now());
const journals = resolve(dataDir, 'journals');
mkdirSync(journals, { recursive: true });
writeFileSync(
  resolve(journals, 'Journal.2026-10-12T120000.01.log'),
  readFileSync('fixtures/demo.jsonl', 'utf8')
    .trim()
    .split(/\r?\n/)
    .map((line) => {
      const event = JSON.parse(line);
      if (event.event === 'Location') event.SystemFaction = { Name: "Aisling's Angels" };
      return JSON.stringify(event);
    })
    .join('\n') + '\n',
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
const text = (selector) =>
  execute('return document.querySelector(arguments[0])?.innerText || ""', [selector]);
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
    () => execute('return document.querySelector(".system-name")?.textContent==="Sol"'),
    'Imported commander',
  );
  append({
    event: 'LoadGame',
    FID: 'DEMO',
    Commander: 'HAJDEK',
    Credits: 1000,
    Ship: 'sidewinder',
    ShipID: 1,
    Odyssey: true,
  });
  append({ event: 'MarketSell', TotalSale: 200 });
  await eventually(
    async () => (await text('.banner-commander')).includes('1,200 Cr'),
    'Credit increase',
  );
  append({ event: 'PayFines', Amount: 100 });
  await eventually(
    async () => (await text('.banner-commander')).includes('1,100 Cr'),
    'Credit decrease',
  );
  append({ event: 'CarrierBankTransfer', PlayerBalance: 0 });
  append({ event: 'Docked', StationName: 'i Sola Ring', StationType: 'Ocellus' });
  await eventually(
    async () => (await text('.banner-commander span')) === '0 Cr',
    'Absolute zero balance',
  );
  append({
    event: 'Loadout',
    Ship: 'sidewinder',
    ShipID: 1,
    ShipName: 'Test ship',
    MaxJumpRange: 25.5,
    UnladenMass: 50,
    Modules: [
      { Slot: 'FrameShiftDrive', Item: 'int_hyperdrive_size2_class5', On: true },
      {
        Slot: 'SmallHardpoint1',
        Item: 'hpt_beamlaser_fixed_small',
        On: true,
        Engineering: {
          BlueprintName: 'Weapon_Efficient',
          Level: 5,
          Modifiers: [{ Label: 'DamagePerSecond', Value: 30.4 }],
        },
      },
      {
        Slot: 'Slot01_Size1',
        Item: 'int_shieldgenerator_size1_class1',
        On: true,
        Engineering: {
          BlueprintName: 'ShieldGenerator_Reinforced',
          Level: 5,
          ExperimentalEffect: 'special_shield_health',
          Modifiers: [{ Label: 'ShieldGenStrength', Value: 120, OriginalValue: 80 }],
        },
      },
      {
        Slot: 'TinyHardpoint1',
        Item: 'hpt_shieldbooster_size0_class5',
        On: true,
        Engineering: {
          BlueprintName: 'ShieldBooster_Thermic',
          Level: 5,
          Modifiers: [{ Label: 'DefenceModifierShieldMultiplier', Value: 26 }],
        },
      },
    ],
  });
  append({ event: 'Status', Fuel: { FuelMain: 2, FuelReservoir: 0.1 }, Cargo: 0, Flags: 1 << 24 });
  await eventually(
    async () =>
      (await text('.banner-ship-stats')).includes('30.4') &&
      (await text('.banner-ship-stats')).includes('60.5 MJ'),
    'Actual engineered readings',
  );
  assert.equal(
    await execute(
      'return document.querySelector(".banner-ship-stats div").title.startsWith("Current unboosted")',
    ),
    true,
  );
  const light = await execute('return document.querySelector(".banner-ship-stats dd").textContent');
  append({ event: 'Status', Fuel: { FuelMain: 2, FuelReservoir: 0.1 }, Cargo: 20, Flags: 1 << 24 });
  await eventually(
    async () =>
      (await execute('return document.querySelector(".banner-ship-stats dd").textContent')) !==
      light,
    'Current cargo changes range',
  );
  for (const [width, height, baseline] of [
    [1440, 1000, 347.828125],
    [1080, 1920, 358.015625],
    [760, 1400, 624.890625],
    [560, 1000, 624.890625],
  ]) {
    await request('POST', '/session/' + session + '/window/rect', { width, height });
    await execute(
      'for(let el=document.querySelector(".command-system-banner");el;el=el.parentElement)el.scrollTop=0;window.scrollTo(0,0)',
    );
    const bounds = await execute(
      'const b=document.querySelector(".command-system-banner"),r=b.getBoundingClientRect(),station=b.querySelector(".command-station"),s=station.getBoundingClientRect();return {height:r.height,overflow:document.documentElement.scrollWidth>innerWidth,statsFit:Array.from(b.querySelectorAll(".banner-ship-stats dd")).every(e=>{const s=e.getBoundingClientRect();return s.left>=r.left&&s.right<=r.right}),nameVisible:b.innerText.includes("CMDR HAJDEK"),creditsVisible:b.innerText.includes("0 Cr"),stationVisible:station.innerText.includes("i Sola Ring")&&station.innerText.includes("Ocellus"),stationFits:s.left>=r.left&&s.right<=r.right&&s.bottom<=r.bottom,stationBackground:getComputedStyle(station).backgroundImage.includes("station-strip.png"),stationAlignedToFaction:Math.abs(s.right-b.querySelector(".controlling-faction-name").getBoundingClientRect().right)<=1,stationTypeAbove:station.querySelector("small").getBoundingClientRect().bottom<=station.querySelector("strong").getBoundingClientRect().top};',
    );
    assert.equal(bounds.overflow, false);
    assert.equal(bounds.statsFit, true);
    assert.equal(bounds.nameVisible, true);
    assert.equal(bounds.creditsVisible, true);
    assert.equal(bounds.stationVisible, true);
    assert.equal(bounds.stationFits, true);
    assert.equal(bounds.stationBackground, true);
    assert.equal(bounds.stationAlignedToFaction, true);
    assert.equal(bounds.stationTypeAbove, true);
    assert.ok(
      bounds.height / baseline <= 0.76,
      JSON.stringify({ width, height, baseline, ...bounds }),
    );
    measurements.push({ width, height, baseline, ...bounds });
    if (width === 1440 || width === 1080)
      await screenshot('desktop-compact-banner-' + width + '.png');
  }
  const systemBefore = (await invoke('get_snapshot')).state.commanders['DEMO:Live'].system;
  append({
    ...systemBefore,
    event: 'Location',
    SystemFaction: { Name: 'Karama Independent Assembly' },
  });
  await eventually(
    async () => (await text('.controlling-faction-name')) === 'Karama Independent Assembly',
    'Controlling faction update',
  );
  const aligned = () =>
    execute(
      'return Math.abs(document.querySelector(".command-station").getBoundingClientRect().right-document.querySelector(".controlling-faction-name").getBoundingClientRect().right)<=1',
    );
  await eventually(aligned, 'Station edge follows changed faction');
  await execute(
    'document.querySelector(".command-system-summary").style.setProperty("--command-text","20px")',
  );
  await eventually(aligned, 'Station edge follows font size');
  await execute(
    'document.querySelector(".command-system-summary").style.removeProperty("--command-text")',
  );
  append({ ...systemBefore, event: 'Location' });
  await eventually(
    async () => (await text('.controlling-faction-name')) === "Aisling's Angels",
    'Original faction restored',
  );
  await eventually(aligned, 'Station edge restored');
  await request('POST', '/session/' + session + '/window/rect', { width: 1440, height: 1000 });
  await click('Materials', 'nav button');
  await execute(
    'document.querySelector("input").focus();window.noticeHistory=[];let last="";new MutationObserver(()=>{const title=document.querySelector(".arrival-compact-content h2")?.textContent||"";if(title!==last){window.noticeHistory.push({title,time:Date.now()});last=title;}}).observe(document.body,{subtree:true,childList:true});',
  );
  append({
    event: 'FSDJump',
    StarSystem: 'Sirius',
    SystemAddress: 2,
    StarPos: [8, 0, 0],
    SystemAllegiance: 'Federation',
    Factions: [{ Name: 'Federal faction', Allegiance: 'Federation', FactionState: 'None' }],
  });
  await eventually(
    async () => (await text('.arrival-alert-card')).includes('Potential HGE materials'),
    'Immediate prediction without scan',
  );
  const focus = await execute('return document.activeElement.tagName');
  assert.equal(focus, 'INPUT');
  await screenshot('desktop-hge-potential-notice.png');
  append({
    event: 'Scan',
    SystemAddress: 2,
    BodyName: 'Sirius 1',
    ReserveLevel: 'PristineResources',
    Rings: [{ Name: 'Sirius 1 A Ring', RingClass: 'eRingClass_Metallic' }],
  });
  append({
    event: 'SAASignalsFound',
    SystemAddress: 2,
    BodyName: 'Sirius 1 A Ring',
    Signals: [{ Type: 'Platinum', Count: 2 }],
  });
  await eventually(
    async () => (await text('.arrival-alert-card')).includes('Pristine hotspot confirmed'),
    'Queued mapped pristine notice',
  );
  await screenshot('desktop-pristine-mining-notice.png');
  await eventually(
    () => execute('return !document.querySelector(".arrival-alert-card")'),
    'Dismissal',
  );
  const history = await execute('return window.noticeHistory');
  for (const title of ['Potential HGE materials', 'Pristine hotspot confirmed']) {
    const i = history.findIndex((h) => h.title === title);
    assert.ok(i >= 0);
    const duration = history[i + 1].time - history[i].time;
    assert.ok(duration >= 2900 && duration < 3400, JSON.stringify({ title, duration, history }));
  }
  append({ event: 'Status', Fuel: { FuelMain: 1, FuelReservoir: 0.1 }, Cargo: 20, Flags: 1 << 24 });
  await pause(250);
  assert.equal(await execute('return !!document.querySelector(".arrival-alert-card")'), false);
  await request('POST', '/session/' + session + '/refresh', {});
  await eventually(() => execute('return !!document.querySelector("nav")'), 'Reload');
  assert.equal((await invoke('get_snapshot')).state.commanders['DEMO:Live'].credits, 0);
  writeFileSync(
    'docs/arrival-banner-verification.json',
    JSON.stringify(
      {
        version: JSON.parse(readFileSync('package.json', 'utf8')).version,
        verifiedAt: new Date().toISOString(),
        isolatedData: true,
        measurements,
        noticeHistory: history,
        assertions: [
          'Live credit increases/decreases and zero balance',
          'Actual engineered DPS and shield modifiers',
          'Current range responds to cargo',
          'Approximately 25 percent shorter banner across orientations',
          'Station bar ends at the controlling faction name with station type above and artwork retained',
          'Station edge follows journal faction and font-size changes',
          'Immediate journal-only HGE prediction without scan',
          'Mapped pristine hotspot queues separately',
          'Each notice closes after three seconds',
          'No focus theft, repeat alert or startup replay',
          'Credit balance survives reload',
        ],
      },
      null,
      2,
    ) + '\n',
  );
  console.log(
    'Native compact banner, actual loadout readings and three-second arrival notices verified.',
  );
} catch (error) {
  console.error(error.message);
  if (session)
    try {
      console.error((await execute('return document.body.innerText')).slice(0, 1800));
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
