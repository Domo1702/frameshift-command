import { useTranslation } from 'react-i18next';
import { localizedErrorText, LocalizedError } from '../../../lib/localized-text';
import type { MiningDetail, MiningProfile } from '../../../lib/tactical-hud/mining';
import { Button } from '../../ui/button';
import { Field } from '../HudControls';
import { ProfileEditor } from './MiningProfileEditor';
import type { MiningLive } from './use-mining-detail';
import { builtIn, useMiningReadout } from './use-mining-readout';

type Props = {
  details: MiningDetail['details'];
  profile: MiningProfile;
  live: Pick<MiningLive, 'busy' | 'saved' | 'control' | 'setMessage'>;
};

/** The active mining profile, its editor, profile import, and deleting or restoring profiles. */
export function MiningProfiles({ details, profile, live }: Props) {
  const { t: l10n } = useTranslation(['mining', 'common']);
  const { profileName } = useMiningReadout();
  const { busy, saved, control, setMessage } = live;
  return (
    <>
      <Field label={l10n('miningIntelligence.label.activeMiningProfile')}>
        <select
          value={details.selected}
          disabled={busy}
          onChange={(e) => void control('selectProfile', e.target.value)}
        >
          {Object.values(details.profiles).map((p) => (
            <option key={p.id} value={p.id}>
              {profileName(p)}
            </option>
          ))}
        </select>
      </Field>
      <ProfileEditor
        key={profile.id + saved}
        profile={profile}
        save={(next) => void control('saveProfile', next)}
        disabled={busy}
      />
      <ProfileImport busy={busy} control={control} setMessage={setMessage} />
      <ProfileActions profile={profile} busy={busy} control={control} />
    </>
  );
}

/** Reads a mining profile from a JSON file of at most 16 KiB; a failure shows as the screen's message. */
function ProfileImport({
  busy,
  control,
  setMessage,
}: Pick<MiningLive, 'busy' | 'control' | 'setMessage'>) {
  const { t: l10n, i18n } = useTranslation(['mining', 'common']);
  async function importProfile(file?: File) {
    if (!file) return;
    try {
      if (file.size > 16_384)
        throw new LocalizedError('mining:miningIntelligence.error.profileTooLarge');
      await control('importProfile', JSON.parse(await file.text()));
    } catch (error) {
      setMessage(localizedErrorText(i18n, error));
    }
  }
  return (
    <Field label={l10n('miningIntelligence.label.importMiningProfile')}>
      <input
        disabled={busy}
        type="file"
        accept=".json,application/json"
        onChange={(e) => {
          void importProfile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
    </Field>
  );
}

function ProfileActions({
  profile,
  busy,
  control,
}: {
  profile: MiningProfile;
  busy: boolean;
  control: MiningLive['control'];
}) {
  const { t: l10n } = useTranslation(['mining', 'common']);
  return (
    <div className="tactical-hud-actions">
      {!builtIn.includes(profile.id) && (
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => void control('deleteProfile', profile.id)}
        >
          {l10n('miningIntelligence.action.deleteCustomProfile')}
        </Button>
      )}
      <Button variant="outline" disabled={busy} onClick={() => void control('restoreProfiles')}>
        {l10n('miningIntelligence.action.restoreBuiltDefaults')}
      </Button>
    </div>
  );
}
