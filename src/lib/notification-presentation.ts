import type { NotificationEvent } from './notification-core';

/** Visual evidence is independent of urgency. A journal scan does not identify its predictions. */
export function notificationTone(event: NotificationEvent): 'confirmed' | 'predicted' {
  if (event.test) return 'predicted';
  if (event.sampleCollection) return 'confirmed';
  if (event.scanSpecies) {
    const { species, identified = [] } = event.scanSpecies;
    return species.length > 0 && species.every((s) => identified.includes(s))
      ? 'confirmed'
      : 'predicted';
  }
  if (event.miningFindings?.some((f) => f.source !== 'journal')) return 'predicted';
  return event.verification === 'journal' ? 'confirmed' : 'predicted';
}
export function notificationEvidence(event: NotificationEvent): string {
  if (event.test || event.verification === 'test') return 'Test notification';
  if (event.sampleCollection)
    return event.sampleCollection.complete ? 'Analysis complete' : 'Logged';
  if (event.scanSpecies)
    return notificationTone(event) === 'confirmed' ? 'Identified' : 'Predicted';
  if (event.miningFindings?.some((f) => f.source !== 'journal'))
    return event.miningFindings.some((f) => f.source === 'journal') ? 'Mixed reports' : 'Reported';
  if (event.verification === 'journal')
    return event.category === 'hge'
      ? 'Confirmed signal'
      : event.category === 'mining'
        ? 'Confirmed'
        : 'Recorded';
  return ({ predicted: 'Predicted', community: 'Reported', unknown: 'Unverified' } as const)[
    event.verification
  ];
}
export function notificationLocation(event: NotificationEvent): string {
  const place = event.body ?? event.site;
  if (!place) return event.system ?? '';
  if (event.system && place.toLowerCase().startsWith(event.system.toLowerCase())) return place;
  return [event.system, place].filter(Boolean).join(' · ');
}
export function notificationDescription(event: NotificationEvent): string {
  return event.description
    .replace(/active journal-confirmed/gi, 'confirmed')
    .replace(/Journal species identification/g, 'Species identified')
    .replace('Evidence and reserve status are listed per resource.', '')
    .trim();
}
export function remainingSignalTime(expiresAt: number, now = Date.now()): string {
  if (!Number.isFinite(expiresAt)) return 'Unknown';
  const seconds = Math.max(0, Math.ceil((expiresAt - now) / 1000));
  if (!seconds) return 'Expired';
  const minutes = Math.floor(seconds / 60);
  return `${minutes}m ${String(seconds % 60).padStart(2, '0')}s`;
}
