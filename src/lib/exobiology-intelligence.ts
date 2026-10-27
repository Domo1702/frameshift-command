import type { JournalRecord, ProviderResult } from './types';
import {
  biologicalSignals,
  bodyOrganics,
  organicName,
  organicValue,
  speciesReference,
  symbol,
  type ExplorerIndex,
} from './explorer';
import { environmentPredictions, bioNormalize } from './exobiology-predictions';

export type BiologyStatus =
  'Known from Community' | 'Signals Confirmed' | 'Species Confirmed' | 'Predicted' | 'Unknown';
export type BiologySpecies = {
  id: string;
  name: string;
  genus: string;
  status: BiologyStatus;
  confidence: string;
  rank: number;
  value?: number;
  complete: boolean;
  evidence: string[];
  source: string;
  model?: string;
};
export type BiologyBody = {
  key: string;
  body: JournalRecord;
  species: BiologySpecies[];
  status: BiologyStatus;
  signals?: number;
  reportedSignals?: number;
  confidence: number;
  opportunityRank: number;
  estimate?: number;
  completed: number;
  remaining?: number;
  bonus?: number;
  hasAlternatives: boolean;
  unknownValues: boolean;
  community: boolean;
  firstFootfall: 'Unverified';
  reason: string;
};
export const geneticGenera = new Set([
  'aleoids',
  'bacterial',
  'cactoid',
  'clypeus',
  'conchas',
  'electricae',
  'fonticulus',
  'shrubs',
  'fumerolas',
  'fungoids',
  'osseus',
  'recepta',
  'stratum',
  'tubus',
  'tussocks',
]);
const references = [...speciesReference.values()];
export function communitySpecies(name: string) {
  const base = name.split(' - ')[0];
  return references.find((s) => bioNormalize(s.name) === bioNormalize(base));
}
export function biologyBodies(
  bodies: JournalRecord[],
  index: ExplorerIndex,
  report: ProviderResult | undefined,
  systemKey: string,
  predictions: boolean,
): BiologyBody[] {
  const remote: JournalRecord[] = Array.isArray(report?.data?.bodies) ? report!.data.bodies : [];
  const merged = bodies.map((body) => {
    const match = remote.find(
      (r) =>
        r.BodyID === body.BodyID &&
        typeof r.body === 'string' &&
        (!body.body || bioNormalize(r.body) === bioNormalize(body.body)),
    );
    const result = { ...body };
    const communityFields: string[] = [];
    if (match)
      for (const key of [
        'PlanetClass',
        'Landable',
        'Atmosphere',
        'AtmosphereType',
        'SurfaceTemperature',
        'SurfaceGravity',
        'SurfacePressure',
        'DistanceFromArrivalLS',
        'Volcanism',
      ])
        if (result[key] == null && match[key] != null) {
          result[key] = match[key];
          communityFields.push(key);
        }
    return { body: result, remote: match, communityFields };
  });
  for (const r of remote)
    if (!bodies.some((b) => b.BodyID === r.BodyID))
      merged.push({
        body: { ...r, key: `${systemKey}:community:${r.BodyID}`, explorer_system_key: systemKey },
        remote: r,
        communityFields: ['All physical properties'],
      });
  return merged
    .filter(
      ({ body, remote }) =>
        !body.StarType &&
        body.Landable !== false &&
        !String(body.body ?? '')
          .toLowerCase()
          .endsWith(' ring') &&
        (body.Landable === true ||
          biologicalSignals(body) != null ||
          remote?.reported_species?.length ||
          bodyOrganics(index, body).length),
    )
    .map(({ body, remote, communityFields }) => {
      body.community_fields = communityFields;
      const species: BiologySpecies[] = [],
        records = [...bodyOrganics(index, body)].sort(
          (a, b) => Number(!!b.complete) - Number(!!a.complete),
        );
      const localIds = new Set<string>();
      for (const record of records) {
        const id = symbol(record.Species);
        if (localIds.has(id)) continue;
        localIds.add(id);
        species.push({
          id,
          name: organicName(record),
          genus: speciesReference.get(id)?.genus ?? symbol(record.Genus),
          status: 'Species Confirmed',
          confidence: 'Identified by journal',
          rank: 4,
          value: organicValue(record),
          complete: record.complete === true,
          source: 'Local Journal · ScanOrganic',
          evidence: [
            `Species identified ${record.first_recorded || record.last_recorded || '(date unavailable)'}`,
            record.complete
              ? 'Three samples analysed; base estimate, not a confirmed sale'
              : 'Sampling incomplete',
          ],
        });
      }
      for (const g of Array.isArray(body.genuses) ? body.genuses : []) {
        const genus = symbol(g.Genus);
        if (!genus || species.some((s) => s.genus === genus)) continue;
        species.push({
          id: `genus:${genus}`,
          name: `${g.Genus_Localised || genus} · species unknown`,
          genus,
          status: 'Signals Confirmed',
          confidence: 'Journal genus only',
          rank: 0.6,
          complete: false,
          source: 'Local Journal · SAASignalsFound',
          evidence: ['DSS identifies a genus, not its species or payout.'],
        });
      }
      for (const name of Array.isArray(remote?.reported_species) ? remote!.reported_species : []) {
        if (typeof name !== 'string') continue;
        const ref = communitySpecies(name),
          id = ref?.id ?? `report:${bioNormalize(name)}`;
        if (localIds.has(id) || species.some((s) => s.id === id)) continue;
        species.push({
          id,
          name,
          genus: ref?.genus ?? '',
          status: 'Known from Community',
          confidence: 'Reported sighting',
          rank: 3,
          value: ref && geneticGenera.has(ref.genus) ? ref.value : undefined,
          complete: false,
          source: 'Canonn Codex/organic reports',
          evidence: [
            `Previously reported on this body; retrieved ${report?.retrieved_at || 'date unavailable'}`,
            'Not confirmed by this Commander; discovery/first-footfall status unverified',
            ...(!ref || !geneticGenera.has(ref.genus)
              ? ['No supported genetic-sampling payout for this Codex entry']
              : []),
          ],
        });
      }
      if (predictions)
        for (const candidate of environmentPredictions(body)) {
          if (
            species.some(
              (s) =>
                ['Species Confirmed', 'Known from Community'].includes(s.status) &&
                (s.id === candidate.id || s.genus === candidate.genus),
            )
          )
            continue;
          species.push({
            id: candidate.id,
            name: candidate.name,
            genus: candidate.genus,
            status: 'Predicted',
            confidence:
              candidate.confidence === 'Supported'
                ? 'Genus + conditions match'
                : 'Conditions match',
            rank: candidate.confidence === 'Supported' ? 2 : 1,
            value: candidate.value,
            complete: false,
            evidence: candidate.evidence,
            source: candidate.source,
            model: candidate.model,
          });
        }
      // Keep genus confirmation as supporting evidence when a more specific candidate
      // is shown, rather than presenting the same genus as a second organism.
      for (let i = species.length - 1; i >= 0; i--) {
        const genus = species[i];
        if (genus.status !== 'Signals Confirmed') continue;
        const candidates = species.filter(
          (s) => s.status !== 'Signals Confirmed' && s.genus === genus.genus,
        );
        if (!candidates.length) continue;
        for (const candidate of candidates)
          candidate.evidence.push(
            'DSS confirms this genus only; the species uses the separately labelled evidence.',
          );
        species.splice(i, 1);
      }
      // Each predicted genus contains alternatives, not independent payout opportunities.
      const groups = new Map<string, number[]>();
      let identified = 0,
        completed = 0,
        unknownValues = false;
      for (const s of species) {
        if (s.value == null) {
          unknownValues = true;
          continue;
        }
        if (s.status === 'Species Confirmed') {
          identified += s.value;
          if (s.complete) completed += s.value;
        } else if (
          !species.some((local) => local.status === 'Species Confirmed' && local.genus === s.genus)
        ) {
          const key = s.genus || s.id;
          groups.set(key, [...(groups.get(key) ?? []), s.value]);
        }
      }
      const signals = biologicalSignals(body);
      const identifiedGenera = new Set(
        species.filter((s) => s.status === 'Species Confirmed').map((s) => s.genus),
      );
      const slots = signals == null ? Infinity : Math.max(0, signals - identifiedGenera.size);
      const groupValues = [...groups.values()].map((g) => Math.max(...g)).sort((a, b) => b - a);
      const other = groupValues.slice(0, slots).reduce((sum, value) => sum + value, 0);
      const estimate = identified + other || undefined;
      if (groupValues.length > slots) unknownValues = true;
      if (signals != null && signals > new Set(species.map((s) => s.genus || s.id)).size)
        unknownValues = true;
      const strongest = [...species].sort(
        (a, b) => b.rank - a.rank || (b.value ?? 0) - (a.value ?? 0),
      )[0];
      const status: BiologyStatus =
        strongest?.status ?? (signals != null && signals > 0 ? 'Signals Confirmed' : 'Unknown');
      const reason =
        strongest?.status === 'Species Confirmed'
          ? 'Journal identification supports the species and base value.'
          : strongest?.status === 'Known from Community'
            ? 'Canonn has a prior sighting on this body; verify locally.'
            : strongest
              ? 'Published environmental conditions match. Presence remains unconfirmed.'
              : signals
                ? 'Biological signals are confirmed; scan the body to identify genera and species.'
                : 'Insufficient evidence for an exobiology recommendation.';
      return {
        key: String(body.key),
        body,
        species,
        status,
        signals,
        reportedSignals: remote?.reported_signals ?? undefined,
        confidence: strongest?.rank ?? (signals ? 0.5 : 0),
        opportunityRank: Math.max(0, ...species.filter((s) => !s.complete).map((s) => s.rank)),
        estimate,
        completed,
        remaining: estimate != null ? Math.max(0, estimate - completed) : undefined,
        bonus: estimate != null ? Math.max(0, estimate - completed) * 4 : undefined,
        hasAlternatives: [...groups.values()].some((a) => a.length > 1),
        unknownValues,
        community: !!remote,
        firstFootfall: 'Unverified' as const,
        reason,
      };
    });
}
/** Findings require a body-specific observation, not environmental suitability alone.
 * Keep the broader model available for separately labelled potential-world notices.
 */
export function biologyFindings(rows: BiologyBody[]) {
  const strongestFirst = (a: BiologySpecies, b: BiologySpecies) =>
    Number(b.complete) - Number(a.complete) || b.rank - a.rank || (b.value ?? 0) - (a.value ?? 0);
  return rows
    .filter(
      (row) =>
        (row.signals ?? 0) > 0 ||
        (row.reportedSignals ?? 0) > 0 ||
        row.species.some(
          (s) => s.status === 'Species Confirmed' || s.status === 'Known from Community',
        ) ||
        (row.signals == null &&
          Array.isArray(row.body.genuses) &&
          row.body.genuses.some((g: JournalRecord) => geneticGenera.has(symbol(g.Genus)))),
    )
    .map((row) => ({
      row,
      species: [...row.species].sort(strongestFirst),
      possibilities: row.species.filter((s) => s.status === 'Predicted').length,
    }))
    .sort((a, b) => {
      const first = a.species[0],
        second = b.species[0];
      return first && second ? strongestFirst(first, second) : Number(!!second) - Number(!!first);
    });
}
export function recommendedBiology(rows: BiologyBody[]) {
  return rows
    .filter(
      (r) =>
        (r.remaining !== 0 || r.unknownValues) && (r.opportunityRank > 0 || (r.signals ?? 0) > 0),
    )
    .sort(
      (a, b) =>
        b.opportunityRank - a.opportunityRank ||
        (b.remaining ?? 0) - (a.remaining ?? 0) ||
        (a.body.DistanceFromArrivalLS ?? Infinity) - (b.body.DistanceFromArrivalLS ?? Infinity) ||
        Number(!!a.body.mapped_at) - Number(!!b.body.mapped_at),
    )[0];
}
