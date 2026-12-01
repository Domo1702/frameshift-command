export type MiningMethod = 'laser' | 'core' | 'surface' | 'subsurface' | 'materials' | 'generic';

export type MineralRule = {
  mineral: string;
  minimum: number;
  preferred: number;
  excellent: number;
  remaining: number;
};

export type MiningProfile = {
  version: 1;
  id: string;
  name: string;
  method: MiningMethod;
  rules: MineralRule[];
  ignored: string[];
  motherlodes: string[];
  autoStart: boolean;
  autoCompleteSale: boolean;
  notifications: boolean;
  advisoryLimpets: number;
  lowLimpets: number;
  cargoWarning: number;
  lowYieldNotices: boolean;
  productionMilestone: number;
  valueMilestone: number;
  scanRetention: number;
  inactivityMinutes: number;
  minRateSeconds: number;
  quoteHours: number;
  showValue: boolean;
  showRate: boolean;
};

export type Scan = {
  id: string;
  at: number;
  ship: string;
  system: string;
  body: string | null;
  profile: string;
  minerals: { id: string; name: string; percent: number }[];
  content: string | null;
  motherlode: string | null;
  motherlodeName: string | null;
  remaining: number | null;
  cached: boolean;
  advice: MiningAdvice | null;
  tripId: string | null;
};

type MiningAdvice = {
  tier: 'excellent' | 'recommended' | 'optional' | 'skip' | 'insufficientData';
  label: string;
  reason: string;
};

type Valuation = {
  estimatedCr: number | null;
  pricedTonnes: number;
  missing: string[];
  stale: string[];
  demandLimited: string[];
  partial: boolean;
};

type TripStatus = 'active' | 'paused' | 'awaitingSale' | 'interrupted' | 'completed';
type MiningSummary = {
  status: TripStatus;
  totalRefined: number;
  scans: number;
  qualifyingScans: number;
  cracked: number;
  trackedMs: number;
  tonnesPerHour: number | null;
};

type DetailedSummary = MiningSummary & {
  id: string;
  profile: string;
  elapsedMs: number;
  pausedMs: number;
  refined: Record<string, number>;
  concentrations: Record<
    string,
    { scans: number; average: number; highest: number; distribution: number[] }
  >;
  excellentScans: number;
  skippedScans: number;
  motherlodes: number;
  eligibleScans: number;
  successRate: number | null;
  tonnesPerLimpet: number | null;
  saleRevenue: number;
  attributedRevenue: number;
  attributionComplete: boolean;
  recordedMargin: number | null;
  limpetExpenses: number;
  launches: Record<string, number>;
};

type Cargo = {
  at: number;
  cached: boolean;
  used: number;
  limpets: number;
  ship: string;
  rows: { id: string; name: string; count: number; stolen: number | null; mission: boolean }[];
};

type Trip = {
  id: string;
  profile: MiningProfile;
  ship: string;
  startedAt: number;
  endedAt: number | null;
  initialCargo: Cargo | null;
  finalCargo: Cargo | null;
  locations: string[];
  limpetPurchases: number;
  limpetSales: number;
  limpetSynthesisEvents: number;
  productionTimeline: { at: number; total: number }[];
  sales: {
    at: number;
    mineral: string;
    count: number;
    price: number;
    revenue: number;
    station: string | null;
    system: string;
    attributed: boolean;
  }[];
};

export type MiningView = {
  scope: string;
  ship: string;
  method: MiningMethod;
  profile: string;
  scan: Scan | null;
  advice: MiningAdvice | null;
  capacity: number | null;
  used: number | null;
  free: number | null;
  limpets: number | null;
  usage: number | null;
  limpetLevel: 'empty' | 'low' | 'advisory' | 'normal' | null;
  cargoAt: number | null;
  cargoWarning: boolean;
  notices: boolean;
  trip: MiningSummary | null;
  valuation: { cargo: Valuation | null; production: Valuation | null } | null;
};

export type MiningDetail = Omit<MiningView, 'trip' | 'valuation'> & {
  trip: DetailedSummary | null;
  valuation:
    | (NonNullable<MiningView['valuation']> & {
        quotes: Record<
          string,
          {
            price: number;
            at: number;
            source: string;
            location: string | null;
            demand: number | null;
            quality: string;
          }
        >;
      })
    | null;
  details: {
    profiles: Record<string, MiningProfile>;
    selected: string;
    cargo: Cargo | null;
    cargoPending: boolean;
    scans: Scan[];
    activeTrip: Trip | null;
    history: { trip: Trip; summary: DetailedSummary }[];
    invalidScans: number;
    duplicateEvents: number;
    invalidCargo: number;
    lastEventAt: number | null;
    suggestStart: boolean;
  };
};

export const tripLabels: Record<TripStatus, string> = {
  active: 'Active',
  paused: 'Paused',
  awaitingSale: 'Awaiting sale',
  interrupted: 'Interrupted',
  completed: 'Completed',
};
