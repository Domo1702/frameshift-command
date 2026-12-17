import { useTranslation } from 'react-i18next';
import { journalSlotText } from '../../../lib/catalog';
import type { CombatIntelligenceView } from '../../../lib/generated/CombatIntelligenceView';
import { loadoutStatusKey } from '../../../lib/loadout-freshness';
import { localizedText } from '../../../lib/localized-text';
import { useModuleNames } from '../../../lib/use-module-names';
import { gameLabel, useGameTermLocale } from '../../../localization/terminology/presentation';
import { Readout } from '../HudControls';
import { useCombatText } from './use-combat-text';

type Loadout = NonNullable<CombatIntelligenceView['loadout']>;

/** The current ship's last recorded loadout: name, evidence, rebuy and the health of each module. */
export function CombatShip({ loadout }: { loadout: CombatIntelligenceView['loadout'] }) {
  const { l10n, credits, moment, unreported } = useCombatText();
  const { i18n } = useTranslation('commander');
  const termLocale = useGameTermLocale();
  const loadoutStatus = (status: string | undefined) => {
    if (status == null) return l10n('combatIntelligence.text.lastRecordedLoadout');
    const key = loadoutStatusKey(status);
    return key ? localizedText(i18n, { key }) : status;
  };
  return (
    <>
      <h3>{l10n('combatIntelligence.heading.shipIntelligence')}</h3>
      {loadout ? (
        <>
          <Readout
            values={[
              [
                l10n('combatIntelligence.label.ship'),
                loadout.ShipName ||
                  (loadout.Ship && gameLabel(termLocale, 'ship', loadout.Ship, loadout.Ship)) ||
                  unreported,
              ],
              [
                l10n('combatIntelligence.label.loadoutEvidence'),
                loadoutStatus(loadout.loadout_status),
              ],
              [l10n('combatIntelligence.label.observation'), moment(loadout.timestamp)],
              [l10n('combatIntelligence.label.rebuyQuote'), credits(loadout.Rebuy)],
            ]}
          />
          <ModuleHealth modules={loadout.Modules} />
        </>
      ) : (
        <p>{l10n('combatIntelligence.text.currentShipLoadout')}</p>
      )}
    </>
  );
}

function ModuleHealth({ modules }: { modules: Loadout['Modules'] }) {
  const { percent } = useCombatText();
  const { i18n } = useTranslation('commander');
  const moduleNames = useModuleNames();
  return (
    <ul className="tactical-combat-entries">
      {modules?.map((module) => (
        <li key={module.Slot}>
          <strong>{localizedText(i18n, journalSlotText(module.Slot))}</strong>
          <small>
            {moduleNames.label(module.Item)} ·{' '}
            {percent(module.Health == null ? null : module.Health * 100)}
          </small>
        </li>
      ))}
    </ul>
  );
}
