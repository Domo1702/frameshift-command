import { displayFormat } from '../../localization/formatters';
import type { ExobiologyAuditRow } from '../generated/ExobiologyAuditRow';
import type { ExobiologyBalance } from '../generated/ExobiologyBalance';
import { displayLocale } from '../utils';

export type BodyKey = { address: string; id: number };
export type SurfacePoint = { latitude: number; longitude: number; at: number };
export type BioChain = {
  id: string;
  body: BodyKey;
  genus: string | null;
  species: string;
  speciesName: string;
  variant: string | null;
  variantName: string | null;
  status: 'identified' | 'sampling' | 'analysed' | 'interrupted' | 'abandoned' | 'unknownProgress';
  progress: number | null;
  positions: (SurfacePoint | null)[];
  updatedAt: number;
  cached: boolean;
  wasLogged: boolean | null;
};
export type BioGuidance = {
  status: 'moreSeparation' | 'outsideRecorded' | 'nearBoundary' | 'unknown';
  referenceM: number | null;
  nearestM: number | null;
  remainingRadialM: number | null;
  precisionM: number;
  completeCoordinates: boolean;
  heading: { degrees: number; projectionM: number } | null;
  distancePerSample: {
    index: number;
    distanceM: number;
    bearingTo: number | null;
    remainingRadialM: number | null;
  }[];
};
type Inventory = {
  unsold: number;
  uncertain: number;
  lost: number;
  unknownPrices: number;
  baseEstimate: number | null;
  conditionalBonus: number | null;
};
type TripStatus = 'active' | 'paused' | 'interrupted' | 'awaitingSale' | 'completed';
type Expedition = {
  id: string;
  name: string;
  status: TripStatus;
  analyses: number;
  bodyCount: number;
  speciesCount: number;
  systemCount: number;
  baseSales: number;
  bonuses: number;
};
export type DetailedExpedition = Expedition & {
  startedAt: number;
  endedAt: number | null;
  trackedMs: number;
  elapsedMs: number;
  interruptedChains: number;
  incompleteSales: number;
  inventory: Inventory;
  systems: Record<string, string>;
  biologicalSignals: number;
};
type Survey = {
  body: string;
  system: string;
  signals: number | null;
  gravityG: number | null;
  atmosphere: string | null;
  surfaceTemperatureK: number | null;
  pressurePa: number | null;
  radiusM: number | null;
  mappedAt: string | null;
  landable: boolean | null;
};
type Position = {
  point: SurfacePoint;
  heading: number | null;
  altitudeM: number | null;
  health: number | null;
  oxygen: number | null;
  temperatureK: number | null;
  context: 'onFoot' | 'srv' | 'landed';
};
export type ExobiologyView = {
  scope: string;
  chain: BioChain | null;
  survey: Survey | null;
  position: Position | null;
  guidance: BioGuidance | null;
  inventory: Inventory | null;
  trip: Expedition | null;
  distanceUnit: 'metric' | 'kilometres';
  freshnessSeconds: number;
  northUp: boolean;
  showEnvironment: boolean;
  waypoints:
    | {
        id: string;
        name: string;
        point: SurfacePoint;
        distanceM: number | null;
        bearing: number | null;
      }[]
    | null;
  baseSales: number;
  bonuses: number;
  incompleteSales: number;
};
export type ExobiologyPreferences = {
  guidance: boolean;
  estimates: boolean;
  notices: boolean;
  distanceUnit: 'metric' | 'kilometres';
  heading: boolean;
  showEnvironment: boolean;
  conditionalBonus: boolean;
  northUp: boolean;
  marginM: number;
  freshnessSeconds: number;
  historyLimit: number;
};
type Balance = ExobiologyBalance;
type LedgerEntry = {
  id: string;
  species: string;
  speciesName: string;
  at: number;
  baseEstimate: number | null;
  status: Balance;
  cached: boolean;
  body: BodyKey;
};
type Sale = {
  id: string;
  at: number;
  market: number | null;
  station: string | null;
  system: string | null;
  lines: {
    /** The species' journal symbol, as Vista Genomics reported it. */
    species: string | null;
    base: number;
    bonus: number | null;
    matched: string | null;
    candidates: number;
  }[];
};
type SurveyBody = {
  key: BodyKey;
  body: string;
  signals: number | null;
  analysed: number;
  landable: boolean | null;
  atmosphere: string | null;
  mappedAt: string | null;
  identified: { species: string | null; variant: string | null; complete: boolean }[];
  genera: { Genus: string; Genus_Localised?: string }[] | null;
};
export type ExobiologyDetail = Omit<ExobiologyView, 'trip'> & {
  trip: DetailedExpedition | null;
  details: {
    settings: ExobiologyPreferences;
    bodies: SurveyBody[];
    chains: BioChain[];
    ledger: { entry: LedgerEntry; bodyName: string | null }[];
    ledgerCount: number;
    sales: Sale[];
    expeditions: DetailedExpedition[];
    audit: ExobiologyAuditRow[];
    ignored: number;
    missingCoordinates: number;
    eventAt: number | null;
  };
};
export type ExobiologyKey = import('i18next').ParseKeys<'exobiology'>;
/** The catalogue key naming each expedition state (`exobiology` namespace). */
export const expeditionLabels = {
  active: 'exobiologyIntelligence.expedition.active',
  paused: 'exobiologyIntelligence.expedition.paused',
  interrupted: 'exobiologyIntelligence.expedition.interrupted',
  awaitingSale: 'exobiologyIntelligence.expedition.awaitingSale',
  completed: 'exobiologyIntelligence.expedition.completed',
} as const satisfies Record<TripStatus, ExobiologyKey>;
/** The catalogue key naming each sampling state (`exobiology` namespace). */
export const sampleLabels = {
  identified: 'exobiologyIntelligence.sample.identified',
  sampling: 'exobiologyIntelligence.sample.sampling',
  analysed: 'exobiologyIntelligence.sample.analysed',
  interrupted: 'exobiologyIntelligence.sample.interrupted',
  abandoned: 'exobiologyIntelligence.sample.abandoned',
  unknownProgress: 'exobiologyIntelligence.sample.unknownProgress',
} as const satisfies Record<BioChain['status'], ExobiologyKey>;
/** The catalogue key naming each separation verdict (`exobiology` namespace). */
export const separationLabels = {
  moreSeparation: 'exobiologyIntelligence.separation.moreSeparation',
  outsideRecorded: 'exobiologyIntelligence.separation.outsideRecorded',
  nearBoundary: 'exobiologyIntelligence.separation.nearBoundary',
  unknown: 'exobiologyIntelligence.separation.unknown',
} as const satisfies Record<BioGuidance['status'], ExobiologyKey>;
/** The catalogue key naming each ledger record's balance (`exobiology` namespace). */
export const balanceLabels = {
  unsold: 'exobiologyIntelligence.record.unsold',
  uncertain: 'exobiologyIntelligence.record.uncertain',
  lost: 'exobiologyIntelligence.record.lost',
  sold: 'exobiologyIntelligence.record.sold',
} as const satisfies Record<Balance, ExobiologyKey>;
/**
 * A surface distance for the screen: metres below a kilometre, kilometres from there or when chosen. Numbers follow
 * the display language (English keeps its format); `unavailable` is the screen's word for a missing distance.
 */
export function surfaceDistance(
  value: number | null | undefined,
  unit: ExobiologyView['distanceUnit'],
  unavailable = 'Unavailable',
) {
  if (value == null || !Number.isFinite(value)) return unavailable;
  const locale = displayLocale();
  const fixed = (n: number, digits: number) =>
    locale ? displayFormat(locale).fixed(n, digits) : n.toFixed(digits);
  return unit === 'kilometres' || value >= 1000
    ? fixed(value / 1000, 2) + ' km'
    : (locale ? fixed(value, 0) : Math.round(value)) + ' m';
}

/**
 * Whether a reference species matches the catalogue search: in the chosen genus (any when empty), and the search text
 * found among its names regardless of case.
 */
export function matchesReference(
  names: readonly string[],
  speciesGenus: string,
  search: string,
  genus: string,
) {
  return (
    (!genus || speciesGenus === genus) &&
    names.join(' ').toLowerCase().includes(search.trim().toLowerCase())
  );
}

/** An exported expedition measure: its name, its value, and its evidence (a catalogue key or a journal event). */
export type ExpeditionMeasure = readonly [
  ExobiologyKey,
  string,
  ExobiologyKey | { journal: string },
];

/** The measures an expedition export lists, with credits written by `credits`. */
export function expeditionMeasures(
  expedition: DetailedExpedition,
  credits: (value: number | null) => string,
): ExpeditionMeasure[] {
  // WHY: one list of an expedition's measures in display order; splitting it would scatter the order.
  const journal = 'exobiologyIntelligence.export.playerJournal';
  return [
    [
      'exobiologyIntelligence.export.name',
      expedition.name,
      'exobiologyIntelligence.export.commanderSetting',
    ],
    [
      'exobiologyIntelligence.reading.completedAnalyses',
      String(expedition.analyses),
      { journal: 'ScanOrganic Analyse' },
    ],
    ['exobiologyIntelligence.reading.systemsVisited', String(expedition.systemCount), journal],
    ['exobiologyIntelligence.reading.bodiesSurveyed', String(expedition.bodyCount), journal],
    [
      'exobiologyIntelligence.reading.biologicalSignals',
      String(expedition.biologicalSignals),
      'exobiologyIntelligence.export.signalReports',
    ],
    [
      'exobiologyIntelligence.reading.unsoldBaseEstimate',
      credits(expedition.inventory.baseEstimate),
      'exobiologyIntelligence.export.eddiEstimate',
    ],
    [
      'exobiologyIntelligence.export.recordsUnresolved',
      String(expedition.inventory.uncertain),
      'exobiologyIntelligence.export.unresolvedLedger',
    ],
    [
      'exobiologyIntelligence.export.attributedRecordedBase',
      credits(expedition.baseSales),
      { journal: 'SellOrganicData Value' },
    ],
    [
      'exobiologyIntelligence.export.attributedRecordedBonuses',
      credits(expedition.bonuses),
      { journal: 'SellOrganicData Bonus' },
    ],
  ];
}

/** The redacted diagnostics export: counts and states only, no names or positions. */
export function exobiologyDiagnostics(data: ExobiologyDetail) {
  const { details } = data;
  return {
    version: 1,
    ignoredEvents: details.ignored,
    missingCoordinates: details.missingCoordinates,
    ledgerCount: details.ledgerCount,
    hasFreshPosition: data.position != null,
    chainStatus: data.chain?.status ?? null,
    guidanceStatus: data.guidance?.status ?? null,
    unresolvedSaleLines: data.incompleteSales,
  };
}
