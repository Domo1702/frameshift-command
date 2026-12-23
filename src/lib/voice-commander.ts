import { refusal, type Refusal } from './voice-refusal';
import { useApp } from './store';
import type { Commander } from './types';

/**
 * The commander the game is running, which every Elite Intel voice tool answers from. The refusal codes are part of
 * the Elite Intel protocol, so all voice tools share them from here.
 */
export function activeCommander(): Commander | Refusal {
  const snapshot = useApp.getState().snapshot;
  if (!snapshot) return refusal('not_ready', 'FrameShift has not loaded the journal yet.');
  if (snapshot.demo) return refusal('simulated', 'FrameShift is showing simulated data.');
  const id = snapshot.state.active;
  const commander = id ? snapshot.state.commanders[id] : undefined;
  return commander ?? refusal('no_commander', 'No commander is loaded in FrameShift.');
}

export const refused = (v: Commander | Refusal): v is Refusal => 'ok' in v && v.ok === false;
