import { useTranslation } from 'react-i18next';
import {
  attackTargetText,
  journalEventText,
  legalStatusText,
  pilotNameText,
  subsystemText,
} from '../../lib/tactical-hud/copy';
import type { ParseKeys } from 'i18next';
import { gameLabel, useGameTermLocale } from '../../localization/terminology/presentation';
import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { desktop } from '../../lib/bridge';
import { journalSlotText } from '../../lib/catalog';
import { isOneOf, keysOf } from '../../lib/closed-sets';
import { localizedText } from '../../lib/localized-text';
import { useModuleNames } from '../../lib/module-names';
import type { CombatIntelligenceView } from '../../lib/generated/CombatIntelligenceView';
import type { CombatChange } from '../../lib/generated/CombatChange';
import type { CombatMissionView } from '../../lib/generated/CombatMissionView';
import type { CombatPreferences } from '../../lib/generated/CombatPreferences';
import type { CombatProfile } from '../../lib/generated/CombatProfile';
import type { CombatTransactionKind } from '../../lib/generated/CombatTransactionKind';
import type { Lifecycle } from '../../lib/generated/Lifecycle';
import type { MissionStatus } from '../../lib/generated/MissionStatus';
import { operationsControl } from '../../lib/operations-control';
import { useApp } from '../../lib/store';
import {
  combatDetail,
  combatControl,
  hudReplay,
  reconcileCombatProgress,
  saveCombatPreferences,
} from '../../lib/tactical-hud/client';
import { useHud } from '../../lib/tactical-hud/store';
import { Button } from '../ui/button';
import { displayLocale } from '../../lib/utils';

type CombatKey = ParseKeys<'combat'>;
const tabs = [
  'Overview',
  'Target history',
  'Missions',
  'Reward ledger',
  'Sessions',
  'Ship',
  'Profiles',
  'Diagnostics',
] as const;
const tabLabels = {
  Overview: 'combatIntelligence.tab.overview',
  'Target history': 'combatIntelligence.tab.targetHistory',
  Missions: 'combatIntelligence.tab.missions',
  'Reward ledger': 'combatIntelligence.tab.rewardLedger',
  Sessions: 'combatIntelligence.tab.sessions',
  Ship: 'combatIntelligence.tab.ship',
  Profiles: 'combatIntelligence.tab.profiles',
  Diagnostics: 'combatIntelligence.tab.diagnostics',
} as const satisfies Record<(typeof tabs)[number], CombatKey>;
const profileLabels = {
  balanced: 'profiles.option.balanced',
  defensive: 'profiles.option.defensive',
  bountyHunting: 'profiles.option.bountyHunting',
  conflictZone: 'profiles.option.conflictZone',
  mission: 'profiles.option.mission',
} as const satisfies Record<CombatProfile, CombatKey>;
const transactionLabels = {
  award: 'combatIntelligence.transaction.award',
  matchedRedemption: 'combatIntelligence.transaction.matchedRedemption',
  unmatchedRedemption: 'combatIntelligence.transaction.unmatchedRedemption',
  lossUncertain: 'combatIntelligence.transaction.lossUncertain',
  cost: 'combatIntelligence.transaction.cost',
  sessionExpense: 'combatIntelligence.transaction.sessionExpense',
  missionPayout: 'combatIntelligence.transaction.missionPayout',
} as const satisfies Record<CombatTransactionKind, CombatKey>;
const missionStatuses = {
  Active: 'missionDetails.status.active',
  'Not in latest active snapshot': 'missionDetails.status.notInLatestSnapshot',
  Completed: 'missionDetails.status.completed',
  Failed: 'missionDetails.status.failed',
  Abandoned: 'missionDetails.status.abandoned',
  Unknown: 'missionDetails.status.unknown',
} as const satisfies Record<MissionStatus, CombatKey>;
const lifecycles = {
  Disconnected: 'telemetry.disconnected',
  Initialising: 'combatIntelligence.lifecycle.initialising',
  Replaying: 'combatIntelligence.lifecycle.replaying',
  Discovering: 'combatIntelligence.lifecycle.discovering',
  Live: 'combatIntelligence.lifecycle.live',
  Degraded: 'combatIntelligence.lifecycle.degraded',
  'Simulated replay': 'telemetry.simulated',
} as const satisfies Record<Lifecycle, CombatKey>;
/** What Status.json's flags make of the player's whereabouts, and what VehicleSwitch reports (`Mothership`). */
const vehicles = {
  Cockpit: 'combatIntelligence.vehicle.cockpit',
  'On foot': 'combatIntelligence.vehicle.onFoot',
  SRV: 'combatIntelligence.vehicle.srv',
  Fighter: 'combatIntelligence.vehicle.fighter',
  Taxi: 'combatIntelligence.vehicle.taxi',
  Multicrew: 'combatIntelligence.vehicle.multicrew',
  Mothership: 'combatIntelligence.vehicle.mothership',
  Unknown: 'combatIntelligence.vehicle.unknown',
} as const satisfies Record<string, CombatKey>;
/** What the backend records about a loadout's freshness (`Ship.loadout_status`), with its words in the catalogue. */
const loadoutStatuses = {
  'Cached journal loadout': 'fleetView.loadoutStatus.cachedJournal',
  'Verified at event time': 'fleetView.loadoutStatus.verified',
  'Stored ship; cached or unknown loadout': 'fleetView.loadoutStatus.storedShip',
  'Changed since last Loadout; cached': 'fleetView.loadoutStatus.changed',
} as const satisfies Record<string, ParseKeys<'commander'>>;
const lookup = <T extends Record<string, string>>(map: T, value: string): T[keyof T] | undefined =>
  Object.hasOwn(map, value) ? map[value as keyof T] : undefined;

/** The panel's words and its credit, time and percentage readings, in the display language. */
function useCombatText() {
  const { t: l10n } = useTranslation(['combat', 'common']);
  const unreported = l10n('combatIntelligence.text.unreported');
  return {
    l10n,
    unreported,
    unavailable: l10n('combatIntelligence.text.unavailable'),
    credits: (value: number | null | undefined) =>
      value == null
        ? l10n('combatIntelligence.text.unconfirmed')
        : value.toLocaleString(displayLocale()) + ' Cr',
    moment: (value: number | string | null | undefined) =>
      value == null ? unreported : new Date(value).toLocaleString(displayLocale()),
    percent: (value: number | null | undefined) =>
      value == null ? unreported : value.toFixed(0) + '%',
  };
}

function saveLedger(data: CombatIntelligenceView) {
  const { totals, transactions, sessions, estimatedPendingCredits } = data;
  const content = JSON.stringify(
    { schemaVersion: 1, totals, transactions, sessions, estimatedPendingCredits },
    null,
    2,
  );
  const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
  Object.assign(document.createElement('a'), {
    href: url,
    download: 'combat-reward-ledger.json',
  }).click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function CombatReplay() {
  const { l10n, credits, unavailable } = useCombatText();
  const [cursor, setCursor] = useState<number | null>(null);
  const query = useQuery({
    queryKey: ['combat-intelligence-replay', cursor],
    queryFn: () => hudReplay('Combat intelligence', cursor ?? 0),
    enabled: cursor !== null,
  });
  const frame = query.data;
  const detail = frame?.combatDetail;
  return (
    <section aria-label={l10n('combatReplay.accessible.combatJournalReplay')}>
      <h3>{l10n('combatReplay.heading.combatJournalReplay')}</h3>
      <div className="tactical-hud-actions">
        <Button
          variant="outline"
          size="sm"
          disabled={query.isFetching}
          onClick={() => setCursor(cursor === null ? 1 : 0)}
        >
          {cursor === null
            ? l10n('combatReplay.action.loadDemoData')
            : l10n('combatReplay.action.restartReplay')}
        </Button>
        {frame && (
          <Button
            size="sm"
            disabled={frame.cursor >= frame.total || query.isFetching}
            onClick={() => setCursor(frame.cursor + 1)}
          >
            {l10n('combatReplay.action.nextJournalEvent')}
          </Button>
        )}
      </div>
      {query.isError && <p role="alert">{l10n('combatReplay.text.combatReplayCould')}</p>}
      {frame && (
        <Readout
          values={[
            [
              l10n('combatReplay.label.demoData'),
              l10n('combatReplay.message.eventCount', {
                cursor: frame.cursor,
                total: frame.total,
              }),
            ],
            [
              l10n('combatReplay.label.event'),
              frame.last ? journalEventText(frame.last) : l10n('combatReplay.text.startOfReplay'),
            ],
            [
              l10n('combatReplay.label.targetLock'),
              frame.view.facts['combat.target'] ? l10n('combatReplay.text.reported') : unavailable,
            ],
            [l10n('combatReplay.label.bountiesEarned'), credits(detail?.totals.bountiesEarned)],
            [l10n('combatReplay.label.bondsEarned'), credits(detail?.totals.bondsEarned)],
            [
              l10n('combatReplay.label.recordedBountiesRedeemed'),
              credits(detail?.totals.bountiesRedeemed),
            ],
            [
              l10n('combatReplay.label.estimatedMissionProgress'),
              detail?.summary.mission?.estimate ?? unavailable,
            ],
          ]}
        />
      )}
    </section>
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

function MissionDetails({
  mission,
  reconcile,
}: {
  mission: CombatMissionView;
  reconcile?: (count: number) => void;
}) {
  const { l10n, moment, unreported, unavailable } = useCombatText();
  const progress =
    mission.estimate == null ? unavailable : mission.estimate + ' / ' + (mission.objective ?? '?');
  return (
    <details>
      <summary>
        {mission.name} ·{' '}
        {mission.expired
          ? l10n('missionDetails.text.deadlinePassed')
          : mission.status
            ? l10n(missionStatuses[mission.status])
            : l10n('common:status.unknown')}
      </summary>
      <Readout
        values={[
          [l10n('missionDetails.label.issuer'), mission.issuer ?? unreported],
          [l10n('missionDetails.label.targetFaction'), mission.targetFaction ?? unreported],
          [l10n('missionDetails.label.destination'), mission.destination ?? unreported],
          [l10n('missionDetails.label.deadline'), moment(mission.expiresAt)],
          [l10n('missionDetails.label.requiredCount'), mission.objective ?? unreported],
          [l10n('missionDetails.label.estimatedProgress'), progress],
          [
            l10n('missionDetails.label.manuallyVerifiedCount'),
            mission.adjustment?.reportedProgress ?? unreported,
          ],
          [
            l10n('missionDetails.label.assignment'),
            mission.wing
              ? l10n('missionDetails.text.wing')
              : l10n('missionDetails.text.soloOrUnreported'),
          ],
        ]}
      />
      {reconcile && mission.status === 'Active' && !mission.expired && (
        <form
          className="tactical-combat-fields"
          onSubmit={(event) => {
            event.preventDefault();
            const count = new FormData(event.currentTarget).get('verified-count');
            if (typeof count === 'string' && count !== '') reconcile(Number(count));
          }}
        >
          <label className="tactical-hud-field">
            <span>{l10n('missionDetails.text.countCheckedGame')}</span>
            <input
              name="verified-count"
              type="number"
              min="0"
              max={mission.objective ?? 10000}
              required
              defaultValue={mission.adjustment?.reportedProgress}
            />
          </label>
          <Button type="submit" size="sm">
            {l10n('missionDetails.action.recordCheckedCount')}
          </Button>
        </form>
      )}
    </details>
  );
}

function Profiles({
  initial,
  save,
  saved,
  manage,
  busy,
}: {
  initial: CombatPreferences;
  save: (prefs: CombatPreferences) => void;
  saved: CombatIntelligenceView['savedProfiles'];
  manage: (change: CombatChange) => void;
  busy: boolean;
}) {
  const { t: l10n } = useTranslation(['combat', 'common']);
  const [values, setValues] = useState(initial);
  const [name, setName] = useState('');
  const profiles = keysOf(profileLabels);
  return (
    <form
      className="tactical-combat-fields"
      onSubmit={(event) => {
        event.preventDefault();
        save(values);
      }}
    >
      <label className="tactical-hud-field">
        <span>{l10n('profiles.text.combatProfile')}</span>
        <select
          value={values.profile}
          onChange={(event) => {
            const profile = event.target.value;
            if (isOneOf(profiles, profile))
              setValues({
                ...values,
                profile,
                scanFreshSeconds:
                  profile === 'defensive' ? 12 : profile === 'bountyHunting' ? 25 : 20,
                showMissionStrip: profile !== 'defensive',
              });
          }}
        >
          {profiles.map((profile) => (
            <option key={profile} value={profile}>
              {l10n(profileLabels[profile])}
            </option>
          ))}
        </select>
      </label>
      <label className="tactical-hud-field">
        <span>{l10n('profiles.text.freshScanWindow')}</span>
        <input
          type="number"
          min="5"
          max="120"
          required
          value={values.scanFreshSeconds}
          onChange={(event) =>
            setValues({ ...values, scanFreshSeconds: Number(event.target.value) })
          }
        />
      </label>
      <label>
        <input
          type="checkbox"
          checked={values.showStaleScan}
          onChange={(event) => setValues({ ...values, showStaleScan: event.target.checked })}
        />{' '}
        {l10n('profiles.text.showOlderScans')}
      </label>
      {(
        [
          ['showTargetCondition', 'profiles.text.showTargetCondition'],
          ['showReportedBounty', 'profiles.text.showReportedBounty'],
          ['showPips', 'profiles.text.showPips'],
          ['showWing', 'profiles.text.showWing'],
        ] as const
      ).map(([field, label]) => (
        <label key={field}>
          <input
            type="checkbox"
            checked={values[field]}
            onChange={(event) => setValues({ ...values, [field]: event.target.checked })}
          />{' '}
          {l10n(label)}
        </label>
      ))}
      {(
        [
          ['hullWarningPercent', 'profiles.text.hullWarningPercent', 25, 100],
          ['missionExpiryMinutes', 'profiles.text.missionExpiryMinutes', 0, 1440],
          ['highValueAward', 'profiles.text.highValueAward', 0, 100_000_000],
        ] as const
      ).map(([field, label, min, max]) => (
        <label key={field} className="tactical-hud-field">
          <span>{l10n(label)}</span>
          <input
            type="number"
            min={min}
            max={max}
            required
            value={values[field]}
            onChange={(event) => setValues({ ...values, [field]: Number(event.target.value) })}
          />
        </label>
      ))}
      <label>
        <input
          type="checkbox"
          checked={values.showMissionStrip}
          onChange={(event) => setValues({ ...values, showMissionStrip: event.target.checked })}
        />{' '}
        {l10n('profiles.text.showMissionSession')}
      </label>
      <label>
        <input
          type="checkbox"
          checked={values.showPilotNames}
          onChange={(event) => setValues({ ...values, showPilotNames: event.target.checked })}
        />{' '}
        {l10n('profiles.text.showPilotNames')}
      </label>
      <Button type="submit" size="sm" disabled={busy}>
        {l10n('profiles.action.saveCombatProfile')}
      </Button>
      <label className="tactical-hud-field">
        <span>{l10n('profiles.text.savedProfileName')}</span>
        <input value={name} onChange={(event) => setName(event.target.value)} maxLength={40} />
      </label>
      <div className="tactical-hud-actions">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy || !name.trim()}
          onClick={() => manage({ action: 'saveProfile', name, preferences: values })}
        >
          {l10n('profiles.action.saveUnderName')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => manage({ action: 'resetProfile' })}
        >
          {l10n('profiles.action.restoreDefaultSettings')}
        </Button>
      </div>
      {Object.keys(saved).length > 0 && (
        <ul className="tactical-combat-entries">
          {Object.keys(saved).map((profile) => (
            <li key={profile}>
              <strong>{profile}</strong>
              <div className="tactical-hud-actions">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => {
                    setName(profile);
                    manage({ action: 'loadProfile', name: profile });
                  }}
                >
                  {l10n('profiles.action.load')}
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() => manage({ action: 'deleteProfile', name: profile })}
                >
                  {l10n('common:actions.delete')}
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </form>
  );
}

export function CombatIntelligence({ openLayout }: { openLayout: () => void }) {
  const { l10n, credits, moment, percent, unreported, unavailable } = useCombatText();
  const { t: commander, i18n } = useTranslation('commander');
  const termLocale = useGameTermLocale();
  const moduleNames = useModuleNames();
  const [tab, setTab] = useState<(typeof tabs)[number]>('Overview');
  const selected = useApp((s) => s.selected ?? s.snapshot?.state.active ?? null);
  const active = useApp((s) => s.snapshot?.state.active ?? null);
  const demo = useApp((s) => s.snapshot?.demo ?? false);
  const production = useHud((s) => s.production);
  const now = useHud((s) => s.now);
  const query = useQuery({
    queryKey: ['combat-intelligence', selected, demo],
    queryFn: () => combatDetail(selected),
    enabled: desktop,
    refetchInterval: 2500,
  });
  const data = query.data;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [ledgerFilter, setLedgerFilter] = useState('all');
  const action = async (change: (info: CombatIntelligenceView) => Promise<unknown>) => {
    if (!data || busy) return;
    setBusy(true);
    setMessage('');
    try {
      await change(data);
      await query.refetch();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : l10n('combatIntelligence.message.saveFailed'),
      );
    } finally {
      setBusy(false);
    }
  };
  const sessionAction = (request: 'start' | 'stop') =>
    void action((info) => operationsControl(info.scope, demo, 'combat', request));
  const session = data?.summary.session;
  const running = Boolean(session?.started && !session.ended && !session.paused);
  const facts = demo || selected !== active ? undefined : production?.facts;
  const value = (key: string) => facts?.[key]?.value;
  const shield = value('ship.shields');
  const pipAllocation = value('ship.pips');
  const vehicle = value('player.context');
  const fireGroup = value('ship.fireGroup');
  const loadoutStatus = (status: string | undefined) => {
    if (status == null) return l10n('combatIntelligence.text.lastRecordedLoadout');
    const key = lookup(loadoutStatuses, status);
    return key ? commander(key) : status;
  };
  const vehicleName = (name: string | null | undefined) => {
    if (name == null) return unreported;
    const key = lookup(vehicles, name);
    return key ? l10n(key) : name;
  };
  return (
    <div className="tactical-combat-intel">
      <div className="tactical-hud-actions">
        <Button variant="outline" size="sm" onClick={openLayout}>
          {l10n('combatIntelligence.action.adjustCombatHud')}
        </Button>
      </div>
      <nav
        className="tactical-hud-tabs"
        aria-label={l10n('combatIntelligence.accessible.combatIntelligenceViews')}
      >
        {tabs.map((section) => (
          <button
            key={section}
            type="button"
            aria-pressed={section === tab}
            onClick={() => setTab(section)}
          >
            {l10n(tabLabels[section])}
          </button>
        ))}
      </nav>
      {demo && <p role="status">{l10n('combatIntelligence.text.simulatedReplaySeparate')}</p>}
      {query.isError && (
        <p role="alert">{l10n('combatIntelligence.text.combatJournalObservations')}</p>
      )}
      {message && <p role="alert">{message}</p>}
      {!data && (
        <p>
          {query.isFetching
            ? l10n('combatIntelligence.text.loadingCombatObservations')
            : l10n('combatIntelligence.text.combatHistoryAppears')}
        </p>
      )}
      {data && tab === 'Overview' && (
        <>
          <h3>{l10n('combatIntelligence.heading.defensiveStatus')}</h3>
          <Readout
            values={[
              [
                l10n('combatIntelligence.label.shieldState'),
                vehicle === 'Cockpit' && typeof shield === 'boolean'
                  ? shield
                    ? l10n('combatIntelligence.text.online')
                    : l10n('combatIntelligence.text.offline')
                  : unreported,
              ],
              [
                l10n('combatIntelligence.label.lastReportedHull'),
                data.hull ? percent(data.hull.value * 100) : unreported,
              ],
              [l10n('combatIntelligence.label.hullObservation'), moment(data.hull?.timestamp)],
              [
                l10n('combatIntelligence.label.pipAllocation'),
                Array.isArray(pipAllocation) ? pipAllocation.join(' / ') : unreported,
              ],
              [
                l10n('combatIntelligence.label.controlledVehicle'),
                vehicleName(typeof vehicle === 'string' ? vehicle : data.crew.reportedVehicle),
              ],
              [
                l10n('combatIntelligence.label.fireGroup'),
                typeof fireGroup === 'number' ? fireGroup : unreported,
              ],
              [
                l10n('combatIntelligence.label.flightAssist'),
                value('ship.flightAssist') === true
                  ? l10n('combatIntelligence.text.on')
                  : value('ship.flightAssist') === false
                    ? l10n('combatIntelligence.text.off')
                    : unreported,
              ],
              [
                l10n('combatIntelligence.label.hardpoints'),
                value('ship.hardpoints') === true
                  ? l10n('combatIntelligence.text.deployed')
                  : value('ship.hardpoints') === false
                    ? l10n('combatIntelligence.text.retracted')
                    : unreported,
              ],
              [
                l10n('combatIntelligence.label.fsd'),
                value('ship.fsdCharging') === true
                  ? l10n('combatIntelligence.text.charging')
                  : value('ship.fsdCooldown') === true
                    ? l10n('combatIntelligence.text.cooldown')
                    : unreported,
              ],
              [
                l10n('combatIntelligence.label.wingmatesReported'),
                data.crew.wing?.length ?? unreported,
              ],
              [
                l10n('combatIntelligence.label.fighterCondition'),
                percent(data.crew.fighterHullPercent),
              ],
            ]}
          />
          {data.summary.mission && <MissionDetails mission={data.summary.mission} />}
        </>
      )}
      {data && tab === 'Target history' && (
        <>
          <h3>{l10n('combatIntelligence.heading.recordedTargetScans')}</h3>
          {data.scans.length === 0 && <p>{l10n('combatIntelligence.text.noTargetScans')}</p>}
          {data.scans.map((scan) => (
            <details key={scan.id}>
              <summary>
                {gameLabel(
                  termLocale,
                  'ship',
                  scan.ship,
                  scan.ship ?? l10n('combatIntelligence.text.unreportedShip'),
                )}{' '}
                · {moment(scan.at)}
              </summary>
              <Readout
                values={[
                  [l10n('combatIntelligence.label.scanStage'), scan.stage ?? unreported],
                  [
                    l10n('combatIntelligence.label.legalStatusAtScan'),
                    scan.legalStatus ? legalStatusText(scan.legalStatus) : unreported,
                  ],
                  [
                    l10n('combatIntelligence.label.rank'),
                    gameLabel(termLocale, 'combatRank', scan.rank, scan.rank ?? unreported),
                  ],
                  [l10n('combatIntelligence.label.faction'), scan.faction ?? unreported],
                  [l10n('combatIntelligence.label.bountyAtScan'), credits(scan.bounty)],
                  [l10n('combatIntelligence.label.shieldsAtScan'), percent(scan.shieldPercent)],
                  [l10n('combatIntelligence.label.hullAtScan'), percent(scan.hullPercent)],
                  [
                    l10n('combatIntelligence.label.subsystemAtScan'),
                    scan.subsystem ? subsystemText(scan.subsystem) : unreported,
                  ],
                  [
                    l10n('combatIntelligence.label.subsystemHealthAtScan'),
                    percent(scan.subsystemPercent),
                  ],
                  [
                    l10n('combatIntelligence.label.powerAffiliation'),
                    gameLabel(termLocale, 'power', scan.power, scan.power ?? unreported),
                  ],
                  ...(data.summary.preferences.showPilotNames
                    ? [
                        [
                          l10n('combatIntelligence.label.pilot'),
                          scan.pilot ? pilotNameText(scan.pilot) : unreported,
                        ] as [string, ReactNode],
                      ]
                    : []),
                ]}
              />
            </details>
          ))}
        </>
      )}
      {data && tab === 'Missions' && (
        <>
          <h3>{l10n('combatIntelligence.heading.combatMissions')}</h3>
          <p>{l10n('combatIntelligence.text.checkEstimatedProgress')}</p>
          {data.missions.length === 0 && (
            <p>{l10n('combatIntelligence.text.noMassacreAssassination')}</p>
          )}
          {data.missions.map((mission) => (
            <MissionDetails
              key={mission.id}
              mission={mission}
              reconcile={
                busy
                  ? undefined
                  : (count) =>
                      void action((info) =>
                        reconcileCombatProgress(info.scope, demo, mission.id, count),
                      )
              }
            />
          ))}
          {data.adjustments.length > 0 && (
            <details>
              <summary>{l10n('combatIntelligence.text.manualCountAudit')}</summary>
              <ul className="tactical-combat-entries">
                {data.adjustments.map((row) => (
                  <li key={`${row.missionId}-${row.at}-${row.reportedProgress}`}>
                    <strong>
                      {l10n('combatIntelligence.message.mission', {
                        missionId: row.missionId,
                        reportedProgress: row.reportedProgress,
                      })}
                    </strong>
                    <small>{moment(row.at)}</small>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
      {data && tab === 'Reward ledger' && (
        <>
          <h3>{l10n('combatIntelligence.heading.combatRewardLedger')}</h3>
          <div className="tactical-hud-actions">
            <Button variant="outline" size="sm" onClick={() => saveLedger(data)}>
              {l10n('combatIntelligence.action.exportLedgerSessions')}
            </Button>
          </div>
          <Readout
            values={[
              [
                l10n('combatIntelligence.label.bountiesEarned'),
                credits(data.totals.bountiesEarned),
              ],
              [
                l10n('combatIntelligence.label.combatBondsEarned'),
                credits(data.totals.bondsEarned),
              ],
              [
                l10n('combatIntelligence.label.bountiesRedeemedNet'),
                credits(data.totals.bountiesRedeemed),
              ],
              [
                l10n('combatIntelligence.label.combatBondsRedeemedNet'),
                credits(data.totals.bondsRedeemed),
              ],
              [
                l10n('combatIntelligence.label.pendingEstimate'),
                credits(data.estimatedPendingCredits),
              ],
              [
                l10n('combatIntelligence.label.valueAtRisk'),
                credits(data.totals.uncertainAfterLoss),
              ],
              [
                l10n('combatIntelligence.label.combatMissionsPaid'),
                credits(data.totals.missionPayouts),
              ],
              [l10n('combatIntelligence.label.rebuysRecorded'), credits(data.totals.rebuyCosts)],
              [
                l10n('combatIntelligence.label.sessionExpenses'),
                credits(data.totals.sessionExpenses),
              ],
              [
                l10n('combatIntelligence.label.netCashFlow'),
                credits(
                  data.totals.bountiesRedeemed +
                    data.totals.bondsRedeemed +
                    data.totals.missionPayouts -
                    data.totals.rebuyCosts -
                    data.totals.sessionExpenses,
                ),
              ],
              [
                l10n('combatIntelligence.label.unmatchedRedemptions'),
                data.totals.unmatchedRedemptions,
              ],
            ]}
          />
          <label className="tactical-hud-field">
            <span>{l10n('combatIntelligence.text.filterTransactions')}</span>
            <select value={ledgerFilter} onChange={(event) => setLedgerFilter(event.target.value)}>
              <option value="all">{l10n('combatIntelligence.option.allTransactions')}</option>
              <option value="bounty">{l10n('combatIntelligence.option.bounties')}</option>
              <option value="combatBond">{l10n('combatIntelligence.option.combatBonds')}</option>
              <option value="unmatchedRedemption">
                {l10n('combatIntelligence.option.unmatchedRedemptions')}
              </option>
            </select>
          </label>
          <ul className="tactical-combat-entries">
            {data.transactions
              .filter(
                (row) =>
                  ledgerFilter === 'all' ||
                  row.voucher === ledgerFilter ||
                  row.kind === ledgerFilter,
              )
              .map((row) => (
                <li key={row.id}>
                  <strong>
                    {l10n(transactionLabels[row.kind])} · {credits(row.credits)}
                  </strong>
                  <small>
                    {[
                      moment(row.at),
                      row.system,
                      row.faction,
                      row.brokerPercent == null
                        ? null
                        : l10n('combatIntelligence.message.brokerRate', {
                            percent: row.brokerPercent,
                          }),
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </small>
                </li>
              ))}
          </ul>
        </>
      )}
      {data && session && tab === 'Sessions' && (
        <>
          <h3>{l10n('combatIntelligence.heading.combatSessions')}</h3>
          <div className="tactical-hud-actions">
            <Button size="sm" disabled={busy || running} onClick={() => sessionAction('start')}>
              {l10n('combatIntelligence.action.startCombatSession')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={busy || !running}
              onClick={() => sessionAction('stop')}
            >
              {l10n('combatIntelligence.action.endCombatSession')}
            </Button>
          </div>
          <Readout
            values={[
              [
                l10n('combatIntelligence.label.session'),
                running
                  ? l10n('combatIntelligence.text.active')
                  : l10n('combatIntelligence.text.idle'),
              ],
              [l10n('combatIntelligence.label.started'), moment(session.started)],
              [l10n('combatIntelligence.label.bountyAwards'), session.counts.bounty_awards ?? 0],
              [l10n('combatIntelligence.label.bondAwards'), session.counts.bond_awards ?? 0],
              [l10n('combatIntelligence.label.pvpKills'), session.counts.pvp_kills ?? 0],
              [l10n('combatIntelligence.label.attacksReported'), session.counts.attacks ?? 0],
              [l10n('combatIntelligence.label.ownLosses'), session.counts.own_losses ?? 0],
              [
                l10n('combatIntelligence.label.bountiesEarned'),
                credits(session.counts.bounty_credits ?? 0),
              ],
              [
                l10n('combatIntelligence.label.bondsEarned'),
                credits(session.counts.bond_credits ?? 0),
              ],
            ]}
          />
          {data.sessions.map((row) => (
            <details key={`${row.session.started}-${row.session.ended}`}>
              <summary>
                {moment(row.session.started)} ·{' '}
                {row.system || l10n('combatIntelligence.text.systemUnreported')}
              </summary>
              <Readout
                values={[
                  [l10n('combatIntelligence.label.ended'), moment(row.session.ended)],
                  [
                    l10n('combatIntelligence.label.bountyAwards'),
                    row.session.counts.bounty_awards ?? 0,
                  ],
                  [
                    l10n('combatIntelligence.label.bondAwards'),
                    row.session.counts.bond_awards ?? 0,
                  ],
                  [l10n('combatIntelligence.label.losses'), row.session.counts.own_losses ?? 0],
                ]}
              />
            </details>
          ))}
          {data.engagements.length > 0 && (
            <details>
              <summary>{l10n('combatIntelligence.text.recentCombatEvents')}</summary>
              <ul className="tactical-combat-entries">
                {data.engagements.map((row) => {
                  const outcome: CombatKey =
                    row.event === 'Interdicted'
                      ? row.data.Submitted === true
                        ? 'combatIntelligence.outcome.submitted'
                        : row.data.Submitted === false
                          ? 'combatIntelligence.outcome.forcedDrop'
                          : 'combatIntelligence.outcome.interdicted'
                      : row.event === 'Interdiction'
                        ? row.data.Success === true
                          ? 'combatIntelligence.outcome.interdictionSucceeded'
                          : row.data.Success === false
                            ? 'combatIntelligence.outcome.interdictionFailed'
                            : 'combatIntelligence.outcome.interdictionAttempted'
                        : row.event === 'EscapeInterdiction'
                          ? 'combatIntelligence.outcome.escaped'
                          : row.event === 'UnderAttack'
                            ? 'combatIntelligence.outcome.attackReported'
                            : row.event === 'PVPKill'
                              ? 'combatIntelligence.outcome.pvpKill'
                              : row.event === 'FighterDestroyed'
                                ? 'combatIntelligence.outcome.fighterDestroyed'
                                : 'combatIntelligence.outcome.commanderLoss';
                  const source =
                    row.data.IsThargoid === true
                      ? gameLabel(termLocale, 'allegiance', 'Thargoid', 'Thargoid')
                      : row.data.IsPlayer === true
                        ? l10n('combatIntelligence.text.player')
                        : row.data.IsPlayer === false
                          ? l10n('combatIntelligence.text.npc')
                          : undefined;
                  return (
                    <li key={row.id}>
                      <strong>{l10n(outcome)}</strong>
                      <small>
                        {[
                          moment(row.timestamp),
                          row.system,
                          source,
                          attackTargetText(row.data.Target),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </small>
                    </li>
                  );
                })}
              </ul>
            </details>
          )}
        </>
      )}
      {data && tab === 'Ship' && (
        <>
          <h3>{l10n('combatIntelligence.heading.shipIntelligence')}</h3>
          {data.loadout ? (
            <>
              <Readout
                values={[
                  [
                    l10n('combatIntelligence.label.ship'),
                    data.loadout.ShipName ||
                      (data.loadout.Ship &&
                        gameLabel(termLocale, 'ship', data.loadout.Ship, data.loadout.Ship)) ||
                      unreported,
                  ],
                  [
                    l10n('combatIntelligence.label.loadoutEvidence'),
                    loadoutStatus(data.loadout.loadout_status),
                  ],
                  [l10n('combatIntelligence.label.observation'), moment(data.loadout.timestamp)],
                  [l10n('combatIntelligence.label.rebuyQuote'), credits(data.loadout.Rebuy)],
                ]}
              />
              <ul className="tactical-combat-entries">
                {data.loadout.Modules?.map((module) => (
                  <li key={module.Slot}>
                    <strong>{localizedText(i18n, journalSlotText(module.Slot))}</strong>
                    <small>
                      {moduleNames.label(module.Item)} ·{' '}
                      {percent(module.Health == null ? null : module.Health * 100)}
                    </small>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p>{l10n('combatIntelligence.text.currentShipLoadout')}</p>
          )}
        </>
      )}
      {data && tab === 'Profiles' && (
        <Profiles
          key={data.scope + JSON.stringify(data.summary.preferences)}
          initial={data.summary.preferences}
          saved={data.savedProfiles}
          manage={(change) => void action((info) => combatControl(info.scope, demo, change))}
          busy={busy}
          save={(prefs) => void action((info) => saveCombatPreferences(info.scope, demo, prefs))}
        />
      )}
      {tab === 'Diagnostics' && (
        <>
          <h3>{l10n('combatIntelligence.heading.combatEvidence')}</h3>
          <Readout
            values={[
              [
                l10n('combatIntelligence.label.hudLifecycle'),
                l10n(
                  lifecycles[demo ? 'Simulated replay' : (production?.lifecycle ?? 'Disconnected')],
                ),
              ],
              [l10n('combatIntelligence.label.lastTargetObservation'), moment(data?.scans[0]?.at)],
              [
                l10n('combatIntelligence.label.statusAge'),
                !demo && production?.diagnostics.statusAt != null
                  ? Math.max(
                      0,
                      Math.floor(
                        (now -
                          (production.clockCorrectionMs ?? 0) -
                          production.diagnostics.statusAt) /
                          1000,
                      ),
                    ) + ' s'
                  : unavailable,
              ],
              [
                l10n('combatIntelligence.label.hudProcessing'),
                !demo && production
                  ? production.diagnostics.processingMs.toLocaleString(displayLocale() ?? 'en-IE', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                      useGrouping: false,
                    }) + ' ms'
                  : unavailable,
              ],
              [
                l10n('combatIntelligence.label.unjournaledReadings'),
                l10n('combatIntelligence.text.unavailableFromJournal'),
              ],
            ]}
          />
          {desktop && <CombatReplay />}
        </>
      )}
    </div>
  );
}
