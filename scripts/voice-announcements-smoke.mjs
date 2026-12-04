// Native Preview acceptance. Synthetic journals and isolated data only.
// Plays short Windows SAPI announcements at low application volume; never changes Windows routing.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const notificationStyleQA = process.env.NOTIFICATION_STYLE_QA === '1';
const neuralMode = process.env.VOICE_NEURAL === '1';
const root = resolve('.tools/voice-phase12/native-' + Date.now()),
  journals = resolve(root, 'journals');
fs.mkdirSync(journals, { recursive: true });
const file = resolve(journals, 'Journal.SyntheticVoice.log'),
  old = new Date(Date.now() - 3_600_000).toISOString();
const initial = [
  { event: 'Fileheader', Odyssey: true, gameversion: '4.0' },
  {
    event: 'LoadGame',
    FID: 'VOICE-OTHER',
    Commander: 'SYNTHETIC SECOND COMMANDER',
    Ship: 'SideWinder',
    ShipID: 1,
  },
  { event: 'Location', StarSystem: 'Synthetic Other', SystemAddress: 9, StarPos: [9, 0, 0] },
  {
    event: 'LoadGame',
    FID: 'VOICE-QA',
    Commander: 'SYNTHETIC VOICE QA',
    Ship: 'Krait_MkII',
    ShipID: 1,
    Credits: 123456789,
  },
  { event: 'Location', StarSystem: 'Synthetic Alpha', SystemAddress: 1, StarPos: [0, 0, 0] },
  {
    event: 'Scan',
    BodyID: 0,
    SystemAddress: 1,
    BodyName: 'Synthetic Alpha',
    StarType: 'F',
    StellarMass: 1,
  },
  {
    event: 'Scan',
    BodyID: 1,
    SystemAddress: 1,
    BodyName: 'Synthetic Alpha 1',
    PlanetClass: 'High metal content body',
    Landable: true,
    Atmosphere: 'Thin carbon dioxide atmosphere',
    AtmosphereType: 'CarbonDioxide',
    SurfaceTemperature: 190,
    SurfaceGravity: 2,
    SurfacePressure: 100,
    Volcanism: 'No volcanism',
    Radius: 1000000,
    MassEM: 0.5,
  },
];
fs.writeFileSync(
  file,
  initial.map((e) => JSON.stringify({ timestamp: old, ...e })).join('\n') + '\n',
);
const append = (e) =>
  fs.appendFileSync(file, JSON.stringify({ timestamp: new Date().toISOString(), ...e }) + '\n');
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const driver = spawn(
  process.env.TAURI_DRIVER || 'F:\\AI Tools\\Creator\\.tools\\cargo\\bin\\tauri-driver.exe',
  [
    '--port',
    '4497',
    '--native-port',
    '4498',
    '--native-driver',
    process.env.EDGE_DRIVER || resolve('.tools/edgedriver-156/msedgedriver.exe'),
  ],
  {
    windowsHide: true,
    env: {
      ...process.env,
      FRAMESHIFT_PREVIEW_DATA_DIR: root,
      WEBVIEW2_USER_DATA_FOLDER: resolve(root, 'webview'),
    },
  },
);
let session,
  logs = '',
  latest,
  settings;
driver.stdout.on('data', (b) => (logs += b));
driver.stderr.on('data', (b) => (logs += b));
const report = {
  passed: false,
  syntheticData: true,
  installerExecuted: false,
  physicalAudioVerified: false,
  actualGameForegroundVerified: false,
  checks: {},
  playback: [],
};
async function request(method, path, body, timeout = 20000) {
  const r = await fetch('http://127.0.0.1:4497' + path, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body == null ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(timeout),
  });
  const d = await r.json();
  if (!r.ok || d.value?.error) throw Error(JSON.stringify(d));
  return d.value;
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
const status = async () => (latest = await invoke('voice_status'));
async function until(fn, label, timeout = 25000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await fn()) return;
    await pause(50);
  }
  throw Error(label + ' timed out: ' + JSON.stringify(latest));
}
async function open() {
  session = (
    await request('POST', '/session', {
      capabilities: {
        alwaysMatch: {
          'tauri:options': {
            application: resolve(
              process.env.VOICE_TEST_APP || '.tools/preview/FrameShift-Command-Preview.exe',
            ),
            webviewOptions: { userDataFolder: resolve(root, 'webview') },
          },
        },
      },
    })
  ).sessionId;
  await until(() => execute('return !!document.querySelector(".sidebar")'), 'application');
}
async function save(patch) {
  settings = { ...settings, ...patch };
  await invoke('voice_configure', { settings });
}
async function started(kind, after = Date.now() - 100, predicate = () => true) {
  let result;
  await until(async () => {
    const s = await status();
    result = s.results.find((r) => r.kind === kind && r.status === 'started' && r.at >= after);
    return result && predicate(s);
  }, kind + ' playback start');
  return result;
}
async function completed(result) {
  await until(
    async () =>
      (await status()).results.some((r) => r.id === result.id && r.status === 'completed'),
    'playback completion',
    30000,
  );
}
async function manual(category) {
  const at = Date.now();
  await invoke('voice_test', { category });
  const r = await started('manual-test', at);
  const s = await status();
  report.playback.push({ category, voice: s.active?.voice, status: 'started' });
  await completed(r);
  report.playback.at(-1).status = 'completed';
  return r;
}
async function captureNotificationStyle(name) {
  if (!notificationStyleQA) return;
  await until(
    () => execute('return !!document.querySelector(".unified-notice-layer .unified-notice")'),
    'native popup ' + name,
  );
  await pause(270);
  const detail = await execute(
    'const e=document.querySelector(".unified-notice-layer .unified-notice");return e&&{category:e.dataset.category,tone:e.dataset.tone,heading:getComputedStyle(e.querySelector("h2")).color,width:e.getBoundingClientRect().width,clipped:e.scrollWidth>e.clientWidth}',
  );
  assert.ok(detail);
  assert.equal(detail.heading, 'rgb(255, 255, 255)');
  assert.equal(detail.clipped, false);
  (report.notificationStyles ??= []).push({ name, ...detail });
  fs.mkdirSync('docs/screenshots/notification-reference', { recursive: true });
  fs.writeFileSync(
    `docs/screenshots/notification-reference/native-${name}.png`,
    Buffer.from(await request('GET', `/session/${session}/screenshot`), 'base64'),
  );
}
const organic = (stage, address = 1, variant = 'A') => ({
  event: 'ScanOrganic',
  ScanType: stage,
  Genus: '$Codex_Ent_Stratum_Genus_Name;',
  Species: '$Codex_Ent_Stratum_07_Name;',
  Species_Localised: 'Stratum Tectonicas',
  Variant: `$Codex_Ent_Stratum_07_${variant}_Name;`,
  Variant_Localised: `Stratum Tectonicas - Synthetic ${variant}`,
  SystemAddress: address,
  Body: 1,
});
try {
  await until(
    () =>
      fetch('http://127.0.0.1:4497/status')
        .then((r) => r.ok)
        .catch(() => false),
    'driver',
  );
  await open();
  if (notificationStyleQA)
    await request('POST', `/session/${session}/window/rect`, { width: 1080, height: 960 });
  report.application = await invoke('get_build_info');
  assert.equal(report.application.identifier, 'com.frameshift.command.preview');
  assert.equal(report.application.updatesEnabled, false);
  assert.equal(report.application.preview, true);
  await until(async () => (await status()).catalog.voices.length > 0, 'Windows voice discovery');
  settings = latest.settings;
  assert.equal(settings.enabled, false);
  report.catalog = latest.catalog;
  report.profiles = latest.profiles;
  await invoke('connect_journal', { directory: journals });
  await until(
    async () => (await invoke('get_snapshot')).connection.status === 'Watching',
    'journal import',
  );
  await pause(500);
  assert.equal((await status()).results.length, 0);
  report.checks.disabledByDefaultAndQuietImport = true;
  await save({ volume: 12, rate: 1 });
  for (const category of ['hge', 'exobiology', 'mining', 'other']) await manual(category);
  report.checks.allProfilePreviewsCompleted = true;
  const explicitVoice = latest.catalog.voices.at(-1);
  await save({
    profiles: {
      ...settings.profiles,
      exobiology: { ...settings.profiles.exobiology, voice: explicitVoice.id },
    },
  });
  await manual('exobiology');
  assert.equal(report.playback.at(-1).voice, explicitVoice.name);
  report.checks.explicitInstalledVoiceHonoured = true;
  await save({
    profiles: {
      ...settings.profiles,
      exobiology: { ...settings.profiles.exobiology, voice: 'SYNTHETIC-MISSING-VOICE' },
    },
  });
  await manual('exobiology');
  assert.ok((await status()).warning?.includes('unavailable'));
  report.checks.missingVoiceFallback = true;
  await save({ output: 'SYNTHETIC-MISSING-OUTPUT' });
  let at = Date.now();
  await invoke('voice_test', { category: 'other' });
  await until(
    async () => (await status()).results.some((r) => r.at >= at && r.status === 'failed'),
    'missing device error',
  );
  assert.ok(latest.error.includes('output is unavailable'));
  assert.equal(latest.active, null);
  report.checks.missingDeviceRefused = true;
  await save({
    output: '',
    profiles: { ...settings.profiles, exobiology: { ...settings.profiles.exobiology, voice: '' } },
  });
  if (latest.catalog.outputs.length) {
    await save({ output: latest.catalog.outputs[0].id });
    await manual('other');
    report.checks.explicitSapiOutput = latest.catalog.outputs[0].name;
    await save({ output: '' });
  }
  if (neuralMode) {
    const lib = () => invoke('voice_library_status');
    let l = await lib();
    assert.equal(l.installed, false);
    const before = structuredClone(settings);
    await invoke('voice_library_install');
    await invoke('voice_library_cancel');
    await until(async () => !(await lib()).busy, 'cancelled download cleanup');
    l = await lib();
    assert.equal(l.installed, false);
    assert.equal(l.present, false);
    assert.match(l.progress.phase, /Cancelled/);
    report.checks.neuralDownloadCancellation = true;
    const source = resolve('.tools/neural-voice/packs');
    const archives = [
      'sherpa-onnx-v1.13.8-win-x64-shared-MT-Release.tar.bz2',
      'sherpa-onnx-supertonic-3-tts-int8-2026-05-11.tar.bz2',
    ].map((n) => resolve(source, n));
    const corrupt = resolve(root, 'import');
    fs.mkdirSync(corrupt);
    const broken = resolve(corrupt, 'sherpa-onnx-v1.13.8-win-x64-shared-MT-Release.tar.bz2');
    const content = fs.readFileSync(archives[0]);
    content[100] ^= 1;
    fs.writeFileSync(broken, content);
    await invoke('voice_library_install', { archives: [broken, archives[1]] });
    await until(async () => !(await lib()).busy, 'corrupt import refusal');
    assert.match((await lib()).error, /SHA-256/);
    assert.equal((await lib()).present, false);
    report.checks.corruptImportRefused = true;
    const installStart = Date.now();
    await invoke('voice_library_install', { archives });
    await until(
      async () => {
        l = await lib();
        return !l.busy;
      },
      'trusted local import',
      120000,
    );
    assert.equal(l.installed, true, JSON.stringify(l));
    await until(
      async () =>
        (await status()).catalog.voices.filter((v) => v.id.startsWith('supertonic:')).length === 45,
      'Supertonic catalogue',
    );
    assert.deepEqual(latest.settings, before);
    report.checks.nativeVerifiedPackImport = {
      milliseconds: Date.now() - installStart,
      bytes: l.installedBytes,
    };
    report.checks.installDoesNotOverridePreferences = true;
    const ids = {
      hge: 'supertonic:GEORGE',
      exobiology: 'supertonic:EMMA',
      mining: 'supertonic:MICHAEL',
      other: 'supertonic:DANIEL',
    };
    await save({
      profiles: Object.fromEntries(
        Object.entries(ids).map(([category, voice]) => [
          category,
          { ...settings.profiles[category], voice, fallbackVoice: explicitVoice.id },
        ]),
      ),
    });
    report.neuralMeasurements = [];
    for (const category of Object.keys(ids)) {
      await manual(category);
      report.neuralMeasurements.push({ category, ...(await lib()).metrics });
      assert.equal((await lib()).metrics.success, true);
    }
    if (latest.catalog.outputs.length) {
      await save({ output: latest.catalog.outputs[0].id });
      await manual('other');
      report.checks.neuralSelectedOutput = latest.catalog.outputs[0].name;
      await save({ output: '' });
    }
    await manual('hge');
    assert.equal((await lib()).metrics.cacheHit, true);
    report.checks.neuralCacheHit = true;
    await invoke('voice_sample', {
      voice: 'supertonic:EMMA',
      text: 'Commander, the local voice library is operational.',
    });
    const preview = await started('manual-test', Date.now() - 1000);
    await completed(preview);
    assert.equal((await status()).settings.profiles.exobiology.voice, ids.exobiology);
    report.checks.librarySampleWithoutAssignmentChange = true;
    let t = Date.now();
    await invoke('voice_sample', {
      voice: 'supertonic:MICHAEL',
      text: 'Commander, a new uncached phrase must stop when requested.',
    });
    const job = await started('manual-test', t);
    await invoke('voice_stop');
    await until(
      async () => (await status()).results.some((r) => r.id === job.id && r.status === 'cancelled'),
      'cancel neural generation',
    );
    report.checks.neuralGenerationCancellationMs = Date.now() - t;
    const retainedProfiles = structuredClone(settings.profiles);
    await save({
      profiles: Object.fromEntries(
        Object.entries(settings.profiles).map(([c, p]) => [c, { ...p, voice: explicitVoice.id }]),
      ),
    });
    const downloadedParent = resolve(root, 'download-test');
    await invoke('voice_library_configure', { folder: downloadedParent, settings: l.settings });
    const downloadStarted = Date.now();
    await invoke('voice_library_install');
    await until(async () => !(await lib()).busy, 'full pinned download installation', 180000);
    const downloaded = await lib();
    assert.equal(downloaded.installed, true, JSON.stringify(downloaded));
    report.checks.nativeDownloadAndIntegrity = {
      milliseconds: Date.now() - downloadStarted,
      bytes: downloaded.installedBytes,
    };
    await invoke('voice_library_maintain', { action: 'remove' });
    assert.equal((await lib()).present, false);
    report.checks.removeUnusedManagedPack = true;
    await invoke('voice_library_configure', {
      folder: resolve(root, 'offline-restore'),
      settings: l.settings,
    });
    await invoke('voice_library_install', { archives });
    await until(async () => !(await lib()).busy, 'offline reimport', 120000);
    await until(
      async () => (await status()).catalog.voices.some((v) => v.id === 'supertonic:EMMA'),
      'restored imported catalogue',
    );
    await save({ profiles: retainedProfiles });
  }
  await save({ enabled: true, importantOnly: false });
  at = Date.now();
  await invoke('voice_test', { category: 'other' });
  const stopped = await started('manual-test', at);
  await invoke('voice_stop');
  await until(
    async () =>
      (await status()).results.some((r) => r.id === stopped.id && r.status === 'cancelled'),
    'stop speaking',
  );
  report.checks.nativeStopSpeaking = true;
  at = Date.now();
  append({
    event: 'FSSBodySignals',
    SystemAddress: 1,
    BodyID: 1,
    BodyName: 'Synthetic Alpha 1',
    Signals: [{ Type: '$SAA_SignalType_Biological;', Count: 1 }],
  });
  const bio = await started('bio-signals', at);
  assert.match((await status()).active.text, /Possible|Biological/);
  await captureNotificationStyle('exo-scan');
  await completed(bio);
  report.checks.fssAcceptedEventSpeech = true;
  await request('POST', `/session/${session}/window/minimize`, {});
  await until(async () => (await status()).windowMinimised, 'native minimisation');
  at = Date.now();
  append(organic('Log'));
  const sample = await started('bio-sample', at, (s) => s.windowMinimised);
  assert.match(latest.active.text, /First genetic sample.*Stratum Tectonicas/s);
  await completed(sample);
  report.checks.minimisedJournalToSpeech = true;
  at = Date.now();
  append(organic('Log'));
  await pause(1700);
  assert.equal(
    (await status()).results.filter((r) => r.at >= at && r.status === 'started').length,
    0,
  );
  report.checks.sameVisitDuplicateSuppressed = true;
  at = Date.now();
  append(organic('Sample'));
  const second = await started('bio-sample', at);
  append({
    event: 'FSSSignalDiscovered',
    SystemAddress: 1,
    SignalName: 'High Grade Emissions',
    USSType: '$USS_Type_VeryValuableSalvage;',
    TimeRemaining: 900,
    ThreatLevel: 0,
  });
  const urgent = await started('hge-confirmed', at);
  await until(
    async () =>
      (await status()).results.some((r) => r.id === second.id && r.status === 'cancelled'),
    'priority interruption',
  );
  await completed(urgent);
  report.checks.priorityInterruptsLowerSpeech = true;
  at = Date.now();
  append(organic('Log', 1, 'C'));
  const changing = await started('bio-sample', at);
  append({ event: 'FSDJump', StarSystem: 'Synthetic Beta', SystemAddress: 2, StarPos: [10, 0, 0] });
  await until(
    async () =>
      (await status()).results.some((r) => r.id === changing.id && r.status === 'cancelled'),
    'system cancellation',
  );
  assert.equal(latest.queued, 0);
  report.checks.systemChangeCancellation = true;
  await request('POST', `/session/${session}/window/rect`, {
    width: notificationStyleQA ? 1080 : 1200,
    height: 960,
  });
  at = Date.now();
  append({
    event: 'FSSSignalDiscovered',
    SystemAddress: 2,
    SignalName: 'High Grade Emissions',
    USSType: '$USS_Type_VeryValuableSalvage;',
    TimeRemaining: 900,
    ThreatLevel: 0,
  });
  const hge = await started('hge-confirmed', at);
  await captureNotificationStyle('confirmed-hge');
  await completed(hge);
  report.checks.confirmedHgeJournalToSpeech = true;
  append({
    event: 'Scan',
    SystemAddress: 2,
    BodyID: 2,
    BodyName: 'Synthetic Beta 2',
    Landable: false,
    PlanetClass: 'Gas giant with water based life',
    ReserveLevel: 'PristineResources',
    Rings: [
      {
        Name: 'Synthetic Beta 2 A Ring',
        RingClass: 'eRingClass_Metallic',
        InnerRad: 1000000,
        OuterRad: 2000000,
      },
    ],
  });
  at = Date.now();
  append({
    event: 'SAASignalsFound',
    SystemAddress: 2,
    BodyID: 2,
    BodyName: 'Synthetic Beta 2 A Ring',
    Signals: [{ Type: 'Platinum', Count: 2 }],
  });
  const mining = await started('mining-pristine', at);
  await captureNotificationStyle('pristine-mining');
  await completed(mining);
  report.checks.groupedPristineJournalToSpeech = true;
  at = Date.now();
  append(organic('Log', 2, 'B'));
  const switching = await started('bio-sample', at);
  await invoke('select_commander', { id: 'VOICE-OTHER:Live' });
  await until(
    async () =>
      (await status()).results.some((r) => r.id === switching.id && r.status === 'cancelled'),
    'Commander cancellation',
  );
  assert.equal(latest.context.live, false);
  report.checks.commanderCancellation = true;
  await invoke('select_commander', { id: 'VOICE-QA:Live' });
  at = Date.now();
  append(organic('Analyse', 2, 'B'));
  const analysis = await started('bio-analysis', at);
  assert.match(latest.active.text, /analysis complete/);
  await invoke('disconnect_journal');
  await until(
    async () =>
      (await status()).results.some((r) => r.id === analysis.id && r.status === 'cancelled'),
    'disconnect cancellation',
  );
  report.checks.disconnectCancellation = true;
  await invoke('start_demo');
  await invoke('advance_demo');
  at = Date.now();
  await pause(1800);
  assert.equal(
    (await status()).results.filter((r) => r.at >= at && r.status === 'started').length,
    0,
  );
  report.checks.replayIsolation = true;
  await invoke('connect_journal', { directory: journals });
  await until(
    async () => (await invoke('get_snapshot')).connection.status === 'Watching',
    'reconnect',
  );
  at = Date.now();
  await pause(1600);
  assert.equal(
    (await status()).results.filter((r) => r.at >= at && r.status === 'started').length,
    0,
  );
  report.checks.reconnectQuiet = true;
  await execute(
    `const n=[...document.querySelectorAll('.sidebar button')].find(e=>e.textContent.trim()==='Settings'||e.getAttribute('aria-label')==='Settings');n.click();`,
  );
  await until(
    () =>
      execute(
        `return [...document.querySelectorAll('.settings-sections button')].some(e=>e.textContent==='Voice Announcements')`,
      ),
    'voice settings tab',
  );
  await execute(
    `[...document.querySelectorAll('.settings-sections button')].find(e=>e.textContent==='Voice Announcements').click();`,
  );
  await execute(
    `document.querySelector('.settings-category button[aria-label="Voice and audio"]')?.click()`,
  );
  await until(
    () => execute('return !!document.querySelector(".voice-settings")'),
    'voice settings',
  );
  fs.mkdirSync(
    neuralMode ? 'docs/screenshots/voice-library' : 'docs/screenshots/voice-announcements',
    { recursive: true },
  );
  if (neuralMode) {
    await execute(
      `[...document.querySelectorAll('.voice-subnav button')].find(e=>e.textContent==='Voice Library').click();`,
    );
    await pause(1000);
  }
  fs.writeFileSync(
    neuralMode
      ? 'docs/screenshots/voice-library/native-library.png'
      : 'docs/screenshots/voice-announcements/native.png',
    Buffer.from(await request('GET', `/session/${session}/screenshot`), 'base64'),
  );
  if (neuralMode) {
    report.layouts = [];
    for (const [width, height] of [
      [1920, 1080],
      [1600, 900],
      [1366, 768],
      [1080, 1920],
      [1080, 960],
      [900, 900],
      [760, 1000],
      [560, 600],
    ]) {
      const outer = await request('POST', `/session/${session}/window/rect`, { width, height });
      await pause(200);
      const viewport = await execute(
        'return {width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth}',
      );
      assert.ok(viewport.scrollWidth <= viewport.width, JSON.stringify(viewport));
      report.layouts.push({ requested: { width, height }, outer, viewport });
      fs.writeFileSync(
        `docs/screenshots/voice-library/native-${width}x${height}.png`,
        Buffer.from(await request('GET', `/session/${session}/screenshot`), 'base64'),
      );
    }
    await request('POST', `/session/${session}/window/rect`, { width: 1080, height: 960 });
  }
  if (neuralMode) {
    const l = await invoke('voice_library_status');
    await invoke('voice_library_configure', {
      settings: { ...l.settings, threads: 1, cacheMb: 64, recommendationsDismissed: true },
    });
  }
  await request('DELETE', `/session/${session}`);
  session = null;
  await open();
  await until(async () => (await status()).catalog.voices.length > 0, 'restored catalog');
  assert.equal(latest.settings.enabled, true);
  assert.equal(latest.settings.volume, 12);
  await pause(2000);
  assert.equal((await status()).results.length, 0);
  assert.equal(latest.queued, 0);
  report.checks.restartPreferencesAndNoBacklog = true;
  if (neuralMode) {
    for (const category of ['hge', 'exobiology', 'mining', 'other'])
      assert.ok(latest.settings.profiles[category].voice.startsWith('supertonic:'));
    report.checks.fourNeuralAssignmentsPersistAfterRestart = true;
    const restored = await invoke('voice_library_status');
    assert.equal(restored.settings.threads, 1);
    assert.equal(restored.settings.cacheMb, 64);
    assert.equal(restored.settings.recommendationsDismissed, true);
    report.checks.neuralPerformancePreferencesPersist = true;
    const lib = () => invoke('voice_library_status');
    let l = await lib();
    const model = resolve(l.root, l.packId, 'model/model.int8.onnx');
    const fd = fs.openSync(model, 'r+'),
      head = Buffer.alloc(4);
    fs.readSync(fd, head, 0, 4, 0);
    fs.writeSync(fd, Buffer.from('BAD!'), 0, 4, 0);
    fs.closeSync(fd);
    await invoke('voice_refresh');
    await until(async () => !(await lib()).installed, 'corrupt model detection');
    await until(
      async () => (await status()).catalog.voices.every((v) => !v.id.startsWith('supertonic:')),
      'corrupt model excluded',
    );
    const t = Date.now();
    await invoke('voice_test', { category: 'exobiology' });
    const fallback = await started('manual-test', t);
    await completed(fallback);
    assert.match((await status()).warning, /fallback|unavailable/i);
    report.checks.corruptModelWindowsFallback = true;
    const restore = fs.openSync(model, 'r+');
    fs.writeSync(restore, head, 0, 4, 0);
    fs.closeSync(restore);
    await invoke('voice_refresh');
    await until(async () => (await lib()).installed, 'repaired model');
    await until(
      async () => (await status()).catalog.voices.some((v) => v.id === 'supertonic:EMMA'),
      'restored neural catalogue',
    );
    await manual('exobiology');
    report.checks.offlineImportedPackPlaybackAfterRestart = true;
    l = await lib();
    await invoke('voice_library_configure', { settings: { ...l.settings, timeoutSeconds: 3 } });
    await invoke('voice_sample', {
      voice: 'supertonic:DANIEL',
      text: 'Commander, this deliberately long synthetic voice sample checks that slow generation yields to the configured Windows fallback rather than blocking the announcement queue. All model generation runs locally on this machine.',
    });
    await until(
      async () => (await status()).warning?.includes('timed out'),
      'generation timeout fallback',
      20000,
    );
    await invoke('voice_stop');
    report.checks.generationTimeoutFallback = true;
    await invoke('voice_library_configure', { settings: { ...l.settings, timeoutSeconds: 10 } });
    await invoke('voice_library_maintain', { action: 'clear-cache' });
    assert.equal((await lib()).cacheBytes, 0);
    report.checks.boundedCacheCleanup = true;
    report.finalLibrary = await lib();
  }
  report.passed = true;
  report.verifiedAt = new Date().toISOString();
  fs.writeFileSync(
    notificationStyleQA
      ? '.tools/notification-reference-native.json'
      : neuralMode
        ? '.tools/neural-voice/native.json'
        : '.tools/voice-phase12/native.json',
    JSON.stringify(report, null, 2) + '\n',
  );
  console.log(JSON.stringify(report));
} catch (e) {
  console.error(String(e));
  fs.writeFileSync(
    neuralMode
      ? '.tools/neural-voice/native-failure.json'
      : '.tools/voice-phase12/native-failure.json',
    JSON.stringify(
      {
        error: String(e),
        report,
        latest,
        logs,
        screen: session ? await execute('return document.body.innerText').catch(() => null) : null,
      },
      null,
      2,
    ),
  );
  process.exitCode = 1;
} finally {
  if (session) await request('DELETE', `/session/${session}`, undefined, 5000).catch(() => {});
  driver.kill();
}
