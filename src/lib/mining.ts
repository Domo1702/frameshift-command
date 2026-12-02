import { miningCatalogue } from './intelligence';
import type { SpanshRow } from './spansh';
import { compareNearbyReports } from './search-preferences';

export type MiningLocationKind = 'rings' | 'raw' | 'planetary';
/** A Spansh body as a mining location: a matching ring, a raw-material share, or a count of Rhino sites. */
export type MiningBodyRow = SpanshRow & {
  ring?: string;
  composition?: string;
  share?: number;
  sites?: number;
  observed?: string;
};
export function miningBodyRows(
  kind: MiningLocationKind,
  bodies: SpanshRow[],
  target: string,
): MiningBodyRow[] {
  const resource = miningCatalogue.commodities.find((r) => r.name === target);
  return bodies
    .flatMap((body): MiningBodyRow[] => {
      if (kind === 'rings')
        return (body.rings ?? [])
          .filter((ring) => ring.type != null && resource?.rings.includes(ring.type))
          .map((ring) => ({
            ...body,
            ring: ring.name,
            composition: ring.type,
            observed: body.updated_at,
          }));
      if (body.is_landable !== true) return [];
      if (kind === 'raw') {
        const material = (body.materials ?? []).find(
          (m) =>
            m.name === target &&
            m.share != null &&
            Number.isFinite(m.share) &&
            m.share > 0 &&
            m.share <= 100,
        );
        return material ? [{ ...body, share: material.share, observed: body.updated_at }] : [];
      }
      const signal = (body.signals ?? []).find(
        (s) =>
          s.name === 'Planetary Mining Location' &&
          s.count != null &&
          Number.isInteger(s.count) &&
          s.count > 0,
      );
      return signal ? [{ ...body, sites: signal.count, observed: body.signals_updated_at }] : [];
    })
    .sort((a, b) => compareNearbyReports(a, b, a.observed, b.observed));
}
