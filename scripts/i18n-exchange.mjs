import { lstatSync, mkdtempSync, readFileSync, rmdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  catalogueDir,
  digest,
  git,
  namespaces,
  readCatalogue,
  readReview,
  registry,
  sourceLocale,
  sourceRows,
} from './i18n-catalogues.mjs';
import { flatten, measureNamespace, readJson } from './language-pack-validation.mjs';

const schema = 1;
const limit = 8 * 1024 * 1024;
const safeText =
  /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069\ufffd\p{Cs}]/u;

export function exportTranslations(locale, namespace) {
  assertScope(locale, namespace);
  const { context, approved } = readReview();
  const source = readCatalogue(sourceLocale, namespace);
  const target = readCatalogue(locale, namespace);
  const rows = sourceRows(locale, namespace, source.leaves, target.leaves, context).map((row) => {
    const current = target.leaves.get(row.key) ?? null;
    return {
      ...row,
      current,
      review: approved[locale]?.[namespace + ':' + row.key] ? 'approved' : 'pending',
      proposal: null,
    };
  });
  if (rows.some(({ english, current }) => !english?.trim() || (current && safeText.test(current))))
    throw new Error('Invalid source or translated text in export');
  return { schema, locale, namespace, sourceRevision: sourceRevision(rows), rows };
}

export function importTranslations(path, patchPath) {
  const file = lstatSync(path);
  if (!file.isFile() || file.size > limit)
    throw new Error('Expected a regular translation packet of at most 8 MiB');
  const packet = readJson(path, (kind) => {
    throw new Error(`Invalid translation packet (${kind})`);
  });
  if (packet?.schema !== schema || !Array.isArray(packet.rows))
    throw new Error('Invalid translation packet schema');
  const { locale, namespace } = packet;
  assertScope(locale, namespace);
  const expected = exportTranslations(locale, namespace);
  if (packet.sourceRevision !== expected.sourceRevision)
    throw new Error('English source or context changed. Export again.');
  const target = readCatalogue(locale, namespace);
  const changes = proposedChanges(packet, expected);
  const next = new Map(target.leaves);
  for (const { key, after } of changes) next.set(key, after);
  const issues = [];
  measureNamespace(locale, namespace, readCatalogue(sourceLocale, namespace).leaves, next, issues);
  if (issues.length) throw new Error(issues.map(({ key, kind }) => `${key}: ${kind}`).join('\n'));
  if (patchPath && changes.length) {
    const tree = JSON.parse(JSON.stringify(target.tree));
    for (const { key, after } of changes) setLeaf(tree, key, after);
    createPatch(target.path, tree, `${catalogueDir}/${locale}/${namespace}.json`, patchPath);
  }
  return {
    locale,
    namespace,
    sourceRevision: packet.sourceRevision,
    changes,
    patchWritten: Boolean(patchPath && changes.length),
  };
}

function assertScope(locale, namespace) {
  if (!Object.hasOwn(registry, locale) || locale === sourceLocale)
    throw new Error('Choose a registered locale other than en-GB');
  if (!namespaces.includes(namespace)) throw new Error('Choose an English master namespace');
}

function sourceRevision(rows) {
  return digest(
    JSON.stringify(
      rows.map(({ key, english, context, arguments: args, plural, terms }) => [
        key,
        english,
        context,
        args,
        plural,
        terms,
      ]),
    ),
  );
}

function proposedChanges(packet, expected) {
  const rows = new Map(expected.rows.map((row) => [row.key, row]));
  const seen = new Set();
  return packet.rows
    .flatMap((candidate) => {
      if (typeof candidate?.key !== 'string' || seen.has(candidate.key) || !rows.has(candidate.key))
        throw new Error('Duplicate, unknown or obsolete translation key');
      const { key, proposal } = candidate;
      seen.add(key);
      const row = rows.get(key);
      if (proposal === null || proposal === row.current) return [];
      if (candidate.current !== row.current)
        throw new Error(`Conflicting translation change for ${key}`);
      if (row.review === 'approved') throw new Error(`Reviewed translation is protected: ${key}`);
      const angleMarkup = (text) => text.match(/<\/?[A-Za-z0-9!][^<>]*>/g)?.sort() ?? [];
      if (
        typeof proposal !== 'string' ||
        !proposal.trim() ||
        safeText.test(proposal) ||
        JSON.stringify(angleMarkup(proposal)) !== JSON.stringify(angleMarkup(row.english))
      )
        throw new Error(`Invalid or unsafe translation for ${key}`);
      return [{ key, before: row.current, after: proposal }];
    })
    .sort((left, right) => (left.key < right.key ? -1 : Number(left.key > right.key)));
}

function setLeaf(tree, key, value) {
  const parts = key.split('.');
  const leaf = parts.pop();
  const parent = parts.reduce((node, part) => {
    if (!Object.hasOwn(node, part))
      Object.defineProperty(node, part, { value: {}, enumerable: true });
    return node[part];
  }, tree);
  Object.defineProperty(parent, leaf, {
    value,
    enumerable: true,
    configurable: true,
    writable: true,
  });
}

function createPatch(original, tree, path, output) {
  // WHY: Git computes patch hunks from two disposable copies. Catalogues are never opened for writing.
  const temporary = mkdtempSync(join(tmpdir(), 'frameshift-i18n-'));
  const before = join(temporary, 'original.json');
  const after = join(temporary, 'translated.json');
  try {
    const old = readFileSync(original, 'utf8').replaceAll('\r\n', '\n');
    const next = JSON.stringify(tree, null, 2) + '\n';
    const checked = flatten(tree, '', (kind, key) => {
      throw new Error(`${kind}: ${key}`);
    });
    if (!checked.size) throw new Error('Empty translation patch');
    writeFileSync(before, old);
    writeFileSync(after, next);
    const diff = git([
      '--no-pager',
      'diff',
      '--no-index',
      '--no-ext-diff',
      '--no-textconv',
      '--no-color',
      '--',
      before,
      after,
    ]);
    const start = diff.stdout.indexOf('\n@@ ');
    if (diff.status !== 1 || start < 0) throw new Error('Could not generate translation patch');
    writeFileSync(
      output,
      `diff --git a/${path} b/${path}\n--- a/${path}\n+++ b/${path}${diff.stdout.slice(start)}`,
      { flag: 'wx' },
    );
  } finally {
    rmSync(before, { force: true });
    rmSync(after, { force: true });
    rmdirSync(temporary);
  }
}
