import type { ParseKeys } from 'i18next';
import { useTranslation } from 'react-i18next';
import { hasKey, keysOf } from '../../../lib/closed-sets';
import type { MiningAdvice } from '../../../lib/generated/MiningAdvice';
import type { MiningContent } from '../../../lib/generated/MiningContent';
import type { MiningTier } from '../../../lib/generated/MiningTier';
import { adviceSentences, type MiningProfile, type Scan } from '../../../lib/tactical-hud/mining';
import { english } from '../../../localization/catalogues';
import { englishLocale } from '../../../localization/locale-registry';
import { miningGameLabel, useGameTermLocale } from '../../../localization/terminology/presentation';
import { useDisplayFormat } from '../../../localization/use-display-format';

const adviceTiers = {
  excellent: 'miningIntelligence.option.excellent',
  recommended: 'miningIntelligence.option.recommended',
  optional: 'miningIntelligence.option.optional',
  skip: 'miningIntelligence.option.skip',
  insufficientData: 'miningIntelligence.option.insufficientData',
} as const satisfies Record<MiningTier, ParseKeys<'mining'>>;
const contentLevels = {
  high: 'miningIntelligence.content.high',
  medium: 'miningIntelligence.content.medium',
  low: 'miningIntelligence.content.low',
} as const satisfies Record<MiningContent, ParseKeys<'mining'>>;
/** The backend's own profiles (`mining_intel.rs` `defaults`), whose default names the catalogue words. */
const builtInNames = english.mining.miningIntelligence.builtInProfile;
/** The ids of the backend's own profiles, which cannot be deleted. */
export const builtIn: readonly string[] = keysOf(builtInNames);

/**
 * Times, credits, durations, figures and the backend's recommendation for the readouts, with the screen language's
 * words and number formats (English keeps the backend's verdict label).
 */
export function useMiningReadout() {
  // WHY: the screen's one set of reading formatters, each a line or two.
  const { t: l10n } = useTranslation(['mining', 'common']);
  const termLocale = useGameTermLocale();
  const unavailable = l10n('common:status.unavailable');
  const { credits, fixed, integer, percentage, timestamp } = useDisplayFormat();
  const english = termLocale === englishLocale;
  return {
    unavailable,
    fixed,
    /** A whole quantity, such as tonnes. */
    count: integer,
    /** A 0–100 percentage to one decimal. */
    percent: (n: number) => percentage(n, 1),
    /**
     * A profile's name: a built-in profile still under its default name in the display language, any other as the
     * commander named it.
     */
    profileName: ({ id, name }: Pick<MiningProfile, 'id' | 'name'>) =>
      hasKey(builtInNames, id) && name === builtInNames[id]
        ? l10n(`miningIntelligence.builtInProfile.${id}`)
        : name,
    /** The recommendation's verdict: the backend's own label in English, the tier's word otherwise. */
    advice: (advice: Scan['advice']) =>
      advice ? (english ? advice.label : l10n(adviceTiers[advice.tier])) : null,
    /** The recommendation's reason and caveat in the display language. */
    reason: (advice: MiningAdvice) =>
      adviceSentences(advice)
        .map(({ key, mineral, figures }) =>
          l10n(key, {
            ...Object.fromEntries(
              Object.entries(figures).map(([name, { value, decimals }]) => [
                name,
                fixed(value, decimals),
              ]),
            ),
            ...(mineral && { mineral: miningGameLabel(termLocale, mineral.id, mineral.name) }),
          }),
        )
        .join(' '),
    /** What a scan found: its motherlode, else its leading mineral, in the display language; null for neither. */
    scanSubject: (scan: Scan) =>
      scan.motherlode
        ? miningGameLabel(termLocale, scan.motherlode, scan.motherlodeName ?? undefined)
        : scan.minerals[0]
          ? miningGameLabel(termLocale, scan.minerals[0].id, scan.minerals[0].name)
          : null,
    /** The scan's material content level in the display language. */
    content: (content: MiningContent) => l10n(contentLevels[content]),
    time: (at: number | null) => (at === null ? unavailable : timestamp(at)),
    credits: (n: number | null) => (n === null ? unavailable : credits(n)),
    duration: (ms: number) =>
      l10n('miningIntelligence.format.duration', {
        minutes: Math.floor(ms / 60_000),
        seconds: Math.floor(ms / 1000) % 60,
      }),
  };
}
