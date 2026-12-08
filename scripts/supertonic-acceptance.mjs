import { spawnSync } from 'node:child_process';
import { lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { digest, readCatalogue, registry, root } from './i18n-catalogues.mjs';

try {
  const { values } = parseArgs({
    options: { pack: { type: 'string' }, out: { type: 'string' }, app: { type: 'string' } },
  });
  const platform = { win32: 'windows', linux: 'linux' }[process.platform];
  if (!platform || process.arch !== 'x64') throw new Error('Requires native Windows or Linux x64');
  if (!values.pack || !values.out || (platform === 'windows' && !values.app))
    throw new Error(
      'Specify --pack <verified-pack> --out <new-directory> and on Windows --app <preview-exe>',
    );
  const pack = resolve(values.pack);
  const out = resolve(values.out);
  const app = values.app && resolve(values.app);
  const manifest = JSON.parse(readFileSync(join(root, 'data/voices/supertonic-v1.json')));
  for (const asset of manifest.files.filter(
    (row) => row.platform === 'all' || row.platform === platform,
  )) {
    const file = join(pack, asset.target);
    const info = lstatSync(file);
    if (!info.isFile() || info.size !== asset.size || digest(readFileSync(file)) !== asset.sha256)
      throw new Error('Supertonic asset identity mismatch: ' + asset.target);
  }
  mkdirSync(out);
  const results = [];
  for (const [locale, entry] of Object.entries(registry)) {
    const speech = readCatalogue(locale, 'speech').leaves;
    for (const key of ['preview.customSample', 'navigation.fsd', 'mining.cargoFull']) {
      const sample = speech
        .get(key)
        .trim()
        .replace(/\s+/g, ' ')
        .replace(/\.+$/, '')
        .replaceAll('. ', ', ');
      if (!sample || /{{|}}/.test(sample))
        throw new Error(`Invalid fixture phrase ${locale}/${key}`);
      const output = join(out, `${locale}-${key}.wav`);
      const start = performance.now();
      infer(platform, app, pack, output, locale, entry.supertonicCode, sample);
      results.push({
        locale,
        key,
        code: entry.supertonicCode,
        elapsedMs: Math.round(performance.now() - start),
        ...pcm(readFileSync(output)),
        sha256: digest(readFileSync(output)),
      });
    }
    console.log(`${locale}: three samples generated`);
  }
  const receipt = {
    platform,
    pack: manifest.id,
    appSha256: app ? digest(readFileSync(app)) : null,
    results,
  };
  writeFileSync(join(out, 'speech-inference.json'), JSON.stringify(receipt, null, 2) + '\n', {
    flag: 'wx',
  });
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

function infer(platform, app, pack, output, locale, code, text) {
  const cwd = join(pack, 'model');
  const threads = 2;
  const speaker = 0;
  const speed = 0.85;
  const steps = 10;
  const options = { cwd, windowsHide: true, timeout: 55_000, encoding: 'utf8' };
  const models = {
    'duration-predictor': 'duration_predictor.int8.onnx',
    'text-encoder': 'text_encoder.int8.onnx',
    'vector-estimator': 'vector_estimator.int8.onnx',
    vocoder: 'vocoder.int8.onnx',
    'tts-json': 'tts.json',
    'unicode-indexer': 'unicode_indexer.bin',
    'voice-style': 'voice.bin',
  };
  const result =
    platform === 'windows'
      ? spawnSync(app, ['--supertonic-worker', output], {
          ...options,
          input: JSON.stringify({ locale, text, threads, speaker, speed, steps }),
        })
      : spawnSync(
          join(pack, 'runtime/sherpa-onnx-offline-tts'),
          [
            '--debug=0',
            '--provider=cpu',
            `--num-threads=${threads}`,
            ...Object.entries(models).map(([field, file]) => `--supertonic-${field}=./${file}`),
            `--lang=${code}`,
            `--num-steps=${steps}`,
            `--sid=${speaker}`,
            `--speed=${speed}`,
            `--output-filename=${output}`,
            '--',
            text,
          ],
          options,
        );
  if (result.error) throw result.error;
  if (result.status !== 0)
    throw new Error(
      `Supertonic exited ${result.status} for ${locale}: ${result.stderr.slice(-500)}`,
    );
}

function pcm(bytes) {
  if (
    bytes.length < 44 ||
    bytes.toString('ascii', 0, 4) !== 'RIFF' ||
    bytes.toString('ascii', 8, 12) !== 'WAVE' ||
    bytes.readUInt32LE(4) !== bytes.length - 8
  )
    throw new Error('Invalid WAV container');
  let rate = 0;
  let waveform = null;
  for (let cursor = 12; cursor + 8 <= bytes.length;) {
    const name = bytes.toString('ascii', cursor, cursor + 4);
    const length = bytes.readUInt32LE(cursor + 4);
    const start = cursor + 8;
    if (start + length > bytes.length) throw new Error('Truncated WAV chunk');
    if (name === 'fmt ' && length >= 16) {
      if (
        bytes.readUInt16LE(start) !== 1 ||
        bytes.readUInt16LE(start + 2) !== 1 ||
        bytes.readUInt16LE(start + 12) !== 2 ||
        bytes.readUInt16LE(start + 14) !== 16
      )
        throw new Error('Expected mono PCM16 audio');
      rate = bytes.readUInt32LE(start + 4);
      if (bytes.readUInt32LE(start + 8) !== rate * 2) throw new Error('Invalid WAV byte rate');
    } else if (name === 'data') waveform = bytes.subarray(start, start + length);
    cursor = start + length + (length % 2);
  }
  if (!waveform || waveform.length % 2 || rate < 8000 || rate > 192000)
    throw new Error('Invalid WAV sample data');
  let peak = 0;
  for (let index = 0; index < waveform.length; index += 2)
    peak = Math.max(peak, Math.abs(waveform.readInt16LE(index)));
  const seconds = waveform.length / (rate * 2);
  if (seconds < 0.15 || peak < 100) throw new Error('WAV has no usable speech signal');
  return { rate, seconds, peak };
}
