import reference from '../../data/engineer-services.json';
import { catalog, engineeringName } from './catalog';
import { engineerKey } from './engineers';

export const engineerServicesSource = reference.source;
export const engineerServicesDate = reference.verified;
export type EngineerService = { name: string; grade: number | null };
export type EngineerBlueprint = {
  id: string;
  blueprint: string;
  module: string;
  name: string;
  grade: number;
};
const services = new Map<string, EngineerService[]>([
  ...Object.entries(reference.ship).map(
    ([name, groups]) =>
      [
        engineerKey(name),
        Object.entries(groups).map(([name, grade]) => ({ name, grade })),
      ] as const,
  ),
  ...Object.entries(reference.personal).map(
    ([name, upgrades]) =>
      [engineerKey(name), upgrades.map((name) => ({ name, grade: null }))] as const,
  ),
]);
export const engineerServices = (name: string): readonly EngineerService[] =>
  services.get(engineerKey(name)) ?? [];
export const personalEngineer = (name: string) =>
  engineerServices(name).some((s) => s.grade === null);

export const moduleNames: Record<string, string> = {
  am: 'Auto Field-Maintenance Unit',
  bh: 'Armour',
  bl: 'Beam Laser',
  bsg: 'Shield Generator',
  c: 'Cannon',
  cc: 'Collector Limpet Controller',
  ch: 'Chaff Launcher',
  cr: 'Cargo Rack',
  cs: 'Manifest Scanner',
  csl: 'Heat Sink Launcher',
  ec: 'Electronic Countermeasure',
  fc: 'Fragment Cannon',
  fi: 'Frame Shift Drive Interdictor',
  fs: 'Fuel Scoop',
  fsd: 'Frame Shift Drive',
  fx: 'Fuel Transfer Limpet Controller',
  hb: 'Hatch Breaker Limpet Controller',
  hr: 'Hull Reinforcement Package',
  hs: 'Heat Sink Launcher',
  kw: 'Kill Warrant Scanner',
  ls: 'Life Support',
  mc: 'Multi-cannon',
  advmc: 'Multi-cannon',
  mr: 'Missile Rack',
  amr: 'Missile Rack',
  nl: 'Mine Launcher',
  pa: 'Plasma Accelerator',
  pc: 'Prospector Limpet Controller',
  pd: 'Power Distributor',
  pl: 'Pulse Laser',
  po: 'Point Defence',
  pp: 'Power Plant',
  psg: 'Shield Generator',
  rf: 'Refinery',
  rg: 'Rail Gun',
  s: 'Sensors',
  sb: 'Shield Booster',
  scb: 'Shield Cell Bank',
  sg: 'Shield Generator',
  ss: 'Detailed Surface Scanner',
  t: 'Thrusters',
  tp: 'Torpedo Pylon',
  ul: 'Burst Laser',
  ws: 'Frame Shift Wake Scanner',
};
// Precompute once; retain module identity when a shared weapon blueprint is supported by several types.
const blueprints = new Map<string, Map<string, EngineerBlueprint>>();
for (const [group, data] of Object.entries(catalog.engineeringModules)) {
  const module = moduleNames[group];
  if (!module) continue;
  for (const [blueprint, recipe] of Object.entries(data.blueprints ?? {})) {
    for (const [level, grade] of Object.entries(
      (recipe as { grades?: Record<string, { engineers?: string[] }> }).grades ?? {},
    )) {
      for (const name of grade.engineers ?? []) {
        const key = engineerKey(name);
        const cap = engineerServices(name).find((s) => s.name === module)?.grade;
        if (
          cap == null ||
          !Number.isInteger(Number(level)) ||
          Number(level) < 1 ||
          Number(level) > cap
        )
          continue;
        const id = `${engineerKey(module)}:${blueprint}`;
        const found = blueprints.get(key) ?? new Map<string, EngineerBlueprint>();
        found.set(id, {
          id,
          blueprint,
          module,
          name: engineeringName(blueprint),
          grade: Math.max(found.get(id)?.grade ?? 0, Number(level)),
        });
        blueprints.set(key, found);
      }
    }
  }
}
export function engineerBlueprints(name: string): EngineerBlueprint[] {
  return [...(blueprints.get(engineerKey(name))?.values() ?? [])].sort(
    (a, b) => a.module.localeCompare(b.module) || a.name.localeCompare(b.name),
  );
}
export function pinnedBlueprintLabel(value: string, name: string): string {
  if (value.startsWith('manual:')) return value.slice(7);
  if (value.startsWith('personal:')) return value.slice(9);
  const match = engineerBlueprints(name).find((b) => b.id === value);
  if (match) return `${match.module} — ${match.name}`;
  // Previous pin plans stored only a blueprint key, without the module type.
  return `${engineeringName(value)} · module not recorded`;
}
