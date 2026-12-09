import ts from 'typescript';
import { describe, expect, it } from 'vitest';
import { english, isCatalogue, namespaces, pseudoText, readCatalogues } from './catalogues';
import { createTranslator } from './i18n';
import { browserLocale, locales, localeInfo } from './locale-registry';
import { formatters } from './formatters';
import { messageText, readLocalizedMessage } from './messages';

const files = import.meta.glob<string>('./locales/*/*.json', {
  import: 'default',
  query: '?raw',
  eager: true,
});
const placeholders = (text: string) =>
  [...new Set([...text.matchAll(/\{\{\s*([a-zA-Z]\w*)\s*\}\}/g)].map((match) => match[1]))].sort();

function flatten(tree: { [key: string]: string | object }, scope = ''): Map<string, string> {
  const values = new Map<string, string>();
  Object.entries(tree).forEach(([key, value]) => {
    const path = scope + key;
    expect(key).toMatch(/^[a-zA-Z][a-zA-Z0-9_]*$/);
    if (typeof value === 'string') values.set(path, value);
    else if (isCatalogue(value))
      flatten(value, path + '.').forEach((text, sub) => values.set(sub, text));
  });
  return values;
}

function checkDuplicateKeys(file: ts.JsonSourceFile) {
  function visit(node: ts.Node) {
    if (ts.isObjectLiteralExpression(node)) {
      const keys = new Set<string>();
      for (const property of node.properties) {
        if (ts.isPropertyAssignment(property) && ts.isStringLiteral(property.name)) {
          expect(keys.has(property.name.text), file.fileName + ': ' + property.name.text).toBe(
            false,
          );
          keys.add(property.name.text);
        }
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(file);
}

describe('offline localization resources', () => {
  it('registers six distinct locales, native names and independent model codes', () => {
    expect(locales).toEqual(['en-GB', 'de-DE', 'fr-FR', 'es-ES', 'ru-RU', 'pt-BR']);
    expect(locales.map((id) => localeInfo(id).nativeName)).toEqual([
      'English',
      'Deutsch',
      'Français',
      'Español',
      'Русский',
      'Português (Brasil)',
    ]);
    expect(locales.map((id) => localeInfo(id).supertonicCode)).toEqual([
      'en',
      'de',
      'fr',
      'es',
      'ru',
      'pt',
    ]);
    expect(locales.filter((id) => localeInfo(id).speechImplemented)).toEqual(locales);
    expect(browserLocale(['xx-YY', 'pt-PT'])).toBe('pt-BR');
  });

  it('uses the next valid browser language when an earlier tag is malformed', () => {
    expect(browserLocale(['de-!!', 'fr-CA'])).toBe('fr-FR');
    expect(browserLocale(['ru-', ' pt_BR '])).toBe('pt-BR');
    expect(browserLocale(['de--DE', 'es/ES', 'zz-ZZ'])).toBe('en-GB');
  });

  it('validates JSON, unique keys, namespace paths, variables and locale plural forms', () => {
    for (const [file, text] of Object.entries(files)) {
      const [, locale, namespace] = /^\.\/locales\/([^/]+)\/([^/]+)\.json$/.exec(file) ?? [];
      expect(locales).toContain(locale);
      expect(namespaces).toContain(namespace);
      expect(() => {
        JSON.parse(text);
      }, file).not.toThrow();
      checkDuplicateKeys(ts.parseJsonText(file, text));
    }
    for (const locale of locales) {
      const translations = readCatalogues(locale, (key) => {
        throw Error(key);
      });
      for (const [ns, data] of Object.entries(english)) {
        const source = flatten(data);
        const pack = translations[ns as keyof typeof translations];
        const target = isCatalogue(pack) ? flatten(pack) : new Map<string, string>();
        expect(isCatalogue(pack), locale + ':' + ns).toBe(true);
        if (ns === 'navigation') expect(target.get('app.text.command')).toBe('Command');
        const pluralEnding = /_(?:zero|one|two|few|many|other)$/;
        const translatedFamilies = new Set<string>();
        for (const [key, value] of target) {
          const base = key.replace(pluralEnding, '');
          const expected = source.get(key) ?? source.get(base + '_other');
          expect(expected, locale + ':' + key).toBeDefined();
          expect(placeholders(value)).toEqual(placeholders(expected ?? ''));
          expect(value).not.toMatch(/\uFFFD/);
          if (pluralEnding.test(key)) translatedFamilies.add(base);
        }
        for (const base of translatedFamilies) {
          for (const category of new Intl.PluralRules(locale).resolvedOptions().pluralCategories) {
            expect(target.has(base + '_' + category), locale + ':' + base).toBe(true);
          }
        }
      }
    }
    expect(isCatalogue({ title: '' })).toBe(false);
    expect(isCatalogue({ title: ['data'] })).toBe(false);
  }, 20_000);

  it('renders Unicode, scoped keys, typed messages and English fallback', async () => {
    const diagnostics: string[] = [];
    const translator = createTranslator((diagnostic) => diagnostics.push(diagnostic));
    await translator.initialize('en-GB');
    expect(translator.engine.t('actions.save')).toBe('Save');
    expect(translator.engine.t('notifications:hull.message')).toBe('Hull integrity: —');
    expect(diagnostics).toContain('missing-argument:percent');
    expect(
      messageText(translator.engine, 'en-GB', {
        messageKey: 'notifications:hull.message',
        arguments: { percent: 25 },
      }),
    ).toBe('Hull integrity: 25%');
    await translator.change('ru-RU');
    const t = translator.engine.t;
    expect(t('navigation:settings')).toBe('Настройки');
    expect(t('overlay:samples.remaining', { count: 1 })).toBe('Остался 1 образец');
    expect(t('overlay:samples.remaining', { count: 2 })).toBe('Осталось 2 образца');
    expect(t('overlay:samples.remaining', { count: 5 })).toBe('Осталось 5 образцов');
    expect(t('overlay:samples.remaining', { count: 1.5 })).toBe('Осталось 1.5 образца');
    translator.engine.removeResourceBundle('ru-RU', 'navigation');
    expect(t('navigation:settings')).toBe('Settings');
  });

  it('pseudo-expands text while preserving named arguments and tags', () => {
    expect(pseudoText('<strong>Language</strong> {{name}}')).toBe(
      '⟦<strong>Láángúúáágéé</strong> {{name}}⟧',
    );
  });

  it('renders Russian templates, then inherits the English master if a bundle is missing', async () => {
    const translator = createTranslator();
    await translator.initialize('ru-RU');
    const countText = translator.engine.getFixedT(null, 'powerplay');
    const russianForms = new Map([
      [0, 'записей'],
      [1, 'запись'],
      [2, 'записи'],
      [3, 'записи'],
      [5, 'записей'],
      [11, 'записей'],
      [21, 'запись'],
      [1000000, 'записей'],
      [1.5, 'записи'],
    ]);
    for (const [count, noun] of russianForms) {
      expect(countText('powerHistory.message.recordsPage', { count, page: 2 })).toBe(
        count + ' ' + noun + ' · страница 2',
      );
    }
    translator.engine.removeResourceBundle('ru-RU', 'powerplay');
    for (const count of [0, 1, 2, 3, 5, 11, 21, 1000000, 1.5]) {
      expect(countText('powerHistory.message.recordsPage', { count, page: 2 })).toBe(
        `${count} ${count === 1 ? 'record' : 'records'} · page 2`,
      );
    }
    const detail = readLocalizedMessage({
      messageKey: 'notifications:operations.hullAt',
      arguments: { percent: 25 },
    });
    expect(detail).toBeDefined();
    if (detail) {
      expect(messageText(translator.engine, 'ru-RU', detail)).toBe(
        'Целостность корпуса: ' + formatters('ru-RU').percentage(25),
      );
      translator.engine.removeResourceBundle('ru-RU', 'notifications');
      expect(messageText(translator.engine, 'ru-RU', detail)).toBe(
        `Hull at ${formatters('ru-RU').percentage(25)}`,
      );
    }
    expect(
      readLocalizedMessage({ messageKey: 'unknown', arguments: { percent: 25 } }),
    ).toBeUndefined();
    expect(
      readLocalizedMessage({
        messageKey: 'notifications:operations.hullAt',
        arguments: { percent: '25' },
      }),
    ).toBeUndefined();
  });

  it('formats game values on all six locales without changing the source values', () => {
    const distance = 1234.5;
    for (const locale of locales) {
      const f = formatters(locale);
      expect(f.decimal(distance)).toBe(new Intl.NumberFormat(locale).format(distance));
      expect(f.percentage(25)).toBe(f.ratio(0.25));
      expect(f.distance(distance)).toBe(f.decimal(distance) + '\u00a0km');
      expect(f.coordinate(-12.4)).toBe(
        new Intl.NumberFormat(locale, {
          useGrouping: false,
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }).format(-12.4),
      );
      expect(f.credits(distance)).toContain('Cr');
      expect(f.lightYears(distance)).toContain('ly');
      expect(f.date('2025-01-02T00:00:00Z', 'UTC')).toBe(
        new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(
          Date.UTC(2025, 0, 2),
        ),
      );
      expect(f.speed(Number.NaN)).toBe('—');
    }
    expect(distance).toBe(1234.5);
  });
});
