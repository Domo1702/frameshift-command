import type { ProviderResult } from './types';
import type { CurrentStation } from './station-location';
import type { StationLocation } from './generated/StationLocation';
import { rows, scalar, text, type SourceRow } from './source-row';
import { humanize } from './utils';

const code = (value: string) =>
  value
    .replace(/^\$stationservice_/i, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
export const serviceDefinitions = [
  { id: 'repair', label: 'Repair', icon: 'repair' },
  { id: 'refuel', label: 'Refuel', icon: 'fuel' },
  { id: 'rearm', label: 'Rearm', icon: 'rearm' },
  { id: 'outfitting', label: 'Outfitting', icon: 'outfitting', page: 'Components' },
  { id: 'shipyard', label: 'Shipyard', icon: 'ship', page: 'Ships & Builds' },
  { id: 'commodities', label: 'Commodities Market', icon: 'market', page: 'Commodities' },
  { id: 'missions', label: 'Mission Board', icon: 'missions', page: 'Missions' },
  { id: 'contacts', label: 'Contacts', icon: 'contacts' },
  { id: 'exploration', label: 'Universal Cartographics', icon: 'map' },
  { id: 'genomics', label: 'Vista Genomics', icon: 'biology' },
  { id: 'facilitator', label: 'Interstellar Factors', icon: 'factors' },
  { id: 'blackmarket', label: 'Black Market', icon: 'market' },
  { id: 'searchrescue', label: 'Search and Rescue', icon: 'rescue' },
  { id: 'crewlounge', label: 'Crew Lounge', icon: 'contacts' },
  {
    id: 'materialtrader',
    label: 'Material Trader — type unknown',
    icon: 'trader',
    page: 'Traders',
  },
  { id: 'techbroker', label: 'Technology Broker — type unknown', icon: 'technology' },
] as const;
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
  const materialTypes: Record<string, string> = {
    raw: 'Raw Material Trader',
    manufactured: 'Manufactured Material Trader',
    encoded: 'Encoded Material Trader',
  };
  const brokerTypes: Record<string, string> = {
    human: 'Human Technology Broker',
    guardian: 'Guardian Technology Broker',
  };
  // Only explicit external subtype fields or full service names identify a subtype.
  const fullNames = externalServices.filter((s): s is string => typeof s === 'string');
  const materialType =
    materialTypes[(text(external?.materialTraderType) ?? '').toLowerCase()] ??
    fullNames.find((s: string) =>
      Object.values(materialTypes).some((label) => label.toLowerCase() === s.toLowerCase()),
    );
  const brokerType =
    brokerTypes[(text(external?.technologyBrokerType) ?? '').toLowerCase()] ??
    fullNames.find((s: string) =>
      Object.values(brokerTypes).some((label) => label.toLowerCase() === s.toLowerCase()),
    );
  if (!journalKnown && materialType) ids.add('materialtrader');
  if (!journalKnown && brokerType) ids.add('techbroker');
  const primary = serviceDefinitions.map((service) => ({
    ...service,
    label:
      service.id === 'materialtrader'
        ? (materialType ?? service.label)
        : service.id === 'techbroker'
          ? (brokerType ?? service.label)
          : service.label,
    available: ids.has(service.id),
  }));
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
        !Object.values(materialTypes).some((v) => code(v) === id) &&
        !Object.values(brokerTypes).some((v) => code(v) === id),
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
