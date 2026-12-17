import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { canSaveLayoutProfile, importedSettings } from '../../../lib/tactical-hud/settings';
import { useHud } from '../../../lib/tactical-hud/store';

/**
 * The layout profile form and settings import. It lives with the settings page, not the Layout editor tab, so what
 * the commander typed survives a visit to another tab.
 */
export function useLayoutProfiles() {
  const { t: l10n } = useTranslation('overlay');
  const config = useHud((state) => state.config);
  const update = useHud((state) => state.update);
  const [profileName, setProfileName] = useState('');
  const [profile, setProfile] = useState('');
  const [importMessage, setImportMessage] = useState('');
  const name = profileName.trim();
  async function importSettings(file: File | undefined) {
    if (!file) return;
    try {
      if (file.size > 32768) throw Error();
      const imported = importedSettings(JSON.parse(await file.text()));
      if (!imported) throw Error();
      update((current) => ({ ...imported, enabled: current.enabled }));
      setImportMessage(l10n('tacticalHudSettings.message.settingsImported'));
    } catch {
      setImportMessage(l10n('tacticalHudSettings.message.importRequirements'));
    }
  }
  function saveCurrent() {
    update((c) => ({ ...c, profiles: { ...c.profiles, [name]: c.layouts } }));
    setProfile(name);
  }
  const loadSelected = () => update((c) => ({ ...c, layouts: c.profiles[profile] ?? c.layouts }));
  return {
    profileName,
    setProfileName,
    profile,
    setProfile,
    importMessage,
    importSettings,
    canSave: canSaveLayoutProfile(config, name),
    saveCurrent,
    loadSelected,
  };
}

export type LayoutProfiles = ReturnType<typeof useLayoutProfiles>;
