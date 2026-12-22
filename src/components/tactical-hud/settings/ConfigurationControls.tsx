import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { isOneOf } from '../../../lib/closed-sets';
import { defaults, hotkeys } from '../../../lib/tactical-hud/model';
import { resetHudPosition } from '../../../lib/tactical-hud/settings';
import { useHud } from '../../../lib/tactical-hud/store';
import { Button } from '../../ui/button';
import { Field, Toggle } from '../HudControls';

export function ConfigurationControls({ openEditor }: { openEditor: () => void }) {
  const { t } = useTranslation('overlay');
  const config = useHud((state) => state.config);
  const active = useHud((state) => state.configuration !== null);
  const ready = useHud((state) => state.ready);
  const busy = useHud((state) => state.busy);
  const emergency = useHud((state) => state.status.emergency);
  const update = useHud((state) => state.update);
  const begin = useHud((state) => state.beginConfiguration);
  const finish = useHud((state) => state.finishConfiguration);
  useConfigurationShortcut(openEditor);
  return (
    <section className="tactical-hud-configuration" aria-label={t('hudConfiguration.heading')}>
      <div className="tactical-hud-configuration-heading">
        <h3>{t('hudConfiguration.heading')}</h3>
        {active && <span role="status">{t('hudConfiguration.active')}</span>}
      </div>
      <p className="tactical-hud-note">
        {t(active ? 'hudConfiguration.editing' : 'hudConfiguration.description')}
      </p>
      <div className="tactical-hud-actions">
        {active ? (
          <>
            <Button size="sm" disabled={busy} onClick={() => void finish(true)}>
              {t('hudConfiguration.save')}
            </Button>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void finish(false)}>
              {t('hudConfiguration.cancel')}
            </Button>
          </>
        ) : (
          <Button
            size="sm"
            disabled={!ready || busy || emergency}
            onClick={() => {
              begin();
              openEditor();
            }}
          >
            {t('hudConfiguration.enter')}
          </Button>
        )}
        <Button
          size="sm"
          variant="outline"
          disabled={!ready || busy}
          onClick={() => update(resetHudPosition)}
        >
          {t('hudConfiguration.resetPosition')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={!ready || busy}
          onClick={() => update(defaults)}
        >
          {t('hudConfiguration.resetDefaults')}
        </Button>
      </div>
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
              <option
                key={binding}
                value={binding}
                disabled={!!binding && binding === config.hotkey}
              >
                {binding || t('tacticalHudSettings.option.unassigned')}
              </option>
            ))}
          </select>
        </Field>
      </div>
    </section>
  );
}

function useConfigurationShortcut(openEditor: () => void) {
  useEffect(() => {
    const keydown = (event: KeyboardEvent) => {
      const state = useHud.getState();
      const binding = state.config.configurationHotkey;
      const shortcut =
        !!binding &&
        binding !== state.config.hotkey &&
        event.ctrlKey &&
        event.shiftKey &&
        !event.altKey &&
        !event.metaKey &&
        binding === 'Ctrl+Shift+' + event.key;
      if (event.repeat || (!shortcut && !(state.configuration && event.key === 'Escape'))) return;
      event.preventDefault();
      if (state.configuration) void state.finishConfiguration(false);
      else {
        state.beginConfiguration();
        if (useHud.getState().configuration) openEditor();
      }
    };
    window.addEventListener('keydown', keydown);
    return () => window.removeEventListener('keydown', keydown);
  }, [openEditor]);
  // WHY: navigating away from HUD Settings must release the temporary desktop override.
  useEffect(
    () => () => {
      void useHud.getState().finishConfiguration(false);
    },
    [],
  );
}
