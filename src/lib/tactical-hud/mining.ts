import type { ParseKeys } from 'i18next';
import type { MiningAdvice } from '../generated/MiningAdvice';
import type { MiningContent } from '../generated/MiningContent';
import type { MiningQuoteSource } from '../generated/MiningQuoteSource';
import type { MiningReason } from '../generated/MiningReason';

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
  content: MiningContent | null;
  motherlode: string | null;
  motherlodeName: string | null;
  remaining: number | null;
  cached: boolean;
  advice: MiningAdvice | null;
  tripId: string | null;
};

type Valuation = {
  estimatedCr: number | null;
  pricedTonnes: number;
  missing: string[];
  stale: string[];
  demandLimited: string[];
  partial: boolean;
};

export type TripStatus = 'active' | 'paused' | 'awaitingSale' | 'interrupted' | 'completed';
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
            source: MiningQuoteSource;
            location: string | null;
            demand: number | null;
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

type MiningKey = ParseKeys<'mining'>;
/** One sentence of a recommendation's reason: its catalogue key, the mineral it names and its figures. */
export type AdviceSentence = {
  key: MiningKey;
  mineral?: { id: string; name: string };
  /** Each figure with the decimals it is shown with. */
  figures: Record<string, { value: number; decimals: number }>;
};

/** The catalogue sentences that put a recommendation's reason and caveat (`mining_intel.rs` `Advice`) into words. */
export function adviceSentences(advice: MiningAdvice): AdviceSentence[] {
  const reason = reasonSentence(advice.reason);
  return advice.caveat === null
    ? [reason]
    : [reason, { key: `miningIntelligence.reason.${advice.caveat}`, figures: {} }];
}

const whole = (value: number) => ({ value, decimals: 0 });
function reasonSentence(reason: MiningReason): AdviceSentence {
  const key = `miningIntelligence.reason.${reason.code}` as const;
  switch (reason.code) {
    case 'remainingBelow':
      return {
        key,
        mineral: { id: reason.mineral, name: reason.name },
        figures: { percent: whole(reason.threshold) },
      };
    case 'remainingMissing':
    case 'preferredMotherlode':
      return { key, mineral: { id: reason.mineral, name: reason.name }, figures: {} };
    case 'concentration':
      return {
        key,
        mineral: { id: reason.mineral, name: reason.name },
        figures: {
          percent: { value: reason.percent, decimals: 1 },
          minimum: whole(reason.minimum),
          preferred: whole(reason.preferred),
          excellent: whole(reason.excellent),
        },
      };
    case 'cargoFull':
    case 'noRemaining':
    case 'rulesMissing':
    case 'noPreferred':
    case 'motherlodeIgnored':
    case 'motherlodeOutside':
    case 'noMotherlode':
    case 'materialContent':
    case 'noMethodDetails':
    case 'unrecorded':
      return { key, figures: {} };
  }
}

/** A trip the Mining screen lists, with its summary. */
export type TripEntry = MiningDetail['details']['history'][number];

/** The trips to list: the active trip first, with the live summary, then the completed ones. */
export function tripEntries(data: MiningDetail | null): TripEntry[] {
  const details = data?.details;
  if (!details) return [];
  const summary = data.trip;
  return [
    ...(details.activeTrip && summary ? [{ trip: details.activeTrip, summary }] : []),
    ...details.history,
  ];
}

/** Every mineral the scans report, motherlodes included, sorted by id. */
export function scanMinerals(scans: readonly Scan[]): string[] {
  return Array.from(
    new Set(scans.flatMap((scan) => scan.minerals.map((x) => x.id).concat(scan.motherlode ?? []))),
  ).sort();
}

/** The scan history filters (empty matches everything) and order (`recent` or `concentration`). */
export type ScanFilter = {
  mineral: string;
  recommendation: string;
  trip: string;
  order: string;
};

/**
 * The scans that pass the filters and `matchesSearch`, most recent first or, by `concentration`, the highest
 * reported concentration of the chosen mineral (or of each scan's leading mineral) first.
 */
export function filterScans(
  scans: readonly Scan[],
  filter: ScanFilter,
  matchesSearch: (scan: Scan) => boolean,
): Scan[] {
  const matches = scans.filter(
    (scan) =>
      matchesSearch(scan) &&
      (!filter.mineral ||
        scan.motherlode === filter.mineral ||
        scan.minerals.some((row) => row.id === filter.mineral)) &&
      (!filter.recommendation || scan.advice?.tier === filter.recommendation) &&
      (!filter.trip || scan.tripId === filter.trip),
  );
  if (filter.order !== 'concentration') return matches;
  const concentration = (scan: Scan) =>
    filter.mineral
      ? (scan.minerals.find((row) => row.id === filter.mineral)?.percent ?? -1)
      : (scan.minerals[0]?.percent ?? -1);
  return matches.sort((a, b) => concentration(b) - concentration(a));
}

/** A trip as CSV rows: refined tonnes per mineral, then each recorded sale. Column words stay English for other tools. */
export function tripCsvRows({ trip, summary }: TripEntry): (string | number)[][] {
  return [
    ['Type', 'Mineral', 'Quantity t', 'Recorded revenue Cr', 'Attribution', 'Timestamp'],
    ...Object.entries(summary.refined).map(([id, n]) => ['Refined', id, n, '', '', '']),
    ...trip.sales.map((sale) => [
      'Sale',
      sale.mineral,
      sale.count,
      sale.revenue,
      sale.attributed ? 'Trip' : 'Uncertain',
      new Date(sale.at).toISOString(),
    ]),
  ];
}
