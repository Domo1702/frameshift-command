import { useTranslation } from 'react-i18next';
import type { ParseKeys } from 'i18next';
import { isOneOf, keysOf } from '../../lib/closed-sets';
import { memo, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  exobiologyControl,
  exobiologyDetail,
  exobiologyReplay,
} from '../../lib/tactical-hud/client';
import { desktop } from '../../lib/bridge';
import { separationReference, speciesReference } from '../../lib/explorer';
import {
  balanceLabels,
  expeditionLabels,
  sampleLabels,
  separationLabels,
  surfaceDistance,
  type BioChain,
  type ExobiologyDetail,
  type ExobiologyPreferences,
  type ExobiologyView,
} from '../../lib/tactical-hud/exobiology';
import { Button } from '../ui/button';
import speciesRules from '../../../data/exobiology-rules.json';
import { displayLocale, errorText } from '../../lib/utils';
import { formatters } from '../../localization/formatters';
import { englishLocale } from '../../localization/locale-registry';
import type { GameTermCategory } from '../../localization/terminology/identity';
import { gameLabel, useGameTermLocale } from '../../localization/terminology/presentation';

const tabs = [
  'Overview',
  'Survey',
  'Catalogue',
  'Navigation',
  'Ledger',
  'Expeditions',
  'Preferences',
  'Diagnostics',
] as const;
type ExobiologyKey = ParseKeys<'exobiology'>;
const tabLabels = {
  Overview: 'exobiologyIntelligence.tab.overview',
  Survey: 'exobiologyIntelligence.tab.survey',
  Catalogue: 'exobiologyIntelligence.tab.catalogue',
  Navigation: 'exobiologyIntelligence.tab.navigation',
  Ledger: 'exobiologyIntelligence.tab.ledger',
  Expeditions: 'exobiologyIntelligence.tab.expeditions',
  Preferences: 'exobiologyIntelligence.tab.preferences',
  Diagnostics: 'exobiologyIntelligence.tab.diagnostics',
} as const satisfies Record<(typeof tabs)[number], ExobiologyKey>;
const distanceUnitLabels = {
  metric: 'exobiologyIntelligence.distanceUnit.metric',
  kilometres: 'exobiologyIntelligence.distanceUnit.kilometres',
} as const satisfies Record<ExobiologyPreferences['distanceUnit'], ExobiologyKey>;
const fixtures = {
  chain: 'exobiologyIntelligence.scenario.chain',
  sale: 'exobiologyIntelligence.scenario.sale',
  loss: 'exobiologyIntelligence.scenario.loss',
  partial: 'exobiologyIntelligence.scenario.partial',
} as const satisfies Record<string, ExobiologyKey>;
/** The events the backend writes into the reconciliation history, by the English name it gives them. */
const auditEvents = new Map<string, ExobiologyKey>([
  ['Death observed', 'exobiologyIntelligence.audit.deathObserved'],
  ['Manual reconciliation', 'exobiologyIntelligence.audit.manualReconciliation'],
]);
const datasets = [...speciesReference.values()].sort((a, b) => a.name.localeCompare(b.name));
const environments = new Map(speciesRules.rules.map((rule) => [rule.species, rule]));
const presets: Record<string, { name: ExobiologyKey; values: Partial<ExobiologyPreferences> }> = {
  balanced: {
    name: 'exobiologyIntelligence.preset.balanced',
    values: {
      guidance: true,
      heading: true,
      showEnvironment: true,
      estimates: true,
      conditionalBonus: true,
      notices: true,
    },
  },
  minimalSampling: {
    name: 'exobiologyIntelligence.preset.minimalSampling',
    values: {
      guidance: true,
      heading: false,
      showEnvironment: false,
      estimates: false,
      notices: true,
    },
  },
  surfaceNavigation: {
    name: 'exobiologyIntelligence.preset.surfaceNavigation',
    values: {
      guidance: true,
      heading: true,
      showEnvironment: false,
      estimates: false,
      northUp: false,
    },
  },
  expeditionSurvey: {
    name: 'exobiologyIntelligence.preset.expeditionSurvey',
    values: {
      guidance: true,
      heading: true,
      showEnvironment: true,
      estimates: true,
      conditionalBonus: true,
      northUp: true,
    },
  },
};

/**
 * Credits, times, durations, angles and distances for the readouts, with the screen language's words and number
 * formats (English keeps the formats it always had), and game terms in the display language.
 */
function useReadout() {
  const { t: l10n } = useTranslation(['exobiology', 'common']);
  const termLocale = useGameTermLocale();
  const unavailable = l10n('common:status.unavailable');
  const numbers = displayLocale();
  const fixed = (n: number, digits: number) =>
    numbers ? formatters(numbers).fixed(n, digits) : n.toFixed(digits);
  return {
    l10n,
    termLocale,
    unavailable,
    unreported: l10n('exobiologyIntelligence.text.unreported'),
    credits: (value: number | null | undefined) =>
      value == null ? unavailable : value.toLocaleString(displayLocale()) + ' Cr',
    moment: (at: number | null | undefined) =>
      at == null ? unavailable : new Date(at).toLocaleString(displayLocale()),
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

function download(name: string, value: string, type: string) {
  const url = URL.createObjectURL(new Blob([value], { type }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function csvCell(value: string) {
  const safe = /^[=+@\-\t\r]/.test(value.trimStart()) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="tactical-hud-field">
      <span>{label}</span>
      {children}
    </label>
  );
}
function Readout({ values }: { values: [string, ReactNode][] }) {
  return (
    <dl className="tactical-hud-readout">
      {values.map(([label, value]) => (
        <div key={label}>
          <dt>{label}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
function SampleReadout({ chain }: { chain: BioChain }) {
  const { l10n, moment, term, unreported } = useReadout();
  return (
    <Readout
      values={[
        [
          l10n('exobiologyIntelligence.reading.species'),
          term('species', chain.species, chain.speciesName),
        ],
        [
          l10n('exobiologyIntelligence.reading.variant'),
          chain.variantName === null
            ? unreported
            : term('variant', chain.variant ?? chain.variantName, chain.variantName),
        ],
        [
          l10n('exobiologyIntelligence.reading.progress'),
          chain.progress === null ? l10n(sampleLabels[chain.status]) : chain.progress + ' / 3',
        ],
        [l10n('exobiologyIntelligence.reading.state'), l10n(sampleLabels[chain.status])],
        [l10n('exobiologyIntelligence.reading.lastObservation'), moment(chain.updatedAt)],
        [
          l10n('exobiologyIntelligence.reading.wasLogged'),
          chain.wasLogged === null
            ? unreported
            : chain.wasLogged
              ? l10n('exobiologyIntelligence.text.yes')
              : l10n('exobiologyIntelligence.text.no'),
        ],
      ]}
    />
  );
}
function Compass({ position, guidance, distanceUnit, northUp, waypoints }: ExobiologyView) {
  const { l10n, degrees, distance, unavailable } = useReadout();
  const offset = northUp ? 0 : (position?.heading ?? 0);
  if (!guidance || !position) return <p>{l10n('compass.text.waitingForFresh')}</p>;
  const suggestion = guidance.heading;
  return (
    <>
      <div className="bio-compass" aria-hidden="true">
        <span className="bio-compass-marker" style={{ transform: 'rotate(' + -offset + 'deg)' }}>
          <b style={{ transform: 'rotate(' + offset + 'deg)' }}>N</b>
        </span>
        {guidance.distancePerSample.map((sample) =>
          sample.bearingTo === null ? null : (
            <span
              key={sample.index}
              className="bio-compass-marker bio-compass-sample"
              style={{ transform: 'rotate(' + (sample.bearingTo - offset) + 'deg)' }}
            >
              <b style={{ transform: 'rotate(' + (offset - sample.bearingTo) + 'deg)' }}>
                {sample.index}
              </b>
            </span>
          ),
        )}
        {suggestion && (
          <span
            className="bio-compass-marker bio-compass-suggested"
            style={{ transform: 'rotate(' + (suggestion.degrees - offset) + 'deg)' }}
          >
            <b>↑</b>
          </span>
        )}
        {waypoints
          ?.flatMap((point) =>
            point.bearing !== null ? [{ ...point, bearing: point.bearing }] : [],
          )
          .map((point, index) => (
            <span
              key={point.id}
              className="bio-compass-marker bio-compass-sample"
              style={{ transform: 'rotate(' + (point.bearing - offset) + 'deg)' }}
            >
              <b style={{ transform: 'rotate(' + (offset - point.bearing) + 'deg)' }}>
                {l10n('compass.marker.waypoint', { index: index + 1 })}
              </b>
            </span>
          ))}
      </div>
      <Readout
        values={[
          [
            l10n('exobiologyIntelligence.reading.separation'),
            l10n(separationLabels[guidance.status]),
          ],
          [
            l10n('exobiologyIntelligence.reading.referenceSpacing'),
            distance(guidance.referenceM, distanceUnit),
          ],
          [
            l10n('exobiologyIntelligence.reading.nearestSample'),
            distance(guidance.nearestM, distanceUnit),
          ],
          [
            l10n('exobiologyIntelligence.reading.remainingRadial'),
            distance(guidance.remainingRadialM, distanceUnit),
          ],
          [
            l10n('exobiologyIntelligence.reading.guidanceMargin'),
            distance(guidance.precisionM, distanceUnit),
          ],
          [
            l10n('exobiologyIntelligence.reading.headingEstimate'),
            suggestion
              ? l10n('exobiologyIntelligence.text.headingOver', {
                  heading: degrees(suggestion.degrees),
                  distance: distance(suggestion.projectionM, distanceUnit),
                })
              : unavailable,
          ],
          ...guidance.distancePerSample.map((sample): [string, string] => [
            l10n('exobiologyIntelligence.reading.sample', { index: sample.index }),
            l10n('exobiologyIntelligence.text.sampleBearing', {
              distance: distance(sample.distanceM, distanceUnit),
              bearing: degrees(sample.bearingTo),
            }),
          ]),
        ]}
      />
      <p>{l10n('compass.text.distancesFollowSpherical')}</p>
    </>
  );
}

export const ExobiologyIntelligence = memo(function ExobiologyIntelligence({
  openLayout,
}: {
  openLayout: () => void;
}) {
  const {
    l10n,
    termLocale,
    unavailable,
    unreported,
    credits,
    moment,
    duration,
    coordinates,
    degrees,
    distance,
    term,
  } = useReadout();
  const [section, setSection] = useState<(typeof tabs)[number]>('Overview');
  const [data, setData] = useState<ExobiologyDetail | null>(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState('');
  const [genus, setGenus] = useState('');
  const [expeditionName, setExpeditionName] = useState('');
  const [expeditionId, setExpeditionId] = useState('');
  const [waypoint, setWaypoint] = useState({ name: '', latitude: '', longitude: '' });
  const [replayScenario, setReplayScenario] = useState<keyof typeof fixtures>('chain');
  const [replayStep, setReplayStep] = useState(0);
  const [replay, setReplay] = useState<(ExobiologyDetail & { eventCount: number }) | null>(null);
  const matches = useMemo(
    () =>
      datasets.filter((item) => {
        // WHY: the reference is English; a commander may also search by the names their language gives.
        const names =
          termLocale === englishLocale
            ? []
            : [
                gameLabel(termLocale, 'species', item.id, item.name),
                gameLabel(termLocale, 'genus', item.genus, item.genus),
              ];
        return (
          (!genus || item.genus === genus) &&
          [item.name, item.genus, ...names]
            .join(' ')
            .toLowerCase()
            .includes(filter.trim().toLowerCase())
        );
      }),
    [filter, genus, termLocale],
  );

  useEffect(() => {
    if (!desktop || busy) return;
    let alive = true;
    let pending = false;
    async function refresh() {
      if (pending) return;
      pending = true;
      try {
        const view = await exobiologyDetail();
        if (alive) setData(view);
      } catch (error) {
        if (alive) setNotice(errorText(error));
      } finally {
        pending = false;
      }
    }
    void refresh();
    const interval = window.setInterval(() => void refresh(), 2500);
    return () => {
      alive = false;
      window.clearInterval(interval);
    };
  }, [busy]);

  async function control(action: string, payload: unknown = null) {
    if (!data || busy) return;
    setBusy(true);
    setNotice('');
    try {
      setData(await exobiologyControl(data.scope, action, payload));
      setNotice(l10n('exobiologyIntelligence.message.saved'));
    } catch (error) {
      setNotice(errorText(error));
    } finally {
      setBusy(false);
    }
  }
  async function replayTo(cursor: number) {
    setBusy(true);
    try {
      const result = await exobiologyReplay(replayScenario, cursor);
      setReplay(result);
      setReplayStep(cursor);
    } catch (error) {
      setNotice(errorText(error));
    } finally {
      setBusy(false);
    }
  }
  const auditLabel = (event: string) => {
    const key = auditEvents.get(event);
    return key ? l10n(key) : event;
  };
  const trip = data?.trip;
  const details = data?.details;
  const expeditions = [...(trip ? [trip] : []), ...(details?.expeditions ?? [])];
  const selected = expeditions.find((row) => row.id === expeditionId) ?? expeditions[0];
  const settings = details?.settings;
  const toggle = <K extends keyof ExobiologyPreferences>(
    key: K,
    value: ExobiologyPreferences[K],
  ) => {
    if (settings) void control('settings', { ...settings, [key]: value });
  };
  function exportTrip(format: 'json' | 'csv' | 'txt') {
    if (!selected) return;
    // Each measure, its value and its evidence: a catalogue key, or a journal event named as the journal names it.
    const measures: [ExobiologyKey, string, ExobiologyKey | { journal: string }][] = [
      [
        'exobiologyIntelligence.export.name',
        selected.name,
        'exobiologyIntelligence.export.commanderSetting',
      ],
      [
        'exobiologyIntelligence.reading.completedAnalyses',
        String(selected.analyses),
        { journal: 'ScanOrganic Analyse' },
      ],
      [
        'exobiologyIntelligence.reading.systemsVisited',
        String(selected.systemCount),
        'exobiologyIntelligence.export.playerJournal',
      ],
      [
        'exobiologyIntelligence.reading.bodiesSurveyed',
        String(selected.bodyCount),
        'exobiologyIntelligence.export.playerJournal',
      ],
      [
        'exobiologyIntelligence.reading.biologicalSignals',
        String(selected.biologicalSignals),
        'exobiologyIntelligence.export.signalReports',
      ],
      [
        'exobiologyIntelligence.reading.unsoldBaseEstimate',
        credits(selected.inventory.baseEstimate),
        'exobiologyIntelligence.export.eddiEstimate',
      ],
      [
        'exobiologyIntelligence.export.recordsUnresolved',
        String(selected.inventory.uncertain),
        'exobiologyIntelligence.export.unresolvedLedger',
      ],
      [
        'exobiologyIntelligence.export.attributedRecordedBase',
        credits(selected.baseSales),
        { journal: 'SellOrganicData Value' },
      ],
      [
        'exobiologyIntelligence.export.attributedRecordedBonuses',
        credits(selected.bonuses),
        { journal: 'SellOrganicData Bonus' },
      ],
    ];
    // WHY: JSON and CSV are data files for other tools and keep their English column words; the text file is read by
    // the commander, in the screen language.
    const words = (lng?: string) =>
      measures.map(([measure, value, evidence]) => [
        l10n(measure, { lng }),
        value,
        typeof evidence === 'string' ? l10n(evidence, { lng }) : evidence.journal,
      ]);
    const rows = words(englishLocale);
    const name = 'frameshift-exobiology-expedition.' + format;
    if (format === 'json')
      download(
        name,
        JSON.stringify({ version: 1, expedition: selected, evidence: rows }, null, 2),
        'application/json',
      );
    else if (format === 'csv')
      download(
        name,
        [['Measure', 'Value', 'Evidence'], ...rows]
          .map((row) => row.map(csvCell).join(','))
          .join('\r\n'),
        'text/csv',
      );
    else
      download(
        name,
        words()
          .map(([measure, value, evidence]) =>
            l10n('exobiologyIntelligence.export.line', { measure, value, evidence }),
          )
          .join('\n'),
        'text/plain',
      );
  }
  function exportDiagnostics() {
    if (!details) return;
    download(
      'frameshift-exobiology-diagnostics.json',
      JSON.stringify(
        {
          version: 1,
          ignoredEvents: details.ignored,
          missingCoordinates: details.missingCoordinates,
          ledgerCount: details.ledgerCount,
          hasFreshPosition: data?.position != null,
          chainStatus: data?.chain?.status ?? null,
          guidanceStatus: data?.guidance?.status ?? null,
          unresolvedSaleLines: data?.incompleteSales ?? 0,
        },
        null,
        2,
      ),
      'application/json',
    );
  }

  return (
    <>
      <h3>{l10n('exobiologyIntelligence.heading.exobiologyIntelligence')}</h3>
      <div
        className="tactical-hud-actions"
        aria-label={l10n('exobiologyIntelligence.accessible.exobiologyIntelligenceViews')}
      >
        {tabs.map((tab) => (
          <Button
            key={tab}
            size="sm"
            aria-pressed={section === tab}
            variant={section === tab ? 'default' : 'outline'}
            onClick={() => setSection(tab)}
          >
            {l10n(tabLabels[tab])}
          </Button>
        ))}
      </div>
      {notice && <p role="status">{notice}</p>}
      {!data && <p>{l10n('exobiologyIntelligence.text.connectLiveCommander')}</p>}
      {section === 'Overview' && data && (
        <>
          <Readout
            values={[
              [
                l10n('exobiologyIntelligence.reading.expedition'),
                trip
                  ? trip.name + ' · ' + l10n(expeditionLabels[trip.status])
                  : l10n('exobiologyIntelligence.text.idle'),
              ],
              [l10n('exobiologyIntelligence.reading.system'), data.survey?.system || unavailable],
              [l10n('exobiologyIntelligence.reading.body'), data.survey?.body || unavailable],
              [
                l10n('exobiologyIntelligence.reading.surfacePosition'),
                data.position
                  ? l10n('exobiologyIntelligence.text.observedAt', {
                      time: moment(data.position.point.at),
                    })
                  : l10n('exobiologyIntelligence.text.awaitingObservation'),
              ],
              [
                l10n('exobiologyIntelligence.reading.biologicalSignals'),
                data.survey?.signals ?? unreported,
              ],
              [l10n('exobiologyIntelligence.reading.expeditionAnalyses'), trip?.analyses ?? 0],
              [
                l10n('exobiologyIntelligence.reading.unsoldBaseEstimate'),
                credits(data.inventory?.baseEstimate),
              ],
              [
                l10n('exobiologyIntelligence.reading.vistaRecorded'),
                credits(data.baseSales + data.bonuses),
              ],
            ]}
          />
          {data.chain && <SampleReadout chain={data.chain} />}
          <Button variant="outline" onClick={openLayout}>
            {l10n('exobiologyIntelligence.action.openHudLayout')}
          </Button>
        </>
      )}
      {section === 'Survey' && details && (
        <>
          {details.bodies.length === 0 && (
            <p>{l10n('exobiologyIntelligence.text.waitingForJournal')}</p>
          )}
          {details.bodies.map((body) => (
            <details key={body.key.address + ':' + body.key.id}>
              <summary>
                {body.body || l10n('exobiologyIntelligence.text.bodyNumber', { id: body.key.id })} ·{' '}
                {body.signals === null
                  ? l10n('exobiologyIntelligence.text.signalsUnreported')
                  : l10n('exobiologyIntelligence.text.biologicalSignalCount', {
                      count: body.signals,
                    })}
              </summary>
              <Readout
                values={[
                  [l10n('exobiologyIntelligence.reading.analysedSpecies'), body.analysed],
                  [
                    l10n('exobiologyIntelligence.reading.atmosphereAtSurvey'),
                    body.atmosphere === null
                      ? unreported
                      : term('atmosphere', body.atmosphere, body.atmosphere),
                  ],
                  [
                    l10n('exobiologyIntelligence.reading.mapping'),
                    body.mappedAt
                      ? l10n('exobiologyIntelligence.text.mappedInJournal')
                      : unreported,
                  ],
                  [
                    l10n('exobiologyIntelligence.reading.reportedGenera'),
                    body.genera
                      ?.map((row) => term('genus', row.Genus, row.Genus_Localised ?? row.Genus))
                      .join(', ') || unreported,
                  ],
                ]}
              />
              {body.identified.map((row, i) => (
                <p key={i}>
                  {row.species === null
                    ? l10n('exobiologyIntelligence.text.unknownSpecies')
                    : term('species', row.species, row.species)}
                  {row.variant ? ' · ' + term('variant', row.variant, row.variant) : ''}
                  {row.complete ? l10n('exobiologyIntelligence.text.analysisObserved') : ''}
                </p>
              ))}
            </details>
          ))}
        </>
      )}
      {section === 'Catalogue' && (
        <>
          <Field label={l10n('exobiologyIntelligence.label.searchBiologicalReference')}>
            <input value={filter} onChange={(event) => setFilter(event.target.value)} />
          </Field>
          <Field label={l10n('exobiologyIntelligence.label.genus')}>
            <select value={genus} onChange={(event) => setGenus(event.target.value)}>
              <option value="">{l10n('exobiologyIntelligence.option.allGenera')}</option>
              {[...new Set(datasets.map((row) => row.genus))].sort().map((key) => (
                <option key={key} value={key}>
                  {term('genus', key, key)}
                </option>
              ))}
            </select>
          </Field>
          <p>{l10n('exobiologyIntelligence.text.referenceValuesSpacing')}</p>
          {matches.map((row) => (
            <details key={row.id}>
              <summary>{term('species', row.id, row.name)}</summary>
              <Readout
                values={[
                  [l10n('exobiologyIntelligence.label.genus'), term('genus', row.genus, row.genus)],
                  [l10n('exobiologyIntelligence.reading.basePayoutReference'), credits(row.value)],
                  [
                    l10n('exobiologyIntelligence.reading.sampleSpacing'),
                    distance(separationReference.get(row.genus), 'metric'),
                  ],
                  [
                    l10n('exobiologyIntelligence.reading.referenceEnvironments'),
                    environments
                      .get(row.id)
                      ?.bodies?.map((body) => term('planetClass', body, body))
                      .join(', ') || unavailable,
                  ],
                ]}
              />
            </details>
          ))}
        </>
      )}
      {section === 'Navigation' && data && (
        <>
          <h4>{l10n('exobiologyIntelligence.heading.biologicalCompass')}</h4>
          <Readout
            values={[
              [
                l10n('exobiologyIntelligence.reading.position'),
                data.position ? coordinates(data.position.point) : unavailable,
              ],
              [
                l10n('exobiologyIntelligence.reading.planetaryRadius'),
                distance(data.survey?.radiusM, 'kilometres'),
              ],
              [l10n('exobiologyIntelligence.reading.trueHeading'), degrees(data.position?.heading)],
              [
                l10n('exobiologyIntelligence.reading.positionObserved'),
                moment(data.position?.point.at),
              ],
            ]}
          />
          <Compass {...data} />
          {data.chain?.positions.map((point, index) => (
            <p key={index}>
              {l10n('exobiologyIntelligence.text.sampleCoordinate', {
                index: index + 1,
                coordinate: point
                  ? coordinates(point)
                  : l10n('exobiologyIntelligence.text.coordinateUnavailable'),
              })}
            </p>
          ))}
          <h4>{l10n('exobiologyIntelligence.heading.surfaceWaypoints')}</h4>
          {data.waypoints?.map((point) => (
            <div key={point.id} className="tactical-hud-actions">
              <span>
                {l10n('exobiologyIntelligence.text.waypointDistance', {
                  name: point.name,
                  distance: distance(point.distanceM, data.distanceUnit),
                  bearing: degrees(point.bearing),
                })}
              </span>
              <Button
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => void control('removeWaypoint', point.id)}
              >
                {l10n('common:actions.remove')}
              </Button>
            </div>
          ))}
          <Field label={l10n('exobiologyIntelligence.label.waypointName')}>
            <input
              maxLength={80}
              value={waypoint.name}
              onChange={(event) => setWaypoint({ ...waypoint, name: event.target.value })}
            />
          </Field>
          <Field label={l10n('exobiologyIntelligence.label.waypointLatitude')}>
            <input
              type="number"
              step="any"
              min={-90}
              max={90}
              value={waypoint.latitude}
              onChange={(event) => setWaypoint({ ...waypoint, latitude: event.target.value })}
            />
          </Field>
          <Field label={l10n('exobiologyIntelligence.label.waypointLongitude')}>
            <input
              type="number"
              step="any"
              min={-180}
              max={180}
              value={waypoint.longitude}
              onChange={(event) => setWaypoint({ ...waypoint, longitude: event.target.value })}
            />
          </Field>
          <div className="tactical-hud-actions">
            <Button
              variant="outline"
              disabled={!data.position}
              onClick={() => {
                if (data.position)
                  setWaypoint({
                    ...waypoint,
                    latitude: String(data.position.point.latitude),
                    longitude: String(data.position.point.longitude),
                  });
              }}
            >
              {l10n('exobiologyIntelligence.action.useCurrentPosition')}
            </Button>
            <Button
              disabled={
                busy ||
                !data.survey ||
                !waypoint.name.trim() ||
                !waypoint.latitude ||
                !waypoint.longitude
              }
              onClick={() =>
                void control('addWaypoint', {
                  name: waypoint.name,
                  latitude: Number(waypoint.latitude),
                  longitude: Number(waypoint.longitude),
                })
              }
            >
              {l10n('exobiologyIntelligence.action.saveWaypoint')}
            </Button>
          </div>
        </>
      )}
      {section === 'Ledger' && data && details && (
        <>
          <Readout
            values={[
              [
                l10n('exobiologyIntelligence.reading.unsoldBaseEstimate'),
                credits(data.inventory?.baseEstimate),
              ],
              [
                l10n('exobiologyIntelligence.reading.conditionalBonus'),
                credits(data.inventory?.conditionalBonus),
              ],
              [
                l10n('exobiologyIntelligence.reading.uncertainRecords'),
                data.inventory?.uncertain ?? unavailable,
              ],
              [
                l10n('exobiologyIntelligence.reading.reconciledLosses'),
                data.inventory?.lost ?? unavailable,
              ],
              [
                l10n('exobiologyIntelligence.reading.unknownBasePrices'),
                data.inventory?.unknownPrices ?? unavailable,
              ],
              [l10n('exobiologyIntelligence.reading.recordedSaleBase'), credits(data.baseSales)],
              [l10n('exobiologyIntelligence.reading.recordedBonuses'), credits(data.bonuses)],
              [
                l10n('exobiologyIntelligence.reading.saleLinesNeedingReconciliation'),
                data.incompleteSales,
              ],
            ]}
          />
          <p>{l10n('exobiologyIntelligence.text.firstLoggedEligibility')}</p>
          <h4>{l10n('exobiologyIntelligence.heading.organicRecords')}</h4>
          {details.ledger.map(({ entry, bodyName }) => (
            <details key={entry.id}>
              <summary>
                {term('species', entry.species, entry.speciesName)} ·{' '}
                {bodyName || l10n('exobiologyIntelligence.text.bodyNumber', { id: entry.body.id })}{' '}
                · {l10n(balanceLabels[entry.status])}
              </summary>
              <Readout
                values={[
                  [l10n('exobiologyIntelligence.reading.analysisRecorded'), moment(entry.at)],
                  [
                    l10n('exobiologyIntelligence.reading.referenceBase'),
                    credits(entry.baseEstimate),
                  ],
                  [
                    l10n('exobiologyIntelligence.reading.evidence'),
                    entry.cached
                      ? l10n('exobiologyIntelligence.text.journalHistory')
                      : l10n('exobiologyIntelligence.text.journalObservation'),
                  ],
                ]}
              />
              {entry.status === 'uncertain' && (
                <div className="tactical-hud-actions">
                  {(['lost', 'sold', 'unsold'] as const).map((status) => (
                    <Button
                      key={status}
                      disabled={busy}
                      size="sm"
                      variant="outline"
                      onClick={() => void control('reconcile', { id: entry.id, status })}
                    >
                      {l10n('exobiologyIntelligence.action.markStatus', {
                        status: l10n(balanceLabels[status]),
                      })}
                    </Button>
                  ))}
                </div>
              )}
            </details>
          ))}
          <h4>{l10n('exobiologyIntelligence.heading.vistaGenomicsSales')}</h4>
          {details.sales.map((sale) => (
            <details key={sale.id}>
              <summary>
                {moment(sale.at)} ·{' '}
                {sale.station ??
                  sale.system ??
                  l10n('exobiologyIntelligence.text.stationUnreported')}
              </summary>
              {sale.lines.map((line, index) => (
                <p key={index}>
                  {l10n('exobiologyIntelligence.text.saleLine', {
                    species:
                      line.species === null
                        ? l10n('exobiologyIntelligence.text.speciesUnreported')
                        : term('species', line.species, line.species),
                    base: credits(line.base),
                    bonus: credits(line.bonus),
                    attribution: line.matched
                      ? l10n('exobiologyIntelligence.text.uniqueRecordedMatch')
                      : l10n('exobiologyIntelligence.text.attributionUnresolved'),
                  })}
                </p>
              ))}
            </details>
          ))}
        </>
      )}
      {section === 'Expeditions' && details && (
        <>
          <Field label={l10n('exobiologyIntelligence.label.expeditionName')}>
            <input
              maxLength={80}
              value={expeditionName}
              onChange={(event) => setExpeditionName(event.target.value)}
            />
          </Field>
          <div className="tactical-hud-actions">
            {!trip ? (
              <Button
                disabled={busy || !expeditionName.trim()}
                onClick={() => void control('start', expeditionName)}
              >
                {l10n('exobiologyIntelligence.action.startExpedition')}
              </Button>
            ) : (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy || !expeditionName.trim()}
                  onClick={() => void control('rename', expeditionName)}
                >
                  {l10n('exobiologyIntelligence.action.renameExpedition')}
                </Button>
                {trip.status === 'active' ? (
                  <Button disabled={busy} onClick={() => void control('pause')}>
                    {l10n('exobiologyIntelligence.action.pauseExpedition')}
                  </Button>
                ) : (
                  <Button disabled={busy} onClick={() => void control('resume')}>
                    {l10n('exobiologyIntelligence.action.resumeExpedition')}
                  </Button>
                )}
                {trip.status !== 'awaitingSale' && (
                  <Button
                    variant="outline"
                    disabled={busy}
                    onClick={() => void control('awaitSale')}
                  >
                    {l10n('exobiologyIntelligence.action.awaitVistaSale')}
                  </Button>
                )}
                <Button variant="outline" disabled={busy} onClick={() => void control('complete')}>
                  {l10n('exobiologyIntelligence.action.completeExpedition')}
                </Button>
              </>
            )}
          </div>
          {selected && (
            <>
              <Field label={l10n('exobiologyIntelligence.label.viewExpedition')}>
                <select
                  value={selected.id}
                  onChange={(event) => setExpeditionId(event.target.value)}
                >
                  {expeditions.map((row) => (
                    <option key={row.id} value={row.id}>
                      {row.name} · {l10n(expeditionLabels[row.status])}
                    </option>
                  ))}
                </select>
              </Field>
              <Readout
                values={[
                  [
                    l10n('exobiologyIntelligence.reading.state'),
                    l10n(expeditionLabels[selected.status]),
                  ],
                  [l10n('exobiologyIntelligence.reading.started'), moment(selected.startedAt)],
                  [l10n('exobiologyIntelligence.reading.elapsed'), duration(selected.elapsedMs)],
                  [l10n('exobiologyIntelligence.reading.tracked'), duration(selected.trackedMs)],
                  [l10n('exobiologyIntelligence.reading.systemsVisited'), selected.systemCount],
                  [l10n('exobiologyIntelligence.reading.bodiesSurveyed'), selected.bodyCount],
                  [l10n('exobiologyIntelligence.reading.speciesIdentified'), selected.speciesCount],
                  [l10n('exobiologyIntelligence.reading.completedAnalyses'), selected.analyses],
                  [
                    l10n('exobiologyIntelligence.reading.biologicalSignalsRecorded'),
                    selected.biologicalSignals,
                  ],
                  [
                    l10n('exobiologyIntelligence.reading.interruptedChains'),
                    selected.interruptedChains,
                  ],
                  [
                    l10n('exobiologyIntelligence.reading.unsoldBaseEstimate'),
                    credits(selected.inventory.baseEstimate),
                  ],
                  [
                    l10n('exobiologyIntelligence.reading.attributedSaleBase'),
                    credits(selected.baseSales),
                  ],
                  [
                    l10n('exobiologyIntelligence.reading.attributedBonuses'),
                    credits(selected.bonuses),
                  ],
                ]}
              />
              <div className="tactical-hud-actions">
                {(['json', 'csv', 'txt'] as const).map((format) => (
                  <Button key={format} variant="outline" onClick={() => exportTrip(format)}>
                    {l10n('exobiologyIntelligence.action.exportFormat', {
                      format: format.toUpperCase(),
                    })}
                  </Button>
                ))}
              </div>
            </>
          )}
        </>
      )}
      {section === 'Preferences' && settings && (
        <>
          <div
            className="tactical-hud-actions"
            aria-label={l10n('exobiologyIntelligence.accessible.exobiologyPresets')}
          >
            {Object.entries(presets).map(([id, preset]) => (
              <Button
                key={id}
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => void control('settings', { ...settings, ...preset.values })}
              >
                {l10n(preset.name)}
              </Button>
            ))}
          </div>
          {(
            [
              ['guidance', 'exobiologyIntelligence.preference.guidance'],
              ['heading', 'exobiologyIntelligence.preference.heading'],
              ['estimates', 'exobiologyIntelligence.preference.estimates'],
              ['notices', 'exobiologyIntelligence.preference.notices'],
              ['conditionalBonus', 'exobiologyIntelligence.preference.conditionalBonus'],
              ['showEnvironment', 'exobiologyIntelligence.preference.showEnvironment'],
              ['northUp', 'exobiologyIntelligence.preference.northUp'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="tactical-hud-toggle">
              <input
                type="checkbox"
                checked={settings[key]}
                disabled={busy}
                onChange={(event) => toggle(key, event.target.checked)}
              />
              <span>{l10n(label)}</span>
            </label>
          ))}
          <Field label={l10n('exobiologyIntelligence.label.distanceUnits')}>
            <select
              value={settings.distanceUnit}
              disabled={busy}
              onChange={(event) => {
                if (isOneOf(keysOf(distanceUnitLabels), event.target.value))
                  toggle('distanceUnit', event.target.value);
              }}
            >
              {keysOf(distanceUnitLabels).map((unit) => (
                <option key={unit} value={unit}>
                  {l10n(distanceUnitLabels[unit])}
                </option>
              ))}
            </select>
          </Field>
          {(
            [
              [
                'marginM',
                'exobiologyIntelligence.preference.marginM',
                [5, 12, 25, 50, 100, 250, 500],
              ],
              [
                'freshnessSeconds',
                'exobiologyIntelligence.preference.freshnessSeconds',
                [2, 5, 10, 15, 20, 30],
              ],
              [
                'historyLimit',
                'exobiologyIntelligence.preference.historyLimit',
                [5, 10, 20, 30, 50],
              ],
            ] as const
          ).map(([key, label, options]) => (
            <Field key={key} label={l10n(label)}>
              <select
                value={settings[key]}
                disabled={busy}
                onChange={(event) => toggle(key, Number(event.target.value))}
              >
                {options.map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </Field>
          ))}
          <p>{l10n('exobiologyIntelligence.text.footSrvEligibility')}</p>
          <Button variant="outline" onClick={openLayout}>
            {l10n('exobiologyIntelligence.action.openHudLayout')}
          </Button>
        </>
      )}
      {section === 'Diagnostics' && (
        <>
          {details && (
            <Readout
              values={[
                [
                  l10n('exobiologyIntelligence.reading.lastBiologicalObservation'),
                  moment(details.eventAt),
                ],
                [l10n('exobiologyIntelligence.reading.ignoredEvents'), details.ignored],
                [
                  l10n('exobiologyIntelligence.reading.samplesWithoutCoordinates'),
                  details.missingCoordinates,
                ],
                [l10n('exobiologyIntelligence.reading.storedLedgerEntries'), details.ledgerCount],
              ]}
            />
          )}
          {details && (
            <Button variant="outline" onClick={exportDiagnostics}>
              {l10n('exobiologyIntelligence.action.exportRedactedDiagnostics')}
            </Button>
          )}
          <h4>{l10n('exobiologyIntelligence.heading.isolatedReplay')}</h4>
          <Field label={l10n('exobiologyIntelligence.label.exobiologyReplayScenario')}>
            <select
              value={replayScenario}
              disabled={busy}
              onChange={(event) => {
                if (!isOneOf(keysOf(fixtures), event.target.value)) return;
                setReplayScenario(event.target.value);
                setReplay(null);
                setReplayStep(0);
              }}
            >
              {keysOf(fixtures).map((key) => (
                <option key={key} value={key}>
                  {l10n(fixtures[key])}
                </option>
              ))}
            </select>
          </Field>
          <div className="tactical-hud-actions">
            <Button disabled={!desktop || busy} onClick={() => void replayTo(0)}>
              {l10n('exobiologyIntelligence.action.loadReplay')}
            </Button>
            <Button
              variant="outline"
              disabled={busy || !replay || replayStep === 0}
              onClick={() => void replayTo(replayStep - 1)}
            >
              {l10n('exobiologyIntelligence.action.previousEvent')}
            </Button>
            <Button
              variant="outline"
              disabled={busy || !replay || replayStep >= replay.eventCount}
              onClick={() => void replayTo(replayStep + 1)}
            >
              {l10n('exobiologyIntelligence.action.nextEvent')}
            </Button>
          </div>
          {replay && (
            <>
              <Readout
                values={[
                  [
                    l10n('exobiologyIntelligence.reading.simulatedEvent'),
                    replayStep + ' / ' + replay.eventCount,
                  ],
                  [
                    l10n('exobiologyIntelligence.reading.recordedSales'),
                    credits(replay.baseSales + replay.bonuses),
                  ],
                  [
                    l10n('exobiologyIntelligence.reading.uncertainRecords'),
                    replay.inventory?.uncertain ?? 0,
                  ],
                ]}
              />
              {replay.chain && <SampleReadout chain={replay.chain} />}
              {replay.guidance && <Compass {...replay} />}
            </>
          )}
          {details && (
            <details>
              <summary>{l10n('exobiologyIntelligence.text.reconciliationHistory')}</summary>
              {details.audit.map((row, i) => (
                <p key={row.at + ':' + i}>
                  {moment(row.at)} · {auditLabel(row.event)}
                  {row.status
                    ? ' · ' +
                      (isOneOf(keysOf(balanceLabels), row.status)
                        ? l10n(balanceLabels[row.status])
                        : row.status)
                    : ''}
                </p>
              ))}
            </details>
          )}
        </>
      )}
    </>
  );
});
