import type { Refusal } from './build-parts';
import { useApp } from './store';
import type { Commander } from './types';

/**
 * The commander the game is running, which every Elite Intel voice tool answers from. The refusal codes are part of
 * the Elite Intel protocol, so all voice tools share them from here.
 */
export function activeCommander(): Commander | Refusal {
  const snapshot = useApp.getState().snapshot;
  if (!snapshot)
    return { ok: false, code: 'not_ready', message: 'FrameShift has not loaded the journal yet.' };
  if (snapshot.demo)
    return { ok: false, code: 'simulated', message: 'FrameShift is showing simulated data.' };
  const id = snapshot.state.active;
  const commander = id ? snapshot.state.commanders[id] : undefined;
  return (
    commander ?? {
      ok: false,
      code: 'no_commander',
      message: 'No commander is loaded in FrameShift.',
    }
  );
}

export const refused = (v: Commander | Refusal): v is Refusal => 'ok' in v && v.ok === false;
