import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { desktop } from '../../../lib/bridge';
import type { CombatIntelligenceView } from '../../../lib/generated/CombatIntelligenceView';
import { useApp } from '../../../lib/store';
import { combatDetail } from '../../../lib/tactical-hud/client';
import { useHud } from '../../../lib/tactical-hud/store';
import { useCombatText } from './use-combat-text';

/**
 * The chosen commander's combat record, polled, and a guarded change to it: one change at a time, then a refetch, with
 * a failure shown as the message. Live facts come only when the chosen commander is the active one outside the demo.
 */
export function useCombatDetail() {
  const { l10n } = useCombatText();
  const selected = useApp((s) => s.selected ?? s.snapshot?.state.active ?? null);
  const active = useApp((s) => s.snapshot?.state.active ?? null);
  const demo = useApp((s) => s.snapshot?.demo ?? false);
  const production = useHud((s) => s.production);
  const query = useQuery({
    queryKey: ['combat-intelligence', selected, demo],
    queryFn: () => combatDetail(selected),
    enabled: desktop,
    refetchInterval: 2500,
  });
  const data = query.data;
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const action = async (change: (info: CombatIntelligenceView) => Promise<unknown>) => {
    if (!data || busy) return;
    setBusy(true);
    setMessage('');
    try {
      await change(data);
      await query.refetch();
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : l10n('combatIntelligence.message.saveFailed'),
      );
    } finally {
      setBusy(false);
    }
  };
  const facts = demo || selected !== active ? undefined : production?.facts;
  const value = (key: string) => facts?.[key]?.value;
  return { query, data, demo, busy, message, action, value };
}

export type CombatLive = ReturnType<typeof useCombatDetail>;
