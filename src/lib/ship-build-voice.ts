import { record } from './source-row';
import { listBuilds } from './saved-builds';
import {
  buildParts,
  commanderFid,
  voiceBuilds,
  type BuildParts,
  type VoiceBuild,
} from './build-parts';
import type { Commander } from './types';
import { refusal, type Refusal } from './voice-refusal';
import { activeCommander, refused } from './voice-commander';
import { voiceGameNames, type ClientLanguage } from './voice-game-names';

/**
 * The ship-build tools Elite Intel calls by voice, answered from the commander the game is running and their
 * saved builds. Never the unsaved draft: it may be half-edited, and the commander did not ask to keep it.
 */
export type VoiceBuildList = { ok: true; fid: string; builds: VoiceBuild[] };
export type VoiceBuildParts = { ok: true; fid: string; parts: BuildParts };

export type ShipBuildVoice = {
  list: (hull?: string) => Promise<VoiceBuildList | Refusal>;
  /** Part names are in `language`, the game client's (English without it). */
  parts: (
    buildId: string,
    shipId?: number,
    language?: ClientLanguage,
  ) => Promise<VoiceBuildParts | Refusal>;
};

async function savedBuilds(commander: Commander): Promise<unknown[]> {
  return listBuilds(commander.id);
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
  async parts(buildId, shipId, language) {
    const commander = activeCommander();
    if (refused(commander)) return commander;
    const build = (await savedBuilds(commander)).find((b) => record(b)?.id === buildId);
    if (!build) return refusal('unknown_build', 'No saved build has that id.');
    const parts = buildParts(build, commander, shipId);
    if ('ok' in parts) return parts;
    const names = await voiceGameNames(language);
    const named = <Part extends { symbol: string; name: string }>(part: Part) => ({
      ...part,
      name: names('module', part.symbol, part.name),
    });
    return {
      ok: true,
      fid: commanderFid(commander),
      parts: { ...parts, toBuy: parts.toBuy.map(named), inStorage: parts.inStorage.map(named) },
    };
  },
};
