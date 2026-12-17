import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, rmdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import ts from 'typescript';
import { git, readCatalogue } from './i18n-catalogues.mjs';
import { exportTranslations, importTranslations } from './i18n-exchange.mjs';
import { candidates } from './localization-audit.mjs';

test('translation packets are deterministic and scoped to locale plural forms', () => {
  const packet = exportTranslations('ru-RU', 'navigation');
  assert.deepEqual(packet, exportTranslations('ru-RU', 'navigation'));
  assert.match(packet.sourceRevision, /^[a-f0-9]{64}$/);
  assert.ok(packet.rows.some((row) => row.plural === 'few'));
  assert.ok(packet.rows.some((row) => row.plural === 'many'));
  assert.ok(packet.rows.every((row) => typeof row.english === 'string'));
  const portuguese = exportTranslations('pt-BR', 'navigation');
  assert.ok(portuguese.rows.some((row) => row.plural === 'zero' && row.current));
  assert.throws(() => exportTranslations('en-GB', 'commander'), /registered locale/);
  assert.throws(() => exportTranslations('ru-RU', '../commander'), /master namespace/);
});

test('offers a dry run and a reviewable patch without writing to catalogues', () => {
  withPacket((packet, input, patch) => {
    const catalogue = readCatalogue(packet.locale, packet.namespace).path;
    const before = readFileSync(catalogue);
    const row = packet.rows.find(({ key }) => key === 'preview.customSample');
    row.proposal = 'Dies ist eine Testansage für die Sprachausgabe.';
    writeFileSync(input, JSON.stringify(packet));
    const dryRun = importTranslations(input);
    assert.deepEqual(dryRun.changes, [{ key: row.key, before: row.current, after: row.proposal }]);
    assert.equal(dryRun.patchWritten, false);
    assert.equal(importTranslations(input, patch).patchWritten, true);
    assert.match(
      readFileSync(patch, 'utf8'),
      /diff --git a\/src\/localization\/locales\/de-DE\/speech\.json/,
    );
    const result = git(['apply', '--check', '--', patch]);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(readFileSync(catalogue), before);
    assert.throws(() => importTranslations(input, patch), /EEXIST/);
  });
});

test('rejects unknown, duplicate, stale and unsafe changes', () => {
  withPacket((packet, input) => {
    function rejects(change, message) {
      const copy = JSON.parse(JSON.stringify(packet));
      change(
        copy,
        copy.rows.find(({ key }) => key === 'mining.core'),
      );
      writeFileSync(input, JSON.stringify(copy));
      assert.throws(() => importTranslations(input), message);
    }
    rejects((copy) => {
      copy.sourceRevision = 'stale';
    }, /source or context changed/);
    rejects((copy) => {
      copy.locale = '../../de-DE';
    }, /registered locale/);
    rejects((copy) => {
      copy.namespace = '../../speech';
    }, /master namespace/);
    rejects((_, row) => {
      row.key = '__proto__';
    }, /unknown or obsolete/);
    rejects((copy, row) => {
      copy.rows.push(row);
    }, /Duplicate/);
    rejects((_, row) => {
      row.current = 'alt';
      row.proposal = 'Neu {{material}}';
    }, /Conflicting/);
    rejects((_, row) => {
      row.proposal = 'Material';
    }, /template tokens/);
    rejects((_, row) => {
      row.proposal = '<a onclick="alert(1)">{{material}}</a>';
    }, /unsafe/);
    rejects((_, row) => {
      row.proposal = '{{material}}\u202e';
    }, /unsafe/);
    writeFileSync(input, Buffer.from([0xff, 0xfe, 0xff]));
    assert.throws(() => importTranslations(input), /JSON or UTF-8/);
    writeFileSync(input, '{"schema":1,"schema":1}');
    assert.throws(() => importTranslations(input), /duplicate JSON key/);
  });
});

function withPacket(exercise) {
  const folder = mkdtempSync(join(tmpdir(), 'frameshift-i18n-test-'));
  const input = join(folder, 'packet.json');
  const patch = join(folder, 'translation.patch');
  try {
    exercise(exportTranslations('de-DE', 'speech'), input, patch);
  } finally {
    rmSync(input, { force: true });
    rmSync(patch, { force: true });
    rmdirSync(folder);
  }
}

test('finds direct visible JSX copy in both Latin and Cyrillic scripts', () => {
  const file = ts.createSourceFile(
    'test.tsx',
    '<button aria-label="Открыть настройки">Écran</button>',
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  assert.deepEqual(
    candidates(file).map(({ kind, value }) => [kind, value]),
    [
      ['attribute', 'Открыть настройки'],
      ['JSX text', 'Écran'],
    ],
  );
});
