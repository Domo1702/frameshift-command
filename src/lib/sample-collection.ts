import { organicName, symbol, speciesReference, separationReference } from './explorer';
import type { Commander, Observation } from './types';
import type { NotificationEvent } from './notification-core';

/** Recorded sample progress only; a lone Sample event does not establish 2/3. */
export function sampleCollection(
  c: Commander | undefined,
  row: Observation,
): NotificationEvent['sampleCollection'] {
  if (row.event !== 'ScanOrganic') return undefined;
  const stage = String(row.scan_type).toLowerCase();
  if (!['log', 'sample', 'analyse', 'analyze'].includes(stage)) return undefined;
  const record = Object.values(c?.explorer?.organics ?? {}).find(
    (r) =>
      String(r.system_key) === String(row.system_key) &&
      String(r.body_id) === String(row.body_id) &&
      symbol(r.Species) === symbol(row.species_id) &&
      (!row.collection?.variant_id || r.Variant === row.collection.variant_id),
  );
  const progress = row.collection ? row.collection.progress : record?.progress;
  const complete = ['analyse', 'analyze'].includes(stage);
  const genus = speciesReference.get(symbol(row.species_id))?.genus;
  const separation = genus ? separationReference.get(genus) : undefined;
  return {
    name: organicName({
      Species: row.species_id,
      Species_Localised: row.species,
      Variant_Localised: row.collection?.variant || record?.Variant_Localised,
    }),
    progress: complete
      ? 3
      : stage === 'log'
        ? 1
        : progress != null && Number.isInteger(progress) && progress >= 1 && progress <= 2
          ? progress
          : null,
    complete,
    ...(separation == null ? {} : { separationMetres: separation }),
  };
}
