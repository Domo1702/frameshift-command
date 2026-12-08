import { expect, it } from 'vitest';
import { english } from './catalogues';
import { createTranslator } from './i18n';
import { locales } from './locale-registry';
import type { LocalizedMessage } from '../lib/generated/LocalizedMessage';
import { errorArguments, messageText, readLocalizedMessage } from './messages';

const placeholders = (text: string) =>
  [...text.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map(([, name]) => name).sort();
const template = (key: string): unknown =>
  key
    .slice('errors:'.length)
    .split('.')
    .reduce<unknown>(
      (node, part) => (node && typeof node === 'object' ? Reflect.get(node, part) : undefined),
      english.errors,
    );

it('has an English template for every Rust error, naming exactly its arguments', () => {
  for (const [key, kinds] of Object.entries(errorArguments)) {
    const text = template(key);
    expect(typeof text, key).toBe('string');
    expect(placeholders(String(text)), key).toEqual(Object.keys(kinds).sort());
  }
});

it('reads every error from IPC, and refuses wrong argument types', () => {
  for (const [messageKey, kinds] of Object.entries(errorArguments)) {
    const values = Object.fromEntries(
      Object.entries(kinds).map(([name, kind]) => [name, kind === 'text' ? 'Spansh' : 5]),
    );
    const message = Object.keys(values).length ? { messageKey, arguments: values } : { messageKey };
    expect(readLocalizedMessage(message), messageKey).toEqual(message);
    if (Object.keys(values).length) {
      const wrong = Object.fromEntries(Object.keys(values).map((name) => [name, null]));
      expect(readLocalizedMessage({ messageKey, arguments: wrong }), messageKey).toBeUndefined();
    }
  }
});

it('renders errors in every locale with formatted counts and untouched status codes', async () => {
  const translator = createTranslator();
  await translator.initialize('en-GB');
  for (const locale of locales) {
    await translator.change(locale);
    for (const [messageKey, kinds] of Object.entries(errorArguments)) {
      const values = Object.fromEntries(
        Object.entries(kinds).map(([name, kind]) => [name, kind === 'text' ? 'Spansh' : 1200]),
      );
      const message = readLocalizedMessage({ messageKey, arguments: values });
      expect(message, messageKey).toBeDefined();
      const text = message ? messageText(translator.engine, locale, message) : '';
      expect(text, locale + ':' + messageKey).not.toMatch(/—|\{\{|errors:/);
    }
  }
  await translator.change('ru-RU');
  const http: LocalizedMessage = {
    messageKey: 'errors:provider.http',
    arguments: { provider: 'Spansh', status: 1200 },
  };
  expect(messageText(translator.engine, 'ru-RU', http)).toBe('Spansh вернул HTTP 1200');
  const wait: LocalizedMessage = {
    messageKey: 'errors:canonn.rateLimit',
    arguments: { seconds: 1200 },
  };
  expect(messageText(translator.engine, 'ru-RU', wait)).toBe(
    'Достигнут лимит запросов Canonn; повторите через 1 200 с',
  );
});
