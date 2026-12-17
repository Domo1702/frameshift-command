import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { realpathSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const [, , generator, tests, destination] = process.argv;
assert.ok(generator && tests && destination, 'Pass the J0 generator, the J6 test binary and a receipt path');
const parent = realpathSync(tmpdir());
const results = [];
for (let run = 1; run <= 3; run++) {
  for (const scenario of ['empty', 'small', 'multi-year', 'single']) {
    const { root, bytes, events, files, seed } = JSON.parse(
      execFileSync(resolve(generator), [`native-${scenario}`], { encoding: 'utf8' }),
    );
    const owned = realpathSync(root);
    assert.equal(dirname(owned).toLowerCase(), parent.toLowerCase());
    assert.ok(basename(owned).startsWith('frameshift-j0-'));
    try {
      const output = execFileSync(
        resolve(tests),
        [
          '--exact',
          'journal_scheduler::tests::release_tests::measure_j0_fixture',
          '--ignored',
          '--nocapture',
        ],
        {
          encoding: 'utf8',
          env: { ...process.env, FRAMESHIFT_J6_J0_FIXTURE: owned },
          timeout: 300_000,
          windowsHide: true,
        },
      );
      const line = output.split(/\r?\n/).find((text) => text.startsWith('{'));
      assert.ok(line, output);
      const probe = JSON.parse(line);
      assert.deepEqual(
        [probe.bytes, probe.records, probe.files, probe.seed, probe.warm_reads.parsed_lines],
        [bytes, events, files, seed, 0],
      );
      results.push({ run, scenario, ...probe });
      writeFileSync(destination, JSON.stringify(results, null, 2) + '\n');
      console.log(`${scenario} run ${run} ${probe.fresh_import_ms.toFixed(1)} ms`);
    } finally {
      rmSync(owned, { recursive: true, maxRetries: 5, retryDelay: 100 });
    }
  }
}
