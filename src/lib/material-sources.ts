import reference from '../../data/material-locations.json';
import { hgeRules, tradeRatio, tradableMaterials } from './intelligence';
import { materialBySymbol, normalize, type Material } from './catalog';
import { coordinates, distance } from './routes';
import { validLatitude, validLongitude, type SurfaceTarget } from './surface-navigation';
import type { Commander } from './types';
import { LocalizedError } from './localized-text';
export type MaterialSource = {
  id: string;
  materials: string[];
  systemName?: string;
  bodyName?: string;
  latitude?: number;
  longitude?: number;
  sourceType: string;
  siteName: string;
  notes: string;
  compatibility: string;
  confidence: string;
  observedAt: string | null;
  reviewedAt?: string;
  referenceUrl: string;
  personal?: boolean;
};
export const materialSourceVersion = reference.version;
// WHY: the JSON import types `observedAt` from its values alone (never null in the file), so the list is read as
// sources. The file is bundled; materials-inventory.test.ts checks every source's fields.
export const curatedSources = reference.sources as MaterialSource[];
export function materialSources(
  material: Pick<Material, 'symbol' | 'name'>,
  personal: MaterialSource[] = [],
): MaterialSource[] {
  const rows = [...curatedSources, ...personal].filter((s) =>
    s.materials.includes(material.symbol),
  );
  const rule = hgeRules.find((r) => normalize(r.material) === normalize(material.name));
  if (rule)
    rows.push({
      id: 'hge:' + material.symbol,
      materials: [material.symbol],
      sourceType: 'HGE',
      siteName: 'Matching faction conditions',
      notes: `${rule.states.join(' / ')}; ${rule.allegiances.join(' / ') || 'matching faction'}. Check the HGE Finder for current candidates. A matching system does not guarantee an HGE or its contents.`,
      compatibility: 'Live',
      confidence: 'Predicted',
      observedAt: null,
      referenceUrl: 'https://newp.io/engineeringguide',
    });
  return rows;
}
export function sourceGroup(s: MaterialSource) {
  return s.sourceType === 'HGE'
    ? 'HGE'
    : s.sourceType === 'Mission rewards'
      ? 'Mission'
      : s.latitude != null ||
          [
            'Crystal Shards',
            'Brain Trees',
            'Geological site',
            'Settlement',
            'Crashed ship',
            'Data beacon',
          ].includes(s.sourceType)
        ? 'Surface'
        : 'Other';
}
export function sourceFreshness(s: MaterialSource, mode = 'Live', now = Date.now()) {
  if (mode === 'Legacy' && (s.compatibility.includes('4.0') || s.compatibility === 'Live'))
    return 'Outdated / Needs Verification (Live terrain)';
  if (s.personal) return 'User-defined / personally verified';
  if (s.observedAt && now - Date.parse(s.observedAt) > 2 * 365.25 * 86400000)
    return 'Outdated / Needs Verification';
  return s.confidence;
}
export function sourceDistance(c: Commander | undefined, s: MaterialSource) {
  if (!s.systemName || !c?.system?.StarSystem) return null;
  const target = normalize(s.systemName);
  if (target === normalize(c.system.StarSystem)) return 0;
  const known = Object.entries(c.known_systems ?? {}).find(
    ([name]) => normalize(name) === target,
  )?.[1];
  const fixed = reference.systems.find((row) => normalize(row.name) === target);
  const from = coordinates(c.system.StarPos),
    to = coordinates(known?.coords) ?? coordinates(fixed?.coords);
  return from && to ? distance(from, to) : null;
}
export function sourceTarget(s: MaterialSource, materialId: string): SurfaceTarget | null {
  return s.systemName && s.bodyName && validLatitude(s.latitude) && validLongitude(s.longitude)
    ? {
        id: s.id,
        materialId,
        systemName: s.systemName,
        bodyName: s.bodyName,
        latitude: s.latitude,
        longitude: s.longitude,
        siteName: s.siteName,
        referenceUrl: s.referenceUrl,
        compatibility: s.compatibility,
        createdAt: new Date().toISOString(),
      }
    : null;
}
export function validatePersonalSource(raw: unknown): MaterialSource {
  if (!raw || typeof raw !== 'object')
    throw new LocalizedError('engineering:personalLocation.error.invalid');
  // WHY: a saved personal location is read in its own shape and then checked field by field below.
  const s = raw as MaterialSource;
  if (
    !s.personal ||
    typeof s.id !== 'string' ||
    !s.id.startsWith('personal:') ||
    !Array.isArray(s.materials) ||
    s.materials.length !== 1 ||
    !materialBySymbol.has(s.materials[0]) ||
    !sourceTarget(s, s.materials[0]) ||
    ![s.systemName, s.bodyName, s.siteName].every(
      (v) => typeof v === 'string' && v.trim() && v.length <= 200,
    ) ||
    typeof s.notes !== 'string' ||
    s.notes.length > 2000 ||
    typeof s.observedAt !== 'string' ||
    !Number.isFinite(Date.parse(s.observedAt))
  )
    throw new LocalizedError('engineering:personalLocation.error.incomplete');
  return {
    ...s,
    sourceType: 'Personal surface site',
    confidence: 'User-defined',
    compatibility: s.compatibility === 'Legacy' ? 'Legacy' : 'Live',
    referenceUrl: '',
    personal: true,
  };
}
export function tradeOptions(
  material: Omit<Material, 'grade'> & { grade: number | null },
  c: Commander | undefined,
) {
  if (material.grade == null || !tradableMaterials.some((m) => m.symbol === material.symbol))
    return [];
  const target = { ...material, grade: material.grade };
  return tradableMaterials
    .filter(
      (m) =>
        m.category === material.category &&
        m.symbol !== material.symbol &&
        (c?.materials[m.symbol]?.count ?? 0) > 0,
    )
    .map((m) => ({
      material: m,
      owned: Number(c?.materials[m.symbol]?.count ?? 0),
      ratio: tradeRatio(m, target),
    }))
    .slice(0, 12);
}
