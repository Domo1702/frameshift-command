import { useTranslation } from 'react-i18next';
import type { ParseKeys } from 'i18next';
import { miningGameLabel, useGameTermLocale } from '../../localization/terminology/presentation';
import { termSearchText } from '../../localization/terminology/identity';
import { isOneOf, keysOf } from '../../lib/closed-sets';
import { memo, useEffect, useState, type ReactNode } from 'react';
import { miningControl, miningDetail, miningReplay } from '../../lib/tactical-hud/client';
import { desktop } from '../../lib/bridge';
import {
  adviceSentences,
  tripLabels,
  type MiningDetail,
  type MiningMethod,
  type MiningProfile,
  type Scan,
} from '../../lib/tactical-hud/mining';
import { Button } from '../ui/button';
import { manualEstimateSource } from '../../lib/operations';
import { localizedErrorText, LocalizedError } from '../../lib/localized-text';
import { displayLocale } from '../../lib/utils';
import { formatters } from '../../localization/formatters';
import { englishLocale } from '../../localization/locale-registry';

/** The journal's limpet types (`LaunchDrone`), named as words rather than shown as the type. */
const limpetKeys = {
  Prospector: 'miningIntelligence.limpet.Prospector',
  Collection: 'miningIntelligence.limpet.Collection',
  Hatchbreaker: 'miningIntelligence.limpet.Hatchbreaker',
  FuelTransfer: 'miningIntelligence.limpet.FuelTransfer',
  Repair: 'miningIntelligence.limpet.Repair',
  Research: 'miningIntelligence.limpet.Research',
  Decontamination: 'miningIntelligence.limpet.Decontamination',
  Recon: 'miningIntelligence.limpet.Recon',
} as const;
/** Where the backend took a price from (`mining_intel.rs`), named as words rather than shown as the file or event. */
const quoteSourceKeys = {
  'Market.json': 'miningIntelligence.quoteSource.marketData',
  MarketSell: 'miningIntelligence.quoteSource.marketSale',
} as const;
const views = ['Overview', 'Scans', 'Cargo', 'Trips', 'Profiles', 'Diagnostics'] as const;
const viewLabels = {
  Overview: 'miningIntelligence.tab.overview',
  Scans: 'miningIntelligence.tab.scans',
  Cargo: 'miningIntelligence.tab.cargo',
  Trips: 'miningIntelligence.tab.trips',
  Profiles: 'miningIntelligence.tab.profiles',
  Diagnostics: 'miningIntelligence.tab.diagnostics',
} as const satisfies Record<(typeof views)[number], ParseKeys<'mining'>>;
const methods = {
  laser: 'profileEditor.method.laser',
  core: 'profileEditor.method.core',
  surface: 'profileEditor.method.surface',
  subsurface: 'profileEditor.method.subsurface',
  materials: 'profileEditor.method.materials',
  generic: 'profileEditor.method.generic',
} as const satisfies Record<MiningMethod, ParseKeys<'mining'>>;
const tripStatus = {
  active: 'miningIntelligence.trip.active',
  paused: 'miningIntelligence.trip.paused',
  awaitingSale: 'miningIntelligence.trip.awaitingSale',
  interrupted: 'miningIntelligence.trip.interrupted',
  completed: 'miningIntelligence.trip.completed',
} as const satisfies Record<keyof typeof tripLabels, ParseKeys<'mining'>>;
const adviceTiers = {
  excellent: 'miningIntelligence.option.excellent',
  recommended: 'miningIntelligence.option.recommended',
  optional: 'miningIntelligence.option.optional',
  skip: 'miningIntelligence.option.skip',
  insufficientData: 'miningIntelligence.option.insufficientData',
} as const satisfies Record<NonNullable<Scan['advice']>['tier'], ParseKeys<'mining'>>;
// The content levels the backend reports for a scan, in its English (mining_intel.rs `scan`).
const contentLevels: Record<string, ParseKeys<'mining'>> = {
  High: 'miningIntelligence.content.high',
  Medium: 'miningIntelligence.content.medium',
  Low: 'miningIntelligence.content.low',
};
const builtIn = ['platinum', 'osmium', 'mixed', 'core', 'diamonds', 'materials', 'custom'];

/**
 * Times, credits, durations, figures and the backend's recommendation for the readouts, with the screen language's
 * words and number formats (English keeps the formats and wording it always had).
 */
function useReadout() {
  const { t: l10n } = useTranslation(['mining', 'common']);
  const termLocale = useGameTermLocale();
  const unavailable = l10n('common:status.unavailable');
  const numbers = displayLocale();
  const fixed = (n: number, digits: number) =>
    numbers ? formatters(numbers).fixed(n, digits) : n.toFixed(digits);
  const english = termLocale === englishLocale;
  return {
    unavailable,
    fixed,
    /** A whole quantity, such as tonnes. */
    count: (n: number) => (numbers ? n.toLocaleString(numbers) : String(n)),
    /** The recommendation's verdict: the backend's own label in English, the tier's word otherwise. */
    advice: (advice: Scan['advice']) =>
      advice ? (english ? advice.label : l10n(adviceTiers[advice.tier])) : null,
    /** The recommendation's reason, read back into the display language when it is one the backend writes. */
    reason: (reason: string) => {
      const sentences = english ? null : adviceSentences(reason);
      if (!sentences) return reason;
      return sentences
        .map(({ key, mineral, figures }) =>
          l10n(key, {
            ...Object.fromEntries(
              Object.entries(figures).map(([name, value]) => [
                name,
                fixed(Number(value), value.split('.')[1]?.length ?? 0),
              ]),
            ),
            ...(mineral !== undefined && {
              mineral: miningGameLabel(termLocale, mineral, mineral),
            }),
          }),
        )
        .join(' ');
    },
    /** The scan's material content level in the display language. */
    content: (content: string) => {
      const key = english ? undefined : contentLevels[content];
      return key ? l10n(key) : content;
    },
    time: (at: number | null) =>
      at === null ? unavailable : new Date(at).toLocaleString(displayLocale()),
    credits: (n: number | null) =>
      n === null ? unavailable : n.toLocaleString(displayLocale()) + ' Cr',
    duration: (ms: number) =>
      l10n('miningIntelligence.format.duration', {
        minutes: Math.floor(ms / 60_000),
        seconds: Math.floor(ms / 1000) % 60,
      }),
  };
}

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
  const { t: l10n } = useTranslation('mining');
  const termLocale = useGameTermLocale();
  const { time, unavailable, fixed, advice, reason, content } = useReadout();
  return (
    <Readings
      values={[
        [l10n('miningIntelligence.reading.observed'), time(scan.at)],
        [
          l10n('miningIntelligence.reading.location'),
          [scan.system, scan.body].filter(Boolean).join(' / ') || unavailable,
        ],
        [l10n('miningIntelligence.reading.profile'), scan.profile],
        [
          l10n('miningIntelligence.text.materialContent'),
          scan.content === null ? unavailable : content(scan.content),
        ],
        [
          l10n('miningIntelligence.reading.motherlode'),
          scan.motherlode
            ? miningGameLabel(termLocale, scan.motherlode, scan.motherlodeName ?? undefined)
            : l10n('miningIntelligence.text.unreported'),
        ],
        [
          l10n('miningIntelligence.reading.remainingAtScan'),
          scan.remaining === null ? unavailable : fixed(scan.remaining, 1) + '%',
        ],
        [
          l10n('miningIntelligence.reading.recommendationAtScan'),
          advice(scan.advice) ?? unavailable,
        ],
        [
          l10n('miningIntelligence.reading.reason'),
          scan.advice ? reason(scan.advice.reason) : unavailable,
        ],
        ...scan.minerals.map((mineral): [string, string] => [
          miningGameLabel(termLocale, mineral.id, mineral.name),
          fixed(mineral.percent, 1) + '%',
        ]),
      ]}
    />
  );
}

const ruleLabels = {
  minimum: 'profileEditor.label.minimumPercent',
  preferred: 'profileEditor.label.preferredPercent',
  excellent: 'profileEditor.label.excellentPercent',
  remaining: 'profileEditor.label.minimumRemaining',
} as const satisfies Record<string, ParseKeys<'mining'>>;

function ProfileEditor({
  profile,
  save,
  disabled,
}: {
  profile: MiningProfile;
  save: (p: MiningProfile) => void;
  disabled: boolean;
}) {
  const { t: l10n } = useTranslation('mining');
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
        ? {
            ...profile,
            id,
            name: l10n('profileEditor.text.copyName', { name: profile.name }).slice(0, 80),
          }
        : {
            ...profile,
            id,
            name: l10n('profileEditor.text.newProfileName'),
            method: 'generic',
            rules: [],
            motherlodes: [],
            ignored: [],
          },
    );
  }
  return (
    <>
      <Field label={l10n('profileEditor.label.profileName')}>
        <input value={draft.name} maxLength={80} onChange={(e) => edit('name', e.target.value)} />
      </Field>
      <Field label={l10n('profileEditor.label.method')}>
        <select
          value={draft.method}
          onChange={(e) => {
            if (isOneOf(keysOf(methods), e.target.value)) edit('method', e.target.value);
          }}
        >
          {keysOf(methods).map((id) => (
            <option key={id} value={id}>
              {l10n(methods[id])}
            </option>
          ))}
        </select>
      </Field>
      <Field label={l10n('profileEditor.label.preferredMotherlodesComma')}>
        <input
          value={draft.motherlodes.join(',')}
          onChange={(e) => edit('motherlodes', e.target.value.split(','))}
        />
      </Field>
      <Field label={l10n('profileEditor.label.ignoredMineralsComma')}>
        <input
          value={draft.ignored.join(',')}
          onChange={(e) => edit('ignored', e.target.value.split(','))}
        />
      </Field>
      <h4>{l10n('profileEditor.heading.concentrationRules')}</h4>
      {draft.rules.map((rule, index) => (
        <fieldset key={ruleKeys[index] ?? index} className="mining-profile-rule">
          <legend>{l10n('profileEditor.message.mineralRule', { value: index + 1 })}</legend>
          <Field label={l10n('profileEditor.label.mineral')}>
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
            <Field key={key} label={l10n(ruleLabels[key])}>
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
            {l10n('profileEditor.action.removeRule')}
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
        {l10n('profileEditor.action.addMineralRule')}
      </Button>
      {(
        [
          ['advisoryLimpets', 'profileEditor.label.advisoryLimpets', 0, 4096],
          ['lowLimpets', 'profileEditor.label.lowLimpets', 0, 4096],
          ['cargoWarning', 'profileEditor.label.cargoWarning', 1, 100],
          ['inactivityMinutes', 'profileEditor.label.inactivityMinutes', 2, 240],
          ['minRateSeconds', 'profileEditor.label.minRateSeconds', 30, 3600],
          ['quoteHours', 'profileEditor.label.quoteHours', 1, 720],
          ['scanRetention', 'profileEditor.label.scanRetention', 20, 200],
          ['productionMilestone', 'profileEditor.label.productionMilestone', 0, 10000],
          ['valueMilestone', 'profileEditor.label.valueMilestone', 0, 10000000000],
        ] as const
      ).map(([key, label, min, max]) => (
        <Field label={l10n(label)} key={key}>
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
          ['autoStart', 'profileEditor.option.autoStart'],
          ['autoCompleteSale', 'profileEditor.option.autoCompleteSale'],
          ['notifications', 'profileEditor.option.notifications'],
          ['showValue', 'profileEditor.option.showValue'],
          ['showRate', 'profileEditor.option.showRate'],
          ['lowYieldNotices', 'profileEditor.option.lowYieldNotices'],
        ] as const
      ).map(([key, label]) => (
        <label className="tactical-hud-toggle" key={key}>
          <input
            type="checkbox"
            checked={draft[key]}
            onChange={(e) => edit(key, e.target.checked)}
          />
          <span>{l10n(label)}</span>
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
          {l10n('profileEditor.action.saveProfile')}
        </Button>
        <Button variant="outline" disabled={disabled} onClick={() => newProfile(false)}>
          {l10n('profileEditor.action.newProfile')}
        </Button>
        <Button variant="outline" disabled={disabled} onClick={() => newProfile(true)}>
          {l10n('profileEditor.action.duplicateProfile')}
        </Button>
        <Button
          variant="outline"
          onClick={() =>
            download(profile.id + '.json', JSON.stringify(profile, null, 2), 'application/json')
          }
        >
          {l10n('profileEditor.action.exportProfile')}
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
  const { t: l10n, i18n } = useTranslation(['mining', 'common']);
  const termLocale = useGameTermLocale();
  const { time, credits, duration, unavailable, fixed, count, advice, reason } = useReadout();
  const mineralName = (id: string) => miningGameLabel(termLocale, id, id);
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
        if (live) setMessage(localizedErrorText(i18n, error));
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
  }, [busy, i18n]);

  async function control(action: string, payload: unknown = null) {
    if (!data) return;
    setBusy(true);
    setMessage('');
    try {
      setData(await miningControl(data.scope, action, payload));
      setSaved((n) => n + 1);
      setMessage(l10n('miningIntelligence.message.saved'));
    } catch (error) {
      setMessage(localizedErrorText(i18n, error));
    } finally {
      setBusy(false);
    }
  }

  async function importProfile(file?: File) {
    if (!file) return;
    try {
      if (file.size > 16_384)
        throw new LocalizedError('mining:miningIntelligence.error.profileTooLarge');
      await control('importProfile', JSON.parse(await file.text()));
    } catch (error) {
      setMessage(localizedErrorText(i18n, error));
    }
  }

  async function reviewReplay(cursor: number, scenario = replayScenario) {
    const step = Math.max(0, Math.min(replay?.eventCount ?? 10, cursor));
    try {
      setReplay(await miningReplay(scenario, step));
      setReplayStep(step);
    } catch (error) {
      setMessage(localizedErrorText(i18n, error));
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
  const query = termSearchText(scanQuery);
  const scans =
    details?.scans.filter((scan) => {
      const localized = scan.minerals.map((row) => miningGameLabel(termLocale, row.id, row.name));
      const english = scan.minerals.map((row) => miningGameLabel('en-GB', row.id, row.name));
      const motherlode = scan.motherlode
        ? [
            miningGameLabel(termLocale, scan.motherlode, scan.motherlodeName ?? undefined),
            miningGameLabel('en-GB', scan.motherlode, scan.motherlodeName ?? undefined),
          ]
        : [];
      const text = termSearchText(
        [
          scan.system,
          scan.body,
          scan.profile,
          ...english,
          ...localized,
          ...motherlode,
          ...scan.minerals.map((row) => row.id),
          scan.motherlode,
        ].join(' '),
      );
      return (
        text.includes(query) &&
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
          l10n(tripStatus[summary.status]),
          l10n('miningIntelligence.export.refined', {
            tonnes: count(summary.totalRefined),
            count: summary.scans,
          }),
          l10n('miningIntelligence.export.tracked', { duration: duration(summary.trackedMs) }),
          l10n('miningIntelligence.export.revenue', { credits: credits(summary.saleRevenue) }),
          l10n('miningIntelligence.export.attributed', {
            credits: credits(summary.attributedRevenue),
          }),
        ].join('\n'),
        'text/plain',
      );
  }

  return (
    <>
      <h3>{l10n('miningIntelligence.heading.miningIntelligence')}</h3>
      <div
        className="tactical-hud-actions"
        aria-label={l10n('miningIntelligence.accessible.miningIntelligenceViews')}
      >
        {views.map((view) => (
          <Button
            key={view}
            aria-pressed={section === view}
            variant={section === view ? 'default' : 'outline'}
            size="sm"
            onClick={() => setSection(view)}
          >
            {l10n(viewLabels[view])}
          </Button>
        ))}
      </div>
      {message && <p role="status">{message}</p>}
      {!data && <p>{l10n('miningIntelligence.text.openDesktopApp')}</p>}
      {section === 'Overview' && data && (
        <>
          <Readings
            values={[
              [l10n('miningIntelligence.reading.profile'), data.profile],
              [l10n('miningIntelligence.reading.method'), l10n(methods[data.method])],
              [
                l10n('miningIntelligence.reading.trip'),
                summary ? l10n(tripStatus[summary.status]) : l10n('miningIntelligence.text.idle'),
              ],
              [l10n('miningIntelligence.heading.lastProspectorScan'), time(data.scan?.at ?? null)],
              [
                l10n('miningIntelligence.reading.recommendation'),
                advice(data.advice) ?? l10n('miningIntelligence.text.waitingForScan'),
              ],
              [
                l10n('miningIntelligence.reading.locationAtScan'),
                [data.scan?.system, data.scan?.body].filter(Boolean).join(' / ') || unavailable,
              ],
              [
                l10n('miningIntelligence.reading.cargoAtReport'),
                data.used === null ? unavailable : count(data.used) + ' t',
              ],
              [l10n('miningIntelligence.reading.limpetsAtReport'), data.limpets ?? unavailable],
              [
                l10n('miningIntelligence.reading.refinedThisTrip'),
                summary
                  ? count(summary.totalRefined) + ' t'
                  : l10n('miningIntelligence.text.noActiveTrip'),
              ],
              [
                l10n('miningIntelligence.reading.tripElapsed'),
                summary ? duration(summary.elapsedMs) : unavailable,
              ],
              [
                l10n('miningIntelligence.reading.productionEstimate'),
                credits(data.valuation?.production?.estimatedCr ?? null),
              ],
            ]}
          />
          {data.advice && <p>{reason(data.advice.reason)}</p>}
          {details?.suggestStart && <p>{l10n('miningIntelligence.text.miningActivityObserved')}</p>}
          <div className="tactical-hud-actions">
            {!summary && (
              <Button disabled={busy || !data.ship} onClick={() => void control('start')}>
                {l10n('miningIntelligence.action.startTrip')}
              </Button>
            )}
            {!summary && profile?.autoStart && (
              <Button
                variant="outline"
                disabled={busy}
                onClick={() => void control('allowAutoStart')}
              >
                {l10n('miningIntelligence.action.rearmAutoStart')}
              </Button>
            )}
            {summary?.status === 'active' && (
              <Button disabled={busy} onClick={() => void control('pause')}>
                {l10n('miningIntelligence.action.pauseTrip')}
              </Button>
            )}
            {summary && ['paused', 'interrupted', 'awaitingSale'].includes(summary.status) && (
              <Button
                disabled={busy || data.ship !== details?.activeTrip?.ship}
                onClick={() => void control('resume')}
              >
                {l10n('miningIntelligence.action.resumeTrip')}
              </Button>
            )}
            {summary && ['active', 'paused'].includes(summary.status) && (
              <Button variant="outline" disabled={busy} onClick={() => void control('awaitSale')}>
                {l10n('miningIntelligence.action.awaitSale')}
              </Button>
            )}
            {summary && (
              <Button variant="outline" disabled={busy} onClick={() => void control('complete')}>
                {l10n('miningIntelligence.action.completeTrip')}
              </Button>
            )}
            <Button variant="outline" onClick={openLayout}>
              {l10n('miningIntelligence.action.openHudLayout')}
            </Button>
          </div>
        </>
      )}
      {section === 'Scans' && details && (
        <>
          <h4>{l10n('miningIntelligence.heading.lastProspectorScan')}</h4>
          {data?.scan ? (
            <>
              <ScanReadout scan={data.scan} />
              <Button variant="outline" disabled={busy} onClick={() => void control('clearScan')}>
                {l10n('miningIntelligence.action.clearLastScan')}
              </Button>
            </>
          ) : (
            <p>{l10n('miningIntelligence.text.waitingForNew')}</p>
          )}
          <h4>{l10n('miningIntelligence.heading.scanHistory')}</h4>
          <Field label={l10n('miningIntelligence.label.searchScanHistory')}>
            <input value={scanQuery} onChange={(e) => setScanQuery(e.target.value)} />
          </Field>
          <Field label={l10n('miningIntelligence.label.mineralFilter')}>
            <select value={scanMineral} onChange={(e) => setScanMineral(e.target.value)}>
              <option value="">{l10n('miningIntelligence.option.allMinerals')}</option>
              {minerals.map((id) => (
                <option key={id} value={id}>
                  {miningGameLabel(termLocale, id)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={l10n('miningIntelligence.label.recommendationFilter')}>
            <select
              value={scanRecommendation}
              onChange={(e) => setScanRecommendation(e.target.value)}
            >
              <option value="">{l10n('miningIntelligence.option.allRecommendations')}</option>
              <option value="excellent">{l10n('miningIntelligence.option.excellent')}</option>
              <option value="recommended">{l10n('miningIntelligence.option.recommended')}</option>
              <option value="optional">{l10n('miningIntelligence.option.optional')}</option>
              <option value="skip">{l10n('miningIntelligence.option.skip')}</option>
              <option value="insufficientData">
                {l10n('miningIntelligence.option.insufficientData')}
              </option>
            </select>
          </Field>
          <Field label={l10n('miningIntelligence.label.tripFilter')}>
            <select value={scanTrip} onChange={(e) => setScanTrip(e.target.value)}>
              <option value="">{l10n('miningIntelligence.option.allTrips')}</option>
              {entries.map(({ trip }) => (
                <option key={trip.id} value={trip.id}>
                  {time(trip.startedAt)}
                </option>
              ))}
            </select>
          </Field>
          <Field label={l10n('miningIntelligence.label.sortScans')}>
            <select value={scanOrder} onChange={(e) => setScanOrder(e.target.value)}>
              <option value="recent">{l10n('miningIntelligence.option.mostRecent')}</option>
              <option value="concentration">
                {l10n('miningIntelligence.option.highestReportedConcentration')}
              </option>
            </select>
          </Field>
          {scans.length === 0 && (
            <p>
              {details.scans.length
                ? l10n('miningIntelligence.text.noScansMatch')
                : l10n('miningIntelligence.text.noRecordedScans')}
            </p>
          )}
          {scans.map((scan) => (
            <details key={scan.id}>
              <summary>
                {time(scan.at)} ·{' '}
                {scan.motherlode
                  ? miningGameLabel(termLocale, scan.motherlode, scan.motherlodeName ?? undefined)
                  : scan.minerals[0]
                    ? miningGameLabel(termLocale, scan.minerals[0].id, scan.minerals[0].name)
                    : l10n('miningIntelligence.text.materialContent')}
                {scan.cached ? l10n('miningIntelligence.text.recoveredJournal') : ''}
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
              [
                l10n('miningIntelligence.reading.shipCapacity'),
                data.capacity === null ? unavailable : count(data.capacity) + ' t',
              ],
              [
                l10n('miningIntelligence.reading.cargoUsed'),
                data.used === null ? unavailable : count(data.used) + ' t',
              ],
              [
                l10n('miningIntelligence.reading.spaceAvailable'),
                data.free === null ? unavailable : count(data.free) + ' t',
              ],
              [l10n('miningIntelligence.reading.limpets'), data.limpets ?? unavailable],
              [l10n('miningIntelligence.reading.cargoObserved'), time(data.cargoAt)],
            ]}
          />
          {details.cargoPending && <p>{l10n('miningIntelligence.text.waitingForComplete')}</p>}
          {details.cargo?.cached && (
            <p>{l10n('miningIntelligence.text.snapshotRecoveredJournal')}</p>
          )}
          {details.cargo?.rows.map((row, index) => (
            <p key={row.id + index}>
              {termLocale === englishLocale
                ? row.name
                : miningGameLabel(termLocale, row.id, row.name)}{' '}
              · {count(row.count)} t
              {row.mission ? l10n('miningIntelligence.text.missionCargo') : ''}
              {row.stolen ? l10n('miningIntelligence.text.stolen', { count: row.stolen }) : ''}
            </p>
          ))}
          <h4>{l10n('miningIntelligence.heading.estimatedPrices')}</h4>
          {(['cargo', 'production'] as const).map((key) => {
            const valuation = data.valuation?.[key];
            return (
              valuation && (
                <p key={key}>
                  {key === 'cargo'
                    ? l10n('miningIntelligence.text.cargoValue')
                    : l10n('miningIntelligence.text.tripProductionValue')}{' '}
                  · {credits(valuation.estimatedCr)}
                  {valuation.partial ? l10n('miningIntelligence.text.partial') : ''}
                  {valuation.missing.length > 0 && (
                    <span>
                      {l10n('miningIntelligence.text.missingList', {
                        list: valuation.missing.map(mineralName).join(', '),
                      })}
                    </span>
                  )}
                  {valuation.stale.length > 0 && (
                    <span>
                      {l10n('miningIntelligence.text.staleList', {
                        list: valuation.stale.map(mineralName).join(', '),
                      })}
                    </span>
                  )}
                  {valuation.demandLimited.length > 0 && (
                    <span>
                      {l10n('miningIntelligence.text.limitedDemandList', {
                        list: valuation.demandLimited.map(mineralName).join(', '),
                      })}
                    </span>
                  )}
                </p>
              )
            );
          })}
          {Object.entries(data.valuation?.quotes ?? {}).map(([id, quote]) => (
            <p key={id}>
              {mineralName(id)} · {credits(quote.price)}/t ·{' '}
              {quote.source === manualEstimateSource
                ? l10n('miningEstimates.text.manualEstimate')
                : Object.hasOwn(quoteSourceKeys, quote.source)
                  ? l10n(quoteSourceKeys[quote.source as keyof typeof quoteSourceKeys])
                  : quote.source}{' '}
              · {time(quote.at)}
              {quote.location ? ' · ' + quote.location : ''}
              {quote.demand === null
                ? ''
                : l10n('miningIntelligence.text.demand', { value: quote.demand })}
            </p>
          ))}
        </>
      )}
      {section === 'Trips' &&
        details &&
        (selected ? (
          <>
            <Field label={l10n('miningIntelligence.label.miningTrip')}>
              <select value={selected.trip.id} onChange={(e) => setSelectedTrip(e.target.value)}>
                {entries.map(({ trip, summary }) => (
                  <option key={trip.id} value={trip.id}>
                    {time(trip.startedAt)} · {l10n(tripStatus[summary.status])}
                  </option>
                ))}
              </select>
            </Field>
            <Readings
              values={[
                [l10n('miningIntelligence.reading.profile'), selected.trip.profile.name],
                [
                  l10n('miningIntelligence.reading.locations'),
                  selected.trip.locations.join(', ') || unavailable,
                ],
                [l10n('miningIntelligence.reading.elapsed'), duration(selected.summary.elapsedMs)],
                [
                  l10n('miningIntelligence.reading.trackedMining'),
                  duration(selected.summary.trackedMs),
                ],
                [l10n('miningIntelligence.reading.paused'), duration(selected.summary.pausedMs)],
                [l10n('miningIntelligence.reading.scans'), selected.summary.scans],
                [
                  l10n('miningIntelligence.reading.qualifyingScans'),
                  selected.summary.qualifyingScans,
                ],
                [l10n('miningIntelligence.reading.coresCracked'), selected.summary.cracked],
                [
                  l10n('miningIntelligence.reading.excellentScans'),
                  selected.summary.excellentScans,
                ],
                [l10n('miningIntelligence.reading.skippedScans'), selected.summary.skippedScans],
                [l10n('miningIntelligence.reading.motherlodes'), selected.summary.motherlodes],
                [
                  l10n('miningIntelligence.reading.qualifyingShare'),
                  selected.summary.successRate === null
                    ? unavailable
                    : fixed(selected.summary.successRate, 1) + '%',
                ],
                [
                  l10n('miningIntelligence.reading.tonnesPerLimpet'),
                  selected.summary.tonnesPerLimpet === null
                    ? unavailable
                    : fixed(selected.summary.tonnesPerLimpet, 2),
                ],
                [
                  l10n('miningIntelligence.reading.refined'),
                  count(selected.summary.totalRefined) + ' t',
                ],
                [
                  l10n('miningIntelligence.reading.miningRate'),
                  selected.summary.tonnesPerHour === null
                    ? l10n('miningIntelligence.text.moreObservationsNeeded')
                    : fixed(selected.summary.tonnesPerHour, 1) + ' t/h',
                ],
                [
                  l10n('miningIntelligence.heading.recordedSales'),
                  credits(selected.summary.saleRevenue),
                ],
                [
                  l10n('miningIntelligence.reading.attributedRevenue'),
                  credits(selected.summary.attributedRevenue),
                ],
                [
                  l10n('miningIntelligence.reading.limpetCosts'),
                  credits(selected.summary.limpetExpenses),
                ],
                [
                  l10n('miningIntelligence.reading.marginAfterLimpets'),
                  credits(selected.summary.recordedMargin),
                ],
                [
                  l10n('miningIntelligence.reading.attribution'),
                  selected.summary.attributionComplete
                    ? l10n('miningIntelligence.text.salesAttributed')
                    : l10n('miningIntelligence.text.incompleteOrUncertain'),
                ],
              ]}
            />
            <h4>{l10n('miningIntelligence.heading.production')}</h4>
            {Object.entries(selected.summary.refined).map(([id, n]) => (
              <p key={id}>
                {mineralName(id)} · {count(n)} t
              </p>
            ))}
            {selected.trip.productionTimeline.length > 0 && (
              <details>
                <summary>{l10n('miningIntelligence.text.recordedProductionOver')}</summary>
                <Readings
                  values={selected.trip.productionTimeline.map((sample) => [
                    time(sample.at),
                    l10n('miningIntelligence.text.cumulative', { tonnes: count(sample.total) }),
                  ])}
                />
              </details>
            )}
            <h4>{l10n('miningIntelligence.heading.concentrationStatistics')}</h4>
            {Object.entries(selected.summary.concentrations).map(([id, n]) => (
              <details key={id}>
                <summary>
                  {l10n('miningIntelligence.text.concentrationSummary', {
                    mineral: mineralName(id),
                    count: n.scans,
                    average: fixed(n.average, 1),
                    highest: fixed(n.highest, 1),
                  })}
                </summary>
                <Readings
                  values={n.distribution.map((count, i) => [
                    i * 20 + (i === 4 ? '–100%' : '–<' + (i + 1) * 20 + '%'),
                    count,
                  ])}
                />
              </details>
            ))}
            <h4>{l10n('miningIntelligence.heading.limpetActivity')}</h4>
            <p>
              {l10n('miningIntelligence.text.limpetActivity', {
                bought: selected.trip.limpetPurchases,
                sold: selected.trip.limpetSales,
                synthesis: selected.trip.limpetSynthesisEvents,
              })}
            </p>
            {Object.entries(selected.summary.launches).map(([type, n]) => (
              <p key={type}>
                {l10n('miningIntelligence.text.recordedLaunches', {
                  type: Object.hasOwn(limpetKeys, type)
                    ? l10n(limpetKeys[type as keyof typeof limpetKeys])
                    : type,
                  count: n,
                })}
              </p>
            ))}
            <h4>{l10n('miningIntelligence.heading.recordedSales')}</h4>
            {selected.trip.sales.map((sale, i) => (
              <p key={sale.at + '-' + i}>
                {time(sale.at)} · {mineralName(sale.mineral)} · {count(sale.count)} t ·{' '}
                {credits(sale.revenue)} ·{' '}
                {sale.attributed
                  ? l10n('miningIntelligence.text.attributed')
                  : l10n('miningIntelligence.text.uncertainAttribution')}
              </p>
            ))}
            <div className="tactical-hud-actions">
              {(['json', 'csv', 'txt'] as const).map((format) => (
                <Button key={format} variant="outline" onClick={() => exportTrip(format)}>
                  {l10n('miningIntelligence.action.exportFormat', {
                    format: format.toUpperCase(),
                  })}
                </Button>
              ))}
            </div>
          </>
        ) : (
          <p>{l10n('miningIntelligence.text.noMiningTrips')}</p>
        ))}
      {section === 'Profiles' && details && profile && (
        <>
          <Field label={l10n('miningIntelligence.label.activeMiningProfile')}>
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
          <Field label={l10n('miningIntelligence.label.importMiningProfile')}>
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
                {l10n('miningIntelligence.action.deleteCustomProfile')}
              </Button>
            )}
            <Button
              variant="outline"
              disabled={busy}
              onClick={() => void control('restoreProfiles')}
            >
              {l10n('miningIntelligence.action.restoreBuiltDefaults')}
            </Button>
          </div>
        </>
      )}
      {section === 'Diagnostics' && (
        <>
          {details && (
            <Readings
              values={[
                [l10n('miningIntelligence.reading.lastMiningEvent'), time(details.lastEventAt)],
                [l10n('miningIntelligence.reading.invalidScans'), details.invalidScans],
                [l10n('miningIntelligence.reading.invalidCargo'), details.invalidCargo],
                [l10n('miningIntelligence.reading.duplicateEvents'), details.duplicateEvents],
                [l10n('miningIntelligence.reading.storedScans'), details.scans.length],
                [l10n('miningIntelligence.reading.completedTrips'), details.history.length],
              ]}
            />
          )}
          <h4>{l10n('miningIntelligence.heading.miningJournalReplay')}</h4>
          <Field label={l10n('miningIntelligence.label.simulatedMiningScenario')}>
            <select
              value={replayScenario}
              onChange={(e) => {
                setReplayScenario(e.target.value);
                setReplay(null);
                setReplayStep(0);
              }}
            >
              <option value="laser">{l10n('miningIntelligence.option.laserMiningSale')}</option>
              <option value="core">
                {l10n('miningIntelligence.option.motherlodeCoreCracking')}
              </option>
              <option value="stock">{l10n('miningIntelligence.option.scanQualityChanging')}</option>
              <option value="sale">{l10n('miningIntelligence.option.mixedCargoPartial')}</option>
              <option value="recovery">
                {l10n('miningIntelligence.option.pauseDuplicateRecords')}
              </option>
            </select>
          </Field>
          <div className="tactical-hud-actions">
            <Button variant="outline" disabled={!desktop} onClick={() => void reviewReplay(0)}>
              {l10n('miningIntelligence.action.loadReplay')}
            </Button>
            <Button
              variant="outline"
              disabled={!replay || replayStep === 0}
              onClick={() => void reviewReplay(replayStep - 1)}
            >
              {l10n('miningIntelligence.action.previousEvent')}
            </Button>
            <Button
              variant="outline"
              disabled={!replay || replayStep === replay.eventCount}
              onClick={() => void reviewReplay(replayStep + 1)}
            >
              {l10n('miningIntelligence.action.nextEvent')}
            </Button>
          </div>
          {replay && (
            <Readings
              values={[
                [
                  l10n('miningIntelligence.reading.simulatedEvent'),
                  replayStep + ' / ' + replay.eventCount,
                ],
                [
                  l10n('miningIntelligence.reading.scan'),
                  replay.scan?.motherlode
                    ? miningGameLabel(
                        termLocale,
                        replay.scan.motherlode,
                        replay.scan.motherlodeName ?? undefined,
                      )
                    : replay.scan?.minerals[0]
                      ? miningGameLabel(
                          termLocale,
                          replay.scan.minerals[0].id,
                          replay.scan.minerals[0].name,
                        )
                      : l10n('miningIntelligence.text.waiting'),
                ],
                [
                  l10n('miningIntelligence.reading.recommendation'),
                  advice(replay.advice) ?? l10n('miningIntelligence.text.waiting'),
                ],
                [
                  l10n('miningIntelligence.reading.shipCargo'),
                  replay.used === null ? unavailable : count(replay.used),
                ],
                [
                  l10n('miningIntelligence.reading.trip'),
                  replay.trip
                    ? l10n(tripStatus[replay.trip.status])
                    : l10n('miningIntelligence.text.idle'),
                ],
                [l10n('miningIntelligence.reading.refined'), count(replay.trip?.totalRefined ?? 0)],
                [l10n('miningIntelligence.reading.limpets'), replay.limpets ?? unavailable],
                [
                  l10n('miningIntelligence.reading.recordedRevenue'),
                  credits(replay.trip?.saleRevenue ?? null),
                ],
              ]}
            />
          )}
        </>
      )}
    </>
  );
});
