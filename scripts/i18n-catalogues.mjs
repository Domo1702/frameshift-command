import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { flatten, readJson, semanticKeys } from './language-pack-validation.mjs';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const catalogueDir = 'src/localization/locales';
export const sourceLocale = 'en-GB';
export const registry = JSON.parse(readFileSync(join(root, 'src/localization/registry.json')));
export const namespaces = readdirSync(join(root, catalogueDir, sourceLocale))
  .filter((name) => /^[a-z]+\.json$/.test(name))
  .map((name) => name.slice(0, -5))
  .sort();
export const pluralEnding = /_(zero|one|two|few|many|other)$/;
export const argumentsIn = (text) =>
  [...text.matchAll(/{{\s*([A-Za-z]\w*)\s*}}/g)].map((match) => match[1]).sort();
export const digest = (value) => createHash('sha256').update(value).digest('hex');
export const reviewPath = 'scripts/i18n-review.json';

export function readCatalogue(locale, namespace) {
  const path = join(root, catalogueDir, locale, namespace + '.json');
  const fail = (kind, key) => {
    throw new Error(`${locale}/${namespace} ${kind} ${key}`);
  };
  const tree = readJson(path, fail);
  return { tree, leaves: flatten(tree, '', fail), path };
}

export function readReview() {
  return readJson(join(root, reviewPath), (kind) => {
    throw new Error(`Invalid translation review metadata (${kind})`);
  });
}

export function sourceRows(locale, namespace, source, target, context) {
  const categories = new Intl.PluralRules(locale).resolvedOptions().pluralCategories;
  return [...semanticKeys(source)].sort().flatMap((key) => {
    const meta = context[namespace + ':' + key];
    const plural = source.has(key + '_other');
    const forms = plural ? [...categories] : [null];
    if (
      plural &&
      (source.has(key + '_zero') || target.has(key + '_zero')) &&
      !forms.includes('zero')
    )
      forms.push('zero');
    return forms.map((form) => {
      const variant = form ? `${key}_${form}` : key;
      const english = source.get(variant) ?? source.get(key + '_other');
      return {
        key: variant,
        english,
        context: meta?.description ?? `${namespace} / ${key}`,
        arguments: argumentsIn(english),
        plural: form,
        terms: meta?.terms ?? [],
      };
    });
  });
}

export function git(args, options = {}) {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8', ...options });
  if (result.error) throw result.error;
  return result;
}

export function sourceChanges(base) {
  const ref = git(['rev-parse', '--verify', '--end-of-options', base + '^{commit}']);
  if (ref.status !== 0) throw new Error('Invalid comparison commit');
  const sha = ref.stdout.trim();
  const review = readReview();
  const previous = git(['show', `${sha}:${reviewPath}`]);
  const oldContext = previous.status === 0 ? JSON.parse(previous.stdout).context : {};
  const folder = `${catalogueDir}/${sourceLocale}`;
  const listing = git(['ls-tree', '--name-only', sha, folder + '/']);
  if (listing.status !== 0) throw new Error('Cannot read previous English catalogue');
  const oldNamespaces = listing.stdout
    .trim()
    .split('\n')
    .filter(Boolean)
    .map((path) => path.trim().slice(folder.length + 1, -5));
  const items = [...new Set([...namespaces, ...oldNamespaces])].sort().flatMap((namespace) => {
    const old = oldNamespaces.includes(namespace)
      ? git(['show', `${sha}:${folder}/${namespace}.json`])
      : null;
    if (old && old.status !== 0) throw new Error(`Cannot read earlier ${namespace} catalogue`);
    const before = old ? flatten(JSON.parse(old.stdout), '', () => {}) : new Map();
    const after = namespaces.includes(namespace)
      ? readCatalogue(sourceLocale, namespace).leaves
      : new Map();
    return compareNamespace(namespace, before, after, oldContext, review.context);
  });
  return {
    base: sha,
    locales: Object.keys(registry).filter((locale) => locale !== sourceLocale),
    items,
  };
}

function compareNamespace(namespace, before, after, oldContext, context) {
  const keys = [...new Set([...before.keys(), ...after.keys()])].sort();
  return keys.flatMap((key) => {
    const id = namespace + ':' + key.replace(pluralEnding, '');
    const old = before.get(key);
    const current = after.get(key);
    const flags = [];
    if (old === undefined) flags.push('added');
    else if (current === undefined) flags.push('removed');
    else if (old !== current) {
      const tidy = (text) =>
        text
          .normalize('NFC')
          .replace(/[\p{P}\s]+/gu, ' ')
          .trim();
      flags.push(tidy(old) === tidy(current) ? 'punctuation or spacing' : 'wording');
      if (JSON.stringify(argumentsIn(old)) !== JSON.stringify(argumentsIn(current))) {
        flags.push('interpolation');
      }
    }
    if (pluralEnding.test(key) && (old === undefined || current === undefined))
      flags.push('plural');
    if (oldContext[id]?.description !== context[id]?.description) flags.push('context');
    if (JSON.stringify(oldContext[id]?.terms) !== JSON.stringify(context[id]?.terms))
      flags.push('terminology');
    return flags.length
      ? [{ namespace, key, flags, before: old ?? null, after: current ?? null }]
      : [];
  });
}
