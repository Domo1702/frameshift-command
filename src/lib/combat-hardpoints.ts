import type { SourceRow } from './source-row';
import { componentName, journalSymbol, moduleBySymbol } from './catalog';
import { numeric, shipOperational } from './operations';
import type { Commander } from './types';

export type CombatHardpoint = {
  key: string;
  name: string;
  count: number;
  baseDamage: string;
  clip: number | null;
  reserve: number | null;
  ammo: 'recorded' | 'energy' | 'fuel' | 'unknown';
  enabled: boolean;
  slots: string[];
};
/** Group only equal fitted variants AND equal observed counts. Never assume a full magazine. */
export function combatHardpoints(
  c?: Commander,
  moduleName: (record: SourceRow) => string = componentName,
): CombatHardpoint[] {
  const groups = new Map<string, CombatHardpoint>();
  for (const m of shipOperational(c, moduleName).modules) {
    if (!/hardpoint/i.test(m.slot) || /^tinyhardpoint/i.test(m.slot)) continue;
    const r = m.record,
      symbol = journalSymbol(r.Item),
      model = moduleBySymbol.get(symbol);
    const clip = numeric(r.AmmoInClip) && Number.isInteger(r.AmmoInClip) ? r.AmmoInClip : null;
    const reserve =
      numeric(r.AmmoInHopper) && Number.isInteger(r.AmmoInHopper) ? r.AmmoInHopper : null;
    const fuel = /plasmaslug/i.test(
      String(r.Engineering?.ExperimentalEffect ?? '').replace(/[^a-z]/gi, ''),
    );
    const energy = !!model && numeric(model.damage) && !numeric(model.ammo) && !numeric(model.clip);
    const ammo = fuel
      ? 'fuel'
      : energy
        ? 'energy'
        : clip !== null || reserve !== null
          ? 'recorded'
          : 'unknown';
    const damage = model?.damagedist;
    const names: Record<string, string> = {
      T: 'Thermal',
      K: 'Kinetic',
      X: 'Explosive',
      A: 'Absolute',
      E: 'Anti-xeno',
    };
    const baseDamage = damage
      ? Object.entries(damage)
          .filter(([, n]) => numeric(n) && n > 0)
          .map(([k]) => names[k] ?? 'Unknown')
          .join(' / ')
      : 'Unavailable';
    const key = JSON.stringify([symbol, r.Engineering ?? null, m.enabled, clip, reserve, ammo]);
    const group = groups.get(key);
    if (group) {
      group.count++;
      group.slots.push(m.slot);
    } else
      groups.set(key, {
        key,
        name: m.name,
        count: 1,
        baseDamage: baseDamage || 'Unavailable',
        clip,
        reserve,
        ammo,
        enabled: m.enabled,
        slots: [m.slot],
      });
  }
  return [...groups.values()];
}
