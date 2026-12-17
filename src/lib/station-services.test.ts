import { describe, expect, it } from 'vitest';
import { currentStation, stationKind } from './station-location';
import {
  matchStationReport,
  stationServiceName,
  stationServiceText,
  stationServices,
} from './station-services';
import { createTranslator } from '../localization/i18n';
import {
  systemBackground,
  stationBackground,
  systemBackgrounds,
  surfaceBackgrounds,
} from './console-artwork';
import { commander as fixtureCommander, evidence, now, iso } from '../test/arrival-fixtures';
import type { Commander, ProviderResult } from './types';
import type { Companion } from './generated/Companion';
const commander = (): Commander => {
  const companion: Companion = {};
  return { ...fixtureCommander(), companion };
};
const stationEvidence = {
  ...evidence,
  retrieved_at: iso(0),
  classification: 'LIVE_CONFIRMED' as const,
};

const station = {
  event: 'Docked',
  Docked: true,
  StationName: 'Galileo',
  StationType: 'Coriolis',
  StarSystem: 'Sol',
  MarketID: 42,
  StationServices: [
    'refuel',
    'Repair',
    'SearchAndRescue',
    'Exploration',
    'Facilitator',
    'MaterialTrader',
    'TechBroker',
  ],
  evidence,
};
const report = (): ProviderResult => ({
  provider: 'EDSM',
  classification: 'COMMUNITY_REPORTED',
  retrieved_at: iso(0),
  expires_at: iso(3600),
  source_id: 'Synthetic test',
  data: {
    name: 'Sol',
    stations: [
      {
        name: 'Galileo',
        marketId: 42,
        materialTraderType: 'Raw',
        technologyBrokerType: 'Guardian',
        otherServices: ['Refuel'],
      },
    ],
  },
});
describe('Docked location evidence', () => {
  it('requires explicit current station evidence, for the current system, until departure', () => {
    const c = commander();
    c.system!.StationName = 'Stale name';
    expect(currentStation(c, false)).toBeNull();
    // The station record the Rust projection writes on docking (`state.rs`, `observe_station`).
    c.companion.StationLocation = {
      ...station,
      SystemAddress: c.system!.SystemAddress,
      evidence: stationEvidence,
    };
    expect(currentStation(c, false)?.StationName).toBe('Galileo');
    expect(currentStation(c, true)).toBeNull();
    const simulated = structuredClone(c);
    simulated.companion.StationLocation!.evidence!.source_id = 'Simulated replay fixture';
    expect(currentStation(simulated, true)?.StationName).toBe('Galileo');
    expect(currentStation(simulated, false)).toBeNull();
    expect(currentStation({ ...c, system: { StarSystem: 'Sirius' } }, false)).toBeNull();
    const wrong = structuredClone(c);
    wrong.companion.StationLocation!.SystemAddress = 2;
    expect(currentStation(wrong, false)).toBeNull();
    // On departure the projection moves the record to LastDockedLocation.
    c.companion.LastDockedLocation = c.companion.StationLocation;
    delete c.companion.StationLocation;
    expect(currentStation(c, false)).toBeNull();
  });
  it('uses service identifiers and preserves unknown trader subtypes without guessing from economy', () => {
    const data = stationServices({ ...station, StationEconomy: 'High Tech' });
    expect(data.primary.find((s) => s.id === 'materialtrader')).toMatchObject({
      available: true,
      labelKey: 'common:stationServices.label.materialTraderUnknown',
      label: 'Material Trader — type unknown',
    });
    expect(data.primary.find((s) => s.id === 'techbroker')).toMatchObject({
      available: true,
      label: 'Technology Broker — type unknown',
    });
    for (const id of ['refuel', 'repair', 'searchrescue', 'exploration', 'facilitator'])
      expect(data.primary.find((s) => s.id === id)?.available).toBe(true);
    expect(data.primary.find((s) => s.id === 'shipyard')?.available).toBe(false);
    expect(
      stationServices({
        ...station,
        StationServices: ['genomics', 'technologybroker', 'searchrescue'],
      }).primary.find((s) => s.id === 'genomics')?.available,
    ).toBe(true);
  });
  it('accepts explicit matching community subtype evidence and rejects stale or mismatched records', () => {
    const data = report();
    const matched = matchStationReport(data, station, now);
    expect(matched).not.toBeNull();
    const services = stationServices(station, matched);
    expect(services.primary.find((s) => s.id === 'materialtrader')?.label).toBe(
      'Raw Material Trader',
    );
    expect(services.primary.find((s) => s.id === 'techbroker')).toMatchObject({
      subtype: 'guardian',
      labelKey: 'common:stationServices.label.guardianBroker',
      label: 'Guardian Technology Broker',
    });
    expect(matchStationReport({ ...data, expires_at: iso(-1) }, station, now)).toBeNull();
    expect(matchStationReport({ ...data, classification: 'PREDICTED' }, station, now)).toBeNull();
    expect(
      matchStationReport({ ...data, data: { ...data.data, name: 'Sirius' } }, station, now),
    ).toBeNull();
    expect(matchStationReport(data, { ...station, MarketID: 99 }, now)).toBeNull();
    expect(matchStationReport(data, { ...station, StationName: 'Other' }, now)).toBeNull();
    // An empty journal list is authoritative; a community list cannot invent services.
    expect(
      stationServices({ ...station, StationServices: [] }, matched).primary.every(
        (s) => !s.available,
      ),
    ).toBe(true);
  });
  it('rotates only on a different system and survives serialization, while surface art stays separate', () => {
    const c = commander();
    // The artwork position the projection keeps (`rotate_console_art`): first system 0, next different system 1.
    c.companion.DashboardArtwork = { systemKey: 'sol', systemIndex: 0 };
    expect(systemBackground(c)).toBe(systemBackgrounds[0]);
    c.companion.DashboardArtwork = { systemKey: 'sirius', systemIndex: 1 };
    expect(systemBackground(c)).toBe(systemBackgrounds[1]);
    expect(systemBackground(JSON.parse(JSON.stringify(c)) as Commander)).toBe(systemBackgrounds[1]);
    for (const type of ['OnFootSettlement', 'CraterPort', 'CraterOutpost', 'PlanetaryPort']) {
      expect(stationKind(type)).toBe('surface');
      expect(surfaceBackgrounds).toContain(stationBackground(c, { StationType: type }));
    }
    expect(stationBackground(c, { StationType: 'Coriolis' })).toContain('/orbital-coriolis.');
    expect(stationBackground(c, { StationType: 'Future unknown' })).toBeUndefined();
  });
});

describe('station service names', () => {
  it('names a service by any of its ids, with brands as the game shows them', () => {
    expect(stationServiceName('crewlounge')).toEqual({
      key: 'common:stationServices.label.crewLounge',
    });
    expect(stationServiceName('$stationservice_SearchAndRescue')).toEqual({
      key: 'common:stationServices.label.searchRescue',
    });
    expect(stationServiceName('VistaGenomics')).toEqual({
      key: 'common:stationServices.label.genomics',
    });
    expect(stationServiceName('RegisteringColonisation')).toEqual({
      key: 'common:stationServices.label.colonisation',
    });
    expect(stationServiceName('PioneerSupplies')).toEqual({ brand: 'Pioneer Supplies' });
    expect(stationServiceName('somefutureservice')).toBeUndefined();
    expect(stationServiceName('constructor')).toBeUndefined();
  });
  it('reads names in the display language and spells out a service it does not know', async () => {
    const translation = createTranslator(() => {});
    await translation.initialize('en-GB');
    expect(stationServiceText(translation.engine, 'socialspace')).toBe('Social space');
    expect(stationServiceText(translation.engine, 'Commodities')).toBe('Commodities Market');
    expect(stationServiceText(translation.engine, 'FrontlineSolutions')).toBe(
      'Frontline Solutions',
    );
    expect(stationServiceText(translation.engine, '$stationservice_NewThing;')).toBe('New thing');
  });
});
