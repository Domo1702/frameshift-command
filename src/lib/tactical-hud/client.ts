import { command } from '../bridge';
import type { Capability, Production } from './production';
import type { MiningDetail } from './mining';
import type { ExobiologyDetail } from './exobiology';
import type { CombatIntelligenceView } from '../generated/CombatIntelligenceView';
import type { CombatPreferences } from '../generated/CombatPreferences';
import type { CombatChange } from '../generated/CombatChange';
import type { AdaptiveHudSettings } from '../generated/AdaptiveHudSettings';
import type { HudMode } from '../generated/HudMode';
import { frontendHudDiagnostics } from './store';
import { record } from '../source-row';

/** The Tactical HUD's backend commands. Scopes and actions are the backend's (`tactical_hud.rs` and its modules). */

/** One step of a recorded HUD scenario. */
export type ReplayFrame = {
  cursor: number;
  total: number;
  nextDelayMs: number | null;
  last: string;
  view: Production;
  combatDetail?: CombatIntelligenceView | null;
  simulatedAt?: number;
};
/** A replayed detail view, with how many events the scenario has. */
export type Replayed<T> = T & { eventCount: number };

export const hudCapabilities = () => command<Capability[]>('tactical_hud_capabilities');
/** The HUD's state as a support export (JSON the commander can save). */
export async function hudExport() {
  const backend = record(await command<unknown>('tactical_hud_export'));
  if (!backend || backend.schemaVersion !== 3) throw Error('Invalid HUD diagnostics response');
  return { ...backend, frontend: frontendHudDiagnostics() };
}
/** Acts on a HUD notice (for example dismiss) and returns the updated view. */
export const hudNotice = (action: string, id = '') =>
  command<Production>('tactical_hud_notice', { action, id });
export const hudReplay = (scenario: string, cursor: number) =>
  command<ReplayFrame>('tactical_hud_replay', { scenario, cursor });

export const adaptiveReplay = (
  scenario: string,
  cursor: number,
  mode: HudMode,
  settings: AdaptiveHudSettings,
) => command<ReplayFrame>('tactical_hud_adaptive_replay', { scenario, cursor, mode, settings });

export const adaptiveOverride = (mode: HudMode | null) =>
  command<Production>('tactical_hud_adaptive_override', { mode });

export const miningDetail = () => command<MiningDetail | null>('tactical_hud_mining');
/** Changes a mining trip or profile (`action`, with its `payload`) and returns the updated view. */
export const miningControl = (scope: string, action: string, payload: unknown = null) =>
  command<MiningDetail>('tactical_hud_mining_control', { scope, action, payload });
export const miningReplay = (scenario: string, cursor: number) =>
  command<Replayed<MiningDetail>>('tactical_hud_mining_replay', { scenario, cursor });

export const exobiologyDetail = () => command<ExobiologyDetail | null>('tactical_hud_exobiology');
/** Changes an exobiology expedition (`action`, with its `payload`) and returns the updated view. */
export const exobiologyControl = (scope: string, action: string, payload: unknown = null) =>
  command<ExobiologyDetail>('tactical_hud_exobiology_control', { scope, action, payload });
export const exobiologyReplay = (scenario: string, cursor: number) =>
  command<Replayed<ExobiologyDetail>>('tactical_hud_exobiology_replay', { scenario, cursor });

export const combatDetail = (scope: string | null) =>
  command<CombatIntelligenceView | null>('tactical_hud_combat', { scope });
export const combatControl = (scope: string, demo: boolean, change: CombatChange) =>
  command<CombatIntelligenceView>('tactical_hud_combat_control', { scope, demo, change });
export const saveCombatPreferences = (
  scope: string,
  demo: boolean,
  preferences: CombatPreferences,
) => combatControl(scope, demo, { action: 'preferences', preferences });
export const reconcileCombatProgress = (
  scope: string,
  demo: boolean,
  missionId: string,
  reportedProgress: number,
) => combatControl(scope, demo, { action: 'reconcile', missionId, reportedProgress });
