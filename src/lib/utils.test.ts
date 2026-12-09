import { afterEach, describe, expect, it } from 'vitest';
import { displayLocale, fnv1a32, formatNumber, formatTime, formatTransferTime } from './utils';
import { translator } from '../localization/i18n';

it('fnv1a32 matches the published FNV-1a vectors, so stored notification ids stay stable', () => {
  expect(fnv1a32('')).toBe(0x811c9dc5);
  expect(fnv1a32('a')).toBe(0xe40c292c);
  expect(fnv1a32('foobar')).toBe(0xbf9cf968);
});

describe('formatting in the display language', () => {
  afterEach(async () => {
    await translator.change('en-GB');
  });
  it('keeps the English formats while the display language is English', () => {
    expect(displayLocale()).toBeUndefined();
    expect(formatNumber(1234567.25)).toBe('1,234,567.3');
    expect(formatNumber(null)).toBe('Unknown');
    expect(formatTime(null)).toBe('Not observed');
    expect(formatTransferTime(3700)).toBe('1h 2m');
  });
  it('formats numbers, times and words in the display language', async () => {
    await translator.change('de-DE');
    expect(displayLocale()).toBe('de-DE');
    expect(formatNumber(1234567.25)).toBe('1.234.567,3');
    expect(formatNumber(null)).toBe('Unbekannt');
    expect(formatTime(null)).toBe('Nicht beobachtet');
    expect(formatTime('2026-12-08T17:05:09Z')).toBe(
      new Date('2026-12-08T17:05:09Z').toLocaleString('de-DE'),
    );
    expect(formatTransferTime(3700)).toBe('1 Std. 2 Min.');
  });
});
