import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const resource = new URL('../src/localization/terminology/eddi.json', import.meta.url);
const manifestFile = new URL('../src/localization/terminology/eddi-source.json', import.meta.url);
const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
if (manifest.schemaVersion !== 1 || !/^[a-f\d]{40}$/.test(manifest.revision)) {
  throw new Error('Unsupported or invalid terminology source manifest');
}
const [directory, mode = '--check'] = process.argv.slice(2);
if (!directory || !['--check', '--write', '--dry-run'].includes(mode)) {
  throw new Error(
    'Usage: node scripts/import-terminology.mjs <pinned RESX directory> [--check|--dry-run|--write]',
  );
}

const sort = ([a], [b]) => (a < b ? -1 : a > b ? 1 : 0);
const knownEntities = new Map([
  ['material', new Set(readDataset('catalog').materials.map((row) => row.symbol.toLowerCase()))],
  [
    'commodity',
    new Set(
      ['commodities', 'rare-commodities'].flatMap((file) =>
        readDataset(file).map((row) => row.symbol.toLowerCase()),
      ),
    ),
  ],
]);
function readDataset(name) {
  return JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url), 'utf8'));
}

const xmlEntities = { amp: '&', apos: "'", quot: '"', lt: '<', gt: '>' };
function decodeXml(value) {
  return value.replace(/&([^;]*);/g, (_, key) => {
    if (Object.hasOwn(xmlEntities, key)) return xmlEntities[key];
    if (/^#(?:x[\da-f]+|\d+)$/i.test(key)) {
      return String.fromCodePoint(
        key[1] === 'x' ? parseInt(key.slice(2), 16) : Number(key.slice(1)),
      );
    }
    throw new Error('Unknown XML reference ' + key);
  });
}

/** A pinned source file's text, refused unless it is the Git blob the manifest names. */
function readPinned(file) {
  const bytes = readFileSync(join(directory, file));
  const hash = createHash('sha1')
    .update('blob ' + bytes.length + '\0')
    .update(bytes)
    .digest('hex');
  if (hash !== manifest.blobs[file]) throw new Error('Unexpected Git blob for ' + file);
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

/**
 * EDDI names modules by kind ("FrameShiftDrive"), not by size and class, so `ModuleDefinitions.cs` maps each journal
 * symbol to its kind. Only kinds with a name are kept.
 */
function readModuleSymbols(names) {
  const symbols = {};
  for (const [, symbol, kind] of readPinned(manifest.moduleSymbols).matchAll(
    /new\(\s*"([A-Za-z0-9_]+)",\s*"([^"]+)"/g,
  )) {
    const key = symbol.toLowerCase();
    if (Object.hasOwn(symbols, key)) throw new Error('Duplicate module symbol ' + symbol);
    const named = names.get(kind.toLowerCase());
    if (named) symbols[key] = named.id;
  }
  if (!Object.keys(symbols).length) throw new Error('No module symbols read');
  return Object.fromEntries(Object.entries(symbols).sort(sort));
}

function readNames(family, culture) {
  const file = family + (culture ? '.' + culture : '') + '.resx';
  const xml = readPinned(file);
  const tail = xml.split('</xsd:schema>');
  if (tail.length !== 2 || !tail[1].trim().endsWith('</root>')) {
    throw new Error('Unrecognised RESX structure in ' + file);
  }
  const names = new Map();
  for (const [, id, raw] of tail[1].matchAll(
    /<data name="([^"]+)" xml:space="preserve">\s*<value>([^<]*)<\/value>/g,
  )) {
    // EDDI's generic lookup messages share the same file with its entity names.
    if (['Unknown', 'UnknownName', 'UnknownPrefix', 'UnknownPlaceholder'].includes(id)) continue;
    const text = decodeXml(raw).normalize('NFC').trim();
    if (!text || text.length > 200 || /[\p{Cc}\p{Cs}\u202a-\u202e\u2066-\u2069]/u.test(text)) {
      throw new Error('Invalid entity text in ' + file + ' for ' + id);
    }
    if (names.has(id.toLowerCase())) throw new Error('Duplicate entity ' + id + ' in ' + file);
    names.set(id.toLowerCase(), { id, text });
  }
  if (!names.size) throw new Error('No names read from ' + file);
  return names;
}

const categories = {};
for (const [category, family] of Object.entries(manifest.categories).sort(sort)) {
  const baseline = readNames(family, '');
  const available = knownEntities.get(category);
  const localized = Object.fromEntries(
    Object.entries(manifest.locales)
      .filter(([locale]) => locale !== 'en-GB')
      .map(([locale, culture]) => [locale, readNames(family, culture)]),
  );
  const entries = {};
  for (const [key, { id, text }] of [...baseline].sort(sort)) {
    if (available && !available.has(key)) continue;
    if ((category === 'planetClass' || category === 'blueprint') && id === 'None') continue;
    const names = {};
    for (const [locale, translations] of Object.entries(localized)) {
      const name = translations.get(key)?.text;
      if (name) names[locale] = name;
    }
    entries[id] = { english: text, names };
  }
  categories[category] =
    category === 'module'
      ? { family, entries, symbols: readModuleSymbols(baseline) }
      : { family, entries };
}
const result = {
  schemaVersion: manifest.schemaVersion,
  version: manifest.version,
  revision: manifest.revision,
  categories,
};
const output = JSON.stringify(result, null, 2) + '\n';
let previous;
try {
  previous = readFileSync(resource, 'utf8');
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}
if (mode === '--check') {
  if (previous !== output) throw new Error('Terminology resource differs from the pinned input');
  console.log('Terminology resource matches pinned sources');
} else {
  let changes = 0;
  const old = previous ? JSON.parse(previous).categories : {};
  for (const [category, { entries }] of Object.entries(categories)) {
    const recorded = old[category]?.entries ?? {};
    for (const id of new Set([...Object.keys(recorded), ...Object.keys(entries)])) {
      const before = recorded[id];
      const after = entries[id];
      if (JSON.stringify(before) === JSON.stringify(after)) continue;
      changes += 1;
      const change = !before ? 'added' : !after ? 'removed' : 'updated';
      console.log(category, id, change, after?.english ?? before.english);
      if (before && after) {
        for (const locale of new Set([...Object.keys(before.names), ...Object.keys(after.names)])) {
          if (before.names[locale] !== after.names[locale]) {
            console.log(
              ' ',
              locale,
              before.names[locale] ?? '(missing)',
              '=>',
              after.names[locale] ?? '(missing)',
            );
          }
        }
      }
    }
  }
  console.log(changes + ' changed entries' + (mode === '--dry-run' ? ' (dry run)' : ''));
  if (mode === '--write' && previous !== output) writeFileSync(resource, output, 'utf8');
}
