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
type DetailedExpedition = Expedition & {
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
type Balance = 'unsold' | 'uncertain' | 'lost' | 'sold';
type LedgerEntry = {
  id: string;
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
    audit: { at: number; event: string; affected?: number; status?: string }[];
    ignored: number;
    missingCoordinates: number;
    eventAt: number | null;
  };
};
export const expeditionLabels: Record<TripStatus, string> = {
  active: 'Active',
  paused: 'Paused',
  interrupted: 'Interrupted',
  awaitingSale: 'Awaiting sale',
  completed: 'Completed',
};
export const sampleLabels: Record<BioChain['status'], string> = {
  identified: 'Identified',
  sampling: 'Sampling',
  analysed: 'Analysis complete',
  interrupted: 'Interrupted',
  abandoned: 'Abandoned',
  unknownProgress: 'Sample progress unconfirmed',
};
export const separationLabels: Record<BioGuidance['status'], string> = {
  moreSeparation: 'Additional separation required',
  outsideRecorded: 'Outside recorded sample ranges',
  nearBoundary: 'Near the reference boundary',
  unknown: 'Separation unconfirmed',
};
export function surfaceDistance(
  value: number | null | undefined,
  unit: ExobiologyView['distanceUnit'],
) {
  if (value == null || !Number.isFinite(value)) return 'Unavailable';
  return unit === 'kilometres' || value >= 1000
    ? (value / 1000).toFixed(2) + ' km'
    : Math.round(value) + ' m';
}
