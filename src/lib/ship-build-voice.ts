import { command } from './bridge';
import {
  buildParts,
  commanderFid,
  voiceBuilds,
  type BuildParts,
  type Refusal,
  type VoiceBuild,
} from './build-parts';
import { useApp } from './store';
import type { Commander } from './types';

/**
 * The ship-build tools Elite Intel calls by voice, answered from the commander the game is running and their
 * saved builds. Never the unsaved draft: it may be half-edited, and the commander did not ask to keep it.
 */
export type VoiceBuildList = { ok: true; fid: string; builds: VoiceBuild[] };
export type VoiceBuildParts = { ok: true; fid: string; parts: BuildParts };

export type ShipBuildVoice = {
  list: (hull?: string) => Promise<VoiceBuildList | Refusal>;
  parts: (buildId: string, shipId?: number) => Promise<VoiceBuildParts | Refusal>;
};

function activeCommander(): Commander | Refusal {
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

const refused = (v: Commander | Refusal): v is Refusal => 'ok' in v && v.ok === false;

async function savedBuilds(commander: Commander): Promise<unknown[]> {
  return command<unknown[]>('list_builds', { commanderId: commander.id });
}

export const shipBuildVoice: ShipBuildVoice = {
  async list(hull) {
    const commander = activeCommander();
    if (refused(commander)) return commander;
    return {
      ok: true,
      fid: commanderFid(commander),
      builds: voiceBuilds(await savedBuilds(commander), hull),
    };
  },
  async parts(buildId, shipId) {
    const commander = activeCommander();
    if (refused(commander)) return commander;
    const build = (await savedBuilds(commander)).find(
      (b) => !!b && typeof b === 'object' && (b as { id?: unknown }).id === buildId,
    );
    if (!build) return { ok: false, code: 'unknown_build', message: 'No saved build has that id.' };
    const parts = buildParts(build, commander, shipId);
    return 'ok' in parts ? parts : { ok: true, fid: commanderFid(commander), parts };
  },
};
