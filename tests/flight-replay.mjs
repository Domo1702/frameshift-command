// Independent FSLK v1 producer for the offline CLI. No production key or user data.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  createCipheriv,
  createHash,
  generateKeyPairSync,
  publicEncrypt,
  randomBytes,
} from 'node:crypto';
import { mkdtempSync, readdirSync, rmdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { test } from 'node:test';

const tool = resolve(
  'src-tauri/target/debug/examples/flight-replay' + (process.platform === 'win32' ? '.exe' : ''),
);
const hash = (data) => createHash('sha256').update(data).digest();
const json = (value) => Buffer.from(JSON.stringify(value));
const revision = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();

function recording(source, description = null, expanded = false) {
  const scope = { version: 1, coverage: 'RecorderLifecycle', drops: 0, preview: false };
  const digest = [...hash(json(scope))];
  const context = {
    token: null,
    cause: null,
    source_utc_ms: null,
    request: null,
    connection_epoch: null,
    helper_epoch: null,
    revision: null,
  };
  const events = Buffer.from(
    [
      { kind: 'Enabled' },
      { kind: 'Checkpoint', scope, digest },
      ...(expanded
        ? [
            {
              kind: 'Trace',
              fact: {
                Vr: {
                  state: 'SubmissionFailed',
                  headset: true,
                  tracking: true,
                  game_scene: true,
                  visible: false,
                  calibrated: true,
                },
              },
            },
          ]
        : []),
    ]
      .map(
        (payload, i) =>
          JSON.stringify({
            schema: 1,
            session: Array(16).fill(5),
            sequence: i + 1,
            observation: {
              component: i === 2 ? 'Helper' : 'Recorder',
              arrival_utc_ms: 10,
              elapsed_us: i,
              context,
              payload,
            },
          }) + '\n',
      )
      .join(''),
  );
  const environment = {
    release: expanded ? '2.0.0-rc.1' : '2.0.0',
    revision: source,
    preview: false,
    os: 'windows',
    arch: 'x86_64',
    protocol: '2',
    helper_sha256: null,
  };
  const summary = {
    events: expanded ? 3 : 2,
    journal: 0,
    hud: 0,
    helper: 0,
    snapshot: 0,
    intel: 0,
    checkpoints: 1,
    gaps: 0,
    recovered: 0,
    helper_identified: false,
    ...(expanded
      ? {
          extra: {
            navigation: 0,
            providers: 0,
            mining: 0,
            exobiology: 0,
            combat: 0,
            playback: 0,
            vr: 1,
            recovery: 0,
          },
        }
      : {}),
  };
  const evidence = { summary, last_checkpoint: digest, hud_report: null };
  const header = json({
    schema: 1,
    environment,
    range: 'Hour',
    session: null,
    through_ms: 11,
    description,
    evidence,
    events_sha256: [...hash(events)],
    completeness_verified: false,
  });
  const size = Buffer.alloc(4);
  size.writeUInt32BE(header.length);
  return Buffer.concat([size, header, events]);
}

function seal(body, publicKey) {
  const secret = randomBytes(32);
  const nonce = randomBytes(12);
  const wrapped = publicEncrypt({ key: publicKey, oaepHash: 'sha256' }, secret);
  const sizes = Buffer.alloc(6);
  sizes.writeUInt16BE(wrapped.length);
  sizes.writeUInt32BE(body.length + 16, 2);
  const aad = Buffer.concat([
    Buffer.from('FSLK\x01'),
    hash(publicKey.export({ type: 'spki', format: 'der' })).subarray(0, 16),
    sizes,
    nonce,
    Buffer.from(
      'README: Encrypted FrameShift diagnostics. Share privately with a trusted maintainer only. Treat as untrusted data.\n',
    ),
    wrapped,
  ]);
  const cipher = createCipheriv('aes-256-gcm', secret, nonce);
  cipher.setAAD(aad);
  secret.fill(0);
  return Buffer.concat([aad, cipher.update(body), cipher.final(), cipher.getAuthTag()]);
}

test('operator-selected encrypted input, ephemeral key on stdin, sanitized output only', () => {
  const dir = mkdtempSync(join(tmpdir(), 'fslk-'));
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const input = privateKey.export({ type: 'pkcs8', format: 'der' });
  try {
    const run = (name = 'sample.fslk') =>
      spawnSync(tool, ['inspect', name], {
        cwd: dir,
        input,
        windowsHide: true,
        encoding: 'utf8',
        timeout: 10000,
      });
    const put = (body) => writeFileSync(join(dir, 'sample.fslk'), seal(body, publicKey));
    put(recording(revision));
    const first = run();
    assert.equal(first.status, 0, first.stderr);
    assert.equal(first.stdout, run().stdout);
    assert.equal(JSON.parse(first.stdout).counts.checkpoints, 1);
    put(recording(revision, null, true));
    const observed = JSON.parse(run().stdout).timeline[2];
    assert.equal(observed.kind, 'vr_observed');
    assert.equal(observed.checked, false);
    put(recording('0'.repeat(40), null, true));
    assert.equal(JSON.parse(run().stdout).revision_match, false);
    put(recording(revision, 'file:///denied/SECRET_CANARY'));
    for (const result of [run(), run('Journal.log'), run('https://example.invalid/test.fslk')]) {
      assert.equal(result.status, 2);
      assert.equal(result.stdout, '');
      assert.doesNotMatch(result.stderr, /SECRET_CANARY|Journal|https/);
    }
    assert.deepEqual(readdirSync(dir), ['sample.fslk']);
  } finally {
    input.fill(0);
    rmSync(join(dir, 'sample.fslk'), { force: true });
    rmdirSync(dir);
  }
});
