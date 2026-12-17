import type { PristineSpot } from './arrival-alerts';
import type { MiningNotificationFinding, NotificationInput } from './notification-core';

// Prefer the actual parent name; ring-only records use the game's standard "A Ring" suffix.
export const miningNotificationBody = (spot: PristineSpot) =>
  (typeof spot.body === 'string' && spot.body.trim()) ||
  spot.ring.replace(/\s+[A-Z]\s+Ring$/i, '').trim();
const bodyKey = (spot: PristineSpot) => miningNotificationBody(spot).toLowerCase();
// A bounded content key, not a security hash; large multi-ring snapshots must not exceed dedup limits.
const snapshotKey = (findings: MiningNotificationFinding[]) => {
  let hash = 14695981039346656037n;
  for (const char of JSON.stringify(findings))
    hash = BigInt.asUintN(64, (hash ^ BigInt(char.codePointAt(0) ?? 0)) * 1099511628211n);
  return hash.toString(16);
};

export function miningBodyNotifications(
  current: { spots: PristineSpot[]; informationSpots: PristineSpot[] },
  fresh: { spots: PristineSpot[]; informationSpots?: PristineSpot[] },
): Pick<
  NotificationInput,
  | 'groupKey'
  | 'bodyKey'
  | 'body'
  | 'title'
  | 'description'
  | 'localizedCopy'
  | 'source'
  | 'sourceId'
  | 'verification'
  | 'severity'
  | 'dedupKey'
  | 'miningFindings'
>[] {
  const affected = new Set([...fresh.spots, ...(fresh.informationSpots ?? [])].map(bodyKey));
  const groups = new Map<string, { body: string; findings: MiningNotificationFinding[] }>();
  for (const [pristine, spots] of [
    [true, current.spots],
    [false, current.informationSpots],
  ] as const)
    for (const spot of spots) {
      const key = bodyKey(spot);
      if (!affected.has(key)) continue;
      const group = groups.get(key) ?? { body: miningNotificationBody(spot), findings: [] };
      const finding: MiningNotificationFinding = {
        ring: spot.ring,
        material: spot.mineral,
        count: spot.count,
        pristine,
        source: spot.source === 'Mapped' ? 'journal' : 'community',
      };
      const index = group.findings.findIndex(
        (f) => f.ring === finding.ring && f.material === finding.material,
      );
      if (index < 0) group.findings.push(finding);
      else if (finding.source === 'journal') group.findings[index] = finding;
      groups.set(key, group);
    }
  return [...groups].map(([key, { body, findings }]) => {
    findings.sort((a, b) => a.ring.localeCompare(b.ring) || a.material.localeCompare(b.material));
    const local = findings.some((f) => f.source === 'journal'),
      remote = findings.some((f) => f.source === 'community'),
      pristine = findings.some((f) => f.pristine),
      rings = new Set(findings.map((f) => f.ring)).size,
      count = findings.reduce((sum, f) => sum + f.count, 0);
    return {
      groupKey: `mining-body:${key}`,
      bodyKey: key,
      body,
      title: pristine ? 'Pristine mining hotspot identified' : 'Mining hotspot detected',
      localizedCopy: {
        title: pristine ? 'events.miningPristine' : 'events.miningDetected',
        detail: { key: 'events.miningSummary', values: { hotspots: count, rings } },
      },
      description: `${count} hotspot${count === 1 ? '' : 's'} across ${rings} ring${rings === 1 ? '' : 's'}. Evidence and reserve status are listed per resource.`,
      source:
        local && remote
          ? 'Live journal + Spansh community report'
          : local
            ? 'Live journal'
            : 'Spansh community report',
      sourceId: `mining-body:${key}`,
      verification:
        local && remote
          ? ('unknown' as const)
          : local
            ? ('journal' as const)
            : ('community' as const),
      severity: findings.some((f) => f.pristine && f.source === 'journal')
        ? ('high' as const)
        : local
          ? ('info' as const)
          : ('potential' as const),
      dedupKey: `body:${key}:${snapshotKey(findings)}`,
      miningFindings: findings,
    };
  });
}
