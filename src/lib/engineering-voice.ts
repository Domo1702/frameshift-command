import { record } from './source-row';
import { listBuilds } from './saved-builds';
import { commanderFid } from './build-parts';
import { refusal, type Refusal } from './voice-refusal';
import {
  buildEngineering,
  findEngineers,
  type BuildEngineering,
  type EngineeringNames,
  type FoundEngineers,
} from './build-engineering';
import { activeCommander, refused } from './voice-commander';
import { voiceGameNames, voiceTermName, type ClientLanguage } from './voice-game-names';

/**
 * The build-engineering tool Elite Intel calls by voice, answered from the commander the game is running and their
 * saved builds, never the unsaved draft. It reads; it creates no planner goal and pins nothing.
 */
export type VoiceBuildEngineering = { ok: true; fid: string; engineering: BuildEngineering };
export type VoiceFoundEngineers = { ok: true; fid: string } & FoundEngineers;

export type EngineeringVoice = {
  /** Names are in `language`, the game client's (English without it). */
  engineering: (
    buildId: string,
    shipId?: number,
    language?: ClientLanguage,
  ) => Promise<VoiceBuildEngineering | Refusal>;
  /** Who can engineer the module with this journal symbol, at `grade` or above; its name in `language`. */
  findEngineer: (
    symbol: string,
    grade?: number,
    language?: ClientLanguage,
  ) => Promise<VoiceFoundEngineers | Refusal>;
};

export const engineeringVoice: EngineeringVoice = {
  async engineering(buildId, shipId, language) {
    const commander = activeCommander();
    if (refused(commander)) return commander;
    const build = (await listBuilds(commander.id)).find((b) => record(b)?.id === buildId);
    if (!build) return refusal('unknown_build', 'No saved build has that id.');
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
  async findEngineer(symbol, grade, language) {
    const commander = activeCommander();
    if (refused(commander)) return commander;
    const gameNames = await voiceGameNames(language);
    const found = findEngineers(commander, symbol, grade, (symbol, english) =>
      gameNames('module', symbol, english),
    );
    if ('ok' in found) return found;
    return { ok: true, fid: commanderFid(commander), ...found };
  },
};
