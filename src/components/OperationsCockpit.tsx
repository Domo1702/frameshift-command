import { useTranslation } from 'react-i18next';
import type { ParseKeys } from 'i18next';
import { useState, type ReactNode } from 'react';
import { Info, Pickaxe, Radio, RefreshCw, Settings2, Swords } from 'lucide-react';
import type { Commander } from '../lib/types';
import type { OperationKind } from '../lib/operations';
import { localizedText } from '../lib/localized-text';
import { useCockpitFormat } from '../lib/use-cockpit-text';
import { useOperationsCockpit, type OperationsCockpitState } from '../lib/use-operations-cockpit';
import { Card } from './operations/CockpitParts';
import { CockpitSettings } from './operations/CockpitSettings';
import { CombatCockpit, combatTabs, type CombatTab } from './operations/CombatCockpit';
import { MiningCockpit, MiningHistory } from './operations/MiningCockpit';
import './operations-cockpit.css';

const combatTabLabels = {
  'Live Combat': 'operationsCockpit.tab.liveCombat',
  Targets: 'operationsCockpit.tab.targets',
  Bounties: 'operationsCockpit.tab.bounties',
  History: 'operationsCockpit.tab.history',
} as const satisfies Record<CombatTab, ParseKeys<'combat'>>;

type CockpitProps = { c?: Commander | undefined; demo: boolean; kind: OperationKind };
type Telemetry = OperationsCockpitState['telemetry'];

/**
 * The live mining or combat cockpit for commander `c`: session controls, settings and the panels of `kind`.
 *
 * WHY: the page's sections in their screen order; each is its own component, and this only places them.
 */
export function OperationsCockpit({ c, demo, kind }: CockpitProps) {
  const { t: l10n } = useTranslation(['combat', 'common', 'mining']);
  const cockpit = useOperationsCockpit(c, demo, kind);
  const [tab, setTab] = useState<CombatTab>('Live Combat'),
    [settings, setSettings] = useState(false);
  const { prefs } = cockpit;
  const controls = (
    <CockpitControls
      c={c}
      kind={kind}
      cockpit={cockpit}
      settings={settings}
      toggleSettings={() => setSettings(!settings)}
    />
  );
  return (
    <div
      className={`operations-cockpit ${prefs.compact ? 'compact' : ''} ${prefs.animations ? 'animate' : ''}`}
      data-kind={kind}
    >
      <CockpitHeading kind={kind} telemetry={cockpit.telemetry} />
      {demo && (
        <p className="ops-simulation">{l10n('operationsCockpit.text.simulatedReplayNot')}</p>
      )}
      {kind === 'combat' && <CombatTabs tab={tab} setTab={setTab} />}
      {(kind !== 'combat' || tab !== 'Live Combat' || !c) && (
        <div className="ops-toolbar">{controls}</div>
      )}
      {settings && (
        <CockpitSettings
          mining={kind === 'mining'}
          prefs={prefs}
          save={(p) => void cockpit.action('settings', p)}
        />
      )}
      {cockpit.error && <p role="alert">{cockpit.error}</p>}
      <CockpitView c={c} demo={demo} kind={kind} tab={tab} controls={controls} cockpit={cockpit} />
      {kind === 'mining' && cockpit.show('history') && (
        <MiningHistory sessions={cockpit.ops.sessions} />
      )}
      <p className="ops-footnote">
        <Info size={14} />
        {l10n('operationsCockpit.text.liveMeansRecent')}
      </p>
    </div>
  );
}
/** The commander's mining or combat panels, or a prompt to select a commander. */
type ViewProps = CockpitProps & {
  tab: CombatTab;
  controls: ReactNode;
  cockpit: OperationsCockpitState;
};
function CockpitView({ c, demo, kind, tab, controls, cockpit }: ViewProps) {
  const { t: l10n } = useTranslation('combat');
  if (!c)
    return (
      <Card title={l10n('operationsCockpit.title.noCommanderSelected')}>
        <p>{l10n('operationsCockpit.text.selectCommanderConnect')}</p>
      </Card>
    );
  return kind === 'mining' ? (
    <MiningCockpit c={c} demo={demo} cockpit={cockpit} />
  ) : (
    <CombatCockpit c={c} demo={demo} tab={tab} controls={controls} cockpit={cockpit} />
  );
}
function CockpitHeading({ kind, telemetry }: { kind: OperationKind; telemetry: Telemetry }) {
  const { t: l10n, i18n } = useTranslation('combat');
  return (
    <header className="ops-heading">
      <div>
        {kind === 'mining' ? <Pickaxe size={30} /> : <Swords size={30} />}
        <h1>
          {kind === 'mining'
            ? l10n('operationsCockpit.heading.liveMining')
            : l10n('operationsCockpit.heading.combatOperations')}
        </h1>
      </div>
      <span className={`ops-connection ${telemetry.available ? 'ops-live' : 'ops-muted'}`}>
        <Radio size={14} />
        {localizedText(i18n, { key: telemetry.labelKey })}
      </span>
    </header>
  );
}
function CombatTabs({ tab, setTab }: { tab: CombatTab; setTab: (tab: CombatTab) => void }) {
  const { t: l10n } = useTranslation('combat');
  return (
    <nav className="ops-tabs" aria-label={l10n('operationsCockpit.accessible.combatViews')}>
      {combatTabs.map((name) => (
        <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>
          {l10n(combatTabLabels[name])}
        </button>
      ))}
    </nav>
  );
}
/** Start, reset and stop the session, open the settings, and where and when Status last reported. */
type ControlsProps = Omit<CockpitProps, 'demo'> & {
  cockpit: OperationsCockpitState;
  settings: boolean;
  toggleSettings: () => void;
};
function CockpitControls({ c, kind, cockpit, settings, toggleSettings }: ControlsProps) {
  const { t: l10n } = useTranslation('combat');
  const { observed } = useCockpitFormat();
  const { session, telemetry, action } = cockpit;
  const combatRunning = kind === 'combat' && !!session.started && !session.ended && !session.paused;
  return (
    <>
      <button disabled={!c || combatRunning} onClick={() => void action('start')}>
        {combatRunning
          ? l10n('operationsCockpit.action.sessionRunning')
          : l10n('operationsCockpit.action.startSession')}
      </button>
      <button disabled={!c} onClick={() => void action('reset')}>
        <RefreshCw size={14} />
        {l10n('operationsCockpit.action.resetSession')}
      </button>
      <button disabled={!c} onClick={() => void action('stop')}>
        {l10n('operationsCockpit.action.stop')}
      </button>
      <button onClick={toggleSettings} aria-expanded={settings}>
        <Settings2 size={15} />
        {l10n('operationsCockpit.action.cockpitSettings')}
      </button>
      <small>
        {c?.system?.StarSystem ?? l10n('operationsCockpit.text.systemUnavailable')} ·{' '}
        {telemetry.stamp
          ? l10n('operationsCockpit.text.status', { value: observed(telemetry.stamp) })
          : l10n('operationsCockpit.text.noStatusTimestamp')}
      </small>
    </>
  );
}
