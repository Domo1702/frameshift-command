import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readdir, readFile, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { setTimeout as pause } from 'node:timers/promises';

const binary = process.argv[2];
assert.ok(binary, 'Pass the compiled J5 Rust test binary');
const parent = await realpath(tmpdir());
const root = await mkdtemp(join(parent, 'frameshift-j5-crash-'));
const child = spawn(
  resolve(binary),
  [
    '--exact',
    'journal_scheduler::benchmark::measure_scheduler_and_history',
    '--ignored',
    '--nocapture',
  ],
  {
    env: { ...process.env, TMP: root, TEMP: root, TMPDIR: root, FRAMESHIFT_J5_CASE: 'multi-year' },
    stdio: 'ignore',
    windowsHide: true,
  },
);
const stopped = once(child, 'close');
void stopped.catch(() => {});
try {
  const deadline = Date.now() + 30_000;
  let observed;
  while (!observed && Date.now() < deadline) {
    for (const entry of await readdir(root, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const path = join(root, entry.name, 'journal.sqlite');
      let db;
      try {
        db = new DatabaseSync(path, { readOnly: true });
        const { count } = db.prepare('SELECT count(*) AS count FROM journal_events').get();
        if (count >= 600 && count < 55_000) observed = { path, count };
      } catch {
        // The probe may still be creating its database or holding its schema lock.
      } finally {
        db?.close();
      }
    }
    if (!observed) await pause(20);
  }
  assert.ok(observed, 'Observe a committed archive batch before forcing exit');
  assert.ok(child.kill(), 'Terminate the isolated Rust process during import');
  const [exitCode, signal] = await stopped;
  assert.ok(signal || exitCode !== 0, 'Confirm the process was interrupted');
  const db = new DatabaseSync(observed.path, { readOnly: true });
  try {
    assert.equal(db.prepare('PRAGMA quick_check').get().quick_check, 'ok');
    const records = db.prepare('SELECT count(*) AS count FROM journal_events').get().count;
    assert.ok(records >= observed.count && records < 55_296);
    const files = db.prepare(
      'SELECT id, path, position FROM journal_files WHERE phase=0 AND position>0',
    ).all();
    const rows = db.prepare('SELECT count(*) AS count FROM journal_events WHERE file_generation=?');
    let total = 0;
    for (const file of files) {
      const source = await realpath(file.path);
      assert.equal(dirname(dirname(source)).toLowerCase(), dirname(observed.path).toLowerCase());
      const prefix = (await readFile(source)).subarray(0, file.position);
      assert.equal(prefix.at(-1), 10);
      const committed = prefix.toString('utf8').trimEnd().split('\n').length;
      assert.equal(committed, rows.get(file.id).count);
      total += committed;
    }
    assert.equal(total, records);
    console.log(JSON.stringify({ records, files: files.length, health: 'ok', checkpointMatches: true }));
  } finally {
    db.close();
  }
} finally {
  if (child.exitCode === null && child.signalCode === null) child.kill();
  await stopped.catch(() => {});
  const owned = await realpath(root);
  assert.equal(dirname(owned), parent);
  assert.ok(basename(owned).startsWith('frameshift-j5-crash-'));
  await rm(owned, { recursive: true, maxRetries: 5, retryDelay: 100 });
}
