import type { i18n, ParseKeys } from 'i18next';
import { english, type Namespace } from '../localization/catalogues';
import { displayFormat } from '../localization/formatters';
import { englishLocale, isLocale } from '../localization/locale-registry';
import { messageText } from '../localization/messages';
import { CommandError } from './command-error';

type Qualified<N extends Namespace> = N extends Namespace ? `${N}:${ParseKeys<N>}` : never;
/** A catalogue key with its namespace, e.g. `commander:shipModels.error.notGlb`; any namespace of the English master. */
export type CatalogueKey = Qualified<Namespace>;
/** A value a template names: shown as it is, or catalogue text put in words (a list joined by commas). */
export type CatalogueValue = string | number | CatalogueText | readonly CatalogueText[];
export type CatalogueValues = Record<string, CatalogueValue>;
/** Copy a library hands back for the screen to translate: a key and the values it names. */
export type CatalogueText = { readonly key: CatalogueKey; readonly values?: CatalogueValues };

const child = (node: unknown, part: string): unknown =>
  node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined;

/**
 * `values` as a template shows them: catalogue text put in words by `words`, numbers in `language`'s digits. `count`
 * stays a number, because it chooses the plural form.
 */
function shownValues(
  values: CatalogueValues | undefined,
  language: string,
  words: (text: CatalogueText) => string,
): Record<string, string | number> {
  const format = displayFormat(isLocale(language) ? language : englishLocale);
  return Object.fromEntries(
    Object.entries(values ?? {}).map(([name, value]) => [
      name,
      typeof value === 'number'
        ? name === 'count'
          ? value
          : format.decimal(value)
        : typeof value === 'string'
          ? value
          : 'key' in value
            ? words(value)
            : value.map(words).join(', '),
    ]),
  );
}

/** The English master's wording, for callers that show the text as it is. */
export function englishText({ key, values }: CatalogueText): string {
  const shown = shownValues(values, englishLocale, englishText);
  const at = key.indexOf(':');
  const root: unknown = english[key.slice(0, at) as Namespace];
  const lookup = (path: string) => path.split('.').reduce(child, root);
  const path = key.slice(at + 1);
  const template = lookup(path) ?? lookup(path + (shown.count === 1 ? '_one' : '_other'));
  return typeof template === 'string'
    ? template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, name: string) => String(shown[name] ?? '—'))
    : key;
}

/** Library copy in the application's current language. */
export function localizedText(engine: i18n, text: CatalogueText): string {
  return engine.t(
    text.key,
    shownValues(text.values, engine.language, (nested) => localizedText(engine, nested)),
  );
}

/**
 * A failure whose words live in the catalogue. `message` is the English master's wording, for logs and tests; a
 * screen shows it through {@link localizedErrorText}, which translates `text`.
 */
export class LocalizedError extends Error {
  readonly text: CatalogueText;
  constructor(key: CatalogueKey, values?: CatalogueValues) {
    const text = { key, values };
    super(englishText(text));
    this.name = 'LocalizedError';
    this.text = text;
  }
}

/**
 * The failure `e` worded inside the catalogue sentence `key` (its `{{error}}`), in the language `engine` shows now, or
 * the English master's before the catalogues are loaded. For a store that keeps the text of a failure to show later.
 */
export function failureText(engine: i18n, key: CatalogueKey, e: unknown): string {
  const text = { key, values: { error: localizedErrorText(engine, e) } };
  return engine.isInitialized ? localizedText(engine, text) : englishText(text);
}

/**
 * Any caught failure in words for the screen, in the language `engine` shows now: a `LocalizedError` from its
 * catalogue text, a `CommandError` from the backend's presentation (its English message when it has none the
 * catalogue knows), any other `Error` by its message and anything else as text. The one way a screen shows an error;
 * call it when rendering, or when the error is shown, never when it is created.
 */
export function localizedErrorText(engine: i18n, e: unknown): string {
  if (e instanceof LocalizedError) return localizedText(engine, e.text);
  if (e instanceof CommandError) {
    const { presentation } = e;
    if (!presentation || !engine.isInitialized || !engine.exists(presentation.messageKey))
      return e.message;
    return messageText(
      engine,
      isLocale(engine.language) ? engine.language : englishLocale,
      presentation,
    );
  }
  return e instanceof Error ? e.message : String(e);
}
