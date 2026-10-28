import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';

// Mirror only the three verified stable artifacts into the PRIVATE source release.
// The public publisher runs first. No source archive, keys or runtime data upload.
const owner = 'Domo1702',
  repo = 'frameshift-command',
  downloads = 'frameshift-command-releases';
const version = JSON.parse(readFileSync('package.json', 'utf8')).version;
const source = process.argv.find((v) => v.startsWith('--source='))?.slice(9);
if (!/^\d+\.\d+\.\d+$/.test(version) || !/^[a-f0-9]{40}$/.test(source ?? ''))
  throw Error('Stable version and --source=<commit> required');
const tag = `v${version}`,
  name = `FrameShift.Command_${version}_x64-setup.exe`;
const directory = resolve('src-tauri/target/release/bundle/nsis');
const artifacts = [
  { name, path: resolve(directory, `FrameShift Command_${version}_x64-setup.exe`) },
  {
    name: `${name}.sig`,
    path: resolve(directory, `FrameShift Command_${version}_x64-setup.exe.sig`),
  },
  { name: 'latest.json', path: resolve(directory, 'latest.json') },
].map((a) => {
  const bytes = readFileSync(a.path);
  return { ...a, bytes, sha256: createHash('sha256').update(bytes).digest('hex') };
});
const credential = spawnSync('git', ['credential', 'fill'], {
  input: `protocol=https\nhost=github.com\nusername=${owner}\n\n`,
  encoding: 'utf8',
  windowsHide: true,
  env: { ...process.env, GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never' },
});
const password = credential.stdout
  ?.split(/\r?\n/)
  .find((v) => v.startsWith('password='))
  ?.slice(9);
if (credential.status || !password) throw Error('GitHub credentials unavailable');
const headers = {
  Authorization: `Bearer ${password}`,
  Accept: 'application/vnd.github+json',
  'User-Agent': 'FrameShift-private-release-publisher',
  'X-GitHub-Api-Version': '2022-11-28',
};
const api = (path, options = {}) =>
  fetch('https://api.github.com' + path, {
    ...options,
    headers: { ...headers, ...options.headers },
    signal: AbortSignal.timeout(30000),
  });
const body = (method, value) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(value),
});
async function checked(path) {
  const r = await api(path);
  if (!r.ok) throw Error(`GitHub ${r.status}: ${path}`);
  return r.json();
}
if ((await checked('/user')).login !== owner) throw Error('Publisher identity mismatch');
const metadata = await checked(`/repos/${owner}/${repo}`);
if (metadata.private !== true || metadata.owner.login !== owner || !metadata.permissions?.admin)
  throw Error('Private source ownership/privacy mismatch');
const head = await checked(`/repos/${owner}/${repo}/git/ref/heads/master`),
  tagged = await checked(`/repos/${owner}/${repo}/git/ref/tags/${tag}`);
if (head.object.sha !== source || tagged.object.sha !== source)
  throw Error('Master and source tag must match the approved release commit');
const publicRepo = await checked(`/repos/${owner}/${downloads}`);
if (publicRepo.private !== false || publicRepo.owner.login !== owner)
  throw Error('Public distribution identity mismatch');
const published = await checked(`/repos/${owner}/${downloads}/releases/tags/${tag}`);
if (published.draft || published.prerelease)
  throw Error('Public stable release must be published first');
for (const a of artifacts) {
  const remote = published.assets.find((r) => r.name === a.name);
  if (remote?.size !== a.bytes.length || remote?.digest?.toLowerCase() !== `sha256:${a.sha256}`)
    throw Error('Public asset does not match private mirror: ' + a.name);
}
const notes = readFileSync(`docs/release-notes-${version}.txt`, 'utf8').trim();
let response = await api(`/repos/${owner}/${repo}/releases/tags/${tag}`);
if (response.status === 404)
  response = await api(
    `/repos/${owner}/${repo}/releases`,
    body('POST', {
      tag_name: tag,
      target_commitish: source,
      name: `FrameShift Command ${version}`,
      draft: true,
      prerelease: false,
      body: `${notes}\n\nPrivate source release. Updater-signed Windows x64 installer.\n\nSHA-256: ${artifacts[0].sha256.toUpperCase()}`,
    }),
  );
if (!response.ok) throw Error('Private release preparation failed: ' + response.status);
let release = await response.json();
const assets = [];
for (const a of artifacts) {
  let asset = release.assets.find((r) => r.name === a.name);
  if (!asset) {
    const url = new URL(release.upload_url.replace(/\{.*$/, ''));
    if (
      url.origin !== 'https://uploads.github.com' ||
      !url.pathname.startsWith(`/repos/${owner}/${repo}/releases/`)
    )
      throw Error('Unexpected upload destination');
    url.searchParams.set('name', a.name);
    const upload = await fetch(url, {
      method: 'POST',
      headers: {
        ...headers,
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(a.bytes.length),
      },
      body: a.bytes,
      signal: AbortSignal.timeout(180000),
    });
    if (!upload.ok) throw Error('Private asset upload failed: ' + upload.status);
    asset = await upload.json();
  }
  if (
    asset.state !== 'uploaded' ||
    asset.size !== a.bytes.length ||
    asset.digest?.toLowerCase() !== `sha256:${a.sha256}`
  )
    throw Error('Private asset checksum mismatch');
  assets.push({
    name: a.name,
    bytes: a.bytes.length,
    sha256: a.sha256.toUpperCase(),
    url: `https://github.com/${owner}/${repo}/releases/download/${tag}/${a.name}`,
  });
}
if (release.draft) {
  const r = await api(
    `/repos/${owner}/${repo}/releases/${release.id}`,
    body('PATCH', { draft: false, make_latest: 'true' }),
  );
  if (!r.ok) throw Error('Private release publication failed: ' + r.status);
  release = await r.json();
}
const report = {
  version,
  repository: metadata.html_url,
  private: true,
  sourceCommit: source,
  masterCommit: source,
  masterPromoted: true,
  release: release.html_url,
  tag,
  assets,
  verifiedAt: new Date().toISOString(),
};
writeFileSync(
  `docs/release-${version}-private-publication.json`,
  JSON.stringify(report, null, 2) + '\n',
);
console.log(JSON.stringify(report));
