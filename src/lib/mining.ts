import { miningCatalogue } from './intelligence';
import type { JournalRecord } from './types';
import { compareNearbyReports } from './search-preferences';

export type MiningLocationKind = 'rings' | 'raw' | 'planetary';
export function localMiningBodies(
  bodies: JournalRecord[],
  origin: string,
  all: boolean,
  search: string,
) {
  const needle = search.trim().toLowerCase();
  return bodies.filter(
    (b) =>
      (all || b.system === origin) &&
      `${b.system ?? ''} ${b.body ?? ''} ${(b.materials ?? []).map((m: JournalRecord) => m.Name).join(' ')}`
        .toLowerCase()
        .includes(needle),
  );
}
export function miningBodyRows(kind: MiningLocationKind, bodies: JournalRecord[], target: string) {
  const resource = miningCatalogue.commodities.find((r) => r.name === target);
  return bodies
    .flatMap((body) => {
      if (kind === 'rings')
        return (body.rings ?? [])
          .filter((ring: JournalRecord) => resource?.rings.includes(ring.type))
          .map((ring: JournalRecord) => ({
            ...body,
            ring: ring.name,
            composition: ring.type,
            observed: body.updated_at,
          }));
      if (body.is_landable !== true) return [];
      if (kind === 'raw') {
        const material = (body.materials ?? []).find(
          (m: JournalRecord) =>
            m.name === target && Number.isFinite(m.share) && m.share > 0 && m.share <= 100,
        );
        return material ? [{ ...body, share: material.share, observed: body.updated_at }] : [];
      }
      const signal = (body.signals ?? []).find(
        (s: JournalRecord) =>
          s.name === 'Planetary Mining Location' && Number.isInteger(s.count) && s.count > 0,
      );
      return signal ? [{ ...body, sites: signal.count, observed: body.signals_updated_at }] : [];
    })
    .sort((a, b) => compareNearbyReports(a, b, a.observed, b.observed));
}
