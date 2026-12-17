import { catalog, moduleById, type Module } from './catalog';
import type { Build } from './builder';
// Coriolis mass-curve model: hull mass, not laden ship mass, determines generator strength.
export function shieldAtMass(
  hullMass: number,
  base: number,
  generator: Module,
  booster = 1,
): number | null {
  const { minmass, optmass, maxmass, minmul, optmul, maxmul } = generator;
  // A generator without its full mass curve cannot be modelled.
  if (
    minmass == null ||
    optmass == null ||
    maxmass == null ||
    minmul == null ||
    optmul == null ||
    maxmul == null
  )
    return null;
  if (
    ![hullMass, base, minmass, optmass, maxmass, minmul, optmul, maxmul, booster].every((n) =>
      Number.isFinite(n),
    ) ||
    minmass >= optmass ||
    optmass >= maxmass ||
    minmul >= optmul ||
    optmul >= maxmul ||
    hullMass > maxmass
  )
    return null;
  const exponent =
    Math.log((optmul - minmul) / (maxmul - minmul)) /
    Math.log((maxmass - optmass) / (maxmass - minmass));
  const proportion = Math.min(1, Math.max(0, (maxmass - hullMass) / (maxmass - minmass)));
  return base * (minmul + proportion ** exponent * (maxmul - minmul)) * booster;
}
export function defense(build: Build) {
  const hull = catalog.ships[build.ship];
  const modules = Object.values(build.modules).flatMap((a) => {
    const m = moduleById.get(a.moduleId);
    return m ? [{ a, m }] : [];
  });
  const shielding = modules.filter(
    ({ a, m }) => a.enabled && ['sg', 'bsg', 'psg', 'sb', 'gsrp'].includes(m.group),
  );
  const generator = shielding.find(({ m }) => ['sg', 'bsg', 'psg'].includes(m.group))?.m;
  const modeled = !build.importWarnings?.length;
  const shield =
    modeled && !shielding.some(({ a }) => a.blueprint || a.experimental)
      ? generator
        ? shieldAtMass(
            Number(hull.properties.hullMass),
            Number(hull.properties.baseShieldStrength),
            generator,
            1 + shielding.reduce((n, { m }) => n + Number(m.shieldboost ?? 0), 0),
          )
        : 0
      : null;
  const shieldAddition = shielding.reduce((n, { m }) => n + Number(m.shieldaddition ?? 0), 0);
  const armour = modules.filter(({ m }) => ['hr', 'ghrp', 'mahr'].includes(m.group));
  const hullStrength =
    modeled && !armour.some(({ a }) => a.blueprint || a.experimental)
      ? Number(hull.properties.baseArmour) *
          (1 + Number(hull.bulkheads[build.bulkhead ?? 0]?.hullboost ?? 0)) +
        armour.reduce((n, { m }) => n + Number(m.hullreinforcement ?? 0), 0)
      : null;
  return {
    shield: shield == null ? null : generator ? shield + shieldAddition : 0,
    hull: hullStrength,
  };
}
