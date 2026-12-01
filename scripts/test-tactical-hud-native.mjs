import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { once } from 'node:events';
import { performance } from 'node:perf_hooks';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';

const exe = resolve(
  process.argv[2] ??
    '.tools/tactical-hud/bundle/' +
      (process.platform === 'win32' ? 'frameshift-tactical-hud.exe' : 'frameshift-tactical-hud'),
);
const child = spawn(exe, ['--managed'], { stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true });
const exit = once(child, 'exit');
const output = createInterface({ input: child.stdout });
const records = [];
output.on('line', (line) => records.push(line.split('\t')));
let cursor = 0;
async function waitFor(select, timeout = 2500) {
  const deadline = performance.now() + timeout;
  while (performance.now() < deadline) {
    for (; cursor < records.length; cursor++) {
      if (records[cursor][0] === 'ERROR') throw new Error(records[cursor].slice(2).join(' '));
      if (select(records[cursor])) return records[cursor++];
    }
    if (child.exitCode !== null) throw new Error('Renderer exited before replying');
    await new Promise((ok) => setTimeout(ok, 6));
  }
  throw new Error('Timed out waiting for renderer');
}
function send(fields) {
  child.stdin.write(fields.join('\t') + '\n');
}
const frame = (id, visible) => [
  'HUD',
  2,
  id,
  'Frame',
  1,
  visible,
  0,
  0,
  -1,
  '',
  1,
  0.018,
  0.22,
  0.18,
  0.09,
  0.016,
  0.0015,
  0.28,
  0xffad58c0,
  0xf1e6d4c0,
  0x0e0c0bb0,
  0,
  'DEMO DATA',
  1,
  'Tactical HUD managed test',
  'AQABAAAAAP//',
];
try {
  const [, , backend] = await waitFor((r) => r[0] === 'READY');
  send(['HUD', 9, 1, 'Frame']);
  assert.equal(
    (await waitFor((r) => r[0] === 'ACK' && r[2] === '1'))[3],
    'unsupported protocol version',
  );
  send(['HUD', 2, 2, 'Unknown']);
  assert.equal(
    (await waitFor((r) => r[0] === 'ACK' && r[2] === '2'))[3],
    'invalid command or payload',
  );
  child.stdin.write('x'.repeat(4 * 1024 * 1024 + 1) + '\n');
  assert.equal((await waitFor((r) => r[0] === 'ACK' && r[2] === '0'))[3], 'invalid envelope');
  const requestAt = performance.now();
  send(frame(3, 1));
  assert.equal((await waitFor((r) => r[0] === 'ACK' && r[2] === '3'))[3], 'ok');
  const ackMs = performance.now() - requestAt;
  const shown = await waitFor((r) => r[0] === 'STATUS' && r[5] === '1');
  const hideAt = performance.now();
  send(['HUD', 2, 4, 'Gate', 0, 0]);
  const suppressed = await waitFor(
    (r) => r[0] === 'STATUS' && r[5] === '0' && r[11] === 'parent-suppressed',
  );
  const hideMs = performance.now() - hideAt;
  send(['HUD', 2, 4, 'Stop']);
  assert.equal((await waitFor((r) => r[0] === 'ACK' && r[2] === '4'))[3], 'invalid identifier');
  const waitAt = performance.now();
  assert.equal((await exit)[0], 0);
  console.log(
    JSON.stringify(
      {
        backend,
        ackMs,
        hideReportMs: hideMs,
        testFrameMs: Number(shown[8]),
        memoryMib: Number(suppressed[10]),
        heartbeatExitMs: performance.now() - waitAt,
      },
      null,
      2,
    ),
  );
} finally {
  if (child.exitCode === null) child.kill();
  child.stdin.destroy();
  output.close();
}
