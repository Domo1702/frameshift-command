import type { i18n, ParseKeys } from 'i18next';
import { english, type Namespace } from '../localization/catalogues';
import { errorText } from './utils';

type Qualified<N extends Namespace> = N extends Namespace ? `${N}:${ParseKeys<N>}` : never;
/** A catalogue key with its namespace, e.g. `commander:shipModels.error.notGlb`. */
export type CatalogueKey = Qualified<
  'combat' | 'commander' | 'common' | 'dashboard' | 'engineering' | 'mining' | 'trade'
>;
export type CatalogueValues = Record<string, string | number>;
/** Copy a library hands back for the screen to translate: a key and the values it names. */
export type CatalogueText = { readonly key: CatalogueKey; readonly values?: CatalogueValues };

const child = (node: unknown, part: string): unknown =>
  node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined;

/** The English master's wording, for callers that show the text as it is. */
export function englishText({ key, values = {} }: CatalogueText): string {
  const at = key.indexOf(':');
  const root: unknown = english[key.slice(0, at) as Namespace];
  const lookup = (path: string) => path.split('.').reduce(child, root);
  const path = key.slice(at + 1);
  const template = lookup(path) ?? lookup(path + (values.count === 1 ? '_one' : '_other'));
  return typeof template === 'string'
    ? template.replace(/\{\{\s*(\w+)\s*\}\}/g, (_, name: string) => String(values[name] ?? '—'))
    : key;
}

/**
 * A failure whose words live in the catalogue. `message` keeps the English master's wording, so a screen that shows
 * `String(e)` is unchanged; a screen that translates reads `text` (see `localizedErrorText`).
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

/** Library copy in the application's current language. */
export const localizedText = (engine: i18n, text: CatalogueText): string =>
  engine.t(text.key, text.values ?? {});

/** An error's text for the screen: a `LocalizedError` translated, anything else as it reads. */
export const localizedErrorText = (engine: i18n, e: unknown): string =>
  e instanceof LocalizedError ? localizedText(engine, e.text) : errorText(e);
