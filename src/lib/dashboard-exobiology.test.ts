import { expect, it } from 'vitest';
import type { NotificationRecord } from './notification-core';
import { isExobiologyOpportunity } from './dashboard-exobiology';

const notice = (patch: Partial<NotificationRecord>): NotificationRecord =>
  ({
    category: 'exobiology',
    title: 'Biological signals confirmed',
    ...patch,
  }) as NotificationRecord;

it('accepts biological signals, species opportunities and samples without requiring a credit estimate', () => {
  for (const title of [
    'Biological signals confirmed',
    'EXOBIOLOGY · Valuable candidate',
    'First genetic sample recorded',
    'Genetic analysis complete',
  ])
    expect(isExobiologyOpportunity(notice({ title }))).toBe(true);
  expect(
    isExobiologyOpportunity(
      notice({
        title: 'Legacy biology report',
        estimatedValue: { basis: 'organic', credits: 1000000 },
      }),
    ),
  ).toBe(true);
});
it('does not turn cartographic scans, generic Codex records, routes or tests into exobiology potential', () => {
  for (const title of [
    'High-value body observed',
    'Codex entry recorded',
    'Exploration route updated',
    'Exploration destination reached',
  ])
    expect(
      isExobiologyOpportunity(
        notice({ title, estimatedValue: { basis: 'cartographic', credits: 1000000 } }),
      ),
    ).toBe(false);
  expect(isExobiologyOpportunity(notice({ test: true }))).toBe(false);
  expect(isExobiologyOpportunity(notice({ category: 'mining' }))).toBe(false);
});
