import type { ProviderResult } from './types';
import type { CommunityBody } from './generated/CommunityBody';
import type { CommunityExobiology } from './generated/CommunityExobiology';
import {
  biologicalSignals,
  bodyOrganics,
  organicName,
  organicValue,
  speciesReference,
  genusValueRange,
  known,
  symbol,
  type ExplorerIndex,
  type BodyFacts,
} from './explorer';
import {
  environmentPredictions,
  bioNormalize,
  type SpeciesEvidence,
} from './exobiology-predictions';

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
  evidence: SpeciesEvidence[];
  source: string;
  model?: string;
  tentative?: boolean;
};

/** One supported model match for a DSS-observed genus, not a personal species scan. */
export function speciesInferred(species: BiologySpecies, alternatives: BiologySpecies[]) {
  return (
    species.status === 'Predicted' &&
    !species.tentative &&
    species.rank === 2 &&
    alternatives.filter((s) => s.genus === species.genus).length === 1
  );
}
/** A body in the biology view: a scanned body (with community facts filling gaps) or one known only from community
 * reports. `community_fields` names the facts that came from the community. */
export type BiologyBodyRow = BodyFacts & { key?: string; community_fields?: string[] };
export type BiologyBody = {
  key: string;
  body: BiologyBodyRow;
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
  valueRange: BiologyValueRange;
  surveyStage: 'FSS' | 'DSS' | 'Identified' | 'Community' | 'Unsurveyed';
};
export type BiologyValueRange = { min?: number; max?: number; incomplete: boolean };
export function biologyRangeLabel(range: BiologyValueRange) {
  if (range.min == null || range.max == null) return 'No estimate';
  const scale = range.max >= 1_000_000 ? 1_000_000 : 1;
  const suffix = scale === 1 ? ' Cr' : ' M Cr';
  return range.min === range.max
    ? `${known(range.max / scale)}${suffix}`
    : `${known(range.min / scale)}–${known(range.max / scale)}${suffix}`;
}

/** Supported alternatives only. No assumed species and no candidate credits collected. */
export function biologyValueRange(
  body: BodyFacts,
  species: BiologySpecies[],
  reportedSignals?: number,
): BiologyValueRange {
  const identified = species.filter((s) => s.status === 'Species Confirmed');
  const identifiedGenera = new Set(identified.map((s) => s.genus));
  let fixed = 0,
    incomplete = identified.some((s) => s.value == null) || species.some((s) => s.tentative);
  for (const s of identified) fixed += s.value ?? 0;
  const groups = new Map<string, { min: number; max: number }>();
  for (const s of species) {
    if (s.status === 'Species Confirmed' || identifiedGenera.has(s.genus)) continue;
    const reference = s.status === 'Signals Confirmed' ? genusValueRange(s.genus) : undefined;
    const min = reference?.min ?? s.value,
      max = reference?.max ?? s.value;
    if (min == null || max == null) {
      incomplete = true;
      continue;
    }
    const key = s.genus || s.id,
      prior = groups.get(key);
    groups.set(key, {
      min: Math.min(prior?.min ?? Infinity, min),
      max: Math.max(prior?.max ?? 0, max),
    });
    if (reference) incomplete = true; // Reference bounds, not a body-specific species prediction.
  }
  const signals = biologicalSignals(body) ?? reportedSignals;
  const remaining = signals == null ? undefined : Math.max(0, signals - identified.length);
  const values = [...groups.values()];
  const slots = remaining ?? values.length;
  const count = Math.min(slots, values.length);
  if (remaining != null && remaining > values.length) incomplete = true;
  if (signals != null && identified.length > signals) incomplete = true;
  if (signals == null && !identified.length) incomplete = true;
  if (!identified.some((s) => s.value != null) && !count) return { incomplete: true };
  // At FSS, any of the candidate genera may occupy a signal. After DSS the genus
  // list narrows those groups; alternatives within a genus never add together.
  const min =
    fixed +
    values
      .map((g) => g.min)
      .sort((a, b) => a - b)
      .slice(0, count)
      .reduce((a, b) => a + b, 0);
  const max =
    fixed +
    values
      .map((g) => g.max)
      .sort((a, b) => b - a)
      .slice(0, count)
      .reduce((a, b) => a + b, 0);
  return { min, max, incomplete };
}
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
/** The bodies of a community exobiology report. */
export function communityBodies(report?: ProviderResult): CommunityBody[] {
  // WHY: the backend builds this provider's data as `CommunityExobiology` (exobiology_provider.rs); provider results
  // carry their data untyped.
  const data = report?.data as Partial<CommunityExobiology> | undefined;
  return Array.isArray(data?.bodies) ? data.bodies : [];
}
export function biologyBodies(
  bodies: BiologyBodyRow[],
  index: ExplorerIndex,
  report: ProviderResult | undefined,
  systemKey: string,
  predictions: boolean,
): BiologyBody[] {
  const remote = communityBodies(report);
  const merged = bodies.map((body) => {
    const match = remote.find(
      (r) =>
        r.BodyID === body.BodyID &&
        typeof r.body === 'string' &&
        (!body.body || bioNormalize(r.body) === bioNormalize(body.body)),
    );
    const result: BiologyBodyRow = { ...body };
    const communityFields: string[] = [];
    // A community fact fills only a fact the journal did not record.
    const fill = <T>(own: T | undefined, theirs: T | null, field: string): T | undefined => {
      if (own != null || theirs == null) return own;
      communityFields.push(field);
      return theirs;
    };
    if (match) {
      result.PlanetClass = fill(result.PlanetClass, match.PlanetClass, 'PlanetClass');
      result.Landable = fill(result.Landable, match.Landable, 'Landable');
      result.Atmosphere = fill(result.Atmosphere, match.Atmosphere, 'Atmosphere');
      result.AtmosphereType = fill(result.AtmosphereType, match.AtmosphereType, 'AtmosphereType');
      result.SurfaceTemperature = fill(
        result.SurfaceTemperature,
        match.SurfaceTemperature,
        'SurfaceTemperature',
      );
      result.SurfaceGravity = fill(result.SurfaceGravity, match.SurfaceGravity, 'SurfaceGravity');
      result.SurfacePressure = fill(
        result.SurfacePressure,
        match.SurfacePressure,
        'SurfacePressure',
      );
      result.DistanceFromArrivalLS = fill(
        result.DistanceFromArrivalLS,
        match.DistanceFromArrivalLS,
        'DistanceFromArrivalLS',
      );
      result.Volcanism = fill(result.Volcanism, match.Volcanism, 'Volcanism');
    }
    return { body: result, remote: match, communityFields };
  });
  for (const r of remote)
    if (!bodies.some((b) => b.BodyID === r.BodyID))
      merged.push({
        body: {
          ...r,
          PlanetClass: r.PlanetClass ?? undefined,
          Landable: r.Landable ?? undefined,
          Atmosphere: r.Atmosphere ?? undefined,
          AtmosphereType: r.AtmosphereType ?? undefined,
          SurfaceTemperature: r.SurfaceTemperature ?? undefined,
          SurfaceGravity: r.SurfaceGravity ?? undefined,
          SurfacePressure: r.SurfacePressure ?? undefined,
          DistanceFromArrivalLS: r.DistanceFromArrivalLS ?? undefined,
          Volcanism: r.Volcanism ?? undefined,
          key: `${systemKey}:community:${r.BodyID}`,
          explorer_system_key: systemKey,
        },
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
      const localGenera = (body.genuses ?? []).map((g) => symbol(g.Genus));
      for (const record of records) {
        const id = symbol(record.Species);
        if (localIds.has(id)) continue;
        localIds.add(id);
        const identified = record.first_recorded || record.last_recorded;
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
            identified
              ? {
                  key: 'exobiology:speciesEvidence.speciesIdentified',
                  values: { date: identified },
                }
              : { key: 'exobiology:speciesEvidence.speciesIdentifiedUndated' },
            {
              key: record.complete
                ? 'exobiology:speciesEvidence.samplesComplete'
                : 'exobiology:speciesEvidence.samplingIncomplete',
            },
          ],
        });
      }
      for (const g of body.genuses ?? []) {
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
          evidence: [{ key: 'exobiology:speciesEvidence.genusOnly' }],
        });
      }
      for (const name of remote?.reported_species ?? []) {
        const ref = communitySpecies(name),
          id = ref?.id ?? `report:${bioNormalize(name)}`;
        if (ref && localGenera.length && !localGenera.includes(ref.genus)) continue;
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
            report?.retrieved_at
              ? {
                  key: 'exobiology:speciesEvidence.communityReported',
                  values: { date: report.retrieved_at },
                }
              : { key: 'exobiology:speciesEvidence.communityReportedUndated' },
            { key: 'exobiology:speciesEvidence.communityUnconfirmed' },
            ...(!ref || !geneticGenera.has(ref.genus)
              ? [{ key: 'exobiology:speciesEvidence.noGeneticPayout' } as const]
              : []),
          ],
        });
      }
      if (predictions)
        for (const candidate of environmentPredictions(body, {
          bodies: index.bodies?.get(systemKey) ?? bodies,
          coords: index.systems.get(systemKey)?.coords,
        })) {
          const signals = biologicalSignals(body);
          if (signals != null && localIds.size >= signals) continue;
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
            tentative: candidate.tentative,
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
          candidate.evidence.push({ key: 'exobiology:speciesEvidence.genusSupporting' });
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
        valueRange: biologyValueRange(body, species, remote?.reported_signals ?? undefined),
        surveyStage: localIds.size
          ? ('Identified' as const)
          : localGenera.length || body.mapped_at || body.signals_event === 'SAASignalsFound'
            ? ('DSS' as const)
            : signals != null
              ? ('FSS' as const)
              : remote
                ? ('Community' as const)
                : ('Unsurveyed' as const),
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
          row.body.genuses.some((g) => geneticGenera.has(symbol(g.Genus)))),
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
