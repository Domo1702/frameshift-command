import type { SourceRow } from './source-row';
import { componentName, journalSymbol, moduleBySymbol } from './catalog';
import { numeric, shipOperational } from './operations';
import type { Commander } from './types';
import { isOneOf } from './closed-sets';
import { englishText, type CatalogueKey } from './localized-text';

const damageCodes = ['T', 'K', 'X', 'A', 'E'] as const;
/** A damage type by the code FDevIDs' `damagedist` uses; `?` for a code FrameShift does not know. */
export type DamageCode = (typeof damageCodes)[number] | '?';
/** The damage types' names in the catalogue, by code. */
export const damageTypeKeys = {
  T: 'combat:combatShipStatus.damage.thermal',
  K: 'combat:combatShipStatus.damage.kinetic',
  X: 'combat:combatShipStatus.damage.explosive',
  A: 'combat:combatShipStatus.damage.absolute',
  E: 'combat:combatShipStatus.damage.antiXeno',
  '?': 'combat:combatShipStatus.damage.unknown',
} as const satisfies Record<DamageCode, CatalogueKey>;

export type CombatHardpoint = {
  key: string;
  name: string;
  count: number;
  /** The damage types in English, joined: `Kinetic / Thermal`, or `Unavailable`. */
  baseDamage: string;
  /** The same as codes a screen names in its language (`T`, `K`, `X`, `A`, `E`; `?` for one not known); null when unavailable. */
  damage: readonly DamageCode[] | null;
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
    const kinds = damage
      ? Object.entries(damage)
          .filter(([, n]) => numeric(n) && n > 0)
          .map(([k]): DamageCode => (isOneOf(damageCodes, k) ? k : '?'))
      : null;
    const baseDamage = kinds
      ? kinds.map((k) => englishText({ key: damageTypeKeys[k] })).join(' / ')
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
        damage: kinds?.length ? kinds : null,
        clip,
        reserve,
        ammo,
        enabled: m.enabled,
        slots: [m.slot],
      });
  }
  return [...groups.values()];
}
