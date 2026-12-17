import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { exobiologyReplay } from '../../../lib/tactical-hud/client';
import type { ExobiologyDetail, ExobiologyKey } from '../../../lib/tactical-hud/exobiology';
import { localizedErrorText } from '../../../lib/localized-text';
import type { ExobiologyLive } from './use-exobiology-detail';

/** The scenarios of the isolated replay and their catalogue keys. */
export const replayFixtures = {
  chain: 'exobiologyIntelligence.scenario.chain',
  sale: 'exobiologyIntelligence.scenario.sale',
  loss: 'exobiologyIntelligence.scenario.loss',
  partial: 'exobiologyIntelligence.scenario.partial',
} as const satisfies Record<string, ExobiologyKey>;

/** The isolated Exobiology replay, stepped one event at a time; it shares the screen's busy state and notice. */
export function useExobiologyReplay({
  setBusy,
  setNotice,
}: Pick<ExobiologyLive, 'setBusy' | 'setNotice'>) {
  const { i18n } = useTranslation();
  const [scenario, setScenario] = useState<keyof typeof replayFixtures>('chain');
  const [step, setStep] = useState(0);
  const [replay, setReplay] = useState<(ExobiologyDetail & { eventCount: number }) | null>(null);
  async function replayTo(cursor: number) {
    setBusy(true);
    try {
      const result = await exobiologyReplay(scenario, cursor);
      setReplay(result);
      setStep(cursor);
    } catch (error) {
      setNotice(localizedErrorText(i18n, error));
    } finally {
      setBusy(false);
    }
  }
  function choose(next: keyof typeof replayFixtures) {
    setScenario(next);
    setReplay(null);
    setStep(0);
  }
  return { scenario, choose, step, replay, replayTo };
}

export type ExobiologyReplay = ReturnType<typeof useExobiologyReplay>;
