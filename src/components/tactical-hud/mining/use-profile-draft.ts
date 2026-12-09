import { useState } from 'react';
import type { MineralRule, MiningProfile } from '../../../lib/tactical-hud/mining';

/** A mining profile being edited, with its concentration rules added, changed and removed. */
export function useProfileDraft(profile: MiningProfile) {
  const [draft, setDraft] = useState(profile);
  // A key that stays with each rule as rules are added and removed (stored rules have no id), so removing one does not
  // move the inputs or focus of the rules after it.
  const [ruleKeys, setRuleKeys] = useState(() => profile.rules.map(() => crypto.randomUUID()));
  const edit = <K extends keyof MiningProfile>(key: K, value: MiningProfile[K]) =>
    setDraft((previous) => ({ ...previous, [key]: value }));
  const editRule = (index: number, next: Partial<MineralRule>) =>
    edit(
      'rules',
      draft.rules.map((current, i) => (i === index ? { ...current, ...next } : current)),
    );
  function removeRule(index: number) {
    setRuleKeys((keys) => keys.filter((_, i) => i !== index));
    edit(
      'rules',
      draft.rules.filter((_, i) => i !== index),
    );
  }
  function addRule() {
    setRuleKeys((keys) => [...keys, crypto.randomUUID()]);
    edit('rules', [
      ...draft.rules,
      { mineral: '', minimum: 25, preferred: 35, excellent: 45, remaining: 20 },
    ]);
  }
  return { draft, edit, ruleKeys, editRule, removeRule, addRule };
}

export type ProfileDraft = ReturnType<typeof useProfileDraft>;
