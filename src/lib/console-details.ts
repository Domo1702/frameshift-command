import type { Commander } from './types';
import type { PowerplayPledge } from './generated/PowerplayPledge';
import { moduleBySymbol, journalSymbol } from './catalog';
import { formatNumber, humanize } from './utils';
import { loadoutStatAvailable } from './loadout-freshness';

// The pledged Power's superpower, independent of squadron and current-system allegiance.
// Includes Hudson for historical/Legacy journals.
const powerAllegiances = new Map(
  [
    ['Aisling Duval', 'Empire'],
    ['Arissa Lavigny-Duval', 'Empire'],
    ['Denton Patreus', 'Empire'],
    ['Zemina Torval', 'Empire'],
    ['Felicia Winters', 'Federation'],
    ['Jerome Archer', 'Federation'],
    ['Zachary Hudson', 'Federation'],
    ['Edmund Mahon', 'Alliance'],
    ['Nakato Kaine', 'Alliance'],
    ['Archon Delaine', 'Independent'],
    ['Li Yong-Rui', 'Independent'],
    ['Pranav Antal', 'Independent'],
    ['Yuri Grom', 'Independent'],
  ].map(([name, allegiance]) => [name.toLowerCase().replace(/[\s-]+/g, ''), allegiance] as const),
);

/** The pledged Power's name (the backend stores a defection's new Power as `Power`), "None" or "Unknown". */
function pledgedPower(record?: PowerplayPledge) {
  if (record?.event === 'PowerplayLeave') return 'None';
  const name = record?.Power;
  return typeof name === 'string' ? name.trim() || 'None' : 'Unknown';
}

export const knownNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;
export function consoleLabel(value: unknown) {
  return typeof value === 'string' && value.trim()
    ? humanize(value.replace(/^\$(government|economy|SYSTEM_SECURITY)_/i, ''))
    : 'Unknown';
}
const commanderFallbackLabels = {
  unknown: 'Unknown',
  unavailable: 'Unavailable',
  rankUnknown: 'Rank unknown',
};

export function commanderDetails(c?: Commander, labels = commanderFallbackLabels) {
  const ship = c?.current_ship != null ? c.ships[c.current_ship] : undefined;
  const ranks = c?.ranks?.Rank;
  const promotion = c?.ranks?.Promotion;
  const combat =
    Date.parse(promotion?.timestamp ?? '') >= Date.parse(ranks?.timestamp ?? '')
      ? (promotion?.Combat ?? ranks?.Combat)
      : ranks?.Combat;
  const combatNames = [
    'Harmless',
    'Mostly Harmless',
    'Novice',
    'Competent',
    'Expert',
    'Master',
    'Dangerous',
    'Deadly',
    'Elite',
    'Elite I',
    'Elite II',
    'Elite III',
    'Elite IV',
    'Elite V',
  ];
  const power = pledgedPower(c?.companion?.Powerplay);
  const squadron = c?.companion?.Squadron;
  const faction = c?.system?.Factions?.find((f) => f.Name === c.system?.SystemFaction?.Name);
  const reputation = faction?.MyReputation;
  const modules = ship?.Modules ?? [];
  const tags = !loadoutStatAvailable(ship, 'tags')
    ? []
    : [
        ...new Set(
          modules.flatMap((row) => {
            const module = moduleBySymbol.get(journalSymbol(row.Item ?? ''));
            return module ? [module.name] : [];
          }),
        ),
      ];
  return {
    rank:
      combat != null && Number.isInteger(combat) && combat >= 0
        ? (combatNames[combat] ?? `Combat rank ${combat}`)
        : labels.rankUnknown,
    powerAllegiance:
      power === 'None'
        ? 'None'
        : (powerAllegiances.get(power.toLowerCase().replace(/[\s-]+/g, '')) ?? labels.unknown),
    power: power === 'Unknown' ? labels.unknown : power,
    squadron:
      typeof squadron?.SquadronName === 'string' && squadron.SquadronName.trim()
        ? squadron.SquadronName
        : ['LeftSquadron', 'KickedFromSquadron', 'DisbandedSquadron'].includes(
              squadron?.event ?? '',
            ) || squadron?.SquadronName === ''
          ? 'None'
          : labels.unknown,
    localRep:
      typeof reputation === 'number' && Number.isFinite(reputation) && Math.abs(reputation) <= 100
        ? `${formatNumber(reputation)}%`
        : labels.unknown,
    cargo:
      loadoutStatAvailable(ship, 'cargo') && knownNumber(ship?.CargoCapacity)
        ? `${formatNumber(ship.CargoCapacity)} T`
        : labels.unavailable,
    fuel:
      loadoutStatAvailable(ship, 'fuel') && knownNumber(ship?.FuelCapacity?.Main)
        ? `${formatNumber(ship.FuelCapacity.Main)} T`
        : labels.unavailable,
    hull:
      knownNumber(ship?.HullHealth) && ship.HullHealth <= 1
        ? `${formatNumber(ship.HullHealth * 100)}%`
        : labels.unavailable,
    rebuy: knownNumber(ship?.Rebuy) ? `${formatNumber(ship.Rebuy)} Cr` : labels.unavailable,
    tags,
  };
}
export function systemCounts(c?: Commander) {
  const system = c?.system;
  const survey = c?.companion?.SystemSurvey?.[String(system?.SystemAddress ?? system?.StarSystem)];
  const bodies = Object.values(c?.surface_bodies ?? {}).filter((body) =>
    body.system_address != null && system?.SystemAddress != null
      ? String(body.system_address) === String(system.SystemAddress)
      : body.system === system?.StarSystem,
  );
  return {
    bodies: knownNumber(survey?.BodyCount) ? survey.BodyCount : null,
    ringed: bodies.filter((b) => Array.isArray(b.Rings) && b.Rings.length).length,
    stations: new Set(
      Object.values(c?.signals ?? {})
        .filter(
          (s) =>
            s.IsStation === true &&
            (s.system === system?.StarSystem ||
              (s.SystemAddress != null &&
                system?.SystemAddress != null &&
                String(s.SystemAddress) === String(system.SystemAddress))),
        )
        .map((s) => s.SignalName),
    ).size,
  };
}
