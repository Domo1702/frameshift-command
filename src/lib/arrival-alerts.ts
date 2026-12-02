import { miningName, hotspotCommodities, hgeRules } from './intelligence';
import { currentSignals, isHighGradeSignal } from './signals';
import type { Commander, ProviderResult, Signal } from './types';
import type { Faction } from './generated/Faction';
import { spanshRows } from './spansh';

export type PristineSpot = {
  key: string;
  ring: string;
  body?: string;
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
/** What the arrival alerts see in the current system, whether or not anything is new. */
type ArrivalCurrent = {
  hge: number;
  spots: PristineSpot[];
  potential: string[];
  informationSpots: PristineSpot[];
};
export function arrivalVisitKey(c?: Commander) {
  return c?.system?.StarSystem
    ? `${c.id}:${c.system.StarSystem}:${c.system.SystemAddress ?? ''}:${c.system.evidence?.observed_at ?? ''}:${c.companion?.SurfaceSession?.timestamp ?? ''}`
    : '';
}
// History belongs to the location, not to each Location snapshot or scan refresh.
export function arrivalSystemKey(c?: Commander) {
  return c?.system?.StarSystem
    ? JSON.stringify([
        c.id,
        c.system.StarSystem.trim().toLowerCase(),
        c.system.SystemAddress == null ? null : String(c.system.SystemAddress),
      ])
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
      Date.parse(s.evidence.expires_at ?? '') > now,
  );
}
export function pristineJournalSpots(c: Commander | undefined, now: number): PristineSpot[] {
  return Object.values(c?.surface_bodies ?? {}).flatMap((body) => {
    const ringEvidence = body.ring_evidence;
    if (
      !sameName(body.system, c?.system?.StarSystem) ||
      !pristine(body.ReserveLevel) ||
      ringEvidence?.provider !== 'Journal' ||
      !dateKnown(ringEvidence.observed_at, now)
    )
      return [];
    if (
      c?.system?.SystemAddress != null &&
      String(body.system_address) !== String(c.system.SystemAddress)
    )
      return [];
    return (body.Rings ?? []).flatMap((ring) =>
      Object.values(c?.hotspots ?? {}).flatMap((h) => {
        const mineral = mappedMineral(h.type ?? '');
        if (
          !mineral ||
          h.body !== ring.Name ||
          !sameName(h.system, c?.system?.StarSystem) ||
          h.count == null ||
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
            key: `${ring.Name}:${mineral}:${h.evidence.observed_at}:${ringEvidence.observed_at}`,
            ring: ring.Name,
            body: typeof body.body === 'string' ? body.body : undefined,
            mineral,
            count: h.count,
            source: 'Mapped' as const,
            observed: h.evidence.observed_at,
            freshLocal:
              h.evidence.classification === 'LIVE_CONFIRMED' ||
              ringEvidence.classification === 'LIVE_CONFIRMED',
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
  requirePristine = true,
): PristineSpot[] {
  if (
    !result ||
    result.provider !== 'Spansh' ||
    !['COMMUNITY_REPORTED', 'CACHED'].includes(result.classification) ||
    !Number.isFinite(Date.parse(result.expires_at)) ||
    Date.parse(result.expires_at) <= now
  )
    return [];
  return spanshRows(result).flatMap((body) => {
    if (
      !sameName(body.system_name, system) ||
      (requirePristine ? !pristine(body.reserve_level) : pristine(body.reserve_level)) ||
      !Number.isFinite(body.distance) ||
      Math.abs(body.distance) > 0.000001
    )
      return [];
    return (body.rings ?? []).flatMap((ring) =>
      (ring.signals ?? []).flatMap((s) => {
        const mineral = mappedMineral(s.name ?? '');
        return mineral &&
          ring.name?.trim() &&
          s.count != null &&
          Number.isInteger(s.count) &&
          s.count > 0
          ? [
              {
                key: `${ring.name}:${mineral}`,
                ring: ring.name,
                body: body.name,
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
  const factions: Pick<Faction, 'Allegiance' | 'FactionState' | 'ActiveStates'>[] =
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
      factions.some((f) => {
        const states = [f.FactionState, ...(f.ActiveStates ?? []).map((s) => s.State)];
        return (
          rule.states.some((state) =>
            states.some(
              (v) =>
                typeof v === 'string' &&
                v.toLowerCase().replace(/[^a-z]/g, '') ===
                  state.toLowerCase().replace(/[^a-z]/g, ''),
            ),
          ) &&
          (!rule.allegiances.length || rule.allegiances.includes(f.Allegiance ?? ''))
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
  informationSpots?: PristineSpot[];
  eventIds?: string[];
};
export type SystemNotification = ArrivalOpportunity & {
  id: number;
  scope: string;
  observedAt: number;
};
// Stateful only for this app session. Historical imports, switching profiles and
// repeated snapshots do not replay notifications. Each type notifies once per visit.
export class ArrivalTracker {
  visit = '';
  commander = '';
  session = '';
  armed = false;
  private knownHge = new Set<string>();
  private knownMining = new Map<string, string>();
  private announced = new Set<string>();
  inspect(
    c: Commander | undefined,
    enabled: boolean,
    demo: boolean,
    now: number,
    report?: ProviderResult,
    miningReports: ProviderResult[] = [],
  ) {
    const key = arrivalVisitKey(c);
    const session = c?.companion?.SurfaceSession?.timestamp ?? '';
    const local = pristineJournalSpots(c, now);
    const pristineKeys = new Set(local.map((s) => `${s.ring}:${s.mineral}`));
    const localInformation: PristineSpot[] = Object.values(c?.hotspots ?? {}).flatMap((h) => {
      const mineral = mappedMineral(h.type ?? '');
      if (
        !mineral ||
        !sameName(h.system, c?.system?.StarSystem) ||
        typeof h.body !== 'string' ||
        !h.body.trim() ||
        h.count == null ||
        !Number.isInteger(h.count) ||
        h.count <= 0 ||
        h.evidence?.provider !== 'Journal' ||
        !dateKnown(h.evidence.observed_at, now) ||
        (h.system_address != null &&
          c?.system?.SystemAddress != null &&
          String(h.system_address) !== String(c.system.SystemAddress)) ||
        pristineKeys.has(`${h.body}:${mineral}`)
      )
        return [];
      return [
        {
          key: `${h.body}:${mineral}:${h.evidence.observed_at}`,
          ring: h.body,
          body: Object.values(c?.surface_bodies ?? {}).find(
            (b) =>
              sameName(b.system, c?.system?.StarSystem) &&
              (b.system_address == null ||
                c?.system?.SystemAddress == null ||
                String(b.system_address) === String(c.system.SystemAddress)) &&
              b.Rings?.some((r) => r.Name === h.body),
          )?.body,
          mineral,
          count: h.count,
          source: 'Mapped' as const,
          observed: h.evidence.observed_at,
          freshLocal: h.evidence.classification === 'LIVE_CONFIRMED',
        },
      ];
    });
    const hge = liveHgeSignals(c, now);
    const signature = (s: Signal) =>
      `${s.evidence.source_id}:${s.evidence.observed_at}:${s.USSType ?? s.SignalName}:${s.TimeRemaining ?? ''}:${Object.entries(c?.signals ?? {}).find(([, value]) => value === s)?.[0] ?? ''}`;
    // `key` is empty unless the commander has a current system, so the last check only tells the compiler so.
    if (!enabled || demo || !key || !c?.system) {
      this.visit = '';
      this.commander = '';
      this.session = '';
      this.armed = false;
      const nothing: ArrivalCurrent = { hge: 0, spots: [], potential: [], informationSpots: [] };
      return { key, opportunity: null, current: nothing };
    }
    const system = c.system;
    if (key !== this.visit) {
      this.armed =
        this.commander === c.id &&
        this.session === session &&
        !!this.visit &&
        ['FSDJump', 'CarrierJump'].includes(system.event ?? '') &&
        system.evidence?.classification === 'LIVE_CONFIRMED' &&
        dateKnown(system.evidence?.observed_at, now);
      this.visit = key;
      this.commander = c.id;
      this.session = session;
      this.announced.clear();
      this.knownHge = new Set(this.armed ? [] : hge.map(signature));
      this.knownMining = new Map(
        this.armed
          ? []
          : [...local, ...localInformation].map((s) => [
              `${s.ring}:${s.mineral}:${pristineKeys.has(`${s.ring}:${s.mineral}`) ? 'pristine' : 'hotspot'}`,
              `${s.source}:${s.count}`,
            ]),
      );
    }
    const reports = this.armed
      ? [report, ...miningReports].filter((r): r is ProviderResult => !!r)
      : [];
    const remote = reports.flatMap((r) => pristineCommunitySpots(r, system.StarSystem ?? '', now));
    const byRing = new Map<string, PristineSpot>();
    [...remote, ...local].forEach((s) => byRing.set(`${s.ring}:${s.mineral}`, s));
    const spots = [...byRing.values()];
    const informationByRing = new Map<string, PristineSpot>();
    [
      ...reports.flatMap((r) => pristineCommunitySpots(r, system.StarSystem ?? '', now, false)),
      ...localInformation,
    ].forEach((s) => {
      if (!byRing.has(`${s.ring}:${s.mineral}`)) informationByRing.set(`${s.ring}:${s.mineral}`, s);
    });
    const informationSpots = [...informationByRing.values()];
    const freshHge = hge.filter((s) => !this.knownHge.has(signature(s)));
    const freshSpots = spots.filter(
      (s) =>
        (this.armed || s.freshLocal) &&
        this.knownMining.get(`${s.ring}:${s.mineral}:pristine`) !== `${s.source}:${s.count}`,
    );
    const freshInformation = informationSpots.filter(
      (s) =>
        (this.armed || s.freshLocal) &&
        this.knownMining.get(`${s.ring}:${s.mineral}:hotspot`) !== `${s.source}:${s.count}`,
    );
    hge.forEach((s) => this.knownHge.add(signature(s)));
    spots.forEach((s) =>
      this.knownMining.set(`${s.ring}:${s.mineral}:pristine`, `${s.source}:${s.count}`),
    );
    informationSpots.forEach((s) =>
      this.knownMining.set(`${s.ring}:${s.mineral}:hotspot`, `${s.source}:${s.count}`),
    );
    const potential = this.armed ? potentialHgeMaterials(c) : [];
    const newPotential = potential.length > 0 && !this.announced.has('potential');
    if (newPotential) this.announced.add('potential');
    const notify =
      newPotential || freshHge.length > 0 || freshSpots.length > 0 || freshInformation.length > 0;
    const current: ArrivalCurrent = { hge: hge.length, spots, potential, informationSpots };
    return {
      key,
      current,
      opportunity: notify
        ? {
            visit: key,
            system: system.StarSystem,
            hge: freshHge.length ? hge.length : 0,
            spots: freshSpots,
            informationSpots: freshInformation,
            eventIds: freshHge.map(signature),
            potential: newPotential ? potential : [],
          }
        : null,
    };
  }
}
