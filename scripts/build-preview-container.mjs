// Builds the combined Preview installers for Linux and Windows in the preview builder container, on a Linux host
// (Docker or Podman) or a Windows host (Docker Desktop). It builds the working tree of the current branch,
// uncommitted and new (not ignored) files included: intermediate builds for the user to try and hand to a tester,
// never releases. Agents do not run it (AGENTS.md). See docs/PREVIEW-BUILDER.md.
//   node scripts/build-preview-container.mjs [linux|windows|all]
//   node scripts/build-preview-container.mjs --label   prints the delivery folder name for the working tree
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const image = 'frameshift-preview-builder';
const version = JSON.parse(readFileSync('src-tauri/tauri.preview.conf.json', 'utf8')).version;
const head = git(['rev-parse', 'HEAD']);
const commit = snapshot();
const label = `${version}-${head.slice(0, 7)}${commit === head ? '' : `-wip-${commit.slice(0, 7)}`}`;
if (process.argv[2] === '--label') {
  console.log(label);
  process.exit(0);
}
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

if (commit !== head) console.log(`Building the working tree: ${head} with uncommitted changes.`);
const delivery = resolve('.tools/preview/delivery', label);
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

/**
 * The commit to build: HEAD when the working tree is clean, otherwise a commit object holding the working tree.
 * WHY: these are test builds, made from what is on disk. The snapshot is written through a temporary index, so the
 * branch, the index and the refs are untouched; the container fetches it by ID. Its dates are HEAD's, so the same
 * tree always gives the same ID and the same delivery folder.
 */
function snapshot() {
  const folder = mkdtempSync(join(tmpdir(), 'frameshift-snapshot-'));
  try {
    const env = { ...process.env, GIT_INDEX_FILE: join(folder, 'index') };
    git(['read-tree', 'HEAD'], env);
    git(['add', '--all'], env);
    const tree = git(['write-tree'], env);
    if (tree === git(['rev-parse', 'HEAD^{tree}'])) return head;
    const date = git(['log', '-1', '--format=%cI', 'HEAD']);
    const who = 'FrameShift preview builder';
    return git(
      ['commit-tree', tree, '-p', 'HEAD', '-m', 'Working tree snapshot for a preview build'],
      {
        ...process.env,
        GIT_AUTHOR_NAME: who,
        GIT_AUTHOR_EMAIL: 'preview-builder@localhost',
        GIT_AUTHOR_DATE: date,
        GIT_COMMITTER_NAME: who,
        GIT_COMMITTER_EMAIL: 'preview-builder@localhost',
        GIT_COMMITTER_DATE: date,
      },
    );
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

function git(args, env = process.env) {
  const result = spawnSync('git', args, { encoding: 'utf8', env });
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
