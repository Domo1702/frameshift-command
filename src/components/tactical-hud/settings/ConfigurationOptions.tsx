import { isOneOf } from '../../../lib/closed-sets';
import { hotkeys } from '../../../lib/tactical-hud/model';
import { useHud } from '../../../lib/tactical-hud/store';
import { Field, Toggle } from '../HudControls';
import { useTranslation } from 'react-i18next';

export function ConfigurationOptions() {
  const { t } = useTranslation('overlay');
  const config = useHud((state) => state.config);
  const update = useHud((state) => state.update);

  return (
    <div className="tactical-hud-configuration-options">
      <Field label={t('hudConfiguration.monitor')}>
        <input
          type="number"
          min="-1"
          max="31"
          value={config.monitor}
          onChange={(event) => {
            const monitor = event.target.valueAsNumber;
            if (Number.isFinite(monitor)) update((current) => ({ ...current, monitor }));
          }}
        />
      </Field>
      <Toggle
        label={t('hudConfiguration.pin')}
        checked={!config.visibility.inactive}
        change={(pin) =>
          update((current) => ({
            ...current,
            visibility: { ...current.visibility, inactive: !pin },
          }))
        }
      />
      <Field label={t('hudConfiguration.shortcut')}>
        <select
          value={config.configurationHotkey}
          onChange={(event) => {
            const binding = event.target.value;
            if (isOneOf(hotkeys, binding))
              update((current) => ({ ...current, configurationHotkey: binding }));
          }}
        >
          {hotkeys.map((binding) => (
            <option key={binding} value={binding} disabled={!!binding && binding === config.hotkey}>
              {binding || t('tacticalHudSettings.option.unassigned')}
            </option>
          ))}
        </select>
      </Field>
    </div>
  );
}
