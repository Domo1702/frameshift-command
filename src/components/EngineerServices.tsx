import { useTranslation } from 'react-i18next';
import { formatNumber } from '../lib/utils';
import {
  engineerServices,
  personalEngineer,
  engineerBlueprints,
  pinnedBlueprintLabel,
} from '../lib/engineer-services';
import { engineerKey } from '../lib/engineers';
import { engineeringName } from '../lib/catalog';
import { engineeringTypeModule, type PlannerValue } from '../lib/engineer-planner';
import type { EngineerAccess } from '../lib/generated/EngineerAccess';
import { useModuleNames } from '../lib/module-names';
import { localizedText } from '../lib/localized-text';
import { englishLocale } from '../localization/locale-registry';
import {
  gameLabel,
  miningGameLabel,
  useGameTermLocale,
} from '../localization/terminology/presentation';
import type { EngineerPins } from '../lib/use-engineer-pins';
import { useMemo, useState } from 'react';
import { Button } from './ui/button';

const progressKeys = {
  Known: 'status.progress.known',
  Invited: 'status.progress.invited',
  Acquainted: 'status.progress.acquainted',
  Unlocked: 'status.progress.unlocked',
  Barred: 'status.progress.barred',
  Unknown: 'status.progress.unknown',
} as const satisfies Record<EngineerAccess, string>;

/**
 * The engineering screens' words in the display language: planner copy with the game terms in it, an engineering
 * type the reference names (`Frame Shift Drive`) by its game name, and an engineer's recorded access.
 */
export function useEngineeringCopy() {
  const { t: l10n, i18n } = useTranslation('engineering');
  const locale = useGameTermLocale();
  const names = useModuleNames();
  return useMemo(() => {
    const english = locale === englishLocale;
    function text(value: PlannerValue): string {
      if (typeof value !== 'object') return String(value);
      if ('key' in value)
        return localizedText(i18n, {
          key: value.key,
          values: Object.fromEntries(
            Object.entries(value.values ?? {}).map(([k, v]) => [k, text(v)]),
          ),
        });
      if ('good' in value) {
        if (english) return value.good;
        return value.material
          ? gameLabel(locale, 'material', value.id, value.good)
          : miningGameLabel(locale, value.id, value.good);
      }
      if ('blueprint' in value) return names.blueprint(value.blueprint, value.english);
      if ('number' in value) return formatNumber(value.number);
      return english
        ? value.combatRank
        : gameLabel(locale, 'combatRank', value.combatRank, value.combatRank);
    }
    const type = (name: string) => {
      const module = engineeringTypeModule(name);
      if (module) return names.name(module);
      // Armour is no module kind; the specialty word names it.
      return name === 'Armour' ? l10n('engineerReference.specialty.bh') : name;
    };
    const progress = (status: string) =>
      Object.hasOwn(progressKeys, status)
        ? l10n(progressKeys[status as keyof typeof progressKeys])
        : l10n(progressKeys.Unknown);
    return { text, type, progress, blueprint: names.blueprint, experimental: names.experimental };
  }, [i18n, l10n, locale, names]);
}

/** The blueprint a pin names: `frame shift drive:FSD_LongRange` pins `FSD_LongRange`; older pins name it alone. */
const blueprintOf = (pin: string) => pin.slice(pin.indexOf(':') + 1);

export function EngineerServices({ name }: { name: string }) {
  const { t: l10n } = useTranslation('engineering');
  const copy = useEngineeringCopy();
  const services = engineerServices(name);
  return (
    <section
      className="engineer-services"
      aria-label={l10n('engineerServices.accessible.engineeringTypesFor', { name })}
    >
      <h4>
        {personalEngineer(name)
          ? l10n('engineerServices.heading.suitWeaponUpgrades')
          : l10n('engineerServices.heading.engineeringTypes')}
      </h4>
      {services.length ? (
        <ul className="engineer-service-tags">
          {services.map((s) => (
            <li key={s.name}>
              <span>{copy.type(s.name)}</span>
              {s.grade != null && <strong>G{s.grade}</strong>}
            </li>
          ))}
        </ul>
      ) : (
        <p className="subtle">{l10n('engineerServices.text.engineeringTypesNot')}</p>
      )}
    </section>
  );
}

export function EngineerPinnedBlueprint({
  name,
  records,
  reference = false,
}: {
  name: string;
  records: EngineerPins;
  reference?: boolean;
}) {
  const { t: l10n } = useTranslation(['engineering', 'common']);
  const copy = useEngineeringCopy();
  const [manual, setManual] = useState(false),
    [note, setNote] = useState('');
  const value = records.pins[engineerKey(name)] ?? '';
  const personal = personalEngineer(name);
  const choices = personal
    ? engineerServices(name).map((s) => ({ id: `personal:${s.name}`, label: s.name }))
    : engineerBlueprints(name).map((b) => ({
        id: b.id,
        label: `${copy.type(b.module)} — ${copy.blueprint(b.blueprint, b.name)} (G${b.grade})`,
      }));
  const known = choices.some((b) => b.id === value);
  // The pin's label as `pinnedBlueprintLabel` gives it, with the module type and blueprint in the display language.
  const pinLabel = (pin: string) => {
    if (pin.startsWith('manual:') || pin.startsWith('personal:'))
      return pinnedBlueprintLabel(pin, name);
    const match = engineerBlueprints(name).find((b) => b.id === pin);
    return match
      ? `${copy.type(match.module)} — ${copy.blueprint(match.blueprint, match.name)}`
      : l10n('engineerPinnedBlueprint.text.moduleNotRecorded', {
          blueprint: copy.blueprint(blueprintOf(pin), engineeringName(blueprintOf(pin))),
        });
  };
  const label = personal
    ? l10n('engineerPinnedBlueprint.text.savedManual')
    : l10n('engineerPinnedBlueprint.text.pinnedManual');
  return (
    <div className="engineer-pin-record">
      <label className="field">
        {label}
        <select
          aria-label={l10n('engineerPinnedBlueprint.accessible.for', {
            value: reference ? l10n('engineerPinnedBlueprint.text.reference') : '',
            value2: personal
              ? l10n('engineerPinnedBlueprint.text.savedUpgrade')
              : l10n('engineerPinnedBlueprint.text.pinnedBlueprint'),
            name,
          })}
          disabled={!records.ready || records.saving}
          value={manual ? '__manual' : value}
          onChange={(e) => {
            if (e.target.value === '__manual') {
              setManual(true);
              setNote(value.startsWith('manual:') ? value.slice(7) : '');
            } else {
              setManual(false);
              void records.pin(name, e.target.value);
            }
          }}
        >
          <option value="">{l10n('engineerPinnedBlueprint.option.noneRecorded')}</option>
          {value && !known && <option value={value}>{pinLabel(value)}</option>}
          {choices.map((b) => (
            <option key={b.id} value={b.id}>
              {b.label}
            </option>
          ))}
          <option value="__manual">
            {l10n('engineerPinnedBlueprint.option.otherEnterManually')}
          </option>
        </select>
      </label>
      {manual && (
        <form
          className="engineer-manual-pin"
          onSubmit={(e) => {
            e.preventDefault();
            if (note.trim())
              void records.pin(name, `manual:${note.trim()}`).then((saved) => {
                if (saved) setManual(false);
              });
          }}
        >
          <input
            aria-label={l10n('engineerPinnedBlueprint.accessible.manualBlueprintFor', {
              value: reference ? l10n('engineerPinnedBlueprint.text.reference') : '',
              name,
            })}
            value={note}
            maxLength={160}
            onChange={(e) => setNote(e.target.value)}
            placeholder={l10n('engineerPinnedBlueprint.placeholder.moduleBlueprintName')}
            disabled={records.saving}
          />
          <Button
            type="submit"
            size="sm"
            disabled={!note.trim() || !records.ready || records.saving}
          >
            {l10n('common:actions.save')}
          </Button>
        </form>
      )}
      {value && (
        <p className="engineer-pin-current">
          <strong>
            {personal
              ? l10n('engineerPinnedBlueprint.text.savedUpgrade')
              : l10n('engineerPinnedBlueprint.text.pinned')}
            :
          </strong>{' '}
          {pinLabel(value)}
        </p>
      )}
    </div>
  );
}
