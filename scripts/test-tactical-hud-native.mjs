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
const soakSeconds = Number(process.env.FRAMESHIFT_HUD_SOAK_SECONDS ?? 0);
assert.ok(Number.isInteger(soakSeconds) && soakSeconds >= 0 && soakSeconds <= 28800);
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
      if (select(records[cursor])) {
        const selected = records[cursor++];
        if (cursor >= 128) {
          records.splice(0, cursor);
          cursor = 0;
        }
        return selected;
      }
    }
    if (child.exitCode !== null)
      throw new Error(
        `Renderer exited with code ${child.exitCode}. Last replies: ${JSON.stringify(records.slice(-4))}`,
      );
    await new Promise((ok) => setTimeout(ok, 6));
  }
  throw new Error(
    `Timed out waiting for renderer. Last replies: ${JSON.stringify(records.slice(-4))}`,
  );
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
let commandId = 2;
function gate(visible) {
  const id = ++commandId;
  send(['HUD', 2, id, 'Gate', visible, 0]);
  return id;
}
async function accepted(id) {
  assert.equal((await waitFor((r) => r[0] === 'ACK' && Number(r[2]) === id))[3], 'ok');
}
async function shown() {
  // Match the supervisor's lease renewal while software GL completes its first present.
  const heartbeat = setTimeout(() => gate(1), 350);
  try {
    return await waitFor((r) => r[0] === 'STATUS' && r[5] === '1', 3500);
  } finally {
    clearTimeout(heartbeat);
  }
}
async function soak() {
  const start = performance.now();
  const memory = { minimumMiB: Infinity, maximumMiB: 0, lastMiB: 0 };
  let worstAckMs = 0;
  let transitions = 0;
  let wasVisible = true;
  let count = 0;
  while (performance.now() - start < soakSeconds * 1000) {
    const id = ++commandId;
    const visible = Number(count % 20 < 16);
    const before = performance.now();
    send(count % 20 === 0 ? frame(id, visible) : ['HUD', 2, id, 'Gate', visible, 0]);
    await accepted(id);
    worstAckMs = Math.max(worstAckMs, performance.now() - before);
    const snapshot = await waitFor((r) => r[0] === 'STATUS' && Number(r[5]) === visible);
    const workingSet = Number(snapshot[10]);
    memory.minimumMiB = Math.min(memory.minimumMiB, workingSet);
    memory.maximumMiB = Math.max(memory.maximumMiB, workingSet);
    memory.lastMiB = workingSet;
    if (wasVisible !== Boolean(visible)) transitions++;
    wasVisible = Boolean(visible);
    count++;
    await new Promise((ok) => setTimeout(ok, Math.max(0, 350 - (performance.now() - before))));
  }
  return {
    seconds: (performance.now() - start) / 1000,
    heartbeats: count,
    transitions,
    worstAckMs,
    memory,
  };
}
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
  send(frame(++commandId, 1));
  await accepted(commandId);
  const ackMs = performance.now() - requestAt;
  const firstFrame = await shown();
  const hideAt = performance.now();
  const hideId = gate(0);
  const suppressed = await waitFor(
    (r) => r[0] === 'STATUS' && r[5] === '0' && r[11] === 'parent-suppressed',
  );
  const hideMs = performance.now() - hideAt;
  send(['HUD', 2, hideId, 'Stop']);
  assert.equal(
    (await waitFor((r) => r[0] === 'ACK' && Number(r[2]) === hideId))[3],
    'invalid identifier',
  );
  send(frame(++commandId, 1));
  await accepted(commandId);
  await shown();
  const emergencyAt = performance.now();
  send(['HUD', 2, ++commandId, 'Emergency', 1]);
  await accepted(commandId);
  const emergencyAckMs = performance.now() - emergencyAt;
  await waitFor((r) => r[0] === 'STATUS' && r[5] === '0' && r[11] === 'parent-suppressed');
  gate(0);
  send(frame(++commandId, 1));
  await accepted(commandId);
  assert.equal((await waitFor((r) => r[0] === 'STATUS'))[5], '0');
  send(['HUD', 2, ++commandId, 'Emergency', 0]);
  await accepted(commandId);
  assert.equal((await waitFor((r) => r[0] === 'STATUS'))[5], '0');
  await accepted(gate(1));
  await shown();
  const soakResult = soakSeconds > 0 ? await soak() : null;
  const waitAt = performance.now();
  assert.equal((await exit)[0], 0);
  console.log(
    JSON.stringify(
      {
        backend,
        ackMs,
        hideReportMs: hideMs,
        emergencyAckMs,
        testFrameMs: Number(firstFrame[8]),
        memoryMib: Number(suppressed[10]),
        heartbeatExitMs: performance.now() - waitAt,
        soak: soakResult,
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
