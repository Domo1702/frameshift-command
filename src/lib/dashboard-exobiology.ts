import type { NotificationRecord } from './notification-core';

/** Explorer also sends cartographic/Codex notices through this category. */
export function isExobiologyOpportunity(record: NotificationRecord) {
  return (
    record.category === 'exobiology' &&
    !record.test &&
    ![
      'Exploration route updated',
      'Exploration destination reached',
      'High-value body observed',
    ].includes(record.title) &&
    (record.estimatedValue?.basis === 'organic' ||
      record.title.startsWith('EXOBIOLOGY ·') ||
      [
        'Biological signals confirmed',
        'First genetic sample recorded',
        'Genetic sample recorded',
        'Genetic analysis complete',
      ].includes(record.title))
  );
}
