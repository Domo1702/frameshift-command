import { command, desktop } from './bridge';
import type { LearnedGameName } from './generated/LearnedGameName';
import type { LocaleId } from '../localization/locale-registry';
import { findGameTerm, resolveGameTerm } from '../localization/terminology/resolve';
import { safeTerm } from '../localization/terminology/identity';
import { localizationDiagnostics } from '../localization/i18n';
import { moduleTermId } from './catalog';

const report = localizationDiagnostics(import.meta.env.DEV);
/** The most names `journal_learned_names` answers (`LEARNED_LIMIT` in `journal_terminology.rs`). */
const maxLearnedNames = 4000;

/**
 * The game client languages Elite Intel names in a tool's `language` argument (docs/ELITE-INTEL.md, "Languages"),
 * as FrameShift's locales.
 */
export const clientLocales = {
  en: 'en-GB',
  fr: 'fr-FR',
  de: 'de-DE',
  es: 'es-ES',
  ru: 'ru-RU',
  'pt-BR': 'pt-BR',
} as const satisfies Record<string, LocaleId>;
export type ClientLanguage = keyof typeof clientLocales;
export const isClientLanguage = (value: unknown): value is ClientLanguage =>
  typeof value === 'string' && Object.hasOwn(clientLocales, value);

export type VoiceNameCategory = 'module' | 'material';
/** Names a module or material (its symbol or any name FrameShift knows it by), or answers `fallback`. */
export type VoiceGameNames = (category: VoiceNameCategory, id: string, fallback: string) => string;
type Learn = (locale: LocaleId) => Promise<readonly LearnedGameName[]>;

/**
 * Names game things in a game client language as the game itself does, so a part on Elite Intel's card reads as on
 * the outfitting screen: the name the game wrote in that language's journals, else EDDI's translation, else the
 * game's English name (FDevIDs), else `fallback`. Without a language, English.
 */
export async function voiceGameNames(
  language: ClientLanguage | undefined,
  learn: Learn = learnedNames,
): Promise<VoiceGameNames> {
  const locale = clientLocales[language ?? 'en'];
  // WHY: a tool still answers when the journal names cannot be read, naming things from EDDI and in English; the
  // failure was reported where it was found.
  const learned = await learn(locale).catch(() => []);
  return gameNames(locale, learned);
}

/**
 * {@link voiceGameNames} for `locale`, with the names already `learned` from its journals. A module symbol a reward
 * variant shares with a regular module names the regular one, as its English label does.
 */
export function gameNames(locale: LocaleId, learned: readonly LearnedGameName[]): VoiceGameNames {
  const term = (category: VoiceNameCategory, id: string) =>
    category === 'module' ? moduleTermId(id) : id;
  const key = (category: VoiceNameCategory, id: string) =>
    category + ':' + (findGameTerm(category, term(category, id))?.id ?? id.toLowerCase());
  const heard = new Map<string, string>();
  for (const row of learned) {
    if (row.category === 'module' || row.category === 'material')
      heard.set(key(row.category, row.id), row.label);
  }
  return (category, id, fallback) => {
    const name = heard.get(key(category, id));
    if (name) return name;
    const resolved = resolveGameTerm(category, term(category, id), locale, { fallback });
    return resolved.status === 'resource' || resolved.status === 'english'
      ? resolved.label
      : fallback;
  };
}

/**
 * The names the game wrote in the journals of `locale`; none outside the desktop app. Rejects, after reporting it,
 * when they cannot be read or are not in the form the command answers.
 */
export async function learnedNames(locale: LocaleId): Promise<readonly LearnedGameName[]> {
  if (!desktop) return [];
  const value = await command<unknown>('journal_learned_names', { locale }).catch(
    (error: unknown) => {
      report('learned-names-unavailable');
      throw error;
    },
  );
  if (!Array.isArray(value) || value.length > maxLearnedNames) {
    report('invalid-learned-names');
    throw Error('The names learned from the journals are not a list FrameShift can read.');
  }
  return value.filter(isLearnedName);
}

function isLearnedName(row: unknown): row is LearnedGameName {
  return (
    typeof row === 'object' &&
    row !== null &&
    'category' in row &&
    typeof row.category === 'string' &&
    'id' in row &&
    safeTerm(row.id) &&
    'label' in row &&
    safeTerm(row.label)
  );
}

/**
 * An engineering blueprint or experimental effect (its game symbol) in a game client language, from EDDI, as the
 * engineering screens name it; `english` for English, or where nothing translates it.
 */
export function voiceTermName(
  language: ClientLanguage | undefined,
  category: 'blueprint' | 'experimental',
  id: string,
  english: string,
): string {
  const locale = clientLocales[language ?? 'en'];
  if (locale === clientLocales.en) return english;
  const resolved = resolveGameTerm(category, id, locale, { fallback: english });
  return resolved.status === 'resource' ? resolved.label : english;
}
