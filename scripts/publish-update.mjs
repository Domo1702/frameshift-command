import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, statSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, basename } from 'node:path';

// Publishes only explicitly allowlisted installer artifacts. Source stays private.
const owner = 'Domo1702',
  repository = 'frameshift-command-releases';
const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
if (!/^\d+\.\d+\.\d+$/.test(version))
  throw new Error('A stable three-part release version is required');
const directory = resolve('src-tauri/target/release/bundle/nsis');
const filename = `FrameShift Command_${version}_x64-setup.exe`;
const publicFilename = filename.replaceAll(' ', '.');
const linuxArgument = process.argv.find((value) => value.startsWith('--linux-dir='))?.slice(12);
const linuxDirectory = linuxArgument ? resolve(linuxArgument) : null;
const linuxArtifacts = linuxDirectory
  ? readdirSync(linuxDirectory)
      .filter((name) => /\.(deb|rpm|AppImage)$/.test(name))
      .map((name) => resolve(linuxDirectory, name))
  : [];
if (
  linuxDirectory &&
  ['.deb', '.rpm', '.AppImage'].some(
    (extension) => linuxArtifacts.filter((name) => name.endsWith(extension)).length !== 1,
  )
)
  throw new Error('Linux release must contain exactly one DEB, RPM and AppImage');

const installerPath = resolve(directory, filename);
const signature = readFileSync(`${installerPath}.sig`, 'utf8').trim();
if (!signature || !/^[A-Za-z0-9+/=\s]+$/.test(signature))
  throw new Error('Generated updater signature required');
const notesFile = process.argv.find((value) => value.startsWith('--notes='))?.slice(8);
if (!notesFile) throw new Error('Supply --notes=path-to-reviewed-release-notes.txt');
const notes = readFileSync(notesFile, 'utf8').trim();
const tag = `v${version}`;
const releaseUrl = `https://github.com/${owner}/${repository}/releases/tag/${tag}`;
const baseUrl = `https://github.com/${owner}/${repository}/releases/download/${tag}`;
const manifest = {
  version,
  notes,
  pub_date: new Date().toISOString(),
  platforms: {
    'windows-x86_64': { url: `${baseUrl}/${publicFilename}`, signature },
  },
};
const manifestPath = resolve(directory, 'latest.json');
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
function artifact(path, name = basename(path)) {
  const bytes = readFileSync(path);
  return {
    path,
    name,
    bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex').toUpperCase(),
  };
}
const installer = artifact(installerPath);
const metadata = {
  version,
  builtAt: statSync(installerPath).mtime.toISOString(),
  installer: {
    sha256: installer.sha256,
    bytes: installer.bytes,
    file: filename,
  },
  executable: (() => {
    const result = artifact('src-tauri/target/release/frameshift-command.exe');
    return { sha256: result.sha256, bytes: result.bytes, file: 'frameshift-command.exe' };
  })(),
  signed: false,
  updaterSigned: true,
  release: releaseUrl,
  updateFeed: `https://github.com/${owner}/${repository}/releases/latest/download/latest.json`,
};
writeFileSync('docs/release.json', JSON.stringify(metadata, null, 2) + '\n');
if (!process.argv.includes('--publish')) {
  console.log(JSON.stringify({ prepared: true, ...metadata }));
  process.exit(0);
}

const credential = spawnSync('git', ['credential', 'fill'], {
  input: `protocol=https\nhost=github.com\nusername=${owner}\n\n`,
  encoding: 'utf8',
  windowsHide: true,
  env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' },
});
if (credential.status !== 0) throw new Error('Publisher GitHub authentication unavailable');
const values = Object.fromEntries(
  credential.stdout
    .split(/\r?\n/)
    .filter((line) => line.includes('='))
    .map((line) => {
      const i = line.indexOf('=');
      return [line.slice(0, i), line.slice(i + 1)];
    }),
);
const headers = {
  Authorization: `Bearer ${values.password}`,
  Accept: 'application/vnd.github+json',
  'User-Agent': 'FrameShift-Command-release-publisher',
  'X-GitHub-Api-Version': '2022-11-28',
};
const api = (path, options = {}) =>
  fetch('https://api.github.com' + path, {
    ...options,
    headers: { ...headers, ...options.headers },
    signal: AbortSignal.timeout(30_000),
  });
const jsonWrite = (method, body) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});
const identity = await api('/user');
if (!identity.ok || (await identity.json()).login !== owner)
  throw new Error('Publisher account mismatch');
const repoResponse = await api(`/repos/${owner}/${repository}`);
if (!repoResponse.ok) throw new Error('Download repository unavailable');
const repo = await repoResponse.json();
if (repo.owner.login !== owner || repo.private !== false || !repo.permissions?.admin)
  throw new Error('Download repository identity/control mismatch');
const sourceResponse = await api(`/repos/${owner}/frameshift-command`);
if (!sourceResponse.ok || (await sourceResponse.json()).private !== true)
  throw new Error('Source repository privacy could not be verified');
const latest = await api(`/repos/${owner}/${repository}/releases/latest`);
if (latest.ok) {
  const latestTag = (await latest.json()).tag_name.replace(/^v/, '');
  if (!/^\d+\.\d+\.\d+$/.test(latestTag))
    throw new Error('Latest release version could not be validated');
  const current = version.split('.').map(Number),
    previous = latestTag.split('.').map(Number);
  const difference = current.map((part, i) => part - previous[i]).find((part) => part !== 0) || 0;
  if (difference < 0) throw new Error('Refusing to replace a newer public release');
} else if (latest.status !== 404) throw new Error('Cannot inspect latest release');
let response = await api(`/repos/${owner}/${repository}/releases/tags/${tag}`);
if (response.status === 404)
  response = await api(
    `/repos/${owner}/${repository}/releases`,
    jsonWrite('POST', {
      tag_name: tag,
      name: `FrameShift Command ${version}`,
      draft: true,
      prerelease: false,
      body: `${notes}\n\nWindows and Linux x64 release. Existing updater-enabled Windows installations can update in-app; the manual installer is also available below.\n\nUpdater artifacts are cryptographically signed. Windows Authenticode signing is not configured. Your settings, builds and journal data are preserved. No GitHub sign-in is needed to download.\n\nSHA-256: ${installer.sha256}`,
    }),
  );
if (!response.ok) throw new Error('Release preparation failed: ' + response.status);
let release = await response.json();
const artifacts = [
  artifact(installerPath, publicFilename),
  artifact(`${installerPath}.sig`, `${publicFilename}.sig`),
  artifact(manifestPath, 'latest.json'),
  ...linuxArtifacts.map((path) => artifact(path)),
];
const uploaded = [];
for (const item of artifacts) {
  let asset = release.assets.find((entry) => entry.name === item.name);
  if (asset && item.name === 'latest.json') {
    // Reuse the immutable original manifest on retry; only publication date may differ.
    const remoteResponse = await api(`/repos/${owner}/${repository}/releases/assets/${asset.id}`, {
      headers: { Accept: 'application/octet-stream' },
    });
    if (!remoteResponse.ok) throw new Error('Existing manifest could not be verified');
    const bytes = Buffer.from(await remoteResponse.arrayBuffer());
    const remote = JSON.parse(bytes.toString('utf8'));
    if (
      remote.version !== version ||
      remote.notes !== notes ||
      JSON.stringify(remote.platforms) !== JSON.stringify(manifest.platforms)
    )
      throw new Error('Existing manifest differs from prepared release');
    writeFileSync(manifestPath, bytes);
    item.bytes = bytes.length;
    item.sha256 = createHash('sha256').update(bytes).digest('hex').toUpperCase();
  }
  if (!asset) {
    const url = new URL(release.upload_url.replace(/\{.*$/, ''));
    if (
      url.origin !== 'https://uploads.github.com' ||
      !url.pathname.startsWith(`/repos/${owner}/${repository}/releases/`)
    )
      throw new Error('Unexpected upload destination');
    url.searchParams.set('name', item.name);
    const bytes = readFileSync(item.path);
    const upload = await fetch(url, {
      method: 'POST',
      headers: {
        ...headers,
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(bytes.length),
      },
      body: bytes,
      signal: AbortSignal.timeout(180_000),
    });
    if (!upload.ok) throw new Error('Asset upload failed: ' + upload.status);
    asset = await upload.json();
  }
  if (
    asset.state !== 'uploaded' ||
    asset.size !== item.bytes ||
    asset.digest?.toLowerCase() !== 'sha256:' + item.sha256.toLowerCase()
  )
    throw new Error('Uploaded artifact checksum differs: ' + item.name);
  uploaded.push({
    name: asset.name,
    bytes: asset.size,
    sha256: item.sha256,
    url: asset.browser_download_url,
  });
}
if (release.draft) {
  const publish = await api(
    `/repos/${owner}/${repository}/releases/${release.id}`,
    jsonWrite('PATCH', { draft: false, make_latest: 'true' }),
  );
  if (!publish.ok) throw new Error('Release publication failed: ' + publish.status);
  release = await publish.json();
}
const anonymous = await fetch(metadata.updateFeed, {
  signal: AbortSignal.timeout(30_000),
  cache: 'no-store',
});
if (!anonymous.ok) throw new Error('Anonymous updater feed unavailable after publication');
const feed = await anonymous.json();
if (
  feed.version !== version ||
  JSON.stringify(feed.platforms) !== JSON.stringify(manifest.platforms)
)
  throw new Error('Public update feed mismatch');
const result = {
  version,
  release: release.html_url,
  updateFeed: metadata.updateFeed,
  sourcePrivate: true,
  anonymousFeed: true,
  artifacts: uploaded.map((item) => ({ ...item, url: `${baseUrl}/${item.name}` })),
};
writeFileSync(
  resolve(directory, 'publication-verification.json'),
  JSON.stringify(result, null, 2) + '\n',
);
console.log(JSON.stringify(result));
