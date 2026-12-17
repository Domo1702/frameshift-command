import { useTranslation } from 'react-i18next';
import { surfaceDistance, type ExobiologyPreferences } from '../../../lib/tactical-hud/exobiology';
import { englishLocale } from '../../../localization/locale-registry';
import type { GameTermCategory } from '../../../localization/terminology/identity';
import { gameLabel, useGameTermLocale } from '../../../localization/terminology/presentation';
import { useDisplayFormat } from '../../../localization/use-display-format';

/**
 * Credits, times, durations, angles and distances for the readouts, with the screen language's words and number
 * formats, and game terms in the display language.
 */
export function useExobiologyReadout() {
  const { t: l10n } = useTranslation(['exobiology', 'common']);
  const termLocale = useGameTermLocale();
  const unavailable = l10n('common:status.unavailable');
  const { credits, fixed, timestamp } = useDisplayFormat();
  return {
    l10n,
    termLocale,
    unavailable,
    unreported: l10n('exobiologyIntelligence.text.unreported'),
    credits: (value: number | null | undefined) => (value == null ? unavailable : credits(value)),
    moment: (at: number | null | undefined) => (at == null ? unavailable : timestamp(at)),
    duration: (ms: number) =>
      l10n('exobiologyIntelligence.format.duration', {
        hours: Math.floor(ms / 3_600_000),
        minutes: Math.floor(ms / 60_000) % 60,
      }),
    coordinates: (point: { latitude: number; longitude: number }) =>
      fixed(point.latitude, 5) + '°, ' + fixed(point.longitude, 5) + '°',
    degrees: (angle: number | null | undefined) =>
      angle == null ? unavailable : (Math.round(angle) % 360) + '°',
    distance: (value: number | null | undefined, unit: ExobiologyPreferences['distanceUnit']) =>
      surfaceDistance(value, unit, unavailable),
    /** A game term in the display language; English shows the name it was given, as it always has. */
    term: (category: GameTermCategory, id: string, name: string) =>
      termLocale === englishLocale ? name : gameLabel(termLocale, category, id, name),
  };
}
