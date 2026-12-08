import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { measureLanguagePacks } from './language-pack-validation.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const skipDirectory = new Set(['generated', 'localization', 'test', 'target', 'vendor']);
const userAttributes = new Set(['aria-label', 'aria-description', 'alt', 'title', 'placeholder']);
const presentationAttributes = new Set([
  'description',
  'empty',
  'emptyText',
  'label',
  'message',
  'summary',
  'subtitle',
]);
const labelNames =
  /^(?:label|title|heading|subtitle|caption|placeholder|tooltip|description|message|emptyText|ariaLabel)$/;
const skipText =
  /^(?:FrameShift(?: Command)?|Elite Dangerous|Elite Intel|Supertonic(?: 3)?|Spansh|Canonn|OpenVR|SteamVR|WebView2|Windows|Linux|Odyssey|Horizons|[A-Z]{1,5}|(?:Cr|km|Mm|Ls|ly|ms|kg|m\/s|km\/s))$/;
const entityMap = new Map([
  ['amp', '&'],
  ['lt', '<'],
  ['gt', '>'],
  ['quot', '"'],
  ['apos', "'"],
  ['nbsp', '\u00a0'],
  ['hellip', '…'],
  ['ndash', '–'],
  ['mdash', '—'],
  ['times', '×'],
  ['middot', '·'],
  ['rsquo', '’'],
  ['lsquo', '‘'],
  ['ldquo', '“'],
  ['rdquo', '”'],
  ['deg', '°'],
]);

export function sourceFiles(directory, extensions) {
  return readdirSync(directory, { withFileTypes: true })
    .flatMap((entry) => {
      const file = join(directory, entry.name);
      if (entry.isDirectory())
        return skipDirectory.has(entry.name) ? [] : sourceFiles(file, extensions);
      return extensions.test(entry.name) && !/\.(?:test|spec|d)\.[jt]sx?$/.test(entry.name)
        ? [file]
        : [];
    })
    .sort();
}

export function namespaceFor(file) {
  const name = file.replaceAll('\\', '/').toLowerCase();
  if (
    /(?:surface.?tracker|exobiologytracker|navigationoverlay|explorer.*overlay|explorergamenotification|tactical.hud|hud_|_overlay|native\/)/.test(
      name,
    )
  ) {
    if (name.includes('miningintelligence')) return 'mining';
    if (name.includes('combatintelligence')) return 'combat';
    if (name.includes('exobiologyintelligence')) return 'exobiology';
    return 'overlay';
  }
  if (/voice|speech/.test(name) && !/settings|library|hud-voice/.test(name)) return 'speech';
  if (/notification|operationsruntime|arrivalalerts|alert_rules/.test(name)) return 'notifications';
  if (/settings|integration|updates|voicelibrary|intelligenceconsole/.test(name)) return 'settings';
  if (/mining/.test(name)) return 'mining';
  if (/exobiology|explorerbiology/.test(name)) return 'exobiology';
  if (/explor|priordiscovery|routeknowledge|hge|systemsearch|system-search|nearby/.test(name))
    return 'exploration';
  if (/combat|operationscockpit/.test(name)) return 'combat';
  if (/engineer|material|inventory/.test(name)) return 'engineering';
  if (/carrier|trade|market|commodit/.test(name)) return 'trade';
  if (/navigation|missionroute/.test(name)) return 'navigation';
  if (/powerplay/.test(name)) return 'powerplay';
  if (/ship|studio|fleet|commander/.test(name)) return 'commander';
  if (/dashboard|console|commandoverview|dockedlocation/.test(name)) return 'dashboard';
  if (/\bapp\.tsx$/.test(name)) return 'navigation';
  return 'common';
}

export function decodeJsx(text) {
  return text.replace(/&(#x[\da-f]+|#\d+|\w+);/gi, (whole, entity) => {
    if (!entity.startsWith('#')) return entityMap.get(entity) ?? whole;
    const value = entity.startsWith('#x')
      ? Number.parseInt(entity.slice(2), 16)
      : Number(entity.slice(1));
    return value <= 0x10ffff ? String.fromCodePoint(value) : whole;
  });
}

/** JSX trims indentation and joins occupied lines while retaining spaces on inline boundaries. */
export function jsxText(text) {
  return decodeJsx(
    text
      .split(/\r\n|[\r\n\u2028\u2029]/)
      .map((line, i, lines) => {
        if (i > 0) line = line.trimStart();
        if (i < lines.length - 1) line = line.trimEnd();
        return line;
      })
      .filter(Boolean)
      .join(' '),
  );
}

export function visible(text) {
  return (
    /[A-Za-z]{2}/.test(text) &&
    !skipText.test(text.trim()) &&
    !/^(?:https?:|#[\da-f]{3,8}$|[a-z]+[-_.][a-z]+$)/i.test(text.trim())
  );
}

export function displayKind(attribute) {
  if (userAttributes.has(attribute)) return 'attribute';
  if (presentationAttributes.has(attribute)) return 'presentation property';
  return undefined;
}

function sourceText(node, file) {
  if (ts.isJsxText(node)) return jsxText(node.text);
  if (node.parent && ts.isJsxAttribute(node.parent) && ts.isStringLiteral(node))
    return decodeJsx(node.text);
  if (ts.isStringLiteralLike(node)) return node.text;
  return node.getText(file);
}

function displayExpression(node) {
  for (let cursor = node.parent; cursor; cursor = cursor.parent) {
    if (ts.isJsxExpression(cursor)) return cursor;
    if (ts.isConditionalExpression(cursor) && cursor.condition !== node) continue;
    if (ts.isParenthesizedExpression(cursor)) continue;
    if (
      ts.isBinaryExpression(cursor) &&
      [ts.SyntaxKind.QuestionQuestionToken, ts.SyntaxKind.BarBarToken].includes(
        cursor.operatorToken.kind,
      ) &&
      cursor.right === node
    )
      continue;
    if (ts.isTemplateExpression(cursor) || ts.isTemplateSpan(cursor)) return;
    return;
  }
}

export function candidates(file) {
  const found = [];
  function add(node, kind, value = sourceText(node, file)) {
    if (visible(value.replace(/\$\{[^}]*\}/g, ''))) found.push({ node, kind, value });
  }
  function visit(node) {
    if (ts.isJsxText(node)) add(node, 'JSX text');
    else if (ts.isJsxAttribute(node) && node.initializer && ts.isStringLiteral(node.initializer)) {
      const kind = displayKind(node.name.getText(file));
      if (kind) add(node.initializer, kind);
    } else if (ts.isStringLiteralLike(node) || ts.isTemplateExpression(node)) {
      const expression = displayExpression(node);
      const parent = node.parent;
      if (expression && ts.isJsxAttribute(expression.parent)) {
        const kind = displayKind(expression.parent.name.getText(file));
        if (kind) add(node, kind);
      } else if (expression) add(node, 'JSX expression');
      else if (
        ts.isPropertyAssignment(parent) &&
        parent.initializer === node &&
        labelNames.test(parent.name.getText(file).replace(/^['"]|['"]$/g, ''))
      )
        add(node, 'configuration');
      else if (
        ts.isCallExpression(parent) &&
        parent.arguments[0] === node &&
        /^(?:confirm|alert|setError|setNotice|setStatusMessage|setMessage)$/.test(
          parent.expression.getText(file),
        )
      ) {
        add(node, 'feedback');
      } else if (
        ts.isNewExpression(parent) &&
        parent.arguments?.[0] === node &&
        parent.expression.getText(file) === 'Error'
      )
        add(node, 'error review');
    }
    ts.forEachChild(node, visit);
  }
  visit(file);
  return found;
}

export function frontendRecords() {
  return sourceFiles(join(root, 'src'), /\.[jt]sx?$/).flatMap((file) => {
    const source = ts.createSourceFile(
      file,
      readFileSync(file, 'utf8'),
      ts.ScriptTarget.Latest,
      true,
    );
    const path = relative(root, file).replaceAll('\\', '/');
    return candidates(source).map(({ node, kind, value }) => ({
      path,
      line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1,
      namespace: namespaceFor(path),
      kind,
      value,
    }));
  });
}

/** Review native captions and surfaced errors without treating every string, log or IPC token as copy. */
export function nativeRecords() {
  const paths = [
    ...sourceFiles(join(root, 'src-tauri/src'), /\.rs$/).filter(
      (file) => !/_tests\.rs$/.test(file),
    ),
    ...sourceFiles(join(root, 'native'), /\.(?:cpp|hpp)$/).filter(
      (file) => !/(?:_tests|probe)\.cpp$/.test(file),
    ),
  ];
  return paths.flatMap((file) => {
    const source = readFileSync(file, 'utf8').split(/#\[cfg\(test\)\]\s*mod\s+/)[0];
    const path = relative(root, file).replaceAll('\\', '/');
    const quoted = /\/\*[\s\S]*?\*\/|\/\/[^\r\n]*|r(#+)"[\s\S]*?"\1|"((?:\\.|[^"\\])*)"/g;
    const rows = [];
    for (const match of source.matchAll(quoted)) {
      const value = match[2];
      if (!value || !visible(value)) continue;
      const index = match.index ?? 0;
      const before = source.slice(Math.max(0, index - 180), index);
      const after = source.slice(index + match[0].length, index + match[0].length + 50);
      const caption =
        /\.title\(\s*$/.test(before) || /^(?:FrameShift Command|FrameShift) — /.test(value);
      const error =
        /(?:\bErr\(|\bAppError::new\(|\.map_err\(\s*\|[^|]*\|)[^;{}]*$/.test(before) ||
        /^(?:ERROR\\t\d\\t)/.test(value);
      const alert =
        path.endsWith('/alert_rules.rs') &&
        (/=>\s*$/.test(before) || /^\s*\.into\(\)|^\s*,/.test(after)) &&
        /\s/.test(value);
      if (!caption && !error && !alert) continue;
      rows.push({
        path,
        line: source.slice(0, index).split('\n').length,
        namespace: caption ? 'overlay' : alert ? 'notifications' : 'errors',
        kind: caption ? 'native caption' : alert ? 'native alert review' : 'native error review',
        value,
      });
    }
    return rows;
  });
}

function readLeaves(tree, prefix = '', result = new Map()) {
  for (const [key, value] of Object.entries(tree)) {
    if (typeof value === 'string') result.set(prefix + key, value);
    else readLeaves(value, prefix + key + '.', result);
  }
  return result;
}

const plural = /_(?:zero|one|two|few|many|other)$/;
function families(messages) {
  return new Set([...messages.keys()].map((key) => key.replace(plural, '')));
}

/** Review generated component keys that have no static or interpolated-prefix reference. */
export function unusedComponentKeyCandidates() {
  const folder = join(root, 'src/localization/locales/en-GB');
  const names = new Set();
  const prefixes = new Set();
  for (const file of sourceFiles(join(root, 'src'), /\.[jt]sx?$/)) {
    const source = ts.createSourceFile(
      file,
      readFileSync(file, 'utf8'),
      ts.ScriptTarget.Latest,
      true,
    );
    function inspect(node) {
      if (ts.isStringLiteralLike(node)) names.add(node.text);
      if (ts.isTemplateExpression(node)) prefixes.add(node.head.text);
      ts.forEachChild(node, inspect);
    }
    inspect(source);
  }
  return readdirSync(folder)
    .sort()
    .filter((file) => !['errors.json', 'speech.json'].includes(file) && file.endsWith('.json'))
    .flatMap((file) => {
      const ns = file.slice(0, -5);
      const messages = readLeaves(JSON.parse(readFileSync(join(folder, file), 'utf8')));
      return [...families(messages)]
        .filter(
          (key) => key.split('.').length >= 3 && !names.has(key) && !names.has(ns + ':' + key),
        )
        .filter(
          (key) =>
            ![...prefixes].some(
              (prefix) =>
                prefix.includes('.') &&
                (key.startsWith(prefix) || (ns + ':' + key).startsWith(prefix)),
            ),
        )
        .map((key) => ns + ':' + key);
    });
}

export function languageCoverage() {
  const folder = join(root, 'src/localization/locales');
  const locales = Object.keys(JSON.parse(readFileSync(join(folder, '../registry.json'), 'utf8')));
  return measureLanguagePacks(folder, locales);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const packsOnly = process.argv.includes('--packs-only');
  const details = process.argv.includes('--details');
  const coverage = languageCoverage();
  const { issues, ...summary } = coverage;
  const records = packsOnly ? [] : frontendRecords();
  const native = packsOnly ? [] : nativeRecords();
  const unused = packsOnly ? [] : unusedComponentKeyCandidates();
  const byKind = {};
  const byNamespace = {};
  for (const { kind, namespace } of records) {
    byKind[kind] = (byKind[kind] ?? 0) + 1;
    byNamespace[namespace] = (byNamespace[namespace] ?? 0) + 1;
  }
  console.log(
    JSON.stringify(
      {
        candidates: records.length,
        byKind,
        byNamespace,
        coverage: details ? coverage : summary,
        nativeCandidates: native.length,
        unusedComponentKeyCandidates: unused.length,
        ...(process.argv.includes('--details') ? { records, native, unused } : {}),
      },
      null,
      2,
    ),
  );
  if (process.argv.includes('--check-packs') && issues.length) process.exitCode = 1;
}
