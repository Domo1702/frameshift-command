import type { Page, ProviderResult } from './types';
import type { CurrentStation } from './station-location';
import type { StationLocation } from './generated/StationLocation';
import { rows, scalar, text, type SourceRow } from './source-row';
import { humanize } from './utils';
import { englishText, type CatalogueKey } from './localized-text';
import { keysOf } from './closed-sets';

const code = (value: string) =>
  value
    .replace(/^\$stationservice_/i, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
const definitions = [
  { id: 'repair', labelKey: 'common:stationServices.label.repair', icon: 'repair' },
  { id: 'refuel', labelKey: 'common:stationServices.label.refuel', icon: 'fuel' },
  { id: 'rearm', labelKey: 'common:stationServices.label.rearm', icon: 'rearm' },
  {
    id: 'outfitting',
    labelKey: 'common:stationServices.label.outfitting',
    icon: 'outfitting',
    page: 'Components',
  },
  {
    id: 'shipyard',
    labelKey: 'common:stationServices.label.shipyard',
    icon: 'ship',
    page: 'Ships & Builds',
  },
  {
    id: 'commodities',
    labelKey: 'common:stationServices.label.commodities',
    icon: 'market',
    page: 'Commodities',
  },
  {
    id: 'missions',
    labelKey: 'common:stationServices.label.missions',
    icon: 'missions',
    page: 'Missions',
  },
  { id: 'contacts', labelKey: 'common:stationServices.label.contacts', icon: 'contacts' },
  { id: 'exploration', labelKey: 'common:stationServices.label.exploration', icon: 'map' },
  { id: 'genomics', labelKey: 'common:stationServices.label.genomics', icon: 'biology' },
  { id: 'facilitator', labelKey: 'common:stationServices.label.facilitator', icon: 'factors' },
  { id: 'blackmarket', labelKey: 'common:stationServices.label.blackMarket', icon: 'market' },
  { id: 'searchrescue', labelKey: 'common:stationServices.label.searchRescue', icon: 'rescue' },
  { id: 'crewlounge', labelKey: 'common:stationServices.label.crewLounge', icon: 'contacts' },
  {
    id: 'materialtrader',
    labelKey: 'common:stationServices.label.materialTraderUnknown',
    icon: 'trader',
    page: 'Traders',
  },
  {
    id: 'techbroker',
    labelKey: 'common:stationServices.label.techBrokerUnknown',
    icon: 'technology',
  },
] as const satisfies readonly { id: string; labelKey: CatalogueKey; icon: string; page?: Page }[];
export type ServiceSubtype = keyof typeof traderSubtypes | keyof typeof brokerSubtypes;
/** The station services FrameShift names; `labelKey` is the screen's name, `label` the English master's. */
export const serviceDefinitions = definitions.map((service) => ({
  ...service,
  label: englishText({ key: service.labelKey }),
}));
/** The trader and broker subtypes a provider can name, with the full service names it uses for them. */
const traderSubtypes = {
  raw: { provider: 'Raw Material Trader', labelKey: 'common:stationServices.label.rawTrader' },
  manufactured: {
    provider: 'Manufactured Material Trader',
    labelKey: 'common:stationServices.label.manufacturedTrader',
  },
  encoded: {
    provider: 'Encoded Material Trader',
    labelKey: 'common:stationServices.label.encodedTrader',
  },
} as const satisfies Record<string, { provider: string; labelKey: CatalogueKey }>;
const brokerSubtypes = {
  human: {
    provider: 'Human Technology Broker',
    labelKey: 'common:stationServices.label.humanBroker',
  },
  guardian: {
    provider: 'Guardian Technology Broker',
    labelKey: 'common:stationServices.label.guardianBroker',
  },
} as const satisfies Record<string, { provider: string; labelKey: CatalogueKey }>;
export const serviceAliases: Record<string, string> = {
  searchandrescue: 'searchrescue',
  vistagenomics: 'genomics',
  interstellarfactors: 'facilitator',
  technologybroker: 'techbroker',
  missionboard: 'missions',
  universalcartographics: 'exploration',
};
/** A station as an EDSM report describes it, matched to the station the commander is at. */
export type StationReport = { row: SourceRow; source: ProviderResult };
export function matchStationReport(
  result: ProviderResult | undefined,
  station: CurrentStation,
  now = Date.now(),
): StationReport | null {
  if (
    result?.provider !== 'EDSM' ||
    !['COMMUNITY_REPORTED', 'CACHED'].includes(result.classification) ||
    Date.parse(result.expires_at) <= now ||
    !Number.isFinite(Date.parse(result.expires_at))
  )
    return null;
  const system = text(result.data.name);
  if (system == null || system.trim().toLowerCase() !== station.StarSystem?.trim().toLowerCase())
    return null;
  if (!Array.isArray(result.data.stations)) return null;
  const row = rows(result.data.stations).find((row) => {
    const name = text(row.name);
    if (name == null || name.trim().toLowerCase() !== station.StationName.trim().toLowerCase())
      return false;
    const marketId = scalar(row.marketId);
    if (station.MarketID != null && marketId != null) return String(station.MarketID) === marketId;
    return true;
  });
  return row ? { row, source: result } : null;
}
export function stationServices(station: StationLocation, report?: StationReport | null) {
  const journalKnown = Array.isArray(station.StationServices);
  const external = report?.row;
  const otherServices = external?.otherServices;
  const externalServices: unknown[] = Array.isArray(otherServices) ? otherServices : [];
  const values: unknown[] = station.StationServices ?? externalServices;
  const ids = new Set(
    values
      .filter((v): v is string => typeof v === 'string')
      .map((v) => serviceAliases[code(v)] ?? code(v)),
  );
  if (!journalKnown && external) {
    if (external.haveMarket === true) ids.add('commodities');
    if (external.haveShipyard === true) ids.add('shipyard');
    if (external.haveOutfitting === true) ids.add('outfitting');
  }
  // Only explicit external subtype fields or full service names identify a subtype.
  const fullNames = externalServices
    .filter((s): s is string => typeof s === 'string')
    .map((s) => s.toLowerCase());
  const subtype = <T extends Record<string, { provider: string }>>(types: T, field: unknown) => {
    const ids = keysOf(types);
    const named = (text(field) ?? '').toLowerCase();
    return (
      ids.find((id) => id === named) ??
      ids.find((id) => fullNames.includes(types[id].provider.toLowerCase()))
    );
  };
  const materialType = subtype(traderSubtypes, external?.materialTraderType);
  const brokerType = subtype(brokerSubtypes, external?.technologyBrokerType);
  if (!journalKnown && materialType) ids.add('materialtrader');
  if (!journalKnown && brokerType) ids.add('techbroker');
  const subtypeOf = (id: string) =>
    id === 'materialtrader' && materialType
      ? { subtype: materialType, ...traderSubtypes[materialType] }
      : id === 'techbroker' && brokerType
        ? { subtype: brokerType, ...brokerSubtypes[brokerType] }
        : undefined;
  const primary = serviceDefinitions.map((service) => {
    const type = subtypeOf(service.id);
    return {
      ...service,
      labelKey: type?.labelKey ?? service.labelKey,
      label: type ? englishText({ key: type.labelKey }) : service.label,
      subtype: type?.subtype,
      available: ids.has(service.id),
    };
  });
  const internal = new Set([
    'dock',
    'autodock',
    'missionsgenerated',
    'ondockmission',
    'flightcontroller',
    'stationoperations',
    'stationmenu',
  ]);
  const known = new Set<string>(serviceDefinitions.map((s) => s.id));
  const other = [...ids]
    .filter(
      (id) =>
        !known.has(id) &&
        !internal.has(id) &&
        ![...Object.values(traderSubtypes), ...Object.values(brokerSubtypes)].some(
          (v) => code(v.provider) === id,
        ),
    )
    .map((id) => ({
      id,
      label: humanize(
        values.find((v): v is string => typeof v === 'string' && code(v) === id) ?? id,
      ),
      available: true,
    }));
  return { primary, other, known: journalKnown || !!external, fromJournal: journalKnown };
}
