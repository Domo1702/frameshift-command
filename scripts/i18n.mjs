import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { namespaces, registry, root, sourceChanges, sourceLocale } from './i18n-catalogues.mjs';
import { exportTranslations, importTranslations } from './i18n-exchange.mjs';
import { hardcodedCandidates, speechValidation, validateReview } from './i18n-checks.mjs';
import { languageCoverage, unusedComponentKeyCandidates } from './localization-audit.mjs';

const command = process.argv[2];
const commands = {
  validate: ['locale', 'namespace'],
  coverage: ['locale', 'namespace'],
  missing: ['locale', 'namespace'],
  unused: [],
  hardcoded: ['details'],
  terminology: [],
  speech: [],
  export: ['locale', 'namespace', 'output'],
  import: ['input', 'patch'],
  changes: ['base'],
  check: [],
};
const json = (value) => console.log(JSON.stringify(value, null, 2));
const issue = (row) => [row.locale, row.namespace, row.key, row.kind].filter(Boolean).join(' / ');

try {
  if (!Object.hasOwn(commands, command))
    throw new Error('Choose a command: ' + Object.keys(commands).join(', '));
  const { values } = parseArgs({
    args: process.argv.slice(3),
    options: Object.fromEntries(
      ['json', ...commands[command]].map((name) => [
        name,
        { type: ['json', 'details'].includes(name) ? 'boolean' : 'string' },
      ]),
    ),
  });
  if (values.locale && !Object.hasOwn(registry, values.locale)) throw new Error('Unknown locale');
  if (values.namespace && !namespaces.includes(values.namespace))
    throw new Error('Unknown namespace');
  run(command, values);
} catch (error) {
  console.error(error.message);
  process.exitCode = 2;
}

function run(name, options) {
  switch (name) {
    case 'export': {
      const packet = exportTranslations(options.locale, options.namespace);
      if (options.output) {
        writeFileSync(options.output, JSON.stringify(packet, null, 2) + '\n', { flag: 'wx' });
        console.log(`Exported ${packet.rows.length} translation rows to ${options.output}`);
      } else json(packet);
      return;
    }
    case 'import': {
      if (!options.input) throw new Error('Specify --input <packet.json>');
      json(importTranslations(options.input, options.patch));
      return;
    }
    case 'changes': {
      if (!options.base) throw new Error('Specify --base <commit>');
      const changes = sourceChanges(options.base);
      if (options.json) json(changes);
      else {
        console.log(
          `${changes.items.length} changes since ${changes.base} to review for ${changes.locales.join(', ')}`,
        );
        for (const { namespace, key, flags } of changes.items)
          console.log(`${namespace}:${key} (${flags.join(', ')})`);
      }
      return;
    }
    case 'unused': {
      const candidates = unusedComponentKeyCandidates();
      if (options.json) json({ candidates });
      else
        console.log(
          [`${candidates.length} obsolete-key candidates for manual review`, ...candidates].join(
            '\n',
          ),
        );
      return;
    }
    case 'terminology':
      return report(name, terminologyValidation(), options);
    case 'speech':
      return report(name, speechResult(), options);
    case 'hardcoded':
      return report(name, hardcodedResult(options.details), options);
    case 'check': {
      const results = {
        catalogues: catalogueResult({}),
        hardcoded: hardcodedResult(false),
        terminology: terminologyValidation(),
        speech: speechResult(),
      };
      if (options.json) json(results);
      else for (const [section, result] of Object.entries(results)) report(section, result, {});
      if (Object.values(results).some(({ issues }) => issues.length)) process.exitCode = 1;
      return;
    }
    default: {
      const result = catalogueResult(options);
      if (name === 'coverage') {
        if (options.json) json(result);
        else
          console.table(
            result.locales.map(({ namespaces: groups, ...scores }) =>
              options.namespace ? { locale: scores.locale, ...groups[options.namespace] } : scores,
            ),
          );
      } else {
        if (name === 'missing')
          result.issues = result.issues.filter(({ kind }) =>
            /missing|English-equivalent/.test(kind),
          );
        report(name, result, options);
      }
    }
  }
}

function catalogueResult({ locale, namespace } = {}) {
  const coverage = languageCoverage();
  const { issues } = coverage;
  const typed = readFileSync(join(root, 'src/localization/catalogues.ts'), 'utf8');
  const imported = [...typed.matchAll(/from '\.\/locales\/en-GB\/([a-z]+)\.json'/g)]
    .map(([, name]) => name)
    .sort();
  if (JSON.stringify(imported) !== JSON.stringify(namespaces))
    issues.push({ kind: 'English namespace registration differs from bundled catalogues' });
  for (const error of validateReview()) issues.push({ kind: error });
  return {
    master: sourceLocale,
    englishPhysicalStrings: namespace
      ? coverage.locales.find((row) => row.locale === sourceLocale)?.namespaces[namespace]
          ?.physicalStrings
      : coverage.messageLeaves,
    locales: coverage.locales.filter((row) => !locale || row.locale === locale),
    issues: issues.filter(
      (row) =>
        (!locale || !row.locale || row.locale === locale) &&
        (!namespace || !row.namespace || row.namespace === namespace),
    ),
  };
}

function speechResult() {
  const result = speechValidation();
  const catalogue = catalogueResult({ namespace: 'speech' });
  return { ...result, issues: [...result.issues, ...catalogue.issues] };
}

function hardcodedResult(details) {
  const { issues, frontend, native, staleExceptions } = hardcodedCandidates();
  return {
    issues: issues.map((row) => `${row.path}:${row.line} (${row.kind}) ${row.value}`),
    frontendCandidates: frontend.length,
    nativeCandidates: native.length,
    staleExceptions,
    ...(details ? { frontend, native } : {}),
  };
}

function terminologyValidation() {
  const run = spawnSync(process.execPath, ['scripts/terminology-report.mjs'], {
    cwd: root,
    encoding: 'utf8',
  });
  if (run.error) throw run.error;
  return run.status === 0
    ? { issues: [], coverage: JSON.parse(run.stdout) }
    : { issues: (run.stderr.trim() || 'Terminology validation failed').split('\n') };
}

function report(name, result, options) {
  const { issues } = result;
  if (options.json) json(result);
  else {
    console.log(`${name}: ${issues.length} issue(s)`);
    if ('frontendCandidates' in result) {
      console.log(
        `${result.frontendCandidates} frontend and ${result.nativeCandidates} native review candidates, ${result.staleExceptions} stale exceptions`,
      );
      if (options.details)
        for (const row of [...result.frontend, ...result.native]) {
          console.log(`${row.path}:${row.line} (${row.kind}) ${row.value}`);
        }
    }
    for (const row of issues) console.log(typeof row === 'string' ? row : issue(row));
  }
  if (issues.length) process.exitCode = 1;
}
