// Builds the combined Preview installers for Linux and Windows in the preview builder container, on a Linux host
// (Docker or Podman) or a Windows host (Docker Desktop). See docs/PREVIEW-BUILDER.md.
//   node scripts/build-preview-container.mjs [linux|windows|all]
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const image = 'frameshift-preview-builder';
const platforms = process.argv[2] ?? 'all';
if (!['linux', 'windows', 'all'].includes(platforms)) {
  console.error(`Unknown platform '${platforms}': use linux, windows or all.`);
  process.exit(2);
}

const engine = ['docker', 'podman'].find((name) => spawnSync(name, ['--version']).status === 0);
if (!engine) {
  console.error('Install Docker (Docker Desktop on Windows) or Podman to build in the container.');
  process.exit(1);
}

const commit = git(['rev-parse', 'HEAD']);
if (git(['status', '--porcelain']) !== '') {
  console.warn(`Uncommitted changes are not built: the installers come from commit ${commit}.`);
}
const version = JSON.parse(readFileSync('src-tauri/tauri.preview.conf.json', 'utf8')).version;
const delivery = resolve('.tools/preview/delivery', `${version}-${commit.slice(0, 7)}`);
mkdirSync(delivery, { recursive: true });

run([engine, 'build', '--tag', image, 'packaging/preview-builder']);
run([
  engine,
  'run',
  '--rm',
  '--volume',
  `${resolve('.')}:/src:ro`,
  '--volume',
  `${delivery}:/out`,
  // WHY: named volumes keep the crate download and compile caches between builds.
  '--volume',
  'frameshift-preview-cargo:/usr/local/cargo/registry',
  '--volume',
  'frameshift-preview-target:/cache/target',
  '--volume',
  'frameshift-preview-npm:/root/.npm',
  '--env',
  'CARGO_TARGET_DIR=/cache/target',
  image,
  commit,
  platforms,
]);
console.log(`Delivery folder: ${delivery}`);

function git(args) {
  const result = spawnSync('git', args, { encoding: 'utf8' });
  if (result.status !== 0) {
    console.error(result.stderr || `git ${args.join(' ')} failed`);
    process.exit(1);
  }
  return result.stdout.trim();
}

function run([command, ...args]) {
  const result = spawnSync(command, args, { stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
