import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';
const manifestPath = 'docs/dashboard-console-preserved-assets.json';
function files(directory) {
  return readdirSync(directory).flatMap((name) => {
    const path = `${directory}/${name}`;
    return statSync(path).isDirectory() ? files(path) : [path];
  });
}
function entry(path) {
  const bytes = readFileSync(path);
  return { path, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
}
if (process.argv.includes('--include-reference-images')) {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  if (manifest.referenceImages) throw new Error('Original reference images already recorded');
  const tree = spawnSync('git', ['ls-tree', '-r', '--name-only', manifest.sourceCommit], {
    encoding: 'utf8',
    windowsHide: true,
  });
  assert.equal(tree.status, 0);
  manifest.referenceImages = tree.stdout
    .trim()
    .split(/\r?\n/)
    .filter((path) => !path.startsWith('public/') && /\.(png|jpe?g|webp|svg|ico)$/i.test(path))
    .map((path) => {
      const result = spawnSync('git', ['show', `${manifest.sourceCommit}:${path}`], {
        windowsHide: true,
        maxBuffer: 25000000,
      });
      assert.equal(result.status, 0);
      return {
        path,
        bytes: result.stdout.length,
        sha256: createHash('sha256').update(result.stdout).digest('hex'),
      };
    });
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
  console.log(
    `Recorded ${manifest.referenceImages.length} original reference images from baseline ${manifest.sourceCommit}`,
  );
} else if (process.argv.includes('--record')) {
  try {
    readFileSync(manifestPath);
    throw new Error('Preservation baseline already exists');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  const sourceCommit = spawnSync('git', ['rev-parse', 'HEAD'], {
    encoding: 'utf8',
    windowsHide: true,
  }).stdout.trim();
  const assets = files('public').sort().map(entry);
  writeFileSync(
    manifestPath,
    JSON.stringify({ sourceCommit, recordedAt: new Date().toISOString(), assets }, null, 2) + '\n',
  );
  console.log(`Recorded ${assets.length} original public assets`);
} else {
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  for (const original of [...manifest.assets, ...(manifest.referenceImages ?? [])])
    assert.deepEqual(entry(original.path), original, `Original asset changed: ${original.path}`);
  console.log(
    `PASS: all ${manifest.assets.length} original public assets and ${manifest.referenceImages?.length ?? 0} original reference images remain byte-for-byte unchanged`,
  );
}
