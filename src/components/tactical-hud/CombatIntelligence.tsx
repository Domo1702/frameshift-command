import type { ParseKeys } from 'i18next';
import { useState } from 'react';
import { operationsControl } from '../../lib/operations-control';
import {
  combatControl,
  reconcileCombatProgress,
  saveCombatPreferences,
} from '../../lib/tactical-hud/client';
import { Button } from '../ui/button';
import { CombatDiagnostics } from './combat/CombatDiagnostics';
import { CombatLedger } from './combat/CombatLedger';
import { CombatMissions } from './combat/CombatMissions';
import { CombatOverview } from './combat/CombatOverview';
import { Profiles } from './combat/CombatProfiles';
import { CombatSessions } from './combat/CombatSessions';
import { CombatShip } from './combat/CombatShip';
import { CombatTargets } from './combat/CombatTargets';
import { useCombatDetail, type CombatLive } from './combat/use-combat-detail';
import { useCombatText } from './combat/use-combat-text';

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
type Tab = (typeof tabs)[number];
const tabLabels = {
  Overview: 'combatIntelligence.tab.overview',
  'Target history': 'combatIntelligence.tab.targetHistory',
  Missions: 'combatIntelligence.tab.missions',
  'Reward ledger': 'combatIntelligence.tab.rewardLedger',
  Sessions: 'combatIntelligence.tab.sessions',
  Ship: 'combatIntelligence.tab.ship',
  Profiles: 'combatIntelligence.tab.profiles',
  Diagnostics: 'combatIntelligence.tab.diagnostics',
} as const satisfies Record<Tab, ParseKeys<'combat'>>;

export function CombatIntelligence({ openLayout }: { openLayout: () => void }) {
  const { l10n } = useCombatText();
  const [tab, setTab] = useState<Tab>('Overview');
  // The ledger filter belongs to the screen, not the tab, so it survives a visit to another tab.
  const [ledgerFilter, setLedgerFilter] = useState('all');
  const live = useCombatDetail();
  const { query, data, demo, message } = live;
  return (
    <div className="tactical-combat-intel">
      <div className="tactical-hud-actions">
        <Button variant="outline" size="sm" onClick={openLayout}>
          {l10n('combatIntelligence.action.adjustCombatHud')}
        </Button>
      </div>
      <CombatTabs tab={tab} choose={setTab} />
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
      <TabContent
        tab={tab}
        live={live}
        ledgerFilter={ledgerFilter}
        setLedgerFilter={setLedgerFilter}
      />
    </div>
  );
}

function CombatTabs({ tab, choose }: { tab: Tab; choose: (tab: Tab) => void }) {
  const { l10n } = useCombatText();
  return (
    <nav
      className="tactical-hud-tabs"
      aria-label={l10n('combatIntelligence.accessible.combatIntelligenceViews')}
    >
      {tabs.map((section) => (
        <button
          key={section}
          type="button"
          aria-pressed={section === tab}
          onClick={() => choose(section)}
        >
          {l10n(tabLabels[section])}
        </button>
      ))}
    </nav>
  );
}

function TabContent({
  tab,
  live,
  ledgerFilter,
  setLedgerFilter,
}: {
  tab: Tab;
  live: CombatLive;
  ledgerFilter: string;
  setLedgerFilter: (filter: string) => void;
}) {
  const { data, demo, busy, action, value } = live;
  if (tab === 'Diagnostics') return <CombatDiagnostics data={data} demo={demo} />;
  if (!data) return null;
  const session = data.summary.session;
  switch (tab) {
    case 'Overview':
      return <CombatOverview data={data} value={value} />;
    case 'Target history':
      return <CombatTargets data={data} />;
    case 'Missions':
      return (
        <CombatMissions
          data={data}
          reconcile={
            busy
              ? undefined
              : (missionId, count) =>
                  void action((info) => reconcileCombatProgress(info.scope, demo, missionId, count))
          }
        />
      );
    case 'Reward ledger':
      return <CombatLedger data={data} filter={ledgerFilter} setFilter={setLedgerFilter} />;
    case 'Sessions':
      return (
        session && (
          <CombatSessions
            data={data}
            session={session}
            running={Boolean(session.started && !session.ended && !session.paused)}
            busy={busy}
            act={(request) =>
              void action((info) => operationsControl(info.scope, demo, 'combat', request))
            }
          />
        )
      );
    case 'Ship':
      return <CombatShip loadout={data.loadout} />;
    case 'Profiles':
      return (
        <Profiles
          key={data.scope + JSON.stringify(data.summary.preferences)}
          initial={data.summary.preferences}
          saved={data.savedProfiles}
          manage={(change) => void action((info) => combatControl(info.scope, demo, change))}
          busy={busy}
          save={(prefs) => void action((info) => saveCombatPreferences(info.scope, demo, prefs))}
        />
      );
  }
}
