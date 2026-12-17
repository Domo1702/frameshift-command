import { catalog, journalSymbol, shipCatalogKey, moduleBySymbol, type Module } from './catalog';
import { jumpRange } from './builder';
import { shieldAtMass } from './defense';
import type { Commander } from './types';
import type { ShipModule } from './generated/ShipModule';
import { loadoutStatAvailable } from './loadout-freshness';

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;
const modifiers = (r: ShipModule) => r.Engineering?.Modifiers ?? [];
function actual(r: ShipModule, label: string) {
  const rows = modifiers(r).filter((m) => m.Label === label);
  return rows.length === 1 && finite(rows[0].Value) ? rows[0].Value : null;
}
function declared(r: ShipModule, label: string) {
  return modifiers(r).some((m) => m.Label === label);
}
function changed(r: ShipModule, key: string) {
  if (!r.Engineering) return false;
  const recipe =
    catalog.blueprints[r.Engineering.BlueprintName ?? '']?.grades?.[String(r.Engineering.Level)];
  const effect = r.Engineering.ExperimentalEffect;
  // These experiments do not change the indicated primitive; any modified
  // strength/optimal-mass value itself must still be supplied by the journal.
  const unrelated =
    effect === 'special_mass' ||
    (key === 'maxfuel' && effect === 'special_fsd_heavy') ||
    (key === 'optmul' &&
      [
        'special_shield_regenerative',
        'special_shield_resistive',
        'special_shield_toughened',
        'special_shield_lightweight',
      ].includes(effect ?? '')) ||
    (key === 'optmass' &&
      typeof effect === 'string' &&
      effect.startsWith('special_shield_') &&
      !!catalog.specials[effect]);
  return (
    !Array.isArray(r.Engineering.Modifiers) ||
    !recipe ||
    !!recipe.features?.[key] ||
    (!!effect && !unrelated)
  );
}
function value(r: ShipModule, label: string, base: unknown, key: string) {
  const read = actual(r, label);
  if (declared(r, label) && read == null) return null;
  return read ?? (!changed(r, key) && finite(base) ? base : null);
}
// Journal modifier Value is the fitted value, not a percentage delta. Shield
// strengths/boosts use percent units; EDSY's journal import and related-attribute
// rules document the mass/strength curve relationships: https://edsy.org/edsy.js
function generator(r: ShipModule, m: Module): Module | null {
  if (
    [
      'ShieldGenStrength',
      'ShieldGenMinStrength',
      'ShieldGenMaxStrength',
      'ShieldGenOptimalMass',
      'ShieldGenMinimumMass',
      'ShieldGenMaximumMass',
    ].some((label) => declared(r, label) && actual(r, label) == null)
  )
    return null;
  const strength = actual(r, 'ShieldGenStrength');
  if (strength == null && changed(r, 'optmul')) return null;
  const ratio = strength == null ? 1 : strength / (100 * Number(m.optmul));
  const mass = actual(r, 'ShieldGenOptimalMass');
  if (mass == null && changed(r, 'optmass')) return null;
  const massRatio = mass == null ? 1 : mass / Number(m.optmass);
  if (![ratio, massRatio].every((n) => Number.isFinite(n) && n > 0)) return null;
  const minStrength = actual(r, 'ShieldGenMinStrength'),
    maxStrength = actual(r, 'ShieldGenMaxStrength');
  return {
    ...m,
    optmul: strength == null ? m.optmul : strength / 100,
    minmul: minStrength == null ? Number(m.minmul) * ratio : minStrength / 100,
    maxmul: maxStrength == null ? Number(m.maxmul) * ratio : maxStrength / 100,
    optmass: mass ?? m.optmass,
    minmass: actual(r, 'ShieldGenMinimumMass') ?? Number(m.minmass) * massRatio,
    maxmass: actual(r, 'ShieldGenMaximumMass') ?? Number(m.maxmass) * Math.max(1, massRatio),
  };
}
function weaponDps(r: ShipModule, m?: Module): number | null {
  const observed = actual(r, 'DamagePerSecond');
  if (declared(r, 'DamagePerSecond') && observed == null) return null;
  if (observed != null) return observed;
  if (!m || m.preEngineered || changed(r, 'damage') || changed(r, 'rof') || changed(r, 'burstrof'))
    return null;
  if (!finite(m.damage)) return null;
  if (m.group === 'bl') return m.damage;
  if (!finite(m.fireint) || m.fireint <= 0) return null;
  const burst = m.burst ?? 1,
    rounds = m.roundspershot ?? 1,
    charge = m.charge ?? 0;
  if (![burst, rounds, charge].every(finite) || burst < 1 || rounds < 1) return null;
  // Time between the shots of a burst; a burst weapon without a burst rate cannot be modelled.
  const burstGap =
    burst > 1 ? (finite(m.burstrof) && m.burstrof > 0 ? (burst - 1) / m.burstrof : null) : 0;
  if (burstGap == null) return null;
  return (m.damage * rounds * burst) / (m.fireint + charge + burstGap);
}
export function shipReadings(c?: Commander) {
  const ship = c?.current_ship != null ? c.ships[c.current_ship] : undefined;
  const range = ship?.MaxJumpRange;
  const max = finite(range) ? range : null;
  const result: {
    range: number | null;
    rangeBasis: string;
    dps: number | null;
    shield: number | null;
  } = {
    range: max,
    rangeBasis: 'Last journal maximum jump range',
    dps: null,
    shield: null,
  };
  if (!ship || !Array.isArray(ship.Modules)) return result;
  const rows = ship.Modules.filter(
    (r) => typeof r.Item === 'string' && !/^(null|empty|int_none)$/i.test(r.Item),
  );
  const enabled = rows.filter((r) => r.On !== false && r.Health !== 0);
  const fitted = enabled.map((r) => ({ r, m: moduleBySymbol.get(journalSymbol(r.Item)) }));
  const weapons = fitted.filter(({ r }) =>
    /^(small|medium|large|huge)hardpoint/i.test(r.Slot ?? ''),
  );
  const dps = weapons.map(({ r, m }) => weaponDps(r, m));
  if (loadoutStatAvailable(ship, 'dps') && dps.every((n) => n != null))
    result.dps = dps.reduce<number>((sum, n) => sum + n, 0);
  const hullKey = shipCatalogKey(ship.Ship);
  const hull = hullKey ? catalog.ships[hullKey] : undefined;
  const unknownShield = fitted.some(
    ({ r, m }) => !m && /shield|guardian.*reinforcement/i.test(r.Item),
  );
  const shields = fitted.flatMap(({ r, m }) =>
    m && ['sg', 'bsg', 'psg'].includes(m.group) ? [{ r, m }] : [],
  );
  if (loadoutStatAvailable(ship, 'shield') && hull && !unknownShield && shields.length <= 1) {
    if (!shields.length) result.shield = 0;
    else {
      const gen = generator(shields[0].r, shields[0].m);
      let boost = 1,
        addition = 0,
        known = !!gen;
      for (const { r, m } of fitted) {
        if (m?.group === 'sb') {
          const amount = actual(r, 'DefenceModifierShieldMultiplier');
          if (
            amount == null &&
            (changed(r, 'shieldboost') || declared(r, 'DefenceModifierShieldMultiplier'))
          )
            known = false;
          else boost += amount == null ? Number(m.shieldboost) : amount / 100;
        }
        if (m?.group === 'gsrp') {
          const amount = value(
            r,
            'DefenceModifierShieldAddition',
            m.shieldaddition,
            'shieldaddition',
          );
          if (amount == null) known = false;
          else addition += amount;
        }
      }
      const base =
        gen && known
          ? shieldAtMass(
              Number(hull.properties.hullMass),
              Number(hull.properties.baseShieldStrength),
              gen,
              boost,
            )
          : null;
      if (base != null && Number.isFinite(base + addition)) result.shield = base + addition;
    }
  }
  const status = c?.companion?.Status;
  const statusDate = Date.parse(status?.timestamp ?? '');
  const loadoutDate = Date.parse(ship.timestamp ?? ship.evidence?.observed_at ?? '');
  const fuelAfter = Date.parse(ship.fuel_reading_after ?? '');
  const drive = fitted.find(({ m }) => m?.group === 'fsd');
  const fuel = status?.Fuel;
  if (
    loadoutStatAvailable(ship, 'range') &&
    drive?.m &&
    status &&
    status.frameshift_ship_id === c?.current_ship &&
    statusDate >= loadoutDate &&
    (!Number.isFinite(fuelAfter) || statusDate >= fuelAfter) &&
    !(Number(status.Flags) & ((1 << 25) | (1 << 26))) &&
    finite(fuel?.FuelMain) &&
    finite(fuel?.FuelReservoir) &&
    finite(status.Cargo) &&
    finite(ship.UnladenMass)
  ) {
    const optmass = value(drive.r, 'FSDOptimalMass', drive.m.optmass, 'optmass');
    const maxfuel = value(drive.r, 'MaxFuelPerJump', drive.m.maxfuel, 'maxfuel');
    const boosters = fitted.filter(({ m }) => m?.group === 'gfsb');
    const boost = boosters.reduce((sum, { m }) => sum + Number(m?.jumpboost ?? 0), 0);
    if (
      optmass != null &&
      maxfuel != null &&
      finite(drive.m.fuelmul) &&
      finite(drive.m.fuelpower)
    ) {
      result.range =
        fuel.FuelMain === 0
          ? 0
          : jumpRange(
              { optmass, maxfuel, fuelmul: drive.m.fuelmul, fuelpower: drive.m.fuelpower },
              ship.UnladenMass + fuel.FuelMain + fuel.FuelReservoir + status.Cargo,
              fuel.FuelMain,
              boost,
            );
      result.rangeBasis =
        'Current unboosted range from loadout and live fuel/cargo; excludes temporary FSD injections and jet-cone boosts';
    }
  }
  return result;
}
