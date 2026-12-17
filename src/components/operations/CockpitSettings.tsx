import { useTranslation } from 'react-i18next';
import type { CockpitPreferences } from '../../lib/operations';

type SettingsProps = { prefs: CockpitPreferences; save: (p: CockpitPreferences) => void };

/** The cockpit's settings: alerts and display options, mining collector figures, and which panels show. */
export function CockpitSettings({
  prefs,
  save,
  mining = false,
}: SettingsProps & { mining?: boolean }) {
  const { t: l10n } = useTranslation(['combat', 'dashboard']);
  return (
    <fieldset className="ops-preferences">
      <legend>{l10n('preferences.text.cockpitPreferences')}</legend>
      <CockpitOptions prefs={prefs} save={save} />
      <label>
        {l10n('preferences.text.recentHistory')}{' '}
        <select
          value={prefs.retention}
          onChange={(e) => save({ ...prefs, retention: Number(e.target.value) })}
        >
          {[25, 50, 100, 200].map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      {mining && <CollectorSettings prefs={prefs} save={save} />}
      <PanelToggles prefs={prefs} save={save} />
      <p>{l10n('preferences.text.speechAlsoRequires')}</p>
    </fieldset>
  );
}
/** The on/off cockpit options: auto start, alerts, compact display, animations and value estimates. */
function CockpitOptions({ prefs, save }: SettingsProps) {
  const { t: l10n } = useTranslation('combat');
  return (
    <>
      {(
        [
          ['auto_start', 'preferences.option.autoStart'],
          ['notifications', 'preferences.option.notifications'],
          ['speech', 'preferences.option.speech'],
          ['compact', 'preferences.option.compact'],
          ['animations', 'preferences.option.animations'],
          ['estimates', 'preferences.option.estimates'],
        ] as const
      ).map(([key, labelKey]) => (
        <label key={key}>
          <input
            type="checkbox"
            checked={prefs[key]}
            onChange={(e) => save({ ...prefs, [key]: e.target.checked })}
          />
          {l10n(labelKey)}
        </label>
      ))}
    </>
  );
}
/** The commander's collector limpet capacity and lifetime, for the active collector estimate. */
function CollectorSettings({ prefs, save }: SettingsProps) {
  const { t: l10n } = useTranslation('combat');
  return (
    <>
      <label>
        {l10n('preferences.text.totalCollectorCapacity')}
        <input
          type="number"
          min="1"
          max="128"
          value={prefs.collector_capacity ?? ''}
          onChange={(e) =>
            save({
              ...prefs,
              collector_capacity: e.target.value ? Number(e.target.value) : null,
            })
          }
        />
      </label>
      <label>
        {l10n('preferences.text.collectorLifetimeOverride')}
        <input
          type="number"
          min="1"
          max="3600"
          value={prefs.collector_lifetime ?? ''}
          onChange={(e) =>
            save({
              ...prefs,
              collector_lifetime: e.target.value ? Number(e.target.value) : null,
            })
          }
        />
      </label>
    </>
  );
}
/** Which of the optional panels the cockpit shows. */
function PanelToggles({ prefs, save }: SettingsProps) {
  const { t: l10n } = useTranslation(['combat', 'dashboard']);
  return (
    <>
      {(['loadout', 'activity', 'cargo', 'history'] as const).map((key) => (
        <label key={key}>
          <input
            type="checkbox"
            checked={!prefs.hidden.includes(key)}
            onChange={(e) =>
              save({
                ...prefs,
                hidden: e.target.checked
                  ? prefs.hidden.filter((k) => k !== key)
                  : [...prefs.hidden, key],
              })
            }
          />
          {l10n(`dashboard:opsTerms.showPanel.${key}`)}
        </label>
      ))}
    </>
  );
}
