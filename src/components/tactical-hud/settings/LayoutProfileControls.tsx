import { useTranslation } from 'react-i18next';
import { useHud } from '../../../lib/tactical-hud/store';
import { Button } from '../../ui/button';
import { Field } from '../HudControls';
import type { LayoutProfiles } from './use-layout-profiles';

/** Saving and loading named sets of layouts, and importing HUD settings from a file. */
export function LayoutProfileControls({ profiles }: { profiles: LayoutProfiles }) {
  const { t: l10n } = useTranslation('overlay');
  const { profileName, setProfileName, canSave, saveCurrent, importMessage, importSettings } =
    profiles;
  return (
    <>
      <h3>{l10n('tacticalHudSettings.heading.layoutProfiles')}</h3>
      <Field label={l10n('tacticalHudSettings.label.profileName')}>
        <input
          value={profileName}
          maxLength={24}
          placeholder={l10n('tacticalHudSettings.placeholder.eGUltrawide')}
          onChange={(e) => setProfileName(e.target.value)}
        />
      </Field>
      <Button variant="outline" size="sm" disabled={!canSave} onClick={saveCurrent}>
        {l10n('tacticalHudSettings.action.saveCurrentLayouts')}
      </Button>
      <SavedProfiles profiles={profiles} />
      <Field label={l10n('tacticalHudSettings.label.importHudSettings')}>
        <input
          type="file"
          accept=".json,application/json"
          onChange={(e) => {
            void importSettings(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </Field>
      {importMessage && <small role="status">{importMessage}</small>}
    </>
  );
}

function SavedProfiles({ profiles }: { profiles: LayoutProfiles }) {
  const { t: l10n } = useTranslation('overlay');
  const saved = useHud((state) => state.config.profiles);
  const { profile, setProfile, loadSelected } = profiles;
  if (Object.keys(saved).length === 0) return null;
  return (
    <>
      <Field label={l10n('tacticalHudSettings.label.savedProfile')}>
        <select value={profile} onChange={(e) => setProfile(e.target.value)}>
          <option value="">{l10n('tacticalHudSettings.option.chooseProfile')}</option>
          {Object.keys(saved).map((item) => (
            <option key={item}>{item}</option>
          ))}
        </select>
      </Field>
      <Button
        variant="outline"
        size="sm"
        disabled={!Object.hasOwn(saved, profile)}
        onClick={loadSelected}
      >
        {l10n('tacticalHudSettings.action.loadLayouts')}
      </Button>
    </>
  );
}
