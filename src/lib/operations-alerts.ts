import type { Commander } from './types';
import {
  ageMs,
  commodityName,
  composition,
  statusTelemetry,
  shipOperational,
  type OperationRecord,
} from './operations';
import type { NotificationInput } from './notification-core';
function id(value: string) {
  let n = 2166136261;
  for (const x of value) n = Math.imul(n ^ x.charCodeAt(0), 16777619);
  return (n >>> 0).toString(16);
}

export function miningCargoAlert(
  c: Commander,
  watching: boolean,
  demo: boolean,
  now = Date.now(),
): NotificationInput | null {
  const o = c.operations,
    p = o?.mining_settings,
    t = statusTelemetry(c, watching, demo, now),
    capacity = shipOperational(c).capacity;
  if (
    !o?.mining.started ||
    !p ||
    (!p.notifications && !p.speech) ||
    !t.available ||
    t.cargo === null ||
    !capacity ||
    t.cargo / capacity < 0.9
  )
    return null;
  return {
    id: `operations:cargo:${c.id}:${t.stamp}`,
    scope: `live:${c.id}`,
    category: 'mining',
    severity: 'high',
    title: 'Mining cargo nearly full',
    description: `${t.cargo} / ${capacity} t · ${Math.round((100 * t.cargo) / capacity)}% full`,
    source: 'Status',
    sourceId: String(t.stamp),
    verification: 'journal',
    timestamp: t.stamp,
    system: c.system?.StarSystem,
    systemKey: String(c.system?.SystemAddress ?? c.system?.StarSystem),
    dedupKey: `operations:cargo:${t.stamp}`,
    destination: { module: 'Mining' },
    operation: { kind: 'cargo', speech: p.speech },
  };
}

/** Controlled, opt-in alerts from new observations only. Never infer kills or earnings. */
export function operationAlert(
  c: Commander,
  r: OperationRecord,
  now = Date.now(),
): NotificationInput | null {
  const o = c.operations;
  if (
    !o ||
    r.historical ||
    ageMs(r.timestamp, now) > 10000 ||
    r.system !== c.system?.StarSystem ||
    r.ship !== String(c.current_ship)
  )
    return null;
  const d = r.data;
  let kind = '',
    title = '',
    description = '',
    name: string | undefined,
    value: number | undefined;
  let category: 'mining' | 'combat' = r.kind;
  let critical = false;
  if (r.event === 'ProspectedAsteroid') {
    if (d.MotherlodeMaterial) {
      kind = 'core';
      name = commodityName(d.MotherlodeMaterial, d.MotherlodeMaterial_Localised);
      title = 'Asteroid core reported';
      description = name;
    } else {
      // Composition threshold, not a claim about market value or extraction yield.
      const material = composition(d).find(
        (m) =>
          /platinum|painite|lowtemperaturediamonds/i.test(m.symbol) &&
          m.percent !== null &&
          m.percent >= 20,
      );
      if (material) {
        kind = 'composition';
        name = material.name;
        title = 'Notable prospector composition';
        description = `${name} · ${material.percent}% reported`;
      }
    }
  } else if (['HeatWarning', 'HeatDamage'].includes(r.event)) {
    category = o.mining.started && !o.combat.counts.attacks ? 'mining' : 'combat';
    kind = category === 'mining' ? 'heat-mining' : 'heat';
    title = 'Overheating warning';
    description = r.event === 'HeatDamage' ? 'Heat damage recorded' : 'Check your ship';
    critical = true;
  } else if (r.event === 'UnderAttack') {
    kind = 'attack';
    title = 'Under attack';
    description = 'Incoming attack reported';
    critical = true;
  } else if (r.event === 'ShieldState' && typeof d.ShieldsUp === 'boolean') {
    kind = d.ShieldsUp ? 'shield-up' : 'shield-down';
    title = d.ShieldsUp ? 'Shields restored' : 'Shields offline';
    description = 'Own ship shield state';
    critical = !d.ShieldsUp;
  } else if (
    r.event === 'HullDamage' &&
    d.Fighter !== true &&
    typeof d.Health === 'number' &&
    d.Health >= 0 &&
    d.Health <= 0.4
  ) {
    kind = 'hull';
    title = 'Serious hull damage';
    description = `Last reported hull · ${Math.round(d.Health * 100)}%`;
    critical = true;
  } else if (['Bounty', 'FactionKillBond', 'CapShipBond'].includes(r.event)) {
    value = d.TotalReward ?? d.Reward;
    if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) {
      kind = r.event === 'Bounty' ? 'bounty' : 'bond';
      title = kind === 'bounty' ? 'Bounty awarded' : 'Combat bond awarded';
      description = `${value.toLocaleString()} Cr · awarded, not redeemed`;
    }
  }
  const prefs = category === 'mining' ? o.mining_settings : o.combat_settings;
  if (!kind || (!prefs.notifications && !prefs.speech)) return null;
  return {
    id: `operations:${id(`${c.id}:${r.id}:${kind}`)}`,
    scope: `live:${c.id}`,
    category,
    severity: critical ? 'high' : 'info',
    title,
    description,
    source: 'Journal',
    sourceId: r.id,
    verification: 'journal',
    timestamp: r.timestamp,
    system: r.system,
    systemKey: String(c.system?.SystemAddress ?? r.system),
    dedupKey: `operations:${r.id}:${kind}`,
    destination: { module: category === 'mining' ? 'Mining' : 'Combat Operations' },
    operation: { kind, name, value, speech: prefs.speech },
  };
}
