import type { NotificationEvent } from './notification-core';
import copy from '../localization/locales/en-GB/notifications.json';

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
export function notificationEvidence(
  event: NotificationEvent,
  text: (key: keyof typeof copy.evidence) => string = (key) => copy.evidence[key],
): string {
  if (event.test || event.verification === 'test') return text('test');
  if (event.sampleCollection) return text(event.sampleCollection.complete ? 'complete' : 'logged');
  if (event.scanSpecies)
    return text(notificationTone(event) === 'confirmed' ? 'identified' : 'predicted');
  if (event.miningFindings?.some((f) => f.source !== 'journal'))
    return text(event.miningFindings.some((f) => f.source === 'journal') ? 'mixed' : 'reported');
  if (event.verification === 'journal')
    return text(
      event.category === 'hge' ? 'signal' : event.category === 'mining' ? 'confirmed' : 'recorded',
    );
  return text(
    ({ predicted: 'predicted', community: 'reported', unknown: 'unverified' } as const)[
      event.verification
    ],
  );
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
