import { useTranslation } from 'react-i18next';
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
import { displayLocale } from '../../lib/utils';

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
const distanceUnitLabels: Record<ExobiologyPreferences['distanceUnit'], string> = {
  metric: 'Metres and kilometres',
  kilometres: 'Kilometres',
};
const fixtures = {
  chain: 'Sampling across the antimeridian',
  sale: 'Vista Genomics sale',
  loss: 'Death and uncertain inventory',
  partial: 'Partial and duplicate sampling events',
};
const datasets = [...speciesReference.values()].sort((a, b) => a.name.localeCompare(b.name));
const environments = new Map(speciesRules.rules.map((rule) => [rule.species, rule]));
const presets: Record<string, Partial<ExobiologyPreferences>> = {
  Balanced: {
    guidance: true,
    heading: true,
    showEnvironment: true,
    estimates: true,
    conditionalBonus: true,
    notices: true,
  },
  'Minimal Sampling': {
    guidance: true,
    heading: false,
    showEnvironment: false,
    estimates: false,
    notices: true,
  },
  'Surface Navigation': {
    guidance: true,
    heading: true,
    showEnvironment: false,
    estimates: false,
    northUp: false,
  },
  'Expedition Survey': {
    guidance: true,
    heading: true,
    showEnvironment: true,
    estimates: true,
    conditionalBonus: true,
    northUp: true,
  },
};
const credits = (value: number | null | undefined) =>
  value == null ? 'Unavailable' : value.toLocaleString(displayLocale()) + ' Cr';
const moment = (at: number | null | undefined) =>
  at == null ? 'Unavailable' : new Date(at).toLocaleString(displayLocale());
const duration = (ms: number) =>
  Math.floor(ms / 3_600_000) + ' h ' + (Math.floor(ms / 60_000) % 60) + ' min';
const coordinates = (point: { latitude: number; longitude: number }) =>
  point.latitude.toFixed(5) + '°, ' + point.longitude.toFixed(5) + '°';
const degrees = (angle: number | null | undefined) =>
  angle == null ? 'Unavailable' : (Math.round(angle) % 360) + '°';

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
  return (
    <Readout
      values={[
        ['Species', chain.speciesName],
        ['Variant', chain.variantName ?? 'Unreported'],
        [
          'Progress',
          chain.progress === null ? sampleLabels[chain.status] : chain.progress + ' / 3',
        ],
        ['State', sampleLabels[chain.status]],
        ['Last observation', moment(chain.updatedAt)],
        [
          'Journal WasLogged flag',
          chain.wasLogged === null ? 'Unreported' : chain.wasLogged ? 'Yes' : 'No',
        ],
      ]}
    />
  );
}
function Compass({ position, guidance, distanceUnit, northUp, waypoints }: ExobiologyView) {
  const { t: l10n } = useTranslation('exobiology');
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
                W{index + 1}
              </b>
            </span>
          ))}
      </div>
      <Readout
        values={[
          ['Separation', separationLabels[guidance.status]],
          ['Reference spacing', surfaceDistance(guidance.referenceM, distanceUnit)],
          ['Nearest recorded sample', surfaceDistance(guidance.nearestM, distanceUnit)],
          ['Remaining radial separation', surfaceDistance(guidance.remainingRadialM, distanceUnit)],
          ['Guidance margin', surfaceDistance(guidance.precisionM, distanceUnit)],
          [
            'Heading estimate',
            suggestion
              ? degrees(suggestion.degrees) +
                ' over ' +
                surfaceDistance(suggestion.projectionM, distanceUnit)
              : 'Unavailable',
          ],
          ...guidance.distancePerSample.map((sample): [string, string] => [
            'Sample ' + sample.index,
            surfaceDistance(sample.distanceM, distanceUnit) +
              ' at bearing ' +
              degrees(sample.bearingTo),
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
  const { t: l10n } = useTranslation(['exobiology', 'common']);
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
      datasets.filter(
        (item) =>
          (!genus || item.genus === genus) &&
          (item.name + ' ' + item.genus).toLowerCase().includes(filter.trim().toLowerCase()),
      ),
    [filter, genus],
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
        if (alive) setNotice(String(error));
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
      setNotice('Saved.');
    } catch (error) {
      setNotice(String(error));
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
      setNotice(String(error));
    } finally {
      setBusy(false);
    }
  }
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
    const rows = [
      ['Name', selected.name, 'Commander setting'],
      ['Completed analyses', String(selected.analyses), 'ScanOrganic Analyse'],
      ['Systems visited', String(selected.systemCount), 'Player Journal'],
      ['Bodies surveyed', String(selected.bodyCount), 'Player Journal'],
      ['Biological signals', String(selected.biologicalSignals), 'Journal signal reports'],
      [
        'Unsold base estimate',
        credits(selected.inventory.baseEstimate),
        'Estimate · bundled EDDI reference',
      ],
      [
        'Records with unresolved inventory',
        String(selected.inventory.uncertain),
        'Unresolved ledger',
      ],
      ['Attributed recorded base', credits(selected.baseSales), 'SellOrganicData Value'],
      ['Attributed recorded bonuses', credits(selected.bonuses), 'SellOrganicData Bonus'],
    ];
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
        rows.map((row) => row[0] + ' — ' + row[1] + ' (' + row[2] + ')').join('\n'),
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
            {tab}
          </Button>
        ))}
      </div>
      {notice && <p role="status">{notice}</p>}
      {!data && <p>{l10n('exobiologyIntelligence.text.connectLiveCommander')}</p>}
      {section === 'Overview' && data && (
        <>
          <Readout
            values={[
              ['Expedition', trip ? trip.name + ' · ' + expeditionLabels[trip.status] : 'Idle'],
              ['System', data.survey?.system || 'Unavailable'],
              ['Body', data.survey?.body || 'Unavailable'],
              [
                'Surface position',
                data.position
                  ? 'Observed ' + moment(data.position.point.at)
                  : 'Awaiting a fresh observation',
              ],
              ['Biological signals', data.survey?.signals ?? 'Unreported'],
              ['Expedition analyses', trip?.analyses ?? 0],
              ['Unsold base estimate', credits(data.inventory?.baseEstimate)],
              ['Vista Genomics recorded base and bonuses', credits(data.baseSales + data.bonuses)],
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
                {body.body || 'Body ' + body.key.id} ·{' '}
                {body.signals === null
                  ? l10n('exobiologyIntelligence.text.signalsUnreported')
                  : body.signals + ' biological signals'}
              </summary>
              <Readout
                values={[
                  ['Analysed species', body.analysed],
                  ['Atmosphere at survey', body.atmosphere ?? 'Unreported'],
                  ['Mapping', body.mappedAt ? 'Mapped in journal' : 'Unreported'],
                  [
                    'Reported genera',
                    body.genera?.map((row) => row.Genus_Localised ?? row.Genus).join(', ') ||
                      'Unreported',
                  ],
                ]}
              />
              {body.identified.map((row, i) => (
                <p key={i}>
                  {row.species ?? l10n('exobiologyIntelligence.text.unknownSpecies')}
                  {row.variant ? ' · ' + row.variant : ''}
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
                  {key}
                </option>
              ))}
            </select>
          </Field>
          <p>{l10n('exobiologyIntelligence.text.referenceValuesSpacing')}</p>
          {matches.map((row) => (
            <details key={row.id}>
              <summary>{row.name}</summary>
              <Readout
                values={[
                  ['Genus', row.genus],
                  ['Base payout reference', credits(row.value)],
                  ['Sample spacing', surfaceDistance(separationReference.get(row.genus), 'metric')],
                  [
                    'Reference environments',
                    environments.get(row.id)?.bodies?.join(', ') || 'Unavailable',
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
              ['Position', data.position ? coordinates(data.position.point) : 'Unavailable'],
              ['Planetary radius', surfaceDistance(data.survey?.radiusM, 'kilometres')],
              ['True heading', degrees(data.position?.heading)],
              ['Position observed', moment(data.position?.point.at)],
            ]}
          />
          <Compass {...data} />
          {data.chain?.positions.map((point, index) => (
            <p key={index}>
              {l10n('exobiologyIntelligence.text.sample')}
              {index + 1} ·{' '}
              {point
                ? coordinates(point)
                : l10n('exobiologyIntelligence.text.coordinateUnavailable')}
            </p>
          ))}
          <h4>{l10n('exobiologyIntelligence.heading.surfaceWaypoints')}</h4>
          {data.waypoints?.map((point) => (
            <div key={point.id} className="tactical-hud-actions">
              <span>
                {point.name} · {surfaceDistance(point.distanceM, data.distanceUnit)}
                {l10n('exobiologyIntelligence.text.at')} {degrees(point.bearing)}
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
              ['Unsold base estimate', credits(data.inventory?.baseEstimate)],
              [
                'Conditional additional first-logged estimate',
                credits(data.inventory?.conditionalBonus),
              ],
              ['Uncertain records', data.inventory?.uncertain ?? 'Unavailable'],
              ['Manually reconciled losses', data.inventory?.lost ?? 'Unavailable'],
              ['Unknown base prices', data.inventory?.unknownPrices ?? 'Unavailable'],
              ['Recorded sale base', credits(data.baseSales)],
              ['Recorded bonuses', credits(data.bonuses)],
              ['Sale lines needing reconciliation', data.incompleteSales],
            ]}
          />
          <p>{l10n('exobiologyIntelligence.text.firstLoggedEligibility')}</p>
          <h4>{l10n('exobiologyIntelligence.heading.organicRecords')}</h4>
          {details.ledger.map(({ entry, bodyName }) => (
            <details key={entry.id}>
              <summary>
                {entry.speciesName} · {bodyName || 'Body ' + entry.body.id} · {entry.status}
              </summary>
              <Readout
                values={[
                  ['Analysis recorded', moment(entry.at)],
                  ['Reference base', credits(entry.baseEstimate)],
                  ['Evidence', entry.cached ? 'Journal history' : 'Journal observation'],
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
                      {l10n('exobiologyIntelligence.action.mark')}
                      {status}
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
                  {line.species ?? l10n('exobiologyIntelligence.text.speciesUnreported')} ·{' '}
                  {credits(line.base)}
                  {l10n('exobiologyIntelligence.text.base')} {credits(line.bonus)}
                  {l10n('exobiologyIntelligence.text.bonus')}{' '}
                  {line.matched
                    ? l10n('exobiologyIntelligence.text.uniqueRecordedMatch')
                    : l10n('exobiologyIntelligence.text.attributionUnresolved')}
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
                      {row.name} · {expeditionLabels[row.status]}
                    </option>
                  ))}
                </select>
              </Field>
              <Readout
                values={[
                  ['State', expeditionLabels[selected.status]],
                  ['Started', moment(selected.startedAt)],
                  ['Elapsed', duration(selected.elapsedMs)],
                  ['Tracked', duration(selected.trackedMs)],
                  ['Systems visited', selected.systemCount],
                  ['Bodies surveyed', selected.bodyCount],
                  ['Species identified', selected.speciesCount],
                  ['Completed analyses', selected.analyses],
                  ['Biological signals recorded', selected.biologicalSignals],
                  ['Interrupted chains', selected.interruptedChains],
                  ['Unsold base estimate', credits(selected.inventory.baseEstimate)],
                  ['Attributed sale base', credits(selected.baseSales)],
                  ['Attributed bonuses', credits(selected.bonuses)],
                ]}
              />
              <div className="tactical-hud-actions">
                {(['json', 'csv', 'txt'] as const).map((format) => (
                  <Button key={format} variant="outline" onClick={() => exportTrip(format)}>
                    {l10n('exobiologyIntelligence.action.export')}
                    {format.toUpperCase()}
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
            {Object.entries(presets).map(([label, preset]) => (
              <Button
                key={label}
                size="sm"
                variant="outline"
                disabled={busy}
                onClick={() => void control('settings', { ...settings, ...preset })}
              >
                {label}
              </Button>
            ))}
          </div>
          {(
            [
              ['guidance', 'Calculate sample separation'],
              ['heading', 'Display estimated exit headings'],
              ['estimates', 'Show biological estimates'],
              ['notices', 'Show Exobiology notifications'],
              ['conditionalBonus', 'Show conditional first-logged estimate'],
              ['showEnvironment', 'Show environmental HUD readings'],
              ['northUp', 'Keep north at the top of the compass'],
            ] as const
          ).map(([key, label]) => (
            <label key={key} className="tactical-hud-toggle">
              <input
                type="checkbox"
                checked={settings[key]}
                disabled={busy}
                onChange={(event) => toggle(key, event.target.checked)}
              />
              <span>{label}</span>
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
                  {distanceUnitLabels[unit]}
                </option>
              ))}
            </select>
          </Field>
          {(
            [
              ['marginM', 'Minimum separation margin (m)', [5, 12, 25, 50, 100, 250, 500]],
              ['freshnessSeconds', 'Maximum position age (seconds)', [2, 5, 10, 15, 20, 30]],
              ['historyLimit', 'Completed expeditions retained', [5, 10, 20, 30, 50]],
            ] as const
          ).map(([key, label, options]) => (
            <Field key={key} label={label}>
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
                ['Last biological observation', moment(details.eventAt)],
                ['Ignored or duplicate events', details.ignored],
                ['Samples without coordinates', details.missingCoordinates],
                ['Stored ledger entries', details.ledgerCount],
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
              {Object.entries(fixtures).map(([key, title]) => (
                <option key={key} value={key}>
                  {title}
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
                  ['Simulated event', replayStep + ' / ' + replay.eventCount],
                  ['Recorded sales', credits(replay.baseSales + replay.bonuses)],
                  ['Uncertain records', replay.inventory?.uncertain ?? 0],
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
                  {moment(row.at)} · {row.event}
                  {row.status ? ' · ' + row.status : ''}
                </p>
              ))}
            </details>
          )}
        </>
      )}
    </>
  );
});
