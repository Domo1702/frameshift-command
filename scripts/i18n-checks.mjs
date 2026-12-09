import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  argumentsIn,
  digest,
  namespaces,
  readCatalogue,
  readReview,
  registry,
  root,
  sourceLocale,
} from './i18n-catalogues.mjs';
import { frontendRecords, nativeRecords } from './localization-audit.mjs';

const read = (path) => readFileSync(join(root, path), 'utf8');
const gatedKinds = new Set(['JSX text', 'JSX expression', 'attribute', 'presentation property']);
const fingerprint = ({ path, kind, value }) =>
  JSON.stringify([path, kind, value.replace(/\s+/g, ' ').trim()]);

export function hardcodedCandidates() {
  const frontend = frontendRecords();
  const exceptions = JSON.parse(read('scripts/i18n-hardcoded-baseline.json'));
  const remaining = new Map(exceptions.map((row) => [fingerprint(row), row.count]));
  const issues = [];
  for (const candidate of frontend.filter(({ kind }) => gatedKinds.has(kind))) {
    const id = fingerprint(candidate);
    const count = remaining.get(id) ?? 0;
    if (count > 0) remaining.set(id, count - 1);
    else issues.push(candidate);
  }
  const native = nativeRecords();
  return {
    issues,
    staleExceptions: [...remaining.values()].reduce((total, count) => total + count, 0),
    frontend,
    native,
  };
}

export function validateReview() {
  const issues = [];
  const review = readReview();
  if (!isRecord(review.context) || !isRecord(review.approved))
    return ['Review metadata must contain context and approved objects'];
  for (const [id, info] of Object.entries(review.context)) {
    const [namespace, key] = splitId(id);
    const source = namespaces.includes(namespace)
      ? readCatalogue(sourceLocale, namespace).leaves
      : new Map();
    if (
      (!source.has(key) && !source.has(key + '_other')) ||
      !info ||
      typeof info.description !== 'string' ||
      !info.description.trim() ||
      !Array.isArray(info.terms) ||
      !info.terms.every((term) => typeof term === 'string' && term.trim())
    )
      issues.push(`Invalid translation context for ${id}`);
  }
  for (const [locale, rows] of Object.entries(review.approved)) {
    if (!Object.hasOwn(registry, locale) || !isRecord(rows)) {
      issues.push(`Invalid review locale ${locale}`);
      continue;
    }
    for (const [id, record] of Object.entries(rows)) {
      const [namespace, key] = splitId(id);
      const current = namespaces.includes(namespace)
        ? readCatalogue(locale, namespace).leaves.get(key)
        : undefined;
      if (
        !current ||
        record?.translationSha256 !== digest(current) ||
        typeof record.evidence !== 'string' ||
        !record.evidence.trim()
      ) {
        issues.push(`Review evidence missing or stale for ${locale}/${id}`);
      }
    }
  }
  return issues;
}

const isRecord = (value) => value && typeof value === 'object' && !Array.isArray(value);
const splitId = (id) => (id.split(':').length === 2 ? id.split(':') : []);

export function speechValidation() {
  const issues = [];
  const codes = {
    'en-GB': 'en',
    'de-DE': 'de',
    'fr-FR': 'fr',
    'es-ES': 'es',
    'ru-RU': 'ru',
    'pt-BR': 'pt',
  };
  const native = read('src-tauri/src/speech_messages.rs');
  const bundled = [...native.matchAll(/catalogue!\("([^"]+)"\)/g)].map(([, locale]) => locale);
  const locales = Object.entries(registry).map(([locale, entry]) => {
    if (
      entry.supertonicCode !== codes[locale] ||
      !entry.speechImplemented ||
      !entry.modelLanguage ||
      bundled.filter((id) => id === locale).length !== 1
    )
      issues.push(`Invalid Supertonic mapping for ${locale}`);
    const speech = readCatalogue(locale, 'speech').leaves;
    for (const [key, value] of speech) {
      if (value === key || /<\/?[A-Za-z0-9!][^<>]*>|\$t\(/.test(value))
        issues.push(`Non-speech content in ${locale}/speech:${key}`);
    }
    return { locale, supertonic: entry.supertonicCode, templates: speech.size };
  });
  if (locales.length !== Object.keys(codes).length || bundled.length !== locales.length)
    issues.push('Unexpected speech locale registration');
  const english = readCatalogue(sourceLocale, 'speech').leaves;
  const speechSources = ['voice_core.rs', 'voice.rs', 'localization_desktop.rs'];
  for (const file of speechSources) {
    const code = read('src-tauri/src/' + file).split(/#\[cfg\(test\)\]\s*mod\s+/)[0];
    for (const [, call, key] of code.matchAll(/Utterance::(key|template)\(\s*"([\w.]+)"/g)) {
      if (!english.has(key) || (call === 'key' && argumentsIn(english.get(key)).length))
        issues.push(`Invalid speech key or missing template arguments in ${file}: ${key}`);
    }
  }
  issues.push(...speechProviders());
  return { locales, issues };
}

function speechProviders() {
  const issues = [];
  const rust = 'src-tauri/src/';
  const expected = new Set([
    'speech_local.rs:LocalSpeech',
    'speech_player.rs:Player',
    'voice_tests.rs:Fake',
  ]);
  const files = readdirSync(join(root, rust))
    .filter((file) => file.endsWith('.rs'))
    .sort();
  for (const file of files) {
    for (const [, type] of read(rust + file).matchAll(/impl\s+SpeechProvider\s+for\s+(\w+)/g)) {
      if (!expected.delete(file + ':' + type))
        issues.push(`Unexpected speech provider ${file}:${type}`);
    }
  }
  if (expected.size)
    issues.push('Expected speech synthesis, playback or test implementation missing');
  const worker = read(rust + 'voice.rs').split(/#\[cfg\(test\)\]\s*mod\s+/)[0];
  if (!worker.includes('crate::speech_local::LocalSpeech::new'))
    issues.push('Announcement worker must use local Supertonic');
  // WHY: with both apps running, a line that does not go to Elite Intel is spoken over Elite Intel's own speech.
  if (!worker.includes('"elite-intel-speech"') || !/\bfn voice_elite_intel_ready\(/.test(worker))
    issues.push('Announcement worker must hand lines to Elite Intel while it is connected');
  const assets = readdirSync(join(root, 'data/voices'));
  const pack = JSON.parse(read('data/voices/supertonic-v1.json'));
  const active = [
    'package.json',
    'src-tauri/Cargo.toml',
    'src-tauri/tauri.conf.json',
    'src-tauri/tauri.preview.conf.json',
    'src-tauri/src/speech_local.rs',
    'src/components/EliteIntelIntegration.tsx',
    'src/lib/elite-intel.ts',
  ]
    .map((path) => read(path).replace(/^\s*(?:\/\/|\/\*).*$/gm, ''))
    .join('\n');
  if (
    !pack.id.startsWith('supertonic-') ||
    /kokoro/i.test(JSON.stringify(pack)) ||
    assets.some((name) => /kokoro/i.test(name)) ||
    /kokoro/i.test(active)
  )
    issues.push('Retired speech runtime found in active configuration');
  return issues;
}
