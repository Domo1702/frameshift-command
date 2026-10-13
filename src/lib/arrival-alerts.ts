import { miningName, hotspotCommodities, hgeRules } from './intelligence';
import { currentSignals, isHighGradeSignal } from './signals';
import type { Commander, JournalRecord, ProviderResult } from './types';

export type PristineSpot = {
  key: string;
  ring: string;
  mineral: string;
  count: number;
  source: 'Mapped' | 'Reported';
  observed?: string;
  freshLocal: boolean;
};
const pristine = (value: unknown) =>
  typeof value === 'string' &&
  ['pristine', 'pristineresources'].includes(value.toLowerCase().replace(/[^a-z]/g, ''));
const dateKnown = (value: unknown, now: number) =>
  typeof value === 'string' && Number.isFinite(Date.parse(value)) && Date.parse(value) <= now;
const sameName = (a: unknown, b: unknown) =>
  typeof a === 'string' &&
  typeof b === 'string' &&
  a.trim().toLowerCase() === b.trim().toLowerCase();
const mappedMineral = (value: string) =>
  hotspotCommodities.find((name) => miningName(name) === miningName(value));
export function arrivalVisitKey(c?: Commander) {
  return c?.system?.StarSystem
    ? `${c.id}:${c.system.StarSystem}:${c.system.SystemAddress ?? ''}:${c.system.evidence?.observed_at ?? ''}`
    : '';
}
export function liveHgeSignals(c: Commander | undefined, now: number) {
  return currentSignals(c, now).filter(
    (s) =>
      isHighGradeSignal(s) &&
      s.evidence?.provider === 'Journal' &&
      s.evidence.classification === 'LIVE_CONFIRMED' &&
      dateKnown(s.evidence.observed_at, now) &&
      Number.isFinite(Date.parse(s.evidence.expires_at ?? '')) &&
      Date.parse(s.evidence.expires_at) > now,
  );
}
export function pristineJournalSpots(c: Commander | undefined, now: number): PristineSpot[] {
  return Object.values(c?.surface_bodies ?? {}).flatMap((body) => {
    if (
      !sameName(body.system, c?.system?.StarSystem) ||
      !pristine(body.reserve_level) ||
      body.ring_evidence?.provider !== 'Journal' ||
      !dateKnown(body.ring_evidence.observed_at, now)
    )
      return [];
    if (
      c?.system?.SystemAddress != null &&
      String(body.system_address) !== String(c.system.SystemAddress)
    )
      return [];
    return (body.rings ?? []).flatMap((ring: JournalRecord) =>
      Object.values(c?.hotspots ?? {}).flatMap((h) => {
        const mineral = mappedMineral(h.type ?? '');
        if (
          !mineral ||
          h.body !== ring.Name ||
          !sameName(h.system, c?.system?.StarSystem) ||
          !Number.isInteger(h.count) ||
          h.count <= 0 ||
          h.evidence?.provider !== 'Journal' ||
          !dateKnown(h.evidence.observed_at, now)
        )
          return [];
        if (
          c?.system?.SystemAddress != null &&
          String(h.system_address) !== String(c.system.SystemAddress)
        )
          return [];
        return [
          {
            key: `${ring.Name}:${mineral}:${h.evidence.observed_at}:${body.ring_evidence.observed_at}`,
            ring: ring.Name,
            mineral,
            count: h.count,
            source: 'Mapped' as const,
            observed: h.evidence.observed_at,
            freshLocal:
              h.evidence.classification === 'LIVE_CONFIRMED' ||
              body.ring_evidence.classification === 'LIVE_CONFIRMED',
          },
        ];
      }),
    );
  });
}
export function pristineCommunitySpots(
  result: ProviderResult | undefined,
  system: string,
  now: number,
): PristineSpot[] {
  if (
    !result ||
    result.provider !== 'Spansh' ||
    !['COMMUNITY_REPORTED', 'CACHED'].includes(result.classification) ||
    !Number.isFinite(Date.parse(result.expires_at)) ||
    Date.parse(result.expires_at) <= now
  )
    return [];
  return (result.data.results ?? []).flatMap((body: JournalRecord) => {
    if (
      !sameName(body.system_name, system) ||
      !pristine(body.reserve_level) ||
      !Number.isFinite(body.distance) ||
      Math.abs(body.distance) > 0.000001
    )
      return [];
    return (body.rings ?? []).flatMap((ring: JournalRecord) =>
      (ring.signals ?? []).flatMap((s: JournalRecord) => {
        const mineral = mappedMineral(s.name ?? '');
        return mineral &&
          typeof ring.name === 'string' &&
          ring.name.trim() &&
          Number.isInteger(s.count) &&
          s.count > 0
          ? [
              {
                key: `${ring.name}:${mineral}`,
                ring: ring.name,
                mineral,
                count: s.count,
                source: 'Reported' as const,
                observed: ring.signals_updated_at,
                freshLocal: false,
              },
            ]
          : [];
      }),
    );
  });
}
// Arrival predictions use only the current journal's faction conditions. Pending
// states and unrelated factions never combine to produce a match.
export function potentialHgeMaterials(c?: Commander): string[] {
  const system = c?.system;
  if (!system) return [];
  const factions =
    Array.isArray(system.Factions) && system.Factions.length
      ? system.Factions
      : [
          {
            Allegiance: system.SystemAllegiance,
            FactionState: system.SystemFaction?.FactionState ?? system.SystemState,
          },
        ];
  const materials = hgeRules
    .filter((rule) =>
      factions.some((f: JournalRecord) => {
        const states = [
          f.FactionState,
          ...(Array.isArray(f.ActiveStates)
            ? f.ActiveStates.map((s: JournalRecord) => s.State)
            : []),
        ];
        return (
          rule.states.some((state) =>
            states.some(
              (v) =>
                typeof v === 'string' &&
                v.toLowerCase().replace(/[^a-z]/g, '') ===
                  state.toLowerCase().replace(/[^a-z]/g, ''),
            ),
          ) &&
          (!rule.allegiances.length || rule.allegiances.includes(f.Allegiance))
        );
      }),
    )
    .map((r) => r.material);
  if (materials.includes('Core Dynamics Composites')) materials.push('Proprietary Composites');
  return [...new Set(materials)];
}
export type ArrivalOpportunity = {
  visit: string;
  system: string;
  hge: number;
  potential?: string[];
  spots: PristineSpot[];
};
// Stateful only for this app session. Historical imports, switching profiles and
// repeated snapshots do not replay notifications. Each type notifies once per visit.
export class ArrivalTracker {
  visit = '';
  commander = '';
  armed = false;
  private knownHge = new Set<string>();
  private knownMining = new Set<string>();
  private announced = new Set<string>();
  inspect(
    c: Commander | undefined,
    enabled: boolean,
    demo: boolean,
    now: number,
    report?: ProviderResult,
  ) {
    const key = arrivalVisitKey(c);
    const local = pristineJournalSpots(c, now);
    const hge = liveHgeSignals(c, now);
    const signature = (s: JournalRecord) =>
      `${s.evidence.source_id}:${s.evidence.observed_at}:${s.USSType ?? s.SignalName}`;
    if (!enabled || demo || !key) {
      this.visit = '';
      this.commander = '';
      this.armed = false;
      return {
        key,
        opportunity: null,
        current: { hge: 0, spots: [] as PristineSpot[], potential: [] as string[] },
      };
    }
    if (key !== this.visit) {
      this.armed =
        this.commander === c!.id &&
        !!this.visit &&
        ['FSDJump', 'CarrierJump'].includes(c!.system!.event) &&
        c!.system!.evidence?.classification === 'LIVE_CONFIRMED' &&
        dateKnown(c!.system!.evidence?.observed_at, now);
      this.visit = key;
      this.commander = c!.id;
      this.announced.clear();
      this.knownHge = new Set(this.armed ? [] : hge.map(signature));
      this.knownMining = new Set(this.armed ? [] : local.map((s) => s.key));
    }
    const remote = this.armed ? pristineCommunitySpots(report, c!.system!.StarSystem, now) : [];
    const byRing = new Map<string, PristineSpot>();
    [...remote, ...local].forEach((s) => byRing.set(`${s.ring}:${s.mineral}`, s));
    const spots = [...byRing.values()];
    const newHge = hge.some((s) => !this.knownHge.has(signature(s)));
    const newMining = this.armed
      ? spots.length > 0
      : local.some((s) => s.freshLocal && !this.knownMining.has(s.key));
    hge.forEach((s) => this.knownHge.add(signature(s)));
    local.forEach((s) => this.knownMining.add(s.key));
    const potential = this.armed ? potentialHgeMaterials(c) : [];
    const newPotential = potential.length > 0 && !this.announced.has('potential');
    if (newPotential) this.announced.add('potential');
    const notify =
      newPotential ||
      (newHge && !this.announced.has('hge')) ||
      (newMining && !this.announced.has('mining'));
    if (newHge) this.announced.add('hge');
    if (newMining) this.announced.add('mining');
    const current = { hge: hge.length, spots, potential };
    return {
      key,
      current,
      opportunity: notify
        ? {
            visit: key,
            system: c!.system!.StarSystem,
            hge: newHge ? hge.length : 0,
            spots: newMining ? spots : [],
            potential: newPotential ? potential : [],
          }
        : null,
    };
  }
}
