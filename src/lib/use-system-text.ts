import { useTranslation } from 'react-i18next';
import type { ParseKeys } from 'i18next';
import { formatTime } from './utils';
import { hasKey } from './closed-sets';
import { searchServiceText, type BodyIntel, type Origin } from './system-intelligence';
import { originReport, systemTermId, type TermCategory } from './system-text';
import { gameLabel, useGameTermLocale } from '../localization/terminology/presentation';
import { namedKey, spelledOut } from '../localization/game-text';
import { useGameText } from '../localization/use-game-text';
import { english } from '../localization/catalogues';

type ExplorationKey = ParseKeys<'exploration'>;
const serviceStatusKeys: Partial<Record<string, ExplorationKey>> = {
  absent: 'stationDialog.text.reportedUnavailable',
  observed: 'stationDialog.text.journalObservation',
  reported: 'stationDialog.text.communityReported',
};
/** Providers FrameShift names itself; any other provider is shown by its own name. */
const providerKeys = {
  Journal: 'sourceNote.text.journal',
  Simulated: 'sourceNote.text.simulated',
  Unknown: 'common:status.unknown',
} as const;
const bodyTypes = english.exploration.explorationTerms.bodyType;

/** Display text for System Search values; the values themselves stay as the provider reported them. */
export function useSystemText() {
  const { t, i18n } = useTranslation(['exploration', 'common']);
  const locale = useGameTermLocale();
  const { factionState, starClass } = useGameText();
  const term = (category: TermCategory, value: unknown) => {
    if (typeof value !== 'string') return undefined;
    const id = systemTermId(category, value);
    return id === undefined ? undefined : gameLabel(locale, category, id, value);
  };
  const service = (id: string) => searchServiceText(i18n, id);
  const serviceStatus = (status: string | undefined) =>
    t((status && serviceStatusKeys[status]) || 'stationDialog.text.notReportedUnknown');
  const provider = (name: string) => (hasKey(providerKeys, name) ? t(providerKeys[name]) : name);
  const source = (origin: Origin) => {
    const { reporter, cached, stale } = originReport(origin, Date.now());
    const reported =
      reporter === 'journal'
        ? t('sourceNote.text.journalObservation')
        : reporter === 'simulated'
          ? t('sourceNote.text.simulatedFixture')
          : t('sourceNote.message.providerReport', { provider: provider(origin.provider) });
    const kept = cached ? t('sourceNote.message.cached', { source: reported }) : reported;
    return stale ? t('sourceNote.message.stale', { source: kept }) : kept;
  };
  /** A body's kind (`Planet`, `Star`) and class, as words. */
  const bodyKind = (body: BodyIntel) => {
    if (body.type === 'Planet' && body.subtype) return term('planetClass', body.subtype);
    if (body.type === 'Star' && body.subtype) return starClass(body.subtype);
    if (body.subtype) return term('planetClass', body.subtype);
    const type = body.type && namedKey(bodyTypes, body.type);
    return type ? t(`explorationTerms.bodyType.${type}`) : body.type && spelledOut(body.type);
  };
  const description = (origin: Origin) =>
    t('sourceNote.message.description', {
      source: source(origin),
      observed: origin.observed ? formatTime(origin.observed) : t('common:status.unknown'),
      retrieved: origin.retrieved ? formatTime(origin.retrieved) : t('common:status.unknown'),
    });
  return { t, term, service, serviceStatus, provider, source, description, factionState, bodyKind };
}
