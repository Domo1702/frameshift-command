import type { Commander, JournalRecord } from './types';
import { explorerIndex } from './explorer';
import { biologyBodies } from './exobiology-intelligence';
import type { NotificationEvent } from './notification-core';

export function scanSpeciesKey(
  row: JournalRecord,
  scan: NonNullable<NotificationEvent['scanSpecies']>,
) {
  const contents = JSON.stringify([scan.body, [...scan.species].sort()]);
  let hash = 2166136261;
  for (let i = 0; i < contents.length; i++)
    hash = Math.imul(hash ^ contents.charCodeAt(i), 16777619);
  return `${['SAAScanComplete', 'SAASignalsFound'].includes(row.event) ? 'DSS' : 'FSS'}:${hash >>> 0}`;
}

/** Reuse Explorer's supported matches; never promote a scan prediction to an identification. */
export function scanSpecies(
  c: Commander | undefined,
  row: JournalRecord,
  predictions: boolean,
): NotificationEvent['scanSpecies'] {
  if (!['Scan', 'SAAScanComplete', 'SAASignalsFound', 'FSSBodySignals'].includes(row.event))
    return undefined;
  const system = String(row.system_key ?? c?.explorer?.current_system ?? '');
  const index = explorerIndex(c);
  const body = (index.bodies.get(system) ?? []).find((b) =>
    row.body_id != null ? String(b.BodyID) === String(row.body_id) : b.body === row.body,
  );
  const finding = body && biologyBodies([body], index, undefined, system, predictions)[0];
  const species = [
    ...new Set(
      (finding?.species ?? [])
        .filter(
          (s) => s.status === 'Species Confirmed' || (predictions && s.status === 'Predicted'),
        )
        .map((s) => s.name),
    ),
  ];
  // The native candidate also covers a fresh observation before a complete body snapshot exists.
  const candidate = row.exobiology;
  const identified = (finding?.species ?? [])
    .filter((s) => s.status === 'Species Confirmed')
    .map((s) => s.name);
  if (
    !species.length &&
    typeof candidate?.species === 'string' &&
    (candidate.confirmed === true || predictions)
  ) {
    species.push(candidate.species);
    if (candidate.confirmed === true) identified.push(candidate.species);
  }
  if (!species.length && !row.biological_confirmed && !(finding?.signals && finding.signals > 0))
    return undefined;
  const name = String(body?.body || row.body || candidate?.body || '');
  const systemName = String(row.system || c?.system?.StarSystem || '');
  const short =
    systemName && name.toLowerCase().startsWith(systemName.toLowerCase() + ' ')
      ? name.slice(systemName.length).trim()
      : name;
  return {
    body: short || (row.body_id != null ? String(row.body_id) : '?'),
    species,
    ...(identified.length ? { identified } : {}),
  };
}
