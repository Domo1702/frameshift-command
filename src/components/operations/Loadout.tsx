import { useTranslation } from 'react-i18next';
import { Shield, Swords, Wrench } from 'lucide-react';
import type { Commander } from '../../lib/types';
import { shipOperational } from '../../lib/operations';
import { engineeringName, journalSlotText } from '../../lib/catalog';
import { localizedText } from '../../lib/localized-text';
import { useModuleNames } from '../../lib/use-module-names';
import type { ModuleNames } from '../../lib/module-names';
import { CombatShipArt } from '../CombatShipArt';
import { Card } from './CockpitParts';

type LoadoutModule = ReturnType<typeof shipOperational>['modules'][number];

/** The current ship's configured mining tools, or its weapons and utilities. */
export function Loadout({ c, mining = false }: { c?: Commander | undefined; mining?: boolean }) {
  const { t: l10n } = useTranslation('combat');
  const names = useModuleNames();
  const info = shipOperational(c, names.label),
    rows = info.modules.filter((m) => (mining ? m.mining : m.combat));
  return (
    <Card
      title={
        mining
          ? l10n('loadout.title.miningLoadoutConfigured')
          : l10n('loadout.title.weaponUtilityLoadout')
      }
      icon={Wrench}
      className={`ops-loadout ${mining ? '' : 'ops-loadout-combat'}`}
      detail={!mining ? <small>{l10n('loadout.text.configuredLoadout')}</small> : undefined}
    >
      <div className={mining ? undefined : 'ops-loadout-layout'}>
        {!mining && (
          <figure className="ops-loadout-hull">
            <CombatShipArt symbol={info.ship?.Ship ?? ''} schematic />
            <figcaption>{l10n('loadout.text.illustrativeHullSchematic')}</figcaption>
          </figure>
        )}
        <LoadoutRows rows={rows} mining={mining} blueprint={names.blueprint} />
      </div>
      <small className="ops-muted">
        {info.stale
          ? l10n('loadout.text.loadoutChangedCached')
          : l10n('loadout.text.lastRecordedConfiguration')}
        {l10n('loadout.text.notFiringAmmunition')}
      </small>
    </Card>
  );
}
type RowsProps = { mining: boolean; blueprint: ModuleNames['blueprint'] };
function LoadoutRows({ rows, mining, blueprint }: RowsProps & { rows: LoadoutModule[] }) {
  const { t: l10n } = useTranslation('combat');
  return (
    <div className="ops-scroll">
      {rows.map((m, i) => (
        <LoadoutRow key={`${m.slot}:${i}`} module={m} mining={mining} blueprint={blueprint} />
      ))}
      {!rows.length && (
        <p>
          {l10n('loadout.text.noRecorded')}
          {mining
            ? l10n('loadout.text.miningToolsControllers')
            : l10n('loadout.text.weaponsUtilities')}
          .
        </p>
      )}
    </div>
  );
}
function LoadoutRow({ module: m, mining, blueprint }: RowsProps & { module: LoadoutModule }) {
  const { t: l10n, i18n } = useTranslation('combat');
  return (
    <div className="ops-loadout-row">
      {mining ? (
        <Wrench size={14} />
      ) : /shield|chaff|heatsink|pointdefence|ecm/i.test(m.record.Item) ? (
        <Shield size={22} />
      ) : (
        <Swords size={22} />
      )}
      <div>
        <b>{m.name}</b>
        <small>
          {localizedText(i18n, journalSlotText(m.record.Slot))}
          {m.engineering && ` · ${blueprint(m.engineering, engineeringName(m.engineering))}`}
        </small>
      </div>
      <span>{m.enabled ? l10n('loadout.text.enabled') : l10n('loadout.text.disabled')}</span>
    </div>
  );
}
