import { isOneOf, keysOf } from '../../lib/closed-sets';
import { memo, useEffect, useState, type ReactNode } from 'react';
import { miningControl, miningDetail, miningReplay } from '../../lib/tactical-hud/client';
import { desktop } from '../../lib/bridge';
import {
  tripLabels,
  type MiningDetail,
  type MiningMethod,
  type MiningProfile,
  type Scan,
} from '../../lib/tactical-hud/mining';
import { Button } from '../ui/button';

const views = ['Overview', 'Scans', 'Cargo', 'Trips', 'Profiles', 'Diagnostics'] as const;
const methods: Record<MiningMethod, string> = {
  laser: 'Laser',
  core: 'Core',
  surface: 'Surface',
  subsurface: 'Subsurface',
  materials: 'Materials',
  generic: 'Generic',
};
const builtIn = ['platinum', 'osmium', 'mixed', 'core', 'diamonds', 'materials', 'custom'];
const time = (at: number | null) => (at === null ? 'Unavailable' : new Date(at).toLocaleString());
const credits = (n: number | null) => (n === null ? 'Unavailable' : n.toLocaleString() + ' Cr');
const duration = (ms: number) =>
  Math.floor(ms / 60_000) + 'm ' + (Math.floor(ms / 1000) % 60) + 's';

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="tactical-hud-field">
      <span>{label}</span>
      {children}
    </label>
  );
}
function Readings({ values }: { values: [string, ReactNode][] }) {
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
function download(name: string, body: string, type: string) {
  const url = URL.createObjectURL(new Blob([body], { type }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function csvCell(value: string | number) {
  let field = String(value);
  if (typeof value === 'string' && /^[=+@\-\t\r]/.test(field)) field = "'" + field;
  return '"' + field.replaceAll('"', '""') + '"';
}

function ScanReadout({ scan }: { scan: Scan }) {
  return (
    <Readings
      values={[
        ['Observed', time(scan.at)],
        ['Location', [scan.system, scan.body].filter(Boolean).join(' / ') || 'Unavailable'],
        ['Profile', scan.profile],
        ['Material content', scan.content ?? 'Unavailable'],
        ['Motherlode', scan.motherlodeName ?? 'Unreported'],
        [
          'Remaining at scan',
          scan.remaining === null ? 'Unavailable' : scan.remaining.toFixed(1) + '%',
        ],
        ['Recommendation at scan', scan.advice?.label ?? 'Unavailable'],
        ['Reason', scan.advice?.reason ?? 'Unavailable'],
        ...scan.minerals.map((mineral): [string, string] => [
          mineral.name,
          mineral.percent.toFixed(1) + '%',
        ]),
      ]}
    />
  );
}

function ProfileEditor({
  profile,
  save,
  disabled,
}: {
  profile: MiningProfile;
  save: (p: MiningProfile) => void;
  disabled: boolean;
}) {
  const [draft, setDraft] = useState(profile);
  // A key that stays with each rule as rules are added and removed (stored rules have no id), so removing one does not
  // move the inputs or focus of the rules after it.
  const [ruleKeys, setRuleKeys] = useState(() => profile.rules.map(() => crypto.randomUUID()));
  const edit = <K extends keyof MiningProfile>(key: K, value: MiningProfile[K]) =>
    setDraft((previous) => ({ ...previous, [key]: value }));
  function newProfile(copy: boolean) {
    const id = 'custom-' + crypto.randomUUID();
    save(
      copy
        ? { ...profile, id, name: (profile.name + ' copy').slice(0, 80) }
        : {
            ...profile,
            id,
            name: 'New mining profile',
            method: 'generic',
            rules: [],
            motherlodes: [],
            ignored: [],
          },
    );
  }
  return (
    <>
      <Field label="Profile name">
        <input value={draft.name} maxLength={80} onChange={(e) => edit('name', e.target.value)} />
      </Field>
      <Field label="Method">
        <select
          value={draft.method}
          onChange={(e) => {
            if (isOneOf(keysOf(methods), e.target.value)) edit('method', e.target.value);
          }}
        >
          {keysOf(methods).map((id) => (
            <option key={id} value={id}>
              {methods[id]}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Preferred motherlodes (comma-separated)">
        <input
          value={draft.motherlodes.join(',')}
          onChange={(e) => edit('motherlodes', e.target.value.split(','))}
        />
      </Field>
      <Field label="Ignored minerals (comma-separated)">
        <input
          value={draft.ignored.join(',')}
          onChange={(e) => edit('ignored', e.target.value.split(','))}
        />
      </Field>
      <h4>Concentration rules</h4>
      {draft.rules.map((rule, index) => (
        <fieldset key={ruleKeys[index] ?? index} className="mining-profile-rule">
          <legend>Mineral rule {index + 1}</legend>
          <Field label="Mineral">
            <input
              value={rule.mineral}
              onChange={(e) =>
                edit(
                  'rules',
                  draft.rules.map((current, i) =>
                    i === index ? { ...current, mineral: e.target.value } : current,
                  ),
                )
              }
            />
          </Field>
          {(['minimum', 'preferred', 'excellent', 'remaining'] as const).map((key) => (
            <Field key={key} label={key === 'remaining' ? 'Minimum remaining %' : key + ' %'}>
              <input
                type="number"
                min={0}
                max={100}
                step={0.1}
                value={rule[key]}
                onChange={(e) =>
                  edit(
                    'rules',
                    draft.rules.map((current, i) =>
                      i === index ? { ...current, [key]: Number(e.target.value) } : current,
                    ),
                  )
                }
              />
            </Field>
          ))}
          <Button
            variant="outline"
            onClick={() => {
              setRuleKeys((keys) => keys.filter((_, i) => i !== index));
              edit(
                'rules',
                draft.rules.filter((_, i) => i !== index),
              );
            }}
          >
            Remove rule
          </Button>
        </fieldset>
      ))}
      <Button
        variant="outline"
        disabled={draft.rules.length >= 24}
        onClick={() => {
          setRuleKeys((keys) => [...keys, crypto.randomUUID()]);
          edit('rules', [
            ...draft.rules,
            { mineral: '', minimum: 25, preferred: 35, excellent: 45, remaining: 20 },
          ]);
        }}
      >
        Add mineral rule
      </Button>
      {(
        [
          ['advisoryLimpets', 'Limpet advisory stock', 0, 4096],
          ['lowLimpets', 'Low limpet stock', 0, 4096],
          ['cargoWarning', 'Cargo warning %', 1, 100],
          ['inactivityMinutes', 'Maximum gap counted as mining (min)', 2, 240],
          ['minRateSeconds', 'Minimum time before showing a rate (s)', 30, 3600],
          ['quoteHours', 'Maximum price age (hours)', 1, 720],
          ['scanRetention', 'Scans to retain', 20, 200],
          ['productionMilestone', 'Production milestone (t, 0 disables)', 0, 10000],
          ['valueMilestone', 'Estimated value milestone (Cr, 0 disables)', 0, 10000000000],
        ] as const
      ).map(([key, label, min, max]) => (
        <Field label={label} key={key}>
          <input
            type="number"
            min={min}
            max={max}
            step={1}
            value={draft[key]}
            onChange={(e) => edit(key, Number(e.target.value))}
          />
        </Field>
      ))}
      {(
        [
          ['autoStart', 'Start a trip on mining activity'],
          ['autoCompleteSale', 'Complete after verified sales'],
          ['notifications', 'Scan and stock notifications'],
          ['showValue', 'Show estimated production value on HUD'],
          ['showRate', 'Show mining rate on HUD'],
          ['lowYieldNotices', 'Notify about optional and skipped scans'],
        ] as const
      ).map(([key, label]) => (
        <label className="tactical-hud-toggle" key={key}>
          <input
            type="checkbox"
            checked={draft[key]}
            onChange={(e) => edit(key, e.target.checked)}
          />
          <span>{label}</span>
        </label>
      ))}
      <div className="tactical-hud-actions">
        <Button
          disabled={disabled}
          onClick={() =>
            save({
              ...draft,
              motherlodes: draft.motherlodes.map((x) => x.trim()).filter(Boolean),
              ignored: draft.ignored.map((x) => x.trim()).filter(Boolean),
            })
          }
        >
          Save profile
        </Button>
        <Button variant="outline" disabled={disabled} onClick={() => newProfile(false)}>
          New profile
        </Button>
        <Button variant="outline" disabled={disabled} onClick={() => newProfile(true)}>
          Duplicate profile
        </Button>
        <Button
          variant="outline"
          onClick={() =>
            download(profile.id + '.json', JSON.stringify(profile, null, 2), 'application/json')
          }
        >
          Export profile
        </Button>
      </div>
    </>
  );
}

export const MiningIntelligence = memo(function MiningIntelligence({
  openLayout,
}: {
  openLayout: () => void;
}) {
  const [section, setSection] = useState<(typeof views)[number]>('Overview');
  const [data, setData] = useState<MiningDetail | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(0);
  const [selectedTrip, setSelectedTrip] = useState('');
  const [replayStep, setReplayStep] = useState(0);
  const [replay, setReplay] = useState<(MiningDetail & { eventCount: number }) | null>(null);
  const [replayScenario, setReplayScenario] = useState('laser');
  const [scanQuery, setScanQuery] = useState('');
  const [scanMineral, setScanMineral] = useState('');
  const [scanRecommendation, setScanRecommendation] = useState('');
  const [scanTrip, setScanTrip] = useState('');
  const [scanOrder, setScanOrder] = useState('recent');

  useEffect(() => {
    if (!desktop || busy) return;
    let live = true;
    let pending = false;
    async function refresh() {
      if (pending) return;
      pending = true;
      try {
        const current = await miningDetail();
        if (live) setData(current);
      } catch (error) {
        if (live) setMessage(String(error));
      } finally {
        pending = false;
      }
    }
    void refresh();
    const timer = window.setInterval(() => void refresh(), 5000);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, [busy]);

  async function control(action: string, payload: unknown = null) {
    if (!data) return;
    setBusy(true);
    setMessage('');
    try {
      setData(await miningControl(data.scope, action, payload));
      setSaved((n) => n + 1);
      setMessage('Saved.');
    } catch (error) {
      setMessage(String(error));
    } finally {
      setBusy(false);
    }
  }

  async function importProfile(file?: File) {
    if (!file) return;
    try {
      if (file.size > 16_384) throw Error('Choose a mining profile smaller than 16 KiB.');
      await control('importProfile', JSON.parse(await file.text()));
    } catch (error) {
      setMessage(String(error));
    }
  }

  async function reviewReplay(cursor: number, scenario = replayScenario) {
    const step = Math.max(0, Math.min(replay?.eventCount ?? 10, cursor));
    try {
      setReplay(await miningReplay(scenario, step));
      setReplayStep(step);
    } catch (error) {
      setMessage(String(error));
    }
  }

  const details = data?.details;
  const summary = data?.trip;
  const profile = details?.profiles[details.selected];
  const entries = details
    ? [
        ...(details.activeTrip && summary ? [{ trip: details.activeTrip, summary }] : []),
        ...details.history,
      ]
    : [];
  const selected = entries.find((entry) => entry.trip.id === selectedTrip) ?? entries[0];
  const minerals = Array.from(
    new Set(
      details?.scans.flatMap((scan) =>
        scan.minerals.map((x) => x.id).concat(scan.motherlode ?? []),
      ) ?? [],
    ),
  ).sort();
  const scans =
    details?.scans.filter((scan) => {
      const names = scan.minerals.map((row) => row.name).concat(scan.motherlodeName ?? []);
      const text = [scan.system, scan.body, scan.profile, ...names].join(' ').toLowerCase();
      return (
        text.includes(scanQuery.trim().toLowerCase()) &&
        (!scanMineral ||
          scan.motherlode === scanMineral ||
          scan.minerals.some((row) => row.id === scanMineral)) &&
        (!scanRecommendation || scan.advice?.tier === scanRecommendation) &&
        (!scanTrip || scan.tripId === scanTrip)
      );
    }) ?? [];
  if (scanOrder === 'concentration') {
    const concentration = (scan: Scan) =>
      scanMineral
        ? (scan.minerals.find((row) => row.id === scanMineral)?.percent ?? -1)
        : (scan.minerals[0]?.percent ?? -1);
    scans.sort((a, b) => concentration(b) - concentration(a));
  }

  function exportTrip(format: 'json' | 'csv' | 'txt') {
    if (!selected) return;
    const { trip, summary } = selected;
    if (format === 'json')
      download('mining-trip.json', JSON.stringify(selected, null, 2), 'application/json');
    if (format === 'csv') {
      const rows = [
        ['Type', 'Mineral', 'Quantity t', 'Recorded revenue Cr', 'Attribution', 'Timestamp'],
        ...Object.entries(summary.refined).map(([id, n]) => ['Refined', id, n, '', '', '']),
        ...trip.sales.map((sale) => [
          'Sale',
          sale.mineral,
          sale.count,
          sale.revenue,
          sale.attributed ? 'Trip' : 'Uncertain',
          new Date(sale.at).toISOString(),
        ]),
      ];
      download(
        'mining-trip.csv',
        rows.map((row) => row.map(csvCell).join(',')).join('\r\n'),
        'text/csv',
      );
    }
    if (format === 'txt')
      download(
        'mining-trip.txt',
        [
          trip.profile.name,
          time(trip.startedAt),
          tripLabels[summary.status],
          summary.totalRefined + ' t refined across ' + summary.scans + ' prospector scans',
          duration(summary.trackedMs) + ' tracked mining',
          credits(summary.saleRevenue) + ' recorded revenue',
          credits(summary.attributedRevenue) + ' attributed to this trip',
        ].join('\n'),
        'text/plain',
      );
  }

  return (
    <>
      <h3>Mining Intelligence</h3>
      <div className="tactical-hud-actions" aria-label="Mining Intelligence views">
        {views.map((view) => (
          <Button
            key={view}
            aria-pressed={section === view}
            variant={section === view ? 'default' : 'outline'}
            size="sm"
            onClick={() => setSection(view)}
          >
            {view}
          </Button>
        ))}
      </div>
      {message && <p role="status">{message}</p>}
      {!data && (
        <p>Open the desktop app and select a live Commander to view mining observations.</p>
      )}
      {section === 'Overview' && data && (
        <>
          <Readings
            values={[
              ['Profile', data.profile],
              ['Method', methods[data.method]],
              ['Trip', summary ? tripLabels[summary.status] : 'Idle'],
              ['Last prospector scan', time(data.scan?.at ?? null)],
              ['Recommendation', data.advice?.label ?? 'Waiting for a scan'],
              [
                'Location at scan',
                [data.scan?.system, data.scan?.body].filter(Boolean).join(' / ') || 'Unavailable',
              ],
              ['Cargo at report', data.used === null ? 'Unavailable' : data.used + ' t'],
              ['Limpets at report', data.limpets ?? 'Unavailable'],
              ['Refined on this trip', summary ? summary.totalRefined + ' t' : 'No active trip'],
              ['Trip elapsed', summary ? duration(summary.elapsedMs) : 'Unavailable'],
              ['Production estimate', credits(data.valuation?.production?.estimatedCr ?? null)],
            ]}
          />
          {data.advice && <p>{data.advice.reason}</p>}
          {details?.suggestStart && (
            <p>Mining activity observed. Start a trip to track production and sales.</p>
          )}
          <div className="tactical-hud-actions">
            {!summary && (
              <Button disabled={busy || !data.ship} onClick={() => void control('start')}>
                Start trip
              </Button>
            )}
            {!summary && profile?.autoStart && (
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => void control('allowAutoStart')}
              >
                Rearm auto-start
              </Button>
            )}
            {summary?.status === 'active' && (
              <Button disabled={busy} onClick={() => void control('pause')}>
                Pause trip
              </Button>
            )}
            {summary && ['paused', 'interrupted', 'awaitingSale'].includes(summary.status) && (
              <Button
                disabled={busy || data.ship !== details?.activeTrip?.ship}
                onClick={() => void control('resume')}
              >
                Resume trip
              </Button>
            )}
            {summary && ['active', 'paused'].includes(summary.status) && (
              <Button variant="outline" disabled={busy} onClick={() => void control('awaitSale')}>
                Await sale
              </Button>
            )}
            {summary && (
              <Button variant="outline" disabled={busy} onClick={() => void control('complete')}>
                Complete trip
              </Button>
            )}
            <Button variant="outline" onClick={openLayout}>
              Open HUD layout editor
            </Button>
          </div>
        </>
      )}
      {section === 'Scans' && details && (
        <>
          <h4>Last prospector scan</h4>
          {data?.scan ? (
            <>
              <ScanReadout scan={data.scan} />
              <Button variant="outline" disabled={busy} onClick={() => void control('clearScan')}>
                Clear last scan
              </Button>
            </>
          ) : (
            <p>Waiting for a new scan in the current location.</p>
          )}
          <h4>Scan history</h4>
          <Field label="Search scan history">
            <input value={scanQuery} onChange={(e) => setScanQuery(e.target.value)} />
          </Field>
          <Field label="Mineral filter">
            <select value={scanMineral} onChange={(e) => setScanMineral(e.target.value)}>
              <option value="">All minerals</option>
              {minerals.map((id) => (
                <option key={id} value={id}>
                  {id}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Recommendation filter">
            <select
              value={scanRecommendation}
              onChange={(e) => setScanRecommendation(e.target.value)}
            >
              <option value="">All recommendations</option>
              <option value="excellent">Excellent</option>
              <option value="recommended">Recommended</option>
              <option value="optional">Optional</option>
              <option value="skip">Skip</option>
              <option value="insufficientData">Insufficient data</option>
            </select>
          </Field>
          <Field label="Trip filter">
            <select value={scanTrip} onChange={(e) => setScanTrip(e.target.value)}>
              <option value="">All trips</option>
              {entries.map(({ trip }) => (
                <option key={trip.id} value={trip.id}>
                  {time(trip.startedAt)}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Sort scans">
            <select value={scanOrder} onChange={(e) => setScanOrder(e.target.value)}>
              <option value="recent">Most recent</option>
              <option value="concentration">Highest reported concentration</option>
            </select>
          </Field>
          {scans.length === 0 && (
            <p>
              {details.scans.length ? 'No scans match these filters.' : 'No recorded scans yet.'}
            </p>
          )}
          {scans.map((scan) => (
            <details key={scan.id}>
              <summary>
                {time(scan.at)} ·{' '}
                {scan.motherlodeName ?? scan.minerals[0]?.name ?? 'Material content'}
                {scan.cached ? ' · Recovered from journal' : ''}
              </summary>
              <ScanReadout scan={scan} />
            </details>
          ))}
        </>
      )}
      {section === 'Cargo' && data && details && (
        <>
          <Readings
            values={[
              ['Ship capacity', data.capacity === null ? 'Unavailable' : data.capacity + ' t'],
              ['Cargo used', data.used === null ? 'Unavailable' : data.used + ' t'],
              ['Space available', data.free === null ? 'Unavailable' : data.free + ' t'],
              ['Limpets', data.limpets ?? 'Unavailable'],
              ['Cargo observed', time(data.cargoAt)],
            ]}
          />
          {details.cargoPending && (
            <p>Waiting for a complete cargo snapshot after the last inventory change.</p>
          )}
          {details.cargo?.cached && <p>Snapshot recovered from the journal.</p>}
          {details.cargo?.rows.map((row, index) => (
            <p key={row.id + index}>
              {row.name} · {row.count} t{row.mission ? ' · Mission cargo' : ''}
              {row.stolen ? ' · ' + row.stolen + ' stolen' : ''}
            </p>
          ))}
          <h4>Estimated prices</h4>
          {(['cargo', 'production'] as const).map((key) => {
            const valuation = data.valuation?.[key];
            return (
              valuation && (
                <p key={key}>
                  {key === 'cargo' ? 'Cargo value' : 'Trip production value'} ·{' '}
                  {credits(valuation.estimatedCr)}
                  {valuation.partial ? ' · Partial' : ''}
                  {valuation.missing.length > 0 && (
                    <span> · Missing {valuation.missing.join(', ')}</span>
                  )}
                  {valuation.stale.length > 0 && <span> · Stale {valuation.stale.join(', ')}</span>}
                  {valuation.demandLimited.length > 0 && (
                    <span> · Limited demand for {valuation.demandLimited.join(', ')}</span>
                  )}
                </p>
              )
            );
          })}
          {Object.entries(data.valuation?.quotes ?? {}).map(([id, quote]) => (
            <p key={id}>
              {id} · {credits(quote.price)}/t · {quote.source} · {time(quote.at)}
              {quote.location ? ' · ' + quote.location : ''}
              {quote.demand === null ? '' : ' · Demand ' + quote.demand}
            </p>
          ))}
        </>
      )}
      {section === 'Trips' &&
        details &&
        (selected ? (
          <>
            <Field label="Mining trip">
              <select value={selected.trip.id} onChange={(e) => setSelectedTrip(e.target.value)}>
                {entries.map(({ trip, summary }) => (
                  <option key={trip.id} value={trip.id}>
                    {time(trip.startedAt)} · {tripLabels[summary.status]}
                  </option>
                ))}
              </select>
            </Field>
            <Readings
              values={[
                ['Profile', selected.trip.profile.name],
                ['Locations', selected.trip.locations.join(', ') || 'Unavailable'],
                ['Elapsed', duration(selected.summary.elapsedMs)],
                ['Tracked mining', duration(selected.summary.trackedMs)],
                ['Paused', duration(selected.summary.pausedMs)],
                ['Scans', selected.summary.scans],
                ['Qualifying scans', selected.summary.qualifyingScans],
                ['Cores cracked', selected.summary.cracked],
                ['Excellent scans', selected.summary.excellentScans],
                ['Skipped scans', selected.summary.skippedScans],
                ['Motherlodes', selected.summary.motherlodes],
                [
                  'Qualifying share of eligible scans',
                  selected.summary.successRate === null
                    ? 'Unavailable'
                    : selected.summary.successRate.toFixed(1) + '%',
                ],
                [
                  'Tonnes per recorded limpet launch',
                  selected.summary.tonnesPerLimpet === null
                    ? 'Unavailable'
                    : selected.summary.tonnesPerLimpet.toFixed(2),
                ],
                ['Refined', selected.summary.totalRefined + ' t'],
                [
                  'Mining rate',
                  selected.summary.tonnesPerHour === null
                    ? 'More observations needed'
                    : selected.summary.tonnesPerHour.toFixed(1) + ' t/h',
                ],
                ['Recorded sales', credits(selected.summary.saleRevenue)],
                ['Attributed revenue', credits(selected.summary.attributedRevenue)],
                ['Recorded limpet costs', credits(selected.summary.limpetExpenses)],
                ['Recorded margin after limpet costs', credits(selected.summary.recordedMargin)],
                [
                  'Attribution',
                  selected.summary.attributionComplete
                    ? 'Recorded sales attributed'
                    : 'Incomplete or uncertain',
                ],
              ]}
            />
            <h4>Production</h4>
            {Object.entries(selected.summary.refined).map(([id, n]) => (
              <p key={id}>
                {id} · {n} t
              </p>
            ))}
            {selected.trip.productionTimeline.length > 0 && (
              <details>
                <summary>Recorded production over time</summary>
                <Readings
                  values={selected.trip.productionTimeline.map((sample) => [
                    time(sample.at),
                    sample.total + ' t cumulative',
                  ])}
                />
              </details>
            )}
            <h4>Concentration statistics</h4>
            {Object.entries(selected.summary.concentrations).map(([id, n]) => (
              <details key={id}>
                <summary>
                  {id} · {n.scans} scans · {n.average.toFixed(1)}% average · {n.highest.toFixed(1)}%
                  highest
                </summary>
                <Readings
                  values={n.distribution.map((count, i) => [
                    i * 20 + (i === 4 ? '–100%' : '–<' + (i + 1) * 20 + '%'),
                    count,
                  ])}
                />
              </details>
            ))}
            <h4>Limpet activity</h4>
            <p>
              {selected.trip.limpetPurchases} bought · {selected.trip.limpetSales} sold ·{' '}
              {selected.trip.limpetSynthesisEvents} synthesis events
            </p>
            {Object.entries(selected.summary.launches).map(([type, n]) => (
              <p key={type}>
                {type} · {n} recorded launches
              </p>
            ))}
            <h4>Recorded sales</h4>
            {selected.trip.sales.map((sale, i) => (
              <p key={sale.at + '-' + i}>
                {time(sale.at)} · {sale.mineral} · {sale.count} t · {credits(sale.revenue)} ·{' '}
                {sale.attributed ? 'Attributed' : 'Uncertain attribution'}
              </p>
            ))}
            <div className="tactical-hud-actions">
              {(['json', 'csv', 'txt'] as const).map((format) => (
                <Button key={format} variant="outline" onClick={() => exportTrip(format)}>
                  Export {format.toUpperCase()}
                </Button>
              ))}
            </div>
          </>
        ) : (
          <p>No mining trips recorded.</p>
        ))}
      {section === 'Profiles' && details && profile && (
        <>
          <Field label="Active mining profile">
            <select
              value={details.selected}
              disabled={busy}
              onChange={(e) => void control('selectProfile', e.target.value)}
            >
              {Object.values(details.profiles).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </Field>
          <ProfileEditor
            key={profile.id + saved}
            profile={profile}
            save={(next) => void control('saveProfile', next)}
            disabled={busy}
          />
          <Field label="Import mining profile">
            <input
              disabled={busy}
              type="file"
              accept=".json,application/json"
              onChange={(e) => {
                void importProfile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </Field>
          <div className="tactical-hud-actions">
            {!builtIn.includes(profile.id) && (
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => void control('deleteProfile', profile.id)}
              >
                Delete custom profile
              </Button>
            )}
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => void control('restoreProfiles')}
            >
              Restore built-in defaults
            </Button>
          </div>
        </>
      )}
      {section === 'Diagnostics' && (
        <>
          {details && (
            <Readings
              values={[
                ['Last mining event', time(details.lastEventAt)],
                ['Invalid scans', details.invalidScans],
                ['Invalid cargo snapshots', details.invalidCargo],
                ['Duplicate events ignored', details.duplicateEvents],
                ['Stored scans', details.scans.length],
                ['Completed trips', details.history.length],
              ]}
            />
          )}
          <h4>Mining journal replay</h4>
          <Field label="Simulated mining scenario">
            <select
              value={replayScenario}
              onChange={(e) => {
                setReplayScenario(e.target.value);
                setReplay(null);
                setReplayStep(0);
              }}
            >
              <option value="laser">Laser mining and a sale</option>
              <option value="core">Motherlode and core cracking</option>
              <option value="stock">Scan quality and changing inventory</option>
              <option value="sale">Mixed cargo, partial sale and stale prices</option>
              <option value="recovery">Pause, duplicate records and ship loss</option>
            </select>
          </Field>
          <div className="tactical-hud-actions">
            <Button variant="outline" disabled={!desktop} onClick={() => void reviewReplay(0)}>
              Load replay
            </Button>
            <Button
              variant="outline"
              disabled={!replay || replayStep === 0}
              onClick={() => void reviewReplay(replayStep - 1)}
            >
              Previous event
            </Button>
            <Button
              variant="outline"
              disabled={!replay || replayStep === replay.eventCount}
              onClick={() => void reviewReplay(replayStep + 1)}
            >
              Next event
            </Button>
          </div>
          {replay && (
            <Readings
              values={[
                ['Simulated event', replayStep + ' / ' + replay.eventCount],
                [
                  'Scan',
                  replay.scan?.motherlodeName ?? replay.scan?.minerals[0]?.name ?? 'Waiting',
                ],
                ['Recommendation', replay.advice?.label ?? 'Waiting'],
                ['Ship cargo', replay.used ?? 'Unavailable'],
                ['Trip', replay.trip ? tripLabels[replay.trip.status] : 'Idle'],
                ['Refined', replay.trip?.totalRefined ?? 0],
                ['Limpets', replay.limpets ?? 'Unavailable'],
                ['Recorded revenue', credits(replay.trip?.saleRevenue ?? null)],
              ]}
            />
          )}
        </>
      )}
    </>
  );
});
