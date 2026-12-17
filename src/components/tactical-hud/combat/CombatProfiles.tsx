import type { ParseKeys } from 'i18next';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { isOneOf, keysOf } from '../../../lib/closed-sets';
import type { CombatChange } from '../../../lib/generated/CombatChange';
import type { CombatIntelligenceView } from '../../../lib/generated/CombatIntelligenceView';
import type { CombatPreferences } from '../../../lib/generated/CombatPreferences';
import type { CombatProfile } from '../../../lib/generated/CombatProfile';
import { withCombatProfile } from '../../../lib/tactical-hud/combat';
import { Button } from '../../ui/button';

const profileLabels = {
  balanced: 'profiles.option.balanced',
  defensive: 'profiles.option.defensive',
  bountyHunting: 'profiles.option.bountyHunting',
  conflictZone: 'profiles.option.conflictZone',
  mission: 'profiles.option.mission',
} as const satisfies Record<CombatProfile, ParseKeys<'combat'>>;
const profiles = keysOf(profileLabels);
const olderScans = ['showStaleScan', 'profiles.text.showOlderScans'] as const;
const shownDetails = [
  ['showTargetCondition', 'profiles.text.showTargetCondition'],
  ['showReportedBounty', 'profiles.text.showReportedBounty'],
  ['showPips', 'profiles.text.showPips'],
  ['showWing', 'profiles.text.showWing'],
] as const;
const stripAndNames = [
  ['showMissionStrip', 'profiles.text.showMissionSession'],
  ['showPilotNames', 'profiles.text.showPilotNames'],
] as const;
const thresholds = [
  ['hullWarningPercent', 'profiles.text.hullWarningPercent', 25, 100],
  ['missionExpiryMinutes', 'profiles.text.missionExpiryMinutes', 0, 1440],
  ['highValueAward', 'profiles.text.highValueAward', 0, 100_000_000],
] as const;

type Values = { values: CombatPreferences; change: (values: CombatPreferences) => void };

/** The combat HUD preferences, saved as the current profile or under a name, and the saved profiles. */
export function Profiles({
  initial,
  save,
  saved,
  manage,
  busy,
}: {
  initial: CombatPreferences;
  save: (prefs: CombatPreferences) => void;
  saved: CombatIntelligenceView['savedProfiles'];
  manage: (change: CombatChange) => void;
  busy: boolean;
}) {
  const { t: l10n } = useTranslation(['combat', 'common']);
  const [values, setValues] = useState(initial);
  const [name, setName] = useState('');
  return (
    <form
      className="tactical-combat-fields"
      onSubmit={(event) => {
        event.preventDefault();
        save(values);
      }}
    >
      <ProfileFields values={values} change={setValues} />
      <Button type="submit" size="sm" disabled={busy}>
        {l10n('profiles.action.saveCombatProfile')}
      </Button>
      <label className="tactical-hud-field">
        <span>{l10n('profiles.text.savedProfileName')}</span>
        <input value={name} onChange={(event) => setName(event.target.value)} maxLength={40} />
      </label>
      <div className="tactical-hud-actions">
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy || !name.trim()}
          onClick={() => manage({ action: 'saveProfile', name, preferences: values })}
        >
          {l10n('profiles.action.saveUnderName')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={busy}
          onClick={() => manage({ action: 'resetProfile' })}
        >
          {l10n('profiles.action.restoreDefaultSettings')}
        </Button>
      </div>
      <SavedProfiles saved={saved} manage={manage} busy={busy} choose={setName} />
    </form>
  );
}

function ProfileFields({ values, change }: Values) {
  const { t: l10n } = useTranslation(['combat', 'common']);
  return (
    <>
      <ProfileChoice values={values} change={change} />
      <Check values={values} change={change} field={olderScans[0]} label={olderScans[1]} />
      {shownDetails.map(([field, label]) => (
        <Check key={field} values={values} change={change} field={field} label={label} />
      ))}
      {thresholds.map(([field, label, min, max]) => (
        <label key={field} className="tactical-hud-field">
          <span>{l10n(label)}</span>
          <input
            type="number"
            min={min}
            max={max}
            required
            value={values[field]}
            onChange={(event) => change({ ...values, [field]: Number(event.target.value) })}
          />
        </label>
      ))}
      {stripAndNames.map(([field, label]) => (
        <Check key={field} values={values} change={change} field={field} label={label} />
      ))}
    </>
  );
}

function ProfileChoice({ values, change }: Values) {
  const { t: l10n } = useTranslation(['combat', 'common']);
  return (
    <>
      <label className="tactical-hud-field">
        <span>{l10n('profiles.text.combatProfile')}</span>
        <select
          value={values.profile}
          onChange={(event) => {
            const profile = event.target.value;
            if (isOneOf(profiles, profile)) change(withCombatProfile(values, profile));
          }}
        >
          {profiles.map((profile) => (
            <option key={profile} value={profile}>
              {l10n(profileLabels[profile])}
            </option>
          ))}
        </select>
      </label>
      <label className="tactical-hud-field">
        <span>{l10n('profiles.text.freshScanWindow')}</span>
        <input
          type="number"
          min="5"
          max="120"
          required
          value={values.scanFreshSeconds}
          onChange={(event) => change({ ...values, scanFreshSeconds: Number(event.target.value) })}
        />
      </label>
    </>
  );
}

type Flag = {
  [K in keyof CombatPreferences]: CombatPreferences[K] extends boolean ? K : never;
}[keyof CombatPreferences];

function Check({
  values,
  change,
  field,
  label,
}: Values & { field: Flag; label: ParseKeys<'combat'> }) {
  const { t: l10n } = useTranslation(['combat', 'common']);
  return (
    <label>
      <input
        type="checkbox"
        checked={values[field]}
        onChange={(event) => change({ ...values, [field]: event.target.checked })}
      />{' '}
      {l10n(label)}
    </label>
  );
}

function SavedProfiles({
  saved,
  manage,
  busy,
  choose,
}: {
  saved: CombatIntelligenceView['savedProfiles'];
  manage: (change: CombatChange) => void;
  busy: boolean;
  choose: (name: string) => void;
}) {
  const { t: l10n } = useTranslation(['combat', 'common']);
  if (Object.keys(saved).length === 0) return null;
  return (
    <ul className="tactical-combat-entries">
      {Object.keys(saved).map((profile) => (
        <li key={profile}>
          <strong>{profile}</strong>
          <div className="tactical-hud-actions">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => {
                choose(profile);
                manage({ action: 'loadProfile', name: profile });
              }}
            >
              {l10n('profiles.action.load')}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => manage({ action: 'deleteProfile', name: profile })}
            >
              {l10n('common:actions.delete')}
            </Button>
          </div>
        </li>
      ))}
    </ul>
  );
}
