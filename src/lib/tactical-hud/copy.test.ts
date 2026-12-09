import { afterEach, expect, it } from 'vitest';
import {
  attackTargetText,
  capabilityClassText,
  capabilityFieldText,
  contentText,
  journalEventText,
  legalStatusText,
  pilotNameText,
  subsystemText,
} from './copy';
import { translator } from '../../localization/i18n';

afterEach(async () => {
  await translator.change('en-GB');
});

it('names a replayed journal event in words, never by its event name', async () => {
  expect(journalEventText('ShipTargeted')).toBe('Target locked');
  expect(journalEventText('FSSSignalDiscovered')).toBe('Signal discovered');
  expect(journalEventText('Malformed record rejected')).toBe('Malformed record rejected');
  expect(journalEventText('CarrierJumpRequest')).toBe('Carrier jump request');
  expect(journalEventText('FSSDiscoveryScan')).toBe('System survey');
  await translator.change('de-DE');
  expect(journalEventText('ShipTargeted')).toBe('Ziel erfasst');
});

it('names what a ship scan reports in words, never by the journal value', async () => {
  expect(legalStatusText('WantedEnemy')).toBe('Wanted enemy');
  expect(legalStatusText('Clean')).toBe('Clean');
  expect(legalStatusText('SomethingNew')).toBe('Something new');
  expect(pilotNameText('$npc_name_decorate:#name=Mal Paul;')).toBe('Mal Paul');
  expect(pilotNameText('$ShipName_Police_Federation;')).toBe('System security');
  expect(pilotNameText('$ShipName_Unknown_Thing;')).toBe('Non-player pilot');
  expect(pilotNameText('Cmdr Jameson')).toBe('Cmdr Jameson');
  expect(subsystemText('Power Plant')).toBe('Power Plant');
  expect(subsystemText('$int_powerplant_name;')).toBe('Power plant');
  expect(subsystemText('$int_hyperdrive_name;')).toBe('Frame shift drive');
  expect(subsystemText('$hpt_beamlaser_gimbal_medium_name;')).not.toMatch(/[_$;]/);
  expect(attackTargetText('You')).toBe('Your vehicle');
  expect(attackTargetText('Other')).toBeUndefined();
  expect(contentText('High')).toBe('High');
  await translator.change('de-DE');
  expect(legalStatusText('Wanted')).toBe('Gesucht');
  expect(subsystemText('$int_powerplant_name;')).toBe('Kraftwerk');
});

it('names the HUD telemetry capabilities in words', () => {
  expect(capabilityFieldText('combat.target.legalStatus')).toBe('Target legal status');
  expect(capabilityFieldText('future.someField')).toBe('Some field');
  expect(capabilityClassText('ESTIMATED')).toBe('Estimate');
  expect(capabilityClassText('SNAPSHOT')).toBe('Last report');
});
