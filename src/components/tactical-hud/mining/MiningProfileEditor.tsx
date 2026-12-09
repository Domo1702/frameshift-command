import type { ParseKeys } from 'i18next';
import { useTranslation } from 'react-i18next';
import { isOneOf, keysOf } from '../../../lib/closed-sets';
import { downloadFile } from '../../../lib/tactical-hud/download';
import type { MineralRule, MiningProfile } from '../../../lib/tactical-hud/mining';
import { Button } from '../../ui/button';
import { Field } from '../HudControls';
import { methods } from './mining-labels';
import { useMiningReadout } from './use-mining-readout';
import { useProfileDraft, type ProfileDraft } from './use-profile-draft';

const ruleLabels = {
  minimum: 'profileEditor.label.minimumPercent',
  preferred: 'profileEditor.label.preferredPercent',
  excellent: 'profileEditor.label.excellentPercent',
  remaining: 'profileEditor.label.minimumRemaining',
} as const satisfies Record<string, ParseKeys<'mining'>>;
const limits = [
  ['advisoryLimpets', 'profileEditor.label.advisoryLimpets', 0, 4096],
  ['lowLimpets', 'profileEditor.label.lowLimpets', 0, 4096],
  ['cargoWarning', 'profileEditor.label.cargoWarning', 1, 100],
  ['inactivityMinutes', 'profileEditor.label.inactivityMinutes', 2, 240],
  ['minRateSeconds', 'profileEditor.label.minRateSeconds', 30, 3600],
  ['quoteHours', 'profileEditor.label.quoteHours', 1, 720],
  ['scanRetention', 'profileEditor.label.scanRetention', 20, 200],
  ['productionMilestone', 'profileEditor.label.productionMilestone', 0, 10000],
  ['valueMilestone', 'profileEditor.label.valueMilestone', 0, 10000000000],
] as const;
const options = [
  ['autoStart', 'profileEditor.option.autoStart'],
  ['autoCompleteSale', 'profileEditor.option.autoCompleteSale'],
  ['notifications', 'profileEditor.option.notifications'],
  ['showValue', 'profileEditor.option.showValue'],
  ['showRate', 'profileEditor.option.showRate'],
  ['lowYieldNotices', 'profileEditor.option.lowYieldNotices'],
] as const;

type Props = { profile: MiningProfile; save: (p: MiningProfile) => void; disabled: boolean };

/** Edits a mining profile: its name, method, minerals, concentration rules, limits and options. */
export function ProfileEditor({ profile, save, disabled }: Props) {
  const { t: l10n } = useTranslation('mining');
  const editor = useProfileDraft(profile);
  const { draft, edit } = editor;
  return (
    <>
      <ProfileBasics editor={editor} />
      <h4>{l10n('profileEditor.heading.concentrationRules')}</h4>
      <ConcentrationRules editor={editor} />
      {limits.map(([key, label, min, max]) => (
        <Field label={l10n(label)} key={key}>
          <input
            type="number"
            min={min}
            max={max}
            step={1}
            value={draft[key]}
            onChange={(e) => edit(key, Number(e.target.value))}
          />
        </Field>
      ))}
      {options.map(([key, label]) => (
        <label className="tactical-hud-toggle" key={key}>
          <input
            type="checkbox"
            checked={draft[key]}
            onChange={(e) => edit(key, e.target.checked)}
          />
          <span>{l10n(label)}</span>
        </label>
      ))}
      <EditorActions profile={profile} draft={draft} save={save} disabled={disabled} />
    </>
  );
}

function ProfileBasics({ editor: { draft, edit } }: { editor: ProfileDraft }) {
  const { t: l10n } = useTranslation('mining');
  return (
    <>
      <Field label={l10n('profileEditor.label.profileName')}>
        <input value={draft.name} maxLength={80} onChange={(e) => edit('name', e.target.value)} />
      </Field>
      <Field label={l10n('profileEditor.label.method')}>
        <select
          value={draft.method}
          onChange={(e) => {
            if (isOneOf(keysOf(methods), e.target.value)) edit('method', e.target.value);
          }}
        >
          {keysOf(methods).map((id) => (
            <option key={id} value={id}>
              {l10n(methods[id])}
            </option>
          ))}
        </select>
      </Field>
      <Field label={l10n('profileEditor.label.preferredMotherlodesComma')}>
        <input
          value={draft.motherlodes.join(',')}
          onChange={(e) => edit('motherlodes', e.target.value.split(','))}
        />
      </Field>
      <Field label={l10n('profileEditor.label.ignoredMineralsComma')}>
        <input
          value={draft.ignored.join(',')}
          onChange={(e) => edit('ignored', e.target.value.split(','))}
        />
      </Field>
    </>
  );
}

function ConcentrationRules({ editor }: { editor: ProfileDraft }) {
  const { t: l10n } = useTranslation('mining');
  const { draft, ruleKeys, addRule } = editor;
  return (
    <>
      {draft.rules.map((rule, index) => (
        <RuleFields key={ruleKeys[index] ?? index} rule={rule} index={index} editor={editor} />
      ))}
      <Button variant="outline" disabled={draft.rules.length >= 24} onClick={addRule}>
        {l10n('profileEditor.action.addMineralRule')}
      </Button>
    </>
  );
}

function RuleFields({
  rule,
  index,
  editor: { editRule, removeRule },
}: {
  rule: MineralRule;
  index: number;
  editor: ProfileDraft;
}) {
  const { t: l10n } = useTranslation('mining');
  return (
    <fieldset className="mining-profile-rule">
      <legend>{l10n('profileEditor.message.mineralRule', { value: index + 1 })}</legend>
      <Field label={l10n('profileEditor.label.mineral')}>
        <input
          value={rule.mineral}
          onChange={(e) => editRule(index, { mineral: e.target.value })}
        />
      </Field>
      {(['minimum', 'preferred', 'excellent', 'remaining'] as const).map((key) => (
        <Field key={key} label={l10n(ruleLabels[key])}>
          <input
            type="number"
            min={0}
            max={100}
            step={0.1}
            value={rule[key]}
            onChange={(e) => editRule(index, { [key]: Number(e.target.value) })}
          />
        </Field>
      ))}
      <Button variant="outline" onClick={() => removeRule(index)}>
        {l10n('profileEditor.action.removeRule')}
      </Button>
    </fieldset>
  );
}

function EditorActions({ profile, draft, save, disabled }: Props & { draft: MiningProfile }) {
  const { t: l10n } = useTranslation('mining');
  const { profileName } = useMiningReadout();
  const newProfile = (copy: boolean) =>
    save(
      copy
        ? profileCopy(profile, l10n('profileEditor.text.copyName', { name: profileName(profile) }))
        : blankProfile(profile, l10n('profileEditor.text.newProfileName')),
    );
  return (
    <div className="tactical-hud-actions">
      <Button
        disabled={disabled}
        onClick={() =>
          save({
            ...draft,
            motherlodes: draft.motherlodes.map((x) => x.trim()).filter(Boolean),
            ignored: draft.ignored.map((x) => x.trim()).filter(Boolean),
          })
        }
      >
        {l10n('profileEditor.action.saveProfile')}
      </Button>
      <Button variant="outline" disabled={disabled} onClick={() => newProfile(false)}>
        {l10n('profileEditor.action.newProfile')}
      </Button>
      <Button variant="outline" disabled={disabled} onClick={() => newProfile(true)}>
        {l10n('profileEditor.action.duplicateProfile')}
      </Button>
      <Button
        variant="outline"
        onClick={() =>
          downloadFile(profile.id + '.json', JSON.stringify(profile, null, 2), 'application/json')
        }
      >
        {l10n('profileEditor.action.exportProfile')}
      </Button>
    </div>
  );
}

/** A copy of a profile under a new custom id, named at most 80 characters. */
function profileCopy(profile: MiningProfile, name: string): MiningProfile {
  return { ...profile, id: 'custom-' + crypto.randomUUID(), name: name.slice(0, 80) };
}

/** A new custom profile with the settings of another but no method, rules, motherlodes or ignored minerals. */
function blankProfile(profile: MiningProfile, name: string): MiningProfile {
  return {
    ...profile,
    id: 'custom-' + crypto.randomUUID(),
    name,
    method: 'generic',
    rules: [],
    motherlodes: [],
    ignored: [],
  };
}
