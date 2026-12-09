import { useTranslation } from 'react-i18next';
import {
  engineerServices,
  personalEngineer,
  engineerBlueprints,
  pinnedBlueprintLabel,
} from '../lib/engineer-services';
import { engineerKey } from '../lib/engineers';
import { engineeringName } from '../lib/catalog';
import { useEngineeringCopy } from '../lib/use-engineering-copy';
import type { EngineerPins } from '../lib/use-engineer-pins';
import { useState } from 'react';
import { Button } from './ui/button';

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
    if (pin.startsWith('manual:') || pin.startsWith('personal:')) return pinnedBlueprintLabel(pin);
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
