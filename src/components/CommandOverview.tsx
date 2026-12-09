import { useTranslation } from 'react-i18next';
import { gameLabel, useGameTermLocale } from '../localization/terminology/presentation';
import { useJournalGameTerms } from '../localization/terminology/journal';
import { formatters } from '../localization/formatters';
import { useEffect, useRef, useState } from 'react';
import { spanshRows, querySpansh } from '../lib/spansh';
import {
  ArrowRight,
  CircleDot,
  Globe2,
  Building2,
  Landmark,
  Users,
  Crosshair,
  Wrench,
} from 'lucide-react';
import type { Commander, ProviderResult } from '../lib/types';
import { errorText, formatNumber, formatTime, humanize } from '../lib/utils';
import { useApp } from '../lib/store';
import { Empty, useNow } from './records';
import { coordinates } from '../lib/routes';
import { Button } from './ui/button';
import { english } from '../localization/catalogues';

/** Station services named by their own brand; the game shows these names in every language. */
const brandedServices: Readonly<Record<string, string>> = {
  exploration: 'Universal Cartographics',
  facilitator: 'Interstellar Factors',
  vistagenomics: 'Vista Genomics',
  pioneersupplies: 'Pioneer Supplies',
  apexinterstellar: 'Apex Interstellar',
  frontlinesolutions: 'Frontline Solutions',
};
/** The journal's service ids that mean the same service. */
const serviceAliases: Readonly<Record<string, string>> = { searchandrescue: 'searchrescue' };
type StationServiceKey = keyof typeof english.dashboard.opsTerms.stationService;
const traderCategories = [
  ['Encoded', 'encoded'],
  ['Manufactured', 'manufactured'],
  ['Raw', 'raw'],
] as const;

export function CommandSystem({ c, demo }: { c?: Commander; demo: boolean }) {
  const { t: l10n } = useTranslation(['dashboard', 'common']);
  const termLocale = useGameTermLocale();
  const display = formatters(termLocale);
  const system = c?.system;
  const terms = useJournalGameTerms([system?.evidence, system?.station_evidence]);
  if (!system?.StarSystem)
    return (
      <Empty
        text={l10n('commandSystem.text.awaitingSystemTelemetry')}
        detail={l10n('commandSystem.text.connectJournals')}
        page="Settings"
      />
    );
  const position = coordinates(system.StarPos);
  const stationKnown = typeof system.StationName === 'string' && !!system.StationName.trim();
  const servicesKnown =
    stationKnown &&
    typeof system.station_services_name === 'string' &&
    system.station_services_name.trim().toLowerCase() ===
      (system.StationName ?? '').trim().toLowerCase() &&
    system.station_evidence?.provider === (demo ? 'Simulated' : 'Journal') &&
    Number.isFinite(Date.parse(system.station_evidence?.observed_at ?? ''));
  const services =
    servicesKnown && Array.isArray(system.StationServices)
      ? [
          ...new Set(
            system.StationServices.filter(
              (s: unknown): s is string => typeof s === 'string' && !!s.trim(),
            ),
          ),
        ]
      : null;
  const label = (value: unknown) =>
    typeof value === 'string' && value.trim()
      ? humanize(value.replace(/^\$government_/, '').replace(/^\$stationservice_/, ''))
      : l10n('common:status.unknown');
  // The journal lists services by id (`vistagenomics`, `crewlounge`); each is named in words, never by its id.
  const serviceLabel = (service: string) => {
    const raw = service
      .replace(/^\$stationservice_/i, '')
      .toLowerCase()
      .replace(/[^a-z]/g, '');
    const id = serviceAliases[raw] ?? raw;
    if (Object.hasOwn(brandedServices, id)) return brandedServices[id];
    const services: Readonly<Record<string, string>> = english.dashboard.opsTerms.stationService;
    return Object.hasOwn(services, id)
      ? l10n(`opsTerms.stationService.${id as StationServiceKey}`)
      : label(service);
  };
  const journal =
    system.evidence?.provider === 'Journal'
      ? { sourceId: system.evidence.source_id, terms }
      : undefined;
  const stationJournal =
    system.station_evidence?.provider === 'Journal'
      ? { sourceId: system.station_evidence.source_id, terms }
      : undefined;
  const government =
    typeof system.SystemGovernment === 'string' ? system.SystemGovernment : undefined;
  const secondEconomy =
    typeof system.SystemSecondEconomy === 'string' ? system.SystemSecondEconomy : undefined;
  const facts = [
    {
      labelKey: 'commandSystem.label.faction',
      value: system.SystemFaction?.Name || l10n('common:status.unknown'),
      icon: Users,
    },
    {
      labelKey: 'commandSystem.label.government',
      value: gameLabel(
        termLocale,
        'government',
        government,
        label(government ?? system.SystemGovernment_Localised),
        journal,
      ),
      icon: Landmark,
    },
    {
      labelKey: 'commandSystem.label.economy',
      value:
        [
          [system.SystemEconomy, system.SystemEconomy_Localised],
          [secondEconomy, system.SystemSecondEconomy_Localised],
        ]
          .filter(([id, previous]) => id || previous)
          .map(([id, previous]) =>
            gameLabel(
              termLocale,
              'economy',
              typeof id === 'string' ? id : undefined,
              label(id ?? previous),
              journal,
            ),
          )
          .join(' / ') || l10n('common:status.unknown'),
      icon: Building2,
    },
    {
      labelKey: 'commandSystem.label.population',
      value: display.integer(system.Population),
      icon: Users,
    },
    {
      labelKey: 'commandSystem.label.coordinates',
      value: position?.map(display.coordinate).join(' / ') || l10n('common:status.unknown'),
      icon: Crosshair,
    },
  ] as const;
  return (
    <div className="system-overview">
      <div className="system-station-image">
        <img src="/art/station-strip.png" alt="" />
        <span>
          {stationKnown
            ? l10n('commandSystem.text.stationArtwork')
            : l10n('commandSystem.text.systemOverview')}
        </span>
      </div>
      <section
        className="command-system-details"
        aria-label={l10n('commandSystem.accessible.systemDetails')}
        title={l10n('commandSystem.title.journalObservation', {
          value: formatTime(system.evidence?.observed_at),
          value2: demo ? l10n('commandSystem.text.simulatedReplay') : '',
        })}
      >
        <div className="system-security-band">
          <span>
            {l10n('commandSystem.text.allegiance')}
            <strong>
              {gameLabel(
                termLocale,
                'allegiance',
                system.SystemAllegiance,
                label(system.SystemAllegiance),
                journal,
              )}
            </strong>
          </span>
          <span>
            {l10n('commandSystem.text.security')}{' '}
            <strong>
              {gameLabel(
                termLocale,
                'security',
                system.SystemSecurity,
                label(
                  system.SystemSecurity?.replace(/^\$SYSTEM_SECURITY_/i, '') ??
                    system.SystemSecurity_Localised,
                ),
                journal,
              )}
            </strong>
          </span>
        </div>
        <dl className="system-facts">
          {facts.map(({ labelKey, value, icon: Icon }) => (
            <div key={labelKey}>
              <dt>
                <Icon size={16} aria-hidden="true" />
                {l10n(labelKey)}
              </dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section
        className="system-station-card"
        aria-label={l10n('commandSystem.accessible.currentStation')}
      >
        <div className="station-card-heading">
          <Building2 size={35} aria-hidden="true" />
          <div>
            <strong>
              {stationKnown ? system.StationName : l10n('commandSystem.text.flightUnknown')}
            </strong>
            <span>
              {stationKnown
                ? gameLabel(
                    termLocale,
                    'stationType',
                    system.StationType,
                    label(system.StationType),
                    stationJournal,
                  )
                : l10n('commandSystem.text.stationTypeUnknown')}
            </span>
          </div>
        </div>
        {stationKnown && system.DistFromStarLS != null && (
          <small>
            {l10n('commandSystem.message.lsArrivalStar', {
              value: formatNumber(system.DistFromStarLS),
            })}
          </small>
        )}
        <div
          className="station-services"
          title={l10n('commandSystem.title.stationObservation', {
            value: formatTime(system.station_evidence?.observed_at),
          })}
        >
          <h3>{l10n('commandSystem.heading.services')}</h3>
          {services ? (
            services.length ? (
              <ul>
                {services.map((service) => (
                  <li key={service} title={serviceLabel(service)}>
                    <Wrench size={15} aria-hidden="true" />
                    {serviceLabel(service)}
                  </li>
                ))}
              </ul>
            ) : (
              <p>{l10n('commandSystem.text.noServicesListed')}</p>
            )
          ) : (
            <p>{l10n('commandSystem.text.servicesNotRecorded')}</p>
          )}
        </div>
      </section>
      {!!system.Factions?.length && (
        <details className="system-faction-details">
          <summary>
            {l10n('commandSystem.message.factionInfluence', { length: system.Factions.length })}
          </summary>
          <div className="system-faction-list">
            {system.Factions.map((f) => {
              const influence = f.Influence;
              const known =
                influence != null && Number.isFinite(influence) && influence >= 0 && influence <= 1;
              return (
                <div className="command-faction" key={f.Name}>
                  <div>
                    <CircleDot size={14} />
                    <span>{f.Name}</span>
                    <strong>
                      {known ? `${formatNumber(influence * 100)}%` : l10n('common:status.unknown')}
                    </strong>
                  </div>
                  {known && (
                    <div className="track">
                      <i style={{ width: `${influence * 100}%` }} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </details>
      )}
    </div>
  );
}
export function CommandTraders({
  c,
  demo,
  enabled,
}: {
  c?: Commander;
  demo: boolean;
  enabled: boolean;
}) {
  const { t: l10n } = useTranslation('dashboard');
  const [category, setCategory] = useState('Encoded'),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [result, setResult] = useState<ProviderResult | null>(null);
  const navigate = useApp((s) => s.setPage);
  const generation = useRequestGeneration();
  // Report expiry needs only minute precision.
  const now = useNow(60_000);
  const stations = spanshRows(result);
  async function search() {
    if (busy || !enabled || demo || !c?.system?.StarSystem) return;
    const ticket = generation.current;
    setBusy(true);
    setError('');
    try {
      const data = await querySpansh({
        kind: 'traders',
        system: c.system.StarSystem,
        radius: 100,
        category,
      });
      if (generation.current === ticket) setResult(data);
    } catch (e) {
      if (generation.current === ticket) setError(errorText(e));
    } finally {
      if (generation.current === ticket) setBusy(false);
    }
  }
  return (
    <div
      className="command-traders"
      title={
        result
          ? l10n('commandTraders.title.retrieved', {
              value:
                Date.parse(result.expires_at) < now
                  ? l10n('opsTerms.report.staleCache')
                  : result.classification === 'CACHED'
                    ? l10n('opsTerms.report.cachedReport')
                    : l10n('opsTerms.report.communityReport'),
              value2: formatTime(result.retrieved_at),
              value3: result.warning ?? '',
            })
          : undefined
      }
    >
      <div
        className="command-trader-tabs"
        role="group"
        aria-label={l10n('commandTraders.accessible.traderCategory')}
      >
        {traderCategories.map(([type, key]) => (
          <button
            key={type}
            className={category === type ? 'active' : ''}
            aria-pressed={category === type}
            disabled={busy}
            onClick={() => {
              setCategory(type);
              setResult(null);
              setError('');
            }}
          >
            {l10n(`opsTerms.traderCategory.${key}`)}
          </button>
        ))}
      </div>
      <div className="command-trader-reference">
        <span>{l10n('commandTraders.text.nearestLocations')}</span>
        <small>
          {c?.system?.StarSystem || l10n('commandTraders.text.locationUnknown')}
          {l10n('commandTraders.text.ly')}
        </small>
      </div>
      {result ? (
        <>
          {stations.slice(0, 4).map((station) => (
            <button
              key={station.id}
              className="command-trader-row"
              onClick={() => navigate('Traders')}
              title={l10n('commandTraders.title.stationUpdated', {
                name: station.name,
                system_name: station.system_name,
                value: formatTime(station.updated_at),
              })}
            >
              <Globe2 size={14} />
              <span>
                {station.name}
                <small>{station.system_name}</small>
              </span>
              <strong>{formatNumber(station.distance)} LY</strong>
              <ArrowRight size={12} />
            </button>
          ))}
          {!stations.length && (
            <p className="intel-empty">{l10n('commandTraders.text.noMatchingCommunity')}</p>
          )}
        </>
      ) : (
        <p className="intel-empty">
          {demo
            ? l10n('commandTraders.text.communitySearchesDisabled')
            : !enabled
              ? l10n('commandTraders.text.enableSpanshSearches')
              : l10n('commandTraders.text.searchReportedTraders')}
        </p>
      )}
      {error && (
        <p className="error-line" role="alert">
          {error}
        </p>
      )}
      <div className="command-trader-actions">
        <Button
          size="sm"
          variant="outline"
          disabled={!enabled || demo || !c?.system?.StarSystem || busy}
          onClick={() => void search()}
        >
          {busy
            ? l10n('commandTraders.action.searching')
            : l10n('commandTraders.action.findNearest')}
        </Button>
        <button className="command-text-link" onClick={() => navigate('Traders')}>
          {l10n('commandTraders.action.viewAllTraders')}
          <ArrowRight size={12} />
        </button>
      </div>
    </div>
  );
}
// Discard pending provider responses after a journal-origin/consent keyed unmount.
function useRequestGeneration() {
  const generation = useRef(0);
  useEffect(
    () => () => {
      generation.current += 1;
    },
    [],
  );
  return generation;
}
