import { afterEach, expect, it } from 'vitest';
import { journalEventText } from './copy';
import { translator } from '../../localization/i18n';

afterEach(async () => {
  await translator.change('en-GB');
});

it('names a replayed journal event in words, never by its event name', async () => {
  expect(journalEventText('ShipTargeted')).toBe('Target locked');
  expect(journalEventText('FSSSignalDiscovered')).toBe('Signal discovered');
  expect(journalEventText('Malformed record rejected')).toBe('Malformed record rejected');
  expect(journalEventText('CarrierJumpRequest')).toBe('Carrier jump request');
  await translator.change('de-DE');
  expect(journalEventText('ShipTargeted')).toBe('Ziel erfasst');
});
