import { useTranslation } from 'react-i18next';
import { gameLabel, useGameTermLocale } from '../../localization/terminology/presentation';
import { useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { desktop } from '../../lib/bridge';
import { isOneOf, keysOf } from '../../lib/closed-sets';
import type { CombatIntelligenceView } from '../../lib/generated/CombatIntelligenceView';
import type { CombatChange } from '../../lib/generated/CombatChange';
import type { CombatMissionView } from '../../lib/generated/CombatMissionView';
import type { CombatPreferences } from '../../lib/generated/CombatPreferences';
import type { CombatProfile } from '../../lib/generated/CombatProfile';
import type { CombatTransactionKind } from '../../lib/generated/CombatTransactionKind';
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
const profileLabels: Record<CombatProfile, string> = {
  balanced: 'Balanced',
  defensive: 'Defensive flight',
  bountyHunting: 'Bounty hunting',
  conflictZone: 'Conflict zone',
  mission: 'Combat missions',
};
const transactionLabels: Record<CombatTransactionKind, string> = {
  award: 'Award recorded',
  matchedRedemption: 'Matched redemption',
  unmatchedRedemption: 'Unmatched redemption',
  lossUncertain: 'Potential voucher loss',
  cost: 'Rebuy recorded',
  sessionExpense: 'Session expense recorded',
  missionPayout: 'Mission paid',
};
const credits = (value: number | null | undefined) =>
  value == null ? 'Unconfirmed' : value.toLocaleString(displayLocale()) + ' Cr';
const moment = (value: number | string | null | undefined) =>
  value == null ? 'Unreported' : new Date(value).toLocaleString(displayLocale());
const percent = (value: number | null | undefined) =>
  value == null ? 'Unreported' : value.toFixed(0) + '%';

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
  const { t: l10n } = useTranslation('combat');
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
            ['Demo data', `${frame.cursor} / ${frame.total} events`],
            ['Event', frame.last || 'Start of replay'],
            ['Target lock', frame.view.facts['combat.target'] ? 'Reported' : 'Unavailable'],
            ['Bounties earned', credits(detail?.totals.bountiesEarned)],
            ['Bonds earned', credits(detail?.totals.bondsEarned)],
            ['Recorded bounties redeemed', credits(detail?.totals.bountiesRedeemed)],
            ['Estimated mission progress', detail?.summary.mission?.estimate ?? 'Unavailable'],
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
  const { t: l10n } = useTranslation(['combat', 'common']);
  const progress =
    mission.estimate == null
      ? 'Unavailable'
      : mission.estimate + ' / ' + (mission.objective ?? '?');
  return (
    <details>
      <summary>
        {mission.name} ·{' '}
        {mission.expired
          ? l10n('missionDetails.text.deadlinePassed')
          : (mission.status ?? l10n('common:status.unknown'))}
      </summary>
      <Readout
        values={[
          ['Issuer', mission.issuer ?? 'Unreported'],
          ['Target faction', mission.targetFaction ?? 'Unreported'],
          ['Destination', mission.destination ?? 'Unreported'],
          ['Deadline', moment(mission.expiresAt)],
          ['Required count', mission.objective ?? 'Unreported'],
          ['Estimated progress', progress],
          ['Manually verified count', mission.adjustment?.reportedProgress ?? 'Unreported'],
          ['Assignment', mission.wing ? 'Wing' : 'Solo or unreported'],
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
              {profileLabels[profile]}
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
          ['showTargetCondition', 'Show target condition snapshots'],
          ['showReportedBounty', 'Show bounty at scan'],
          ['showPips', 'Show power allocation'],
          ['showWing', 'Show wing context'],
        ] as const
      ).map(([field, label]) => (
        <label key={field}>
          <input
            type="checkbox"
            checked={values[field]}
            onChange={(event) => setValues({ ...values, [field]: event.target.checked })}
          />{' '}
          {label}
        </label>
      ))}
      {(
        [
          ['hullWarningPercent', 'Hull warning threshold (%)', 25, 100],
          ['missionExpiryMinutes', 'Mission deadline warning (minutes, 0 to disable)', 0, 1440],
          ['highValueAward', 'High-value bounty threshold (Cr, 0 to disable)', 0, 100_000_000],
        ] as const
      ).map(([field, label, min, max]) => (
        <label key={field} className="tactical-hud-field">
          <span>{label}</span>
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
  const { t: l10n } = useTranslation('combat');
  const termLocale = useGameTermLocale();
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
        error instanceof Error ? error.message : 'Combat Intelligence could not save the change.',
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
            {section}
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
                'Shield state',
                vehicle === 'Cockpit' && typeof shield === 'boolean'
                  ? shield
                    ? 'Online'
                    : 'Offline'
                  : 'Unreported',
              ],
              ['Last reported hull', data.hull ? percent(data.hull.value * 100) : 'Unreported'],
              ['Hull observation', moment(data.hull?.timestamp)],
              [
                'SYS / ENG / WEP allocation',
                Array.isArray(pipAllocation) ? pipAllocation.join(' / ') : 'Unreported',
              ],
              [
                'Controlled vehicle',
                typeof vehicle === 'string' ? vehicle : (data.crew.reportedVehicle ?? 'Unreported'),
              ],
              [
                'Fire group (journal index)',
                typeof fireGroup === 'number' ? fireGroup : 'Unreported',
              ],
              [
                'Flight assist',
                value('ship.flightAssist') === true
                  ? 'On'
                  : value('ship.flightAssist') === false
                    ? 'Off'
                    : 'Unreported',
              ],
              [
                'Hardpoints',
                value('ship.hardpoints') === true
                  ? 'Deployed'
                  : value('ship.hardpoints') === false
                    ? 'Retracted'
                    : 'Unreported',
              ],
              [
                'FSD',
                value('ship.fsdCharging') === true
                  ? 'Charging'
                  : value('ship.fsdCooldown') === true
                    ? 'Cooldown'
                    : 'Unreported',
              ],
              ['Wingmates reported', data.crew.wing?.length ?? 'Unreported'],
              ['Fighter condition at report', percent(data.crew.fighterHullPercent)],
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
                  ['Scan stage', scan.stage ?? 'Unreported'],
                  ['Legal status at scan', scan.legalStatus ?? 'Unreported'],
                  [
                    'Rank',
                    gameLabel(termLocale, 'combatRank', scan.rank, scan.rank ?? 'Unreported'),
                  ],
                  ['Faction', scan.faction ?? 'Unreported'],
                  ['Bounty at scan', credits(scan.bounty)],
                  ['Shields at scan', percent(scan.shieldPercent)],
                  ['Hull at scan', percent(scan.hullPercent)],
                  ['Subsystem at scan', scan.subsystem ?? 'Unreported'],
                  ['Subsystem health at scan', percent(scan.subsystemPercent)],
                  [
                    'Power affiliation',
                    gameLabel(termLocale, 'power', scan.power, scan.power ?? 'Unreported'),
                  ],
                  ...(data.summary.preferences.showPilotNames
                    ? [['Pilot', scan.pilot ?? 'Unreported'] as [string, ReactNode]]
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
              ['Bounties earned', credits(data.totals.bountiesEarned)],
              ['Combat bonds earned', credits(data.totals.bondsEarned)],
              ['Bounties redeemed (net)', credits(data.totals.bountiesRedeemed)],
              ['Combat bonds redeemed (net)', credits(data.totals.bondsRedeemed)],
              [
                'Pending from matched journal records (estimate)',
                credits(data.estimatedPendingCredits),
              ],
              ['Value at risk after losses', credits(data.totals.uncertainAfterLoss)],
              ['Combat missions paid', credits(data.totals.missionPayouts)],
              ['Rebuys recorded', credits(data.totals.rebuyCosts)],
              [
                'Repair, refuel and ammo expenses recorded during sessions',
                credits(data.totals.sessionExpenses),
              ],
              [
                'Recorded net cash flow',
                credits(
                  data.totals.bountiesRedeemed +
                    data.totals.bondsRedeemed +
                    data.totals.missionPayouts -
                    data.totals.rebuyCosts -
                    data.totals.sessionExpenses,
                ),
              ],
              ['Unmatched redemptions', data.totals.unmatchedRedemptions],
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
                    {transactionLabels[row.kind]} · {credits(row.credits)}
                  </strong>
                  <small>
                    {[
                      moment(row.at),
                      row.system,
                      row.faction,
                      row.brokerPercent == null ? null : `${row.brokerPercent}% broker rate`,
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
              ['Session', running ? 'Active' : 'Idle'],
              ['Started', moment(session.started)],
              ['Bounty awards', session.counts.bounty_awards ?? 0],
              ['Bond awards', session.counts.bond_awards ?? 0],
              ['PvP kills', session.counts.pvp_kills ?? 0],
              ['Attacks reported', session.counts.attacks ?? 0],
              ['Own losses', session.counts.own_losses ?? 0],
              ['Bounties earned', credits(session.counts.bounty_credits ?? 0)],
              ['Bonds earned', credits(session.counts.bond_credits ?? 0)],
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
                  ['Ended', moment(row.session.ended)],
                  ['Bounty awards', row.session.counts.bounty_awards ?? 0],
                  ['Bond awards', row.session.counts.bond_awards ?? 0],
                  ['Losses', row.session.counts.own_losses ?? 0],
                ]}
              />
            </details>
          ))}
          {data.engagements.length > 0 && (
            <details>
              <summary>{l10n('combatIntelligence.text.recentCombatEvents')}</summary>
              <ul className="tactical-combat-entries">
                {data.engagements.map((row) => {
                  const outcome =
                    row.event === 'Interdicted'
                      ? row.data.Submitted === true
                        ? 'Submitted to interdiction'
                        : row.data.Submitted === false
                          ? 'Interdiction forced a drop'
                          : 'Interdiction reported'
                      : row.event === 'Interdiction'
                        ? row.data.Success === true
                          ? 'Interdiction succeeded'
                          : row.data.Success === false
                            ? 'Interdiction attempt failed'
                            : 'Interdiction attempted'
                        : row.event === 'EscapeInterdiction'
                          ? 'Escaped interdiction'
                          : row.event === 'UnderAttack'
                            ? 'Attack reported'
                            : row.event === 'PVPKill'
                              ? 'PvP kill recorded'
                              : row.event === 'FighterDestroyed'
                                ? 'Fighter destroyed'
                                : 'Commander loss';
                  const source =
                    row.data.IsThargoid === true
                      ? 'Thargoid'
                      : row.data.IsPlayer === true
                        ? 'Player'
                        : row.data.IsPlayer === false
                          ? 'NPC'
                          : undefined;
                  return (
                    <li key={row.id}>
                      <strong>{outcome}</strong>
                      <small>
                        {[moment(row.timestamp), row.system, source, row.data.Target]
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
                  ['Ship', data.loadout.ShipName || data.loadout.Ship || 'Unreported'],
                  ['Loadout evidence', data.loadout.loadout_status ?? 'Last recorded loadout'],
                  ['Observation', moment(data.loadout.timestamp)],
                  ['Reported rebuy quote', credits(data.loadout.Rebuy)],
                ]}
              />
              <ul className="tactical-combat-entries">
                {data.loadout.Modules?.map((module) => (
                  <li key={module.Slot}>
                    <strong>{module.Slot}</strong>
                    <small>
                      {module.Item} · {percent(module.Health == null ? null : module.Health * 100)}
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
                'HUD lifecycle',
                demo ? 'Simulated replay' : (production?.lifecycle ?? 'Disconnected'),
              ],
              ['Last target observation', moment(data?.scans[0]?.at)],
              [
                'Status age',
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
                  : 'Unavailable',
              ],
              [
                'HUD processing',
                !demo && production
                  ? production.diagnostics.processingMs.toFixed(2) + ' ms'
                  : 'Unavailable',
              ],
              [
                'Target distance, own shield charge, capacitor charge',
                'Unavailable from the journal',
              ],
            ]}
          />
          {desktop && <CombatReplay />}
        </>
      )}
    </div>
  );
}
