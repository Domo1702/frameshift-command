import { readFileSync, readdirSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { digest, root } from './i18n-catalogues.mjs';

const config = JSON.parse(readFileSync(join(root, 'src-tauri/tauri.preview.conf.json')));
const expected = new Map(
  Object.entries(config.bundle.resources)
    .filter(([source]) => !source.endsWith('/'))
    .map(([source, destination]) => [
      basename(destination),
      { destination, sha256: digest(readFileSync(join(root, 'src-tauri', source))) },
    ]),
);

try {
  if (process.argv.length !== 3) throw new Error('Specify an extracted Preview package directory');
  const found = files(resolve(process.argv[2]));
  for (const [name, { destination, sha256 }] of expected) {
    const matches = found.filter((file) => file.replaceAll('\\', '/').endsWith('/' + destination));
    if (matches.length !== 1 || digest(readFileSync(matches[0])) !== sha256)
      throw new Error('Missing, duplicate or mismatched package notice: ' + name);
  }
  if (found.some((file) => /kokoro|\.onnx$/i.test(basename(file))))
    throw new Error('Unapproved voice runtime or model file in Preview package');
  console.log(`Verified ${expected.size} packaged notices and separate Supertonic provisioning`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}

function files(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) return files(path);
    return entry.isFile() ? [path] : [];
  });
}
