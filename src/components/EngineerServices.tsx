import { useTranslation } from 'react-i18next';
import {
  engineerServices,
  personalEngineer,
  engineerBlueprints,
  pinnedBlueprintLabel,
} from '../lib/engineer-services';
import { engineerKey } from '../lib/engineers';
import type { EngineerPins } from '../lib/use-engineer-pins';
import { useState } from 'react';
import { Button } from './ui/button';

export function EngineerServices({ name }: { name: string }) {
  const { t: l10n } = useTranslation('engineering');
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
              <span>{s.name}</span>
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
  const [manual, setManual] = useState(false),
    [note, setNote] = useState('');
  const value = records.pins[engineerKey(name)] ?? '';
  const personal = personalEngineer(name);
  const choices = personal
    ? engineerServices(name).map((s) => ({ id: `personal:${s.name}`, label: s.name }))
    : engineerBlueprints(name).map((b) => ({
        id: b.id,
        label: `${b.module} — ${b.name} (G${b.grade})`,
      }));
  const known = choices.some((b) => b.id === value);
  const label = personal ? 'Saved upgrade (manual)' : 'Pinned blueprint (manual)';
  return (
    <div className="engineer-pin-record">
      <label className="field">
        {label}
        <select
          aria-label={l10n('engineerPinnedBlueprint.accessible.for', {
            value: reference ? 'Reference ' : '',
            value2: personal ? 'Saved upgrade' : 'Pinned blueprint',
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
          {value && !known && <option value={value}>{pinnedBlueprintLabel(value, name)}</option>}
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
              value: reference ? 'Reference ' : '',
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
          {pinnedBlueprintLabel(value, name)}
        </p>
      )}
    </div>
  );
}
