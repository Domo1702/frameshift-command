import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

if (process.platform !== 'linux') {
  console.error('Run the Linux Preview build on a Linux host.');
  process.exit(1);
}

const preview = JSON.parse(readFileSync('src-tauri/tauri.preview.conf.json', 'utf8'));
const linux = JSON.parse(readFileSync('src-tauri/tauri.linux.conf.json', 'utf8')).bundle;
const system = linux.linux.deb.depends;
const allBundles = process.argv.includes('--all-bundles');
const config = {
  ...preview,
  bundle: {
    ...preview.bundle,
    ...linux,
    targets: allBundles ? ['deb', 'rpm', 'appimage'] : ['deb'],
    linux: {
      deb: {
        depends: [
          ...system,
          'libgl1',
          'libx11-6',
          'libxext6',
          'libxrender1',
          'libxrandr2',
          'xfonts-base',
        ],
      },
      rpm: {
        depends: [
          'webkit2gtk4.1',
          'gtk3',
          'libglvnd-glx',
          'libX11',
          'libXext',
          'libXrender',
          'libXrandr',
          'xorg-x11-fonts-misc',
        ],
      },
    },
  },
};
const result = spawnSync(
  'npm',
  [
    'exec',
    'tauri',
    '--',
    'build',
    '--features',
    'preview',
    '--config',
    JSON.stringify(config),
    '--ci',
  ],
  {
    stdio: 'inherit',
    env: { ...process.env, FRAMESHIFT_PREVIEW_VERSION: preview.version },
  },
);
process.exit(result.status ?? 1);
