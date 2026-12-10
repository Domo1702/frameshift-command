// Run as a disposable Windows user. The Preview keyring also uses that account.
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as pause } from 'node:timers/promises';
import { chromium } from 'playwright';

const [, , example, app, scenario, confirmation, probe] = process.argv;
const archiveTimeout = 15 * 60_000;
const sqliteOnly = probe === '--sqlite-only';
assert.equal(process.platform, 'win32');
assert.equal(confirmation, '--disposable-account');
assert.ok(probe === undefined || (sqliteOnly && scenario === 'during'));
assert.ok(
  ['disconnected', 'empty', 'small', 'multi-year', 'single', 'warm', 'appended', 'during'].includes(
    scenario,
  ),
);

const temp = resolve(tmpdir());
const { root, ...corpus } = JSON.parse(
  execFileSync(resolve(example), [`native-${scenario}`], {
    encoding: 'utf8',
  }),
);
assert.equal(dirname(resolve(root)).toLowerCase(), temp.toLowerCase());
assert.ok(basename(root).startsWith('frameshift-j0-'));

const port = sqliteOnly ? null : await availablePort();
const profile = join(root, 'profile');
mkdirSync(profile);
const started = Date.now();
const child = spawn(resolve(app), {
  env: {
    ...process.env,
    USERPROFILE: profile,
    APPDATA: join(profile, 'Roaming'),
    LOCALAPPDATA: join(profile, 'Local'),
    FRAMESHIFT_PREVIEW_DATA_DIR: join(root, 'data'),
    FRAMESHIFT_DATA_DIR: join(root, 'data'),
    WEBVIEW2_USER_DATA_FOLDER: join(root, 'webview'),
    ...(sqliteOnly
      ? {}
      : {
          WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port} --remote-debugging-address=127.0.0.1`,
        }),
  },
  stdio: 'ignore',
});
const stopped = once(child, 'close');
// Surface a launch failure through the retry path and in finally.
void stopped.catch(() => {});

let browser;
try {
  if (sqliteOnly) await measureSqlite();
  else await measureWebView();
} finally {
  await browser?.close();
  child.kill();
  await stopped;
  const ownedRoot = realpathSync(root);
  assert.equal(dirname(ownedRoot).toLowerCase(), realpathSync(temp).toLowerCase());
  assert.ok(basename(ownedRoot).startsWith('frameshift-j0-'));
  rmSync(ownedRoot, { recursive: true, maxRetries: 5, retryDelay: 200 });
}

async function measureWebView() {
  const arrival = scenario === 'during' ? appendDuringImport() : Promise.resolve(null);
  void arrival.catch(() => {});
  const endpoint = `http://127.0.0.1:${port}`;
  await eventually('WebView2 debugger', async () => (await fetch(`${endpoint}/json/version`)).ok);
  browser = await chromium.connectOverCDP(endpoint, { timeout: 10_000 });
  const page = await eventually('main WebView', () =>
    browser
      .contexts()
      .flatMap((context) => context.pages())
      .find(
        (target) => target.url().includes('tauri.localhost') && !target.url().includes('?view='),
      ),
  );
  const nav = page
    .locator('nav')
    .filter({ has: page.locator('.nav-item') })
    .first();
  const settings = nav.getByRole('button', { name: 'Settings', exact: true });
  const dashboard = nav.getByRole('button', { name: 'Dashboard', exact: true });
  const live = page.locator('.source-pill.live:visible, .connection-state.live:visible').first();
  const liveObserved =
    scenario === 'disconnected'
      ? Promise.resolve(null)
      : live.waitFor({ timeout: archiveTimeout }).then(() => Date.now() - started);
  void liveObserved.catch(() => {});
  await settings.waitFor({ timeout: archiveTimeout });
  const navVisible = Date.now() - started;
  const watchingBeforeNav = await live.isVisible();
  const beforeClick = Date.now();
  await settings.click({ timeout: 15_000 });
  await settings.and(page.locator('[aria-current="page"]')).waitFor({ timeout: 15_000 });
  const usable = Date.now() - started;
  const navigationRoundTrip = Date.now() - beforeClick;
  await dashboard.click({ timeout: 15_000 });
  const liveReady = await liveObserved;
  const paints = await page.evaluate(() =>
    Object.fromEntries(
      performance
        .getEntriesByType('paint')
        .map((entry) => [entry.name, performance.timeOrigin + entry.startTime]),
    ),
  );
  const appended = await arrival;
  let liveVisible;
  if (appended) {
    await page
      .getByText('J0 Live Marker', { exact: true })
      .first()
      .waitFor({ timeout: archiveTimeout });
    liveVisible = Date.now() - appended;
  }
  console.log(
    JSON.stringify({
      ...corpus,
      process_to_first_paint_ms: paints['first-paint'] ? paints['first-paint'] - started : null,
      process_to_contentful_paint_ms: paints['first-contentful-paint']
        ? paints['first-contentful-paint'] - started
        : null,
      process_to_navigation_visible_ms: navVisible,
      process_to_usable_ms: usable,
      navigation_round_trip_ms: navigationRoundTrip,
      watching_before_navigation: watchingBeforeNav,
      process_to_watching_observed_ms: liveReady,
      append_at_ms: appended === null ? null : appended - started,
      append_to_visible_ms: liveVisible ?? null,
    }),
  );
}

async function availablePort() {
  const server = createServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  await new Promise((done) => server.close(done));
  return port;
}

async function measureSqlite() {
  const appended = await appendDuringImport();
  await eventually(
    'the committed live marker',
    () => archiveRows() === corpus.events + 3,
    archiveTimeout,
  );
  const committed = Date.now();
  console.log(
    JSON.stringify({
      ...corpus,
      probe: 'native-sqlite',
      append_at_ms: appended - started,
      process_to_live_commit_observed_ms: committed - started,
      append_to_live_commit_observed_ms: committed - appended,
    }),
  );
}

async function eventually(milestone, probe, timeout = 120_000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    assert.equal(child.exitCode, null, `FrameShift exited before ${milestone}`);
    try {
      const observed = await probe();
      if (observed) return observed;
    } catch (error) {
      if (error.code !== 'ERR_SQLITE_ERROR' && error.name !== 'TypeError') throw error;
    }
    await pause(30);
  }
  throw new Error(`Timed out waiting for ${milestone}`);
}

async function appendDuringImport() {
  await eventually('the first committed archive batch', () => {
    const count = archiveRows();
    return count > 0 && count < corpus.events;
  });
  const now = new Date();
  const fileStamp = now.toISOString().slice(0, 19).replaceAll(':', '');
  const timestamp = now.toISOString();
  const records = [
    { event: 'Fileheader', gameversion: '4.0', language: 'English/UK', part: 1 },
    {
      event: 'LoadGame',
      Commander: 'Synthetic',
      FID: 'J0-SYNTHETIC',
      Ship: 'sidewinder',
      Credits: 1000,
    },
    {
      event: 'FSDJump',
      StarSystem: 'J0 Live Marker',
      StarPos: [13, 0, 12],
      SystemAddress: 30000001,
    },
  ];
  writeFileSync(
    join(root, 'journals', `Journal.${fileStamp}.01.log`),
    records.map((event) => JSON.stringify({ timestamp, ...event })).join('\n') + '\n',
    { flag: 'wx' },
  );
  return Date.now();
}

function archiveRows() {
  const dbPath = join(root, 'data', 'frameshift.sqlite');
  if (!existsSync(`${dbPath}-wal`)) return 0;
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    return db.prepare('SELECT coalesce(max(rowid), 0) AS id FROM journal_events').get().id;
  } finally {
    db.close();
  }
}
