import { expect, it } from 'vitest';
import { commanderDetails, systemCounts } from './console-details';
import { commander, journalEvidence, surfaceBody } from '../test/arrival-fixtures';

it('uses observed Commander and loadout values without confusing local system allegiance with personal affiliation', () => {
  const c = commander();
  c.companion = {};
  c.current_ship = '7';
  c.ships = {
    '7': {
      Ship: 'python',
      CargoCapacity: 192,
      FuelCapacity: { Main: 32 },
      HullHealth: 0.95,
      Rebuy: 1234,
    },
  };
  c.ranks = {
    Rank: { Combat: 8, timestamp: '2026-10-15T08:00:00Z' },
    Promotion: { Combat: 7, timestamp: '2026-10-14T08:00:00Z' },
  };
  c.companion.Powerplay = { event: 'PowerplayLeave', Power: null };
  c.companion.Squadron = { SquadronName: 'Actual Squadron' };
  expect(commanderDetails(c)).toMatchObject({
    rank: 'Elite',
    powerAllegiance: 'None',
    power: 'None',
    squadron: 'Actual Squadron',
    cargo: '192 T',
    fuel: '32 T',
    hull: '95%',
    rebuy: '1,234 Cr',
  });
  c.ships['7'].loadout_status = 'Loadout changed; incomplete';
  expect(commanderDetails(c).cargo).toBe('Unavailable');
  c.current_ship = 'unknown';
  expect(commanderDetails(c)).toMatchObject({
    cargo: 'Unavailable',
    hull: 'Unavailable',
    rebuy: 'Unavailable',
  });
});
it('retains unknown states and never invents full hull or shield health from missing telemetry', () => {
  const row = commanderDetails();
  expect(row.hull).toBe('Unavailable');
  expect(row.power).toBe('Unknown');
  expect(row.powerAllegiance).toBe('Unknown');
  expect(row.rank).toBe('Rank unknown');
  expect(
    commanderDetails(undefined, {
      unknown: 'Unbekannt',
      unavailable: 'Nicht verfügbar',
      rankUnknown: 'Rang unbekannt',
    }),
  ).toMatchObject({
    rank: 'Rang unbekannt',
    powerAllegiance: 'Unbekannt',
    hull: 'Nicht verfügbar',
  });
});

it('retains Type-11 cargo, fuel and fitted module names after heat-sink engineering', () => {
  const c = commander();
  c.current_ship = '10';
  c.ships = {
    '10': {
      Ship: 'lakonminer',
      CargoCapacity: 235,
      FuelCapacity: { Main: 32 },
      loadout_status: 'Changed since last Loadout; cached',
      loadout_stale_stats: ['range'],
      Modules: [{ Slot: 'TinyHardpoint2', Item: 'hpt_heatsinklauncher_turret_tiny' }],
    },
  };
  expect(commanderDetails(c)).toMatchObject({ cargo: '235 T', fuel: '32 T' });
  expect(commanderDetails(c).tags.length).toBeGreaterThan(0);
  c.ships['10'].loadout_stale_stats = ['range', 'unrecognised'];
  expect(commanderDetails(c)).toMatchObject({
    cargo: 'Unavailable',
    fuel: 'Unavailable',
    tags: [],
  });
});
it('derives the pledged Power allegiance without borrowing the local system or squadron allegiance', () => {
  const c = commander();
  c.system = { SystemAllegiance: 'Federation' };
  c.companion = {
    Powerplay: { event: 'Powerplay', Power: 'Aisling Duval', Rank: 35 },
    Squadron: { SquadronName: 'Actual Squadron' },
  };
  expect(commanderDetails(c)).toMatchObject({ power: 'Aisling Duval', powerAllegiance: 'Empire' });
  c.companion.Powerplay = { event: 'Powerplay', Power: 'New Unrecognised Power' };
  expect(commanderDetails(c)).toMatchObject({
    power: 'New Unrecognised Power',
    powerAllegiance: 'Unknown',
  });
});
it('updates the Power and its allegiance together when joining, defecting or leaving', () => {
  const c = commander();
  c.companion = { Powerplay: { event: 'PowerplayJoin', Power: 'Nakato Kaine' } };
  expect(commanderDetails(c)).toMatchObject({ power: 'Nakato Kaine', powerAllegiance: 'Alliance' });
  // As the backend stores a defection: the new Power in Power.
  c.companion.Powerplay = { event: 'PowerplayDefect', Power: 'Jerome Archer' };
  expect(commanderDetails(c)).toMatchObject({
    power: 'Jerome Archer',
    powerAllegiance: 'Federation',
  });
  c.companion.Powerplay = { event: 'PowerplayLeave', Power: 'Jerome Archer' };
  expect(commanderDetails(c)).toMatchObject({ power: 'None', powerAllegiance: 'None' });
  c.companion.Powerplay = { event: 'Powerplay', Power: '' };
  expect(commanderDetails(c)).toMatchObject({ power: 'None', powerAllegiance: 'None' });
});
it('supports independent Powers, historical Powers and journal name whitespace', () => {
  const c = commander();
  c.companion = { Powerplay: { event: 'Powerplay', Power: ' Yuri Grom ' } };
  expect(commanderDetails(c)).toMatchObject({ power: 'Yuri Grom', powerAllegiance: 'Independent' });
  c.companion.Powerplay = { event: 'Powerplay', Power: 'Zachary Hudson' };
  expect(commanderDetails(c).powerAllegiance).toBe('Federation');
});
it('scopes survey totals and observed ringed/station counts to the active system', () => {
  const c = commander();
  c.companion = {};
  c.system = { StarSystem: 'Sol', SystemAddress: 1 };
  c.companion.SystemSurvey = { '1': { BodyCount: 20 }, '2': { BodyCount: 99 } };
  c.surface_bodies = {
    a: surfaceBody({ system_address: 1, Rings: [{ Name: 'A 1 A Ring' }] }),
    b: surfaceBody({ system_address: 2, Rings: [{ Name: 'B 1 A Ring' }] }),
  };
  c.signals = {
    a: { system: 'Sol', SignalName: 'A', IsStation: true, evidence: journalEvidence() },
    b: { system: 'Elsewhere', SignalName: 'B', IsStation: true, evidence: journalEvidence() },
  };
  expect(systemCounts(c)).toEqual({ bodies: 20, ringed: 1, stations: 1 });
  c.system = { StarSystem: 'Unknown' };
  expect(systemCounts(c)).toEqual({ bodies: null, ringed: 0, stations: 0 });
});
