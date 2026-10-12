// Explicit maintenance task: public reference data only; no commander/journal input.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import ts from 'typescript';
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
const normalized = (name) => name.toLowerCase().replace(/[^a-z0-9]/g, '');
const aliases = {
  sidewindermki: 'sidewinder',
  eaglemkii: 'eagle',
  vipermkiii: 'viper',
  cobramkiii: 'cobramkiii',
};
const key = (name) => aliases[normalized(name)] ?? normalized(name);
const decode = (value) =>
  value.replaceAll('&amp;', '&').replaceAll('&#39;', "'").replaceAll('&quot;', '"');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(url) {
  const result = await fetch(url, { signal: AbortSignal.timeout(25000) });
  if (!result.ok) throw new Error(`${result.status}: ${url}`);
  return result;
}
const source = ts.createSourceFile(
  'engineers.ts',
  readFileSync('src/lib/engineers.ts', 'utf8'),
  ts.ScriptTarget.Latest,
  true,
);
let systems;
function visit(node) {
  if (ts.isVariableDeclaration(node) && node.name.getText(source) === 'rows') {
    systems = [...new Set(node.initializer.expression.elements.map((row) => row.elements[1].text))];
  }
  ts.forEachChild(node, visit);
}
visit(source);
const retrieved = new Date().toISOString();
const coordinates = [];
for (const system of process.argv.includes('--missing') ? [] : systems) {
  const url =
    'https://www.edsm.net/api-v1/system?' +
    new URLSearchParams({ systemName: system, showCoordinates: '1', showId: '1' });
  const response = await get(url);
  const record = await response.json();
  if (
    key(record.name ?? '') !== key(system) ||
    !['x', 'y', 'z'].every((k) => Number.isFinite(record.coords?.[k]))
  )
    throw new Error(`Missing coordinates: ${system}`);
  coordinates.push({ ...record, source: url });
  await wait(150);
}
if (coordinates.length) {
  writeFileSync(
    'data/engineer-systems.json',
    JSON.stringify({ provider: 'EDSM', retrieved, systems: coordinates }, null, 2) + '\n',
  );
  console.log(`Pinned ${coordinates.length} engineer systems`);
}
mkdirSync('public/ships/photos', { recursive: true });
mkdirSync('.tools/ship-research', { recursive: true });
const catalog = JSON.parse(readFileSync('data/catalog.json', 'utf8'));
const names = new Map(
  readFileSync('data/shipyard.csv', 'utf8')
    .split(/\r?\n/)
    .slice(1)
    .map((r) => {
      const cols = r.split(',');
      return [cols[1]?.toLowerCase(), cols[2]];
    }),
);
const symbols = [
  ...new Set([
    ...Object.keys(catalog.ships),
    ...readdirSync('public/ships')
      .filter((n) => n.endsWith('.svg'))
      .map((n) => n.slice(0, -4)),
  ]),
];
const ships = new Map();
for (const symbol of symbols) {
  const name = catalog.ships[symbol]?.properties.name ?? names.get(symbol);
  if (!name) throw new Error('Unknown hull identity: ' + symbol);
  const ship = ships.get(key(name)) ?? { name, symbols: [] };
  ship.symbols.push(symbol);
  ships.set(key(name), ship);
}
const prior = existsSync('data/ship-media.json')
  ? JSON.parse(readFileSync('data/ship-media.json', 'utf8'))
  : undefined;
const photos = process.argv.includes('--missing')
    ? (prior?.photos ?? [])
    : (prior?.photos ?? []).filter((p) => p.provider === 'Inara'),
  missing = [];
for (const ship of ships.values()) {
  if (photos.some((photo) => key(photo.name) === key(ship.name))) continue;
  const slugName =
    { Sidewinder: 'sidewinder', Eagle: 'eagle', Viper: 'viper-mk-iii' }[ship.name] ??
    ship.name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const page = `https://www.elitedangerous.com/equipment/starships/${slugName}`;
  try {
    const response = await get(page);
    const html = await response.text();
    writeFileSync(`.tools/ship-research/${slugName}.html`, html);
    const tags = [...html.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);
    const tag = tags.find(
      (t) => key(decode(t.match(/\balt="([^"]+)"/)?.[1] ?? '')) === key(ship.name),
    );
    const url = decode(tag?.match(/\bsrc="([^"]+)"/)?.[1] ?? '');
    if (!url.startsWith('https://image-service.zaonce.net/'))
      throw new Error('No verified official hull photo');
    const image = await get(url);
    if (!image.headers.get('content-type')?.startsWith('image/webp'))
      throw new Error('Unexpected image format');
    const bytes = Buffer.from(await image.arrayBuffer());
    if (
      bytes.length < 1000 ||
      bytes.length > 4_000_000 ||
      bytes.toString('ascii', 0, 4) !== 'RIFF' ||
      bytes.toString('ascii', 8, 12) !== 'WEBP'
    )
      throw new Error('Invalid image');
    const file = key(ship.name) + '.webp';
    writeFileSync('public/ships/photos/' + file, bytes);
    photos.push({
      ...ship,
      profile: response.url,
      source: url,
      local: '/ships/photos/' + file,
      bytes: bytes.length,
      sha256: sha(bytes),
    });
    console.log('Ship photo: ' + ship.name);
  } catch (error) {
    missing.push({ ...ship, page, reason: String(error.message) });
    console.log('Unavailable: ' + ship.name + ' (' + error.message + ')');
  }
  await wait(200);
}
writeFileSync(
  'data/ship-media.json',
  JSON.stringify(
    {
      provider: 'Frontier Developments',
      retrieved,
      notice:
        'Official Elite Dangerous game artwork belongs to Frontier Developments. Public ship-page images bundled for this personal local companion; not represented as MIT-licensed.',
      photos,
      missing,
    },
    null,
    2,
  ) + '\n',
);
console.log(`${photos.length} matching ship photos; ${missing.length} unavailable`);
