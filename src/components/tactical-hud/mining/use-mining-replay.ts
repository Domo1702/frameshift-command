import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { localizedErrorText } from '../../../lib/localized-text';
import { miningReplay } from '../../../lib/tactical-hud/client';
import type { MiningDetail } from '../../../lib/tactical-hud/mining';

/** The simulated Mining journal replay, stepped one event at a time; failures show as the screen's message. */
export function useMiningReplay(setMessage: (message: string) => void) {
  const { i18n } = useTranslation(['mining', 'common']);
  const [step, setStep] = useState(0);
  const [replay, setReplay] = useState<(MiningDetail & { eventCount: number }) | null>(null);
  const [scenario, setScenario] = useState('laser');
  async function reviewReplay(cursor: number) {
    const next = Math.max(0, Math.min(replay?.eventCount ?? 10, cursor));
    try {
      setReplay(await miningReplay(scenario, next));
      setStep(next);
    } catch (error) {
      setMessage(localizedErrorText(i18n, error));
    }
  }
  function choose(next: string) {
    setScenario(next);
    setReplay(null);
    setStep(0);
  }
  return { scenario, choose, step, replay, reviewReplay };
}

export type MiningReplay = ReturnType<typeof useMiningReplay>;
