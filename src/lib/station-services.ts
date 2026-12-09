import type { Page, ProviderResult } from './types';
import type { CurrentStation } from './station-location';
import type { StationLocation } from './generated/StationLocation';
import type { i18n } from 'i18next';
import { rows, scalar, text, type SourceRow } from './source-row';
import { englishText, localizedText, type CatalogueKey } from './localized-text';
import { hasKey, keysOf } from './closed-sets';
import { spelledOut } from '../localization/game-text';

const code = (value: string) =>
  value
    .replace(/^\$stationservice_/i, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
/** The name of every station service FrameShift knows, by the journal's id (after {@link serviceAliases}). */
const serviceNameKeys = {
  dock: 'common:stationServices.label.docking',
  autodock: 'common:stationServices.label.dockingComputer',
  stationoperations: 'common:stationServices.label.stationOperations',
  flightcontroller: 'common:stationServices.label.flightControl',
  stationmenu: 'common:stationServices.label.stationMenu',
  repair: 'common:stationServices.label.repair',
  refuel: 'common:stationServices.label.refuel',
  rearm: 'common:stationServices.label.rearm',
  outfitting: 'common:stationServices.label.outfitting',
  shipyard: 'common:stationServices.label.shipyard',
  commodities: 'common:stationServices.label.commodities',
  missions: 'common:stationServices.label.missions',
  missionsgenerated: 'common:stationServices.label.generatedMissions',
  ondockmission: 'common:stationServices.label.docksideMissions',
  contacts: 'common:stationServices.label.contacts',
  exploration: 'common:stationServices.label.exploration',
  genomics: 'common:stationServices.label.genomics',
  facilitator: 'common:stationServices.label.facilitator',
  blackmarket: 'common:stationServices.label.blackMarket',
  searchrescue: 'common:stationServices.label.searchRescue',
  crewlounge: 'common:stationServices.label.crewLounge',
  materialtrader: 'common:stationServices.label.materialTrader',
  techbroker: 'common:stationServices.label.techBroker',
  engineer: 'common:stationServices.label.engineer',
  tuning: 'common:stationServices.label.tuning',
  workshop: 'common:stationServices.label.workshop',
  livery: 'common:stationServices.label.livery',
  shop: 'common:stationServices.label.shop',
  socialspace: 'common:stationServices.label.socialSpace',
  bartender: 'common:stationServices.label.bartender',
  powerplay: 'common:stationServices.label.powerplay',
  voucherredemption: 'common:stationServices.label.redemptionOffice',
  carriermanagement: 'common:stationServices.label.carrierManagement',
  carrierfuel: 'common:stationServices.label.carrierFuel',
  carriervendor: 'common:stationServices.label.carrierVendor',
  registeringcolonisation: 'common:stationServices.label.colonisation',
  colonisationcontribution: 'common:stationServices.label.colonisationContribution',
  squadronbank: 'common:stationServices.label.squadronBank',
  refinery: 'common:stationServices.label.refinery',
  modulepacks: 'common:stationServices.label.modulePacks',
  initiatives: 'common:stationServices.label.initiatives',
} as const satisfies Record<string, CatalogueKey>;
/** Station services named by their brand; the game shows these names in every language. */
const brandedServices = {
  pioneersupplies: 'Pioneer Supplies',
  apexinterstellar: 'Apex Interstellar',
  frontlinesolutions: 'Frontline Solutions',
} as const;
/** The journal's and providers' other names for a service id. */
export const serviceAliases = {
  searchandrescue: 'searchrescue',
  vistagenomics: 'genomics',
  interstellarfactors: 'facilitator',
  technologybroker: 'techbroker',
  missionboard: 'missions',
  universalcartographics: 'exploration',
} as const;
/** The journal's services a commander does not use as a service: docking and the station's own menus. */
export const internalServices: ReadonlySet<string> = new Set([
  'dock',
  'autodock',
  'missionsgenerated',
  'ondockmission',
  'flightcontroller',
  'stationoperations',
  'stationmenu',
]);
/**
 * A station service's id as FrameShift keys it, from the journal's (`CrewLounge`, `$stationservice_X`), a provider's
 * (`Crew Lounge`) or another name for it (`SearchAndRescue`).
 */
export function serviceId(value: string) {
  const id = code(value);
  return hasKey(serviceAliases, id) ? serviceAliases[id] : id;
}
/** A station service's name: its catalogue key, or the brand the game shows in every language. */
export type StationServiceName = { readonly key: CatalogueKey } | { readonly brand: string };
/** The name of a station service by any of its ids ({@link serviceId}); undefined for one FrameShift does not know. */
export function stationServiceName(value: string): StationServiceName | undefined {
  const id = serviceId(value);
  if (hasKey(brandedServices, id)) return { brand: brandedServices[id] };
  return hasKey(serviceNameKeys, id) ? { key: serviceNameKeys[id] } : undefined;
}
/** A station service's name in the display language; one FrameShift does not know is spelled out from its id. */
export function stationServiceText(engine: i18n, value: string) {
  const name = stationServiceName(value);
  if (!name) return spelledOut(value.replace(/^\$stationservice_/i, ''));
  return 'brand' in name ? name.brand : localizedText(engine, { key: name.key });
}
/** The station services FrameShift shows a tile for, in order; a tile can name a subtype or open a page. */
const definitions = [
  { id: 'repair', icon: 'repair' },
  { id: 'refuel', icon: 'fuel' },
  { id: 'rearm', icon: 'rearm' },
  { id: 'outfitting', icon: 'outfitting', page: 'Components' },
  { id: 'shipyard', icon: 'ship', page: 'Ships & Builds' },
  { id: 'commodities', icon: 'market', page: 'Commodities' },
  { id: 'missions', icon: 'missions', page: 'Missions' },
  { id: 'contacts', icon: 'contacts' },
  { id: 'exploration', icon: 'map' },
  { id: 'genomics', icon: 'biology' },
  { id: 'facilitator', icon: 'factors' },
  { id: 'blackmarket', icon: 'market' },
  { id: 'searchrescue', icon: 'rescue' },
  { id: 'crewlounge', icon: 'contacts' },
  { id: 'materialtrader', icon: 'trader', page: 'Traders' },
  { id: 'techbroker', icon: 'technology' },
] as const satisfies readonly { id: keyof typeof serviceNameKeys; icon: string; page?: Page }[];
/** A trader's tile names the trader as of unknown type until a provider names its subtype. */
const tileNameKeys: Partial<Record<string, CatalogueKey>> = {
  materialtrader: 'common:stationServices.label.materialTraderUnknown',
  techbroker: 'common:stationServices.label.techBrokerUnknown',
};
export type ServiceSubtype = keyof typeof traderSubtypes | keyof typeof brokerSubtypes;
/** The station services FrameShift names; `labelKey` is the screen's name, `label` the English master's. */
export const serviceDefinitions = definitions.map((service) => {
  const labelKey = tileNameKeys[service.id] ?? serviceNameKeys[service.id];
  return { ...service, labelKey, label: englishText({ key: labelKey }) };
});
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
  const ids = new Set(values.filter((v): v is string => typeof v === 'string').map(serviceId));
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
  const known = new Set<string>(serviceDefinitions.map((s) => s.id));
  const other = [...ids]
    .filter(
      (id) =>
        !known.has(id) &&
        !internalServices.has(id) &&
        ![...Object.values(traderSubtypes), ...Object.values(brokerSubtypes)].some(
          (v) => code(v.provider) === id,
        ),
    )
    .map((id) => ({
      id,
      label: spelledOut(
        values.find((v): v is string => typeof v === 'string' && code(v) === id) ?? id,
      ),
      available: true,
    }));
  return { primary, other, known: journalKnown || !!external, fromJournal: journalKnown };
}
