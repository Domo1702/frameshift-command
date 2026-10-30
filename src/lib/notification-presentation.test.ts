import { expect, it } from 'vitest';
import {
  notificationTone,
  notificationDescription,
  notificationEvidence,
  notificationLocation,
  remainingSignalTime,
} from './notification-presentation';
import type { NotificationEvent } from './notification-core';
import { NotificationManager } from './notification-core';
const event: NotificationEvent = {
  id: 'QA',
  scope: 'live:QA',
  category: 'hge',
  title: 'High Grade Emissions',
  description: 'Synthetic',
  severity: 'high',
  verification: 'journal',
  source: 'Journal',
  sourceId: 'QA',
  timestamp: new Date().toISOString(),
  dedupKey: 'QA',
};
it('category evidence, not urgency, determines the shade', () => {
  expect(notificationTone(event)).toBe('confirmed');
  expect(notificationTone({ ...event, verification: 'predicted' })).toBe('predicted');
  expect(notificationTone({ ...event, verification: 'journal', severity: 'potential' })).toBe(
    'confirmed',
  );
  expect(notificationEvidence(event)).toBe('Confirmed signal');
  expect(notificationEvidence({ ...event, verification: 'community' })).toBe('Reported');
  expect(notificationEvidence({ ...event, test: true })).toBe('Test notification');
});
it('scan predictions and mixed mining reports never gain a confirmation from journal transport', () => {
  const scan = {
    ...event,
    category: 'exobiology' as const,
    scanSpecies: { body: 'A 1', species: ['A', 'B'], identified: ['A'] },
  };
  expect(notificationTone(scan)).toBe('predicted');
  expect(
    notificationTone({ ...scan, scanSpecies: { body: 'A 1', species: ['A'], identified: ['A'] } }),
  ).toBe('confirmed');
  expect(
    notificationEvidence({
      ...event,
      miningFindings: [
        { material: 'Platinum', ring: 'A', count: 1, pristine: false, source: 'community' },
      ],
    }),
  ).toBe('Reported');
  expect(
    notificationTone({
      ...event,
      miningFindings: [
        { material: 'Platinum', ring: 'A', count: 1, pristine: true, source: 'community' },
      ],
    }),
  ).toBe('predicted');
});
it('keeps locations concise and signal expiry separate from popup duration', () => {
  expect(
    notificationLocation({ ...event, system: 'Synthetic Alpha', body: 'Synthetic Alpha A 1' }),
  ).toBe('Synthetic Alpha A 1');
  expect(remainingSignalTime(100_000, 10_000)).toBe('1m 30s');
  expect(remainingSignalTime(10_000, 20_000)).toBe('Expired');
  expect(remainingSignalTime(NaN)).toBe('Unknown');
  expect(
    notificationDescription({ ...event, description: '1 active journal-confirmed signal.' }),
  ).toBe('1 confirmed signal.');
});
it('rejects malformed optional presentation metadata before it can reach a card', () => {
  const manager = new NotificationManager();
  manager.setContext({ scope: 'live:QA', systemKey: '1', watching: true, replay: false });
  expect(
    manager.receive({
      ...event,
      category: 'exobiology',
      scanSpecies: { body: 'A 1', species: ['A'], identified: 42 as unknown as string[] },
    }),
  ).toBeUndefined();
  expect(manager.receive({ ...event, bodyDetails: { distanceLs: NaN } })).toBeUndefined();
  expect(
    manager.receive({
      ...event,
      category: 'exobiology',
      sampleCollection: { name: 'A', progress: 1, complete: false, separationMetres: -2 },
    }),
  ).toBeUndefined();
});
