import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as pause } from 'node:timers/promises';
import { chromium } from 'playwright';

const [oldApp, candidate] = process.argv.slice(2);
assert.ok(
  process.platform === 'win32' && oldApp && candidate,
  'Pass extracted Phase 7 and candidate Windows executables.',
);
const work = resolve('.tools/tactical-hud');
mkdirSync(work, { recursive: true });
const root = mkdtempSync(join(work, 'upgrade-'));
const journal = join(root, 'journal');
const store = join(root, 'data');
mkdirSync(journal);
const originalJournal = resolve('fixtures/demo.jsonl');
const copiedJournal = join(journal, 'Journal.2026-10-11T120000.01.log');
copyFileSync(originalJournal, copiedJournal);
const key = 'tactical_hud_v1';
const vrLayout = { seated: false, panels: { left: { yaw: -35, opacity: 0.85 } } };
const preference = {
  version: 1,
  enabled: false,
  mode: 'combat',
  profiles: { Desktop: { mining: { left: { x: 0.04, twist: 22 } } } },
  vr: { target: 'desktop', layout: vrLayout, profiles: { Cockpit: vrLayout } },
};

async function useApp(executable, run) {
  const app = spawn(resolve(executable), [], {
    stdio: 'ignore',
    windowsHide: true,
    env: {
      ...process.env,
      FRAMESHIFT_PREVIEW_DATA_DIR: store,
      WEBVIEW2_USER_DATA_FOLDER: join(root, 'webview'),
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS:
        '--remote-debugging-address=127.0.0.1 --remote-debugging-port=19363',
    },
  });
  const exited = once(app, 'exit');
  let browser;
  try {
    for (let retry = 0; retry < 40 && !browser; retry++) {
      if (app.exitCode !== null) throw Error('Preview exited before opening');
      try {
        browser = await chromium.connectOverCDP('http://127.0.0.1:19363', { timeout: 500 });
      } catch {
        await pause(125);
      }
    }
    assert.ok(browser, 'Preview WebView opened');
    const page = browser.contexts().flatMap((context) => context.pages())[0];
    assert.ok(page);
    await page.getByRole('navigation', { name: 'Main navigation' }).waitFor();
    const invoke = (command, args) =>
      page.evaluate(
        ([name, parameters]) => window.__TAURI_INTERNALS__.invoke(name, parameters),
        [command, args],
      );
    await run(invoke);
    execFileSync(
      'powershell.exe',
      ['-NoProfile', '-Command', `(Get-Process -Id ${app.pid}).CloseMainWindow()`],
      { windowsHide: true },
    );
    const [code] = await Promise.race([exited, pause(5000, [], { ref: false })]);
    assert.equal(code, 0, 'Preview closed cleanly');
  } finally {
    if (app.exitCode === null) app.kill();
    if (browser) await browser.close().catch(() => undefined);
  }
}

function snapshot(path) {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    return {
      schema: db.prepare('SELECT max(version) AS version FROM schema_version').get().version,
      events: db.prepare('SELECT count(*) AS total FROM journal_events').get().total,
      checkpoint: db.prepare('SELECT position FROM checkpoints ORDER BY source DESC LIMIT 1').get()
        ?.position,
    };
  } finally {
    db.close();
  }
}

await useApp(oldApp, async (invoke) => {
  await invoke('connect_journal', { directory: journal });
  await invoke('set_preference', { key, value: preference });
  const deadline = Date.now() + 12000;
  while (Date.now() < deadline) {
    if (snapshot(join(store, 'frameshift.sqlite')).events > 0) break;
    await pause(150);
  }
  await invoke('export_backup', { path: join(root, 'before.sqlite') });
});
const before = snapshot(join(root, 'before.sqlite'));
assert.ok(before.events > 0 && before.checkpoint > 0);
await useApp(candidate, async (invoke) => {
  assert.deepEqual(await invoke('get_preference', { key }), preference);
  await invoke('export_backup', { path: join(root, 'after.sqlite') });
});
assert.deepEqual(snapshot(join(root, 'after.sqlite')), before);
await useApp(oldApp, async (invoke) => {
  assert.deepEqual(await invoke('get_preference', { key }), preference);
});
assert.deepEqual(snapshot(join(store, 'frameshift.sqlite')), before);
assert.deepEqual(readFileSync(copiedJournal), readFileSync(originalJournal));
console.log(
  JSON.stringify({ ...before, dataRoundTrip: true, sqliteBackups: true, readOnlyJournals: true }),
);
