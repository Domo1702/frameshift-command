import { record } from './source-row';
import { listBuilds } from './saved-builds';
import { commanderFid, type Refusal } from './build-parts';
import {
  buildEngineering,
  type BuildEngineering,
  type EngineeringNames,
} from './build-engineering';
import { activeCommander, refused } from './voice-commander';
import { voiceGameNames, voiceTermName, type ClientLanguage } from './voice-game-names';

/**
 * The build-engineering tool Elite Intel calls by voice, answered from the commander the game is running and their
 * saved builds, never the unsaved draft. It reads; it creates no planner goal and pins nothing.
 */
export type VoiceBuildEngineering = { ok: true; fid: string; engineering: BuildEngineering };

export type EngineeringVoice = {
  /** Names are in `language`, the game client's (English without it). */
  engineering: (
    buildId: string,
    shipId?: number,
    language?: ClientLanguage,
  ) => Promise<VoiceBuildEngineering | Refusal>;
};

export const engineeringVoice: EngineeringVoice = {
  async engineering(buildId, shipId, language) {
    const commander = activeCommander();
    if (refused(commander)) return commander;
    const build = (await listBuilds(commander.id)).find((b) => record(b)?.id === buildId);
    if (!build) return { ok: false, code: 'unknown_build', message: 'No saved build has that id.' };
    const gameNames = await voiceGameNames(language);
    const names: EngineeringNames = {
      module: (symbol, english) => gameNames('module', symbol, english),
      material: (symbol, english) => gameNames('material', symbol, english),
      blueprint: (symbol, english) => voiceTermName(language, 'blueprint', symbol, english),
      experimental: (symbol, english) => voiceTermName(language, 'experimental', symbol, english),
    };
    const engineering = buildEngineering(build, commander, shipId, names);
    if ('ok' in engineering) return engineering;
    return { ok: true, fid: commanderFid(commander), engineering };
  },
};
