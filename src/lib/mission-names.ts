import type { i18n } from 'i18next';
import { localizedText, type CatalogueKey } from './localized-text';
import { spelledOut } from '../localization/game-text';

/** The journal's mission families (`Mission_Massacre_Conflict_name`), by the start of the word after `Mission_`. */
const missionFamilies = [
  ['massacre', 'dashboard:opsTerms.missionType.massacre'],
  ['assassinate', 'dashboard:opsTerms.missionType.assassination'],
  ['courier', 'dashboard:opsTerms.missionType.courier'],
  ['delivery', 'dashboard:opsTerms.missionType.delivery'],
  ['collect', 'dashboard:opsTerms.missionType.collect'],
  ['mining', 'dashboard:opsTerms.missionType.mining'],
  ['salvage', 'dashboard:opsTerms.missionType.salvage'],
  ['passenger', 'dashboard:opsTerms.missionType.passenger'],
  ['sightseeing', 'dashboard:opsTerms.missionType.passenger'],
  ['longdistanceexpedition', 'dashboard:opsTerms.missionType.passenger'],
  ['altruism', 'dashboard:opsTerms.missionType.donation'],
  ['rescue', 'dashboard:opsTerms.missionType.rescue'],
  ['scan', 'dashboard:opsTerms.missionType.scan'],
  ['onfoot', 'dashboard:opsTerms.missionType.onFoot'],
] as const satisfies readonly (readonly [string, CatalogueKey])[];

/**
 * A mission's name in the display language: the game's own words, else its family's (`Courier mission`) when
 * FrameShift knows the family, else its symbol spelled out without the `Mission_` prefix. Empty when the journal names
 * neither, so the screen can show its own word for a mission; never the mission symbol itself.
 */
export function missionNameText(
  engine: i18n,
  mission: { readonly Name?: string; readonly LocalisedName?: string },
): string {
  if (mission.LocalisedName?.trim()) return mission.LocalisedName;
  const symbol = (mission.Name ?? '')
    .trim()
    .replace(/^\$/, '')
    .replace(/;$/, '')
    .replace(/_name$/i, '')
    .replace(/^Mission_/i, '');
  const family = /^[a-z]+/i.exec(symbol)?.[0].toLowerCase();
  const known = family && missionFamilies.find(([prefix]) => family.startsWith(prefix));
  return known ? localizedText(engine, { key: known[1] }) : spelledOut(symbol);
}
