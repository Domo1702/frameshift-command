import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';

const englishLocale = 'en-GB';
const pluralEnding = /_(zero|one|two|few|many|other)$/;
const placeholder = /{{\s*([A-Za-z]\w*)\s*}}/g;
const tag = /<\/?(?:\d+|strong|em|code|br)\b[^>]*>/g;
const reference = /\$t\([^()]+\)/g;
const unsafeUnicode =
  /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069\ufffd\p{Cs}]/u;

const invariant = new Set([
  'FrameShift',
  'FrameShift Command',
  'Elite Dangerous',
  'Elite Intel',
  'Supertonic',
  'Spansh',
  'Canonn',
  'Powerplay',
  'Powerplay 2.0',
  'SteamVR',
  'OpenVR',
  'WebView2',
  'Windows',
  'Linux',
  'Odyssey',
  'Horizons',
  'Tritium',
  'EDSM',
  'EDDN',
  'FSD',
  'HGE',
  'DSS',
  'FSS',
  'SRV',
  'VR',
  'HUD',
  'CPU',
  'GPU',
  'JSON',
  'CSV',
  'NSIS',
  'SQLite',
  'Cr',
  'LY',
  'Ls',
  'km',
  'm',
  'mm',
  'ms',
  'kg',
  'm/s',
  'm/s²',
  'kPa',
  'K',
  'ls',
  'LS',
  'MJ',
  'MW',
  't',
  'px',
  'MB',
  'CMDR',
  'EDData',
  'Shinrarta Dezhra, Sol, HIP 11241',
  'POWERPLAY',
  // Proper names, game-version names and abbreviations the game itself keeps (reviewed 2026-12).
  'Frontier',
  'Universal Cartographics',
  'Vista Genomics',
  'Interstellar Factors',
  'EliteHub',
  'EliteHub Vault',
  'FRAMESHIFT COMMAND',
  'Live',
  'Legacy',
  'DPS',
  'M',
  'G',
  'Saved Games\\Frontier Developments\\Elite Dangerous',
]);
const identicalWords = {
  'de-DE': [
    'Status',
    'Anti Xeno',
    'Information',
    'Navigation',
    'Export',
    'Import',
    'Filter',
    'Standard',
    'Signal',
    'Scanner',
    'Dashboard',
    'Pilot',
    'Material',
    'Mission',
    'Details',
    'Minimum',
    'Mineral',
    'Optional',
    'Monitor',
    'Position',
    'Name',
    'Pause',
    'System',
    'Slot',
    'Engineering',
    'Name A Z',
    'Journal',
    'Station',
    'Tracker',
    'Bonus',
    'Radius',
    'Station System',
    'System Ring',
    'Ring System',
    'Orbital',
    'Route',
    'Planet',
    'Hotspot',
    'Hotspots',
    'Journal Community',
    'Start',
    'Boost',
    'Minimal',
    'Horizontal',
    'Uploads',
    'Scans',
    'min',
    'Burst',
  ],
  'fr-FR': [
    'Mission',
    'Missiles',
    'Public',
    'Navigation',
    'Signal',
    'Destination',
    'Distance',
    'Position',
    'Import',
    'Export',
    'Simulation',
    'Type',
    'Faction',
    'Module',
    'Grade',
    'Minimum',
    'Pause',
    'Mode',
    'Interface',
    'Photo',
    'Action',
    'Actions',
    'Station',
    'Population',
    'Services',
    'Journal',
    'Compact',
    'Surface',
    'Longitude',
    'Latitude',
    'Acquisition',
    'Base',
    'Observations',
    'Route',
    'Influence',
    'Source',
    'Site',
    'Sites',
    'Production',
    'Excellent',
    'Notifications',
    'Arguments',
    'Application',
    'Standard',
    'Minutes',
    'Missions',
    'Illustration',
    'Interdiction',
    'Notes',
    'local',
    'Max',
    'maximum',
    'Contacts',
    'bonus',
    'Terraformable',
    'Combat',
    'Altitude',
    'Vertical',
    'Horizontal',
    'Minimal',
    'Rare',
    'min',
  ],
  'es-ES': [
    'Control',
    'General',
    'Material',
    'Total',
    'Manual',
    'Panel',
    'Radar',
    'Normal',
    'No',
    'Base',
    'Orbital',
    'Terraformable',
    'local',
    'Mineral',
    'Error',
    'Monitor',
    'min',
  ],
  'ru-RU': [],
  'pt-BR': [
    'Local',
    'Material',
    'Total',
    'Manual',
    'Normal',
    'Radar',
    'Status',
    'Latitude',
    'Longitude',
    'Altitude',
    'Base',
    'Minimal',
    'pips',
    'orbital',
    'hotspot',
    'hotspots',
    'Mineral',
    'Monitor',
    'Interface',
    'min',
  ],
};

function comparable(value) {
  return value.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
}

function tokens(text, pattern) {
  return [...text.matchAll(pattern)].map((match) => match[1] ?? match[0]).sort();
}

function sameTokens(a, b, pattern) {
  return JSON.stringify(tokens(a, pattern)) === JSON.stringify(tokens(b, pattern));
}

export function readJson(file, record) {
  let text;
  let tree;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(file));
    tree = JSON.parse(text);
  } catch {
    record('invalid JSON or UTF-8', file);
    return {};
  }
  function inspect(node) {
    if (ts.isObjectLiteralExpression(node)) {
      const keys = new Set();
      for (const property of node.properties) {
        if (!ts.isPropertyAssignment(property) || !ts.isStringLiteral(property.name)) continue;
        const name = property.name.text;
        if (keys.has(name)) record('duplicate JSON key', name);
        keys.add(name);
      }
    }
    ts.forEachChild(node, inspect);
  }
  inspect(ts.parseJsonText(file, text));
  return tree;
}

export function flatten(tree, prefix, record, result = new Map()) {
  if (!tree || typeof tree !== 'object' || Array.isArray(tree) || !Object.keys(tree).length) {
    record('invalid catalogue object', prefix);
    return result;
  }
  for (const [key, value] of Object.entries(tree)) {
    const path = prefix + key;
    if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(key)) record('invalid resource key', path);
    if (typeof value === 'string') result.set(path, value);
    else flatten(value, path + '.', record, result);
  }
  return result;
}

export function semanticKeys(leaves) {
  return new Set([...leaves.keys()].map((key) => key.replace(pluralEnding, '')));
}

function identicalAllowed(value, locale) {
  const plain = value.replace(placeholder, '').trim();
  if (invariant.has(plain)) return true;
  const words = plain.match(/\p{L}[\p{L}\p{N}]*/gu) ?? [];
  return (
    words.every((word) => invariant.has(word)) ||
    (identicalWords[locale] ?? []).some(
      (word) =>
        comparable(words.filter((part) => !invariant.has(part)).join(' ')) === comparable(word),
    )
  );
}

function collectPack(root, locale, issues) {
  const namespaces = new Map();
  const directory = join(root, locale);
  if (!existsSync(directory)) {
    issues.push({ locale, kind: 'missing locale directory' });
    return namespaces;
  }
  for (const file of readdirSync(directory)
    .filter((value) => value.endsWith('.json'))
    .sort()) {
    const namespace = file.slice(0, -5);
    const record = (kind, key) => issues.push({ locale, namespace, key, kind });
    namespaces.set(namespace, flatten(readJson(join(directory, file), record), '', record));
  }
  return namespaces;
}

export function measureNamespace(locale, namespace, source, target, issues) {
  const result = {
    physicalStrings: target.size,
    required: 0,
    available: 0,
    complete: 0,
    missing: 0,
    invalid: 0,
    untranslated: 0,
    intentionalIdentical: 0,
    obsolete: 0,
    sameAsEnglish: 0,
  };
  const categories = new Intl.PluralRules(locale).resolvedOptions().pluralCategories;
  const known = new Set();
  for (const key of semanticKeys(source)) {
    result.required += 1;
    const isPlural = source.has(key + '_other');
    const variants = isPlural ? categories.map((category) => key + '_' + category) : [key];
    if (isPlural && target.has(key + '_zero') && !variants.includes(key + '_zero'))
      variants.push(key + '_zero');
    let missing = false;
    let invalid = false;
    let untranslated = false;
    let identical = false;
    const report = (kind, variant) => issues.push({ locale, namespace, key: variant, kind });
    for (const variant of variants) {
      known.add(variant);
      const text = target.get(variant);
      const english = source.get(variant) ?? source.get(key + '_other');
      if (text === undefined) {
        report('missing message', variant);
        missing = true;
      } else if (!text.trim() || unsafeUnicode.test(text)) {
        report('empty or invalid Unicode', variant);
        invalid = true;
      } else if (
        !sameTokens(english, text, placeholder) ||
        /{{|}}/.test(text.replace(placeholder, '')) ||
        !sameTokens(english, text, tag) ||
        !sameTokens(english, text, reference)
      ) {
        report('template tokens differ from English', variant);
        invalid = true;
      } else if (locale !== englishLocale && comparable(english) === comparable(text)) {
        result.sameAsEnglish += 1;
        const brandedLabel =
          namespace === 'navigation' && variant === 'app.text.command' && text === 'Command';
        if (brandedLabel || identicalAllowed(english, locale)) identical = true;
        else {
          report('English-equivalent text needs review', variant);
          untranslated = true;
        }
      }
    }
    if (invalid) result.invalid += 1;
    else if (missing) result.missing += 1;
    else {
      result.available += 1;
      if (untranslated) result.untranslated += 1;
      else {
        result.complete += 1;
        if (identical) result.intentionalIdentical += 1;
      }
    }
  }
  for (const key of target.keys()) {
    if (known.has(key)) continue;
    result.obsolete += 1;
    issues.push({ locale, namespace, key, kind: 'obsolete key or unsupported plural category' });
  }
  return result;
}

export function measureLanguagePacks(folder, registeredLocales) {
  const issues = [];
  for (const dir of readdirSync(folder, { withFileTypes: true })) {
    if (dir.isDirectory() && !registeredLocales.includes(dir.name)) {
      issues.push({ locale: dir.name, kind: 'unregistered locale' });
    }
  }
  const english = collectPack(folder, englishLocale, issues);
  const byNamespace = Object.fromEntries(
    [...english].map(([key, data]) => [key, semanticKeys(data).size]),
  );
  const locales = registeredLocales.map((locale) => {
    const pack = locale === englishLocale ? english : collectPack(folder, locale, issues);
    const namespaces = {};
    for (const [namespace, source] of english) {
      namespaces[namespace] = measureNamespace(
        locale,
        namespace,
        source,
        pack.get(namespace) ?? new Map(),
        issues,
      );
    }
    for (const namespace of pack.keys()) {
      if (!english.has(namespace))
        issues.push({ locale, namespace, kind: 'unregistered namespace' });
    }
    const totals = {};
    for (const row of Object.values(namespaces)) {
      for (const [stat, count] of Object.entries(row)) totals[stat] = (totals[stat] ?? 0) + count;
    }
    return { locale, ...totals, namespaces };
  });
  return {
    messageLeaves: [...english.values()].reduce((total, data) => total + data.size, 0),
    byNamespace,
    locales,
    issues,
  };
}
