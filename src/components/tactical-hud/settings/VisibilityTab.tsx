import { useTranslation } from 'react-i18next';
import { EyeOff } from 'lucide-react';
import { contexts, hotkeys } from '../../../lib/tactical-hud/model';
import { useHud } from '../../../lib/tactical-hud/store';
import { Button } from '../../ui/button';
import { Field, Toggle } from '../HudControls';
import { useSetConfig } from './use-set-config';

/** Where the HUD hides itself automatically, and the emergency hide shortcut and controls. */
export function VisibilityTab() {
  const { t: l10n } = useTranslation('overlay');
  const config = useHud((state) => state.config);
  const status = useHud((state) => state.status);
  const update = useHud((state) => state.update);
  const set = useSetConfig();
  return (
    <>
      <h3>{l10n('tacticalHudSettings.heading.automaticSuppression')}</h3>
      {contexts.map((context) => (
        <Toggle
          key={context}
          label={l10n(`hudTerms.visibility.${context}`)}
          checked={config.visibility[context]}
          change={(value) =>
            update((c) => ({ ...c, visibility: { ...c.visibility, [context]: value } }))
          }
        />
      ))}
      <p className="tactical-hud-note">
        {l10n('tacticalHudSettings.text.minimisedWindowsUnknown')}
      </p>
      <Field label={l10n('tacticalHudSettings.label.emergencyHideShortcut')}>
        <select value={config.hotkey} onChange={(e) => set('hotkey', e.target.value)}>
          {hotkeys.map((binding) => (
            <option key={binding} value={binding}>
              {binding || l10n('tacticalHudSettings.option.unassigned')}
            </option>
          ))}
        </select>
      </Field>
      {config.hotkey && status.connection === 'Connected' && !status.hotkeyReady && (
        <small role="status">{l10n('tacticalHudSettings.text.shortcutUnavailableAlready')}</small>
      )}
      <EmergencyActions />
    </>
  );
}

function EmergencyActions() {
  const { t: l10n } = useTranslation('overlay');
  const emergency = useHud((state) => state.status.emergency);
  const action = useHud((state) => state.action);
  return (
    <div className="tactical-hud-actions">
      <Button variant="outline" size="sm" onClick={() => void action('hide')}>
        <EyeOff size={14} />
        {l10n('tacticalHudSettings.action.emergencyHide')}
      </Button>
      <Button
        variant="outline"
        size="sm"
        disabled={!emergency}
        onClick={() => void action('resume')}
      >
        {l10n('tacticalHudSettings.action.resumeEligible')}
      </Button>
    </div>
  );
}
