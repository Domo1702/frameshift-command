import { command } from '../bridge';
import type { Capability, Production } from './production';
import type { MiningDetail } from './mining';
import type { ExobiologyDetail } from './exobiology';

/** The Tactical HUD's backend commands. Scopes and actions are the backend's (`tactical_hud.rs` and its modules). */

/** One step of a recorded HUD scenario. */
export type ReplayFrame = {
  cursor: number;
  total: number;
  nextDelayMs: number | null;
  last: string;
  view: Production;
};
/** A replayed detail view, with how many events the scenario has. */
export type Replayed<T> = T & { eventCount: number };

export const hudCapabilities = () => command<Capability[]>('tactical_hud_capabilities');
/** The HUD's state as a support export (JSON the commander can save). */
export const hudExport = () => command<unknown>('tactical_hud_export');
/** Acts on a HUD notice (for example dismiss) and returns the updated view. */
export const hudNotice = (action: string, id = '') =>
  command<Production>('tactical_hud_notice', { action, id });
export const hudReplay = (scenario: string, cursor: number) =>
  command<ReplayFrame>('tactical_hud_replay', { scenario, cursor });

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
