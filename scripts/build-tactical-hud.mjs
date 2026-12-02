import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';

if (!['win32', 'linux'].includes(process.platform)) {
  console.error('The Tactical HUD helper builds on Windows and Linux X11.');
  process.exit(1);
}

// WHY: the preview builder container (packaging/preview-builder) cross-compiles the Windows helper on Linux.
const toolchainFlag = process.argv.indexOf('--windows-toolchain');
const windowsToolchain = toolchainFlag === -1 ? undefined : process.argv[toolchainFlag + 1];
if (toolchainFlag !== -1 && !windowsToolchain) {
  console.error('--windows-toolchain needs the path of a CMake toolchain file.');
  process.exit(1);
}

const source = resolve('native/tactical-hud');
const target = windowsToolchain ? 'windows-x64-cross' : process.platform + '-' + process.arch;
const work = resolve('.tools/tactical-hud', target);
const bundle = resolve('.tools/tactical-hud/bundle');
const cmake = process.env.CMAKE ?? 'cmake';
function run(args) {
  const result = spawnSync(cmake, args, { stdio: 'inherit' });
  if (result.status !== 0) {
    if (result.error) console.error(result.error.message);
    process.exit(result.status ?? 1);
  }
}

const options = [
  '-S',
  source,
  '-B',
  work,
  '-DCMAKE_BUILD_TYPE=Release',
  '-DCMAKE_TRY_COMPILE_CONFIGURATION=Release',
];
if (windowsToolchain)
  options.push('-G', 'Ninja', '-DCMAKE_TOOLCHAIN_FILE=' + resolve(windowsToolchain));
if (process.platform === 'win32' && !process.env.CMAKE_GENERATOR) {
  const toolsReady = spawnSync('where.exe', ['nmake.exe'], { stdio: 'ignore' }).status === 0;
  if (toolsReady) options.push('-G', 'NMake Makefiles');
  else {
    const architecture = { x64: 'x64', arm64: 'ARM64', ia32: 'Win32' }[process.arch];
    if (architecture) options.push('-A', architecture);
  }
}
run(options);
run(['--build', work, '--config', 'Release', '--parallel']);
mkdirSync(bundle, { recursive: true });
for (const binary of [
  'frameshift-tactical-hud.exe',
  'frameshift-tactical-hud',
  'openvr_api.dll',
  'libopenvr_api.so',
  'OPENVR-LICENSE.txt',
]) {
  const stale = resolve(bundle, binary);
  if (existsSync(stale)) rmSync(stale);
}
run(['--install', work, '--config', 'Release', '--prefix', bundle]);
