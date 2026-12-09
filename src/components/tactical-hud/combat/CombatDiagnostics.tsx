import type { ParseKeys } from 'i18next';
import { desktop } from '../../../lib/bridge';
import type { CombatIntelligenceView } from '../../../lib/generated/CombatIntelligenceView';
import type { Lifecycle } from '../../../lib/generated/Lifecycle';
import { statusAgeSeconds } from '../../../lib/tactical-hud/combat';
import { useHud } from '../../../lib/tactical-hud/store';
import { Readout } from '../HudControls';
import { CombatReplay } from './CombatReplay';
import { useCombatText } from './use-combat-text';

const lifecycles = {
  Disconnected: 'telemetry.disconnected',
  Initialising: 'combatIntelligence.lifecycle.initialising',
  Replaying: 'combatIntelligence.lifecycle.replaying',
  Discovering: 'combatIntelligence.lifecycle.discovering',
  Live: 'combatIntelligence.lifecycle.live',
  Degraded: 'combatIntelligence.lifecycle.degraded',
  'Simulated replay': 'telemetry.simulated',
} as const satisfies Record<Lifecycle, ParseKeys<'combat'>>;

/** The HUD's state, the age of its readings and its processing time, and the demonstration replay. */
export function CombatDiagnostics({
  data,
  demo,
}: {
  data: CombatIntelligenceView | null | undefined;
  demo: boolean;
}) {
  const { l10n, fixed, moment, unavailable } = useCombatText();
  const production = useHud((s) => s.production);
  const now = useHud((s) => s.now);
  return (
    <>
      <h3>{l10n('combatIntelligence.heading.combatEvidence')}</h3>
      <Readout
        values={[
          [
            l10n('combatIntelligence.label.hudLifecycle'),
            l10n(lifecycles[demo ? 'Simulated replay' : (production?.lifecycle ?? 'Disconnected')]),
          ],
          [l10n('combatIntelligence.label.lastTargetObservation'), moment(data?.scans[0]?.at)],
          [
            l10n('combatIntelligence.label.statusAge'),
            !demo && production?.diagnostics.statusAt != null
              ? statusAgeSeconds(
                  production.diagnostics.statusAt,
                  production.clockCorrectionMs ?? 0,
                  now,
                ) + ' s'
              : unavailable,
          ],
          [
            l10n('combatIntelligence.label.hudProcessing'),
            !demo && production
              ? fixed(production.diagnostics.processingMs, 2) + ' ms'
              : unavailable,
          ],
          [
            l10n('combatIntelligence.label.unjournaledReadings'),
            l10n('combatIntelligence.text.unavailableFromJournal'),
          ],
        ]}
      />
      {desktop && <CombatReplay />}
    </>
  );
}
