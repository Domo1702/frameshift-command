import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  componentName,
  componentParts,
  componentWords,
  componentWordsText,
  extraModuleKind,
} from './catalog';
import { englishText, localizedText, type CatalogueText } from './localized-text';
import type { SourceRow } from './source-row';
import type { LearnedGameName } from './generated/LearnedGameName';
import { gameNames, learnedNames, type VoiceGameNames } from './voice-game-names';
import { englishLocale, type LocaleId } from '../localization/locale-registry';
import { useGameTermLocale } from '../localization/terminology/presentation';
import { resolveGameTerm } from '../localization/terminology/resolve';
import eddi from '../localization/terminology/eddi.json';

export type ModuleName = (value?: string | SourceRow | null) => string;

/** EDDI's module kinds, read here for the words for the three weapon mounts, which FDevIDs spells in English
 * (`Gimballed`), and for the modules only EDDI lists. */
const mountEntries: Readonly<Record<string, { readonly names: Readonly<Record<string, string>> }>> =
  eddi.categories.module.entries;
function mountName(mount: string, locale: LocaleId) {
  return mountEntries[mount]?.names[locale] ?? mount;
}

/**
 * A module's label in `locale`, as {@link componentName} builds it in English: size and class, the module's name as
 * `names` gives it (the game's journal name, else EDDI's), and the mount. A module only EDDI lists takes EDDI's name,
 * and a cosmetic or unlisted module the words {@link componentWords} gives it, in `translate`'s language. English, and
 * a module no catalogue knows that the journal named, keep {@link componentName}'s label.
 */
export function localizedComponentName(
  value: string | SourceRow | null | undefined,
  locale: LocaleId,
  names: VoiceGameNames,
  translate: (text: CatalogueText) => string = englishText,
): string {
  if (locale === englishLocale) return componentName(value);
  const parts = componentParts(value);
  const name = parts && names('module', parts.termId, '');
  if (parts && name) {
    const label = parts.designation ? `${parts.designation} ${name}` : name;
    return parts.mount ? `${label} (${mountName(parts.mount, locale)})` : label;
  }
  const record = typeof value === 'object' && value ? value : {};
  const symbols = [
    typeof value === 'string' ? value : undefined,
    record.Item,
    record.Name,
    record.symbol,
  ];
  for (const symbol of symbols) {
    const kind = extraModuleKind(symbol);
    if (kind) return mountEntries[kind]?.names[locale] || componentName(value);
  }
  const english = componentName(value);
  const words = componentWords(value);
  // A name the journal sent wins over FrameShift's words for the kind of thing it is.
  return words && english === componentWordsText(words, englishText)
    ? componentWordsText(words, translate)
    : english;
}

/** Names learned are re-read after this long, so a module bought while FrameShift runs gets its game name. */
const LEARNED_FRESH_MS = 60_000;
const learnedCache = new Map<
  LocaleId,
  { readonly at: number; readonly rows: Promise<readonly LearnedGameName[]> }
>();
function cachedLearnedNames(locale: LocaleId) {
  const cached = learnedCache.get(locale);
  if (cached && Date.now() - cached.at < LEARNED_FRESH_MS) return cached.rows;
  const rows = learnedNames(locale);
  learnedCache.set(locale, { at: Date.now(), rows });
  return rows;
}

/** A fitting-catalogue module: its name is the bare one, without size, class or mount. */
type CatalogModule = {
  readonly edID?: number | null;
  readonly symbol: string;
  readonly name: string;
};

export type ModuleNames = {
  /** The full label, as {@link componentName} builds it: `5A Frameshiftantrieb`, `2D Strahlenlaser (kardanisch)`. */
  readonly label: ModuleName;
  /** A catalogue module's bare name, for a screen that shows size, class and mount itself. */
  readonly name: (module: CatalogModule) => string;
  /**
   * An engineering blueprint (`FSD_LongRange`, or its English name) in the display language, from EDDI; `english` is
   * what the screen showed before, and what English and an untranslated blueprint keep.
   */
  readonly blueprint: (id: string | null | undefined, english: string) => string;
  /** An experimental effect, the same way. No source translates them yet, so today it answers `english`. */
  readonly experimental: (id: string | null | undefined, english: string) => string;
  /** A catalogue module's mount (`F`, `G`, `T`) in words: `Gimballed`; empty for a code FrameShift does not know. */
  readonly mount: (code: string | null | undefined) => string;
};

/** The catalogue's mount codes, by the words FDevIDs spells them in. */
const mountCodes: Readonly<Record<string, string>> = { F: 'Fixed', G: 'Gimballed', T: 'Turreted' };
/** A mount code in `locale`'s words, as a module's label shows it. */
export function mountText(code: string | null | undefined, locale: LocaleId): string {
  const english = code ? mountCodes[code.toUpperCase()] : undefined;
  if (!english) return '';
  return locale === englishLocale ? english : mountName(english, locale);
}

/** A game term in `locale` when a translation exists, else `english`. */
function translated(
  locale: LocaleId,
  category: 'blueprint' | 'experimental',
  id: string | null | undefined,
  english: string,
) {
  if (locale === englishLocale || !id) return english;
  const resolved = resolveGameTerm(category, id, locale, { fallback: english });
  return resolved.status === 'resource' ? resolved.label : english;
}

/**
 * Names modules in FrameShift's display language: the name the game wrote in journals of that language, else
 * EDDI's translation, else the English label. Until the journal names are read, EDDI's.
 */
export function useModuleNames(): ModuleNames {
  const locale = useGameTermLocale();
  const { i18n } = useTranslation();
  const [learned, setLearned] = useState<{
    readonly locale: LocaleId;
    readonly rows: readonly LearnedGameName[];
  }>();
  useEffect(() => {
    if (locale === englishLocale) return;
    let live = true;
    void cachedLearnedNames(locale).then((rows) => {
      if (live) setLearned({ locale, rows });
    });
    return () => {
      live = false;
    };
  }, [locale]);
  return useMemo(() => {
    const blueprint: ModuleNames['blueprint'] = (id, english) =>
      translated(locale, 'blueprint', id, english);
    const experimental: ModuleNames['experimental'] = (id, english) =>
      translated(locale, 'experimental', id, english);
    const mount: ModuleNames['mount'] = (code) => mountText(code, locale);
    if (locale === englishLocale)
      return {
        label: componentName,
        name: (module) => module.name,
        blueprint,
        experimental,
        mount,
      };
    const names = gameNames(locale, learned?.locale === locale ? learned.rows : []);
    return {
      label: (value) =>
        localizedComponentName(value, locale, names, (text) => localizedText(i18n, text)),
      name: (module) =>
        (module.edID != null && names('module', String(module.edID), '')) ||
        names('module', module.symbol, module.name),
      blueprint,
      experimental,
      mount,
    };
  }, [locale, learned, i18n]);
}
