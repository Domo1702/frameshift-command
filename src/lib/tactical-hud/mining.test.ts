import { describe, expect, it } from 'vitest';
import {
  adviceSentences,
  filterScans,
  scanMinerals,
  tripCsvRows,
  tripEntries,
  type MiningDetail,
  type Scan,
  type TripEntry,
} from './mining';

const platinum = { mineral: 'platinum', name: 'Platinum' };

describe('recommendation reasons in catalogue sentences', () => {
  it('names each reason code with its mineral and figures', () => {
    expect(
      adviceSentences({
        tier: 'skip',
        label: 'SKIP',
        reason: { code: 'cargoFull' },
        caveat: null,
      }),
    ).toEqual([{ key: 'miningIntelligence.reason.cargoFull', figures: {} }]);
    expect(
      adviceSentences({
        tier: 'skip',
        label: 'SKIP',
        reason: { code: 'remainingBelow', ...platinum, threshold: 20 },
        caveat: null,
      }),
    ).toEqual([
      {
        key: 'miningIntelligence.reason.remainingBelow',
        mineral: { id: 'platinum', name: 'Platinum' },
        figures: { percent: { value: 20, decimals: 0 } },
      },
    ]);
    expect(
      adviceSentences({
        tier: 'excellent',
        label: 'EXCELLENT YIELD',
        reason: {
          code: 'concentration',
          ...platinum,
          percent: 46.5,
          minimum: 25,
          preferred: 35,
          excellent: 45,
        },
        caveat: null,
      }),
    ).toEqual([
      {
        key: 'miningIntelligence.reason.concentration',
        mineral: { id: 'platinum', name: 'Platinum' },
        figures: {
          percent: { value: 46.5, decimals: 1 },
          minimum: { value: 25, decimals: 0 },
          preferred: { value: 35, decimals: 0 },
          excellent: { value: 45, decimals: 0 },
        },
      },
    ]);
  });
  it('adds what the cargo hold or limpets say as a sentence of its own', () => {
    expect(
      adviceSentences({
        tier: 'insufficientData',
        label: 'INSUFFICIENT DATA',
        reason: { code: 'preferredMotherlode', mineral: 'voidopal', name: 'Void Opal' },
        caveat: 'cargoUnverified',
      }),
    ).toEqual([
      {
        key: 'miningIntelligence.reason.preferredMotherlode',
        mineral: { id: 'voidopal', name: 'Void Opal' },
        figures: {},
      },
      { key: 'miningIntelligence.reason.cargoUnverified', figures: {} },
    ]);
    expect(
      adviceSentences({
        tier: 'optional',
        label: 'OPTIONAL',
        reason: { code: 'motherlodeIgnored' },
        caveat: 'noLimpets',
      }),
    ).toEqual([
      { key: 'miningIntelligence.reason.motherlodeIgnored', figures: {} },
      { key: 'miningIntelligence.reason.noLimpets', figures: {} },
    ]);
  });
});

describe('Mining screen lists', () => {
  const scan = (id: string, fields: Partial<Scan>): Scan =>
    ({ id, minerals: [], motherlode: null, advice: null, tripId: null, ...fields }) as Scan;
  const scans = [
    scan('a', { minerals: [{ id: 'painite', name: 'Painite', percent: 20 }], tripId: 't1' }),
    scan('b', {
      minerals: [
        { id: 'platinum', name: 'Platinum', percent: 30 },
        { id: 'painite', name: 'Painite', percent: 35 },
      ],
      advice: {
        tier: 'excellent',
        label: 'EXCELLENT',
        reason: { code: 'cargoFull' },
        caveat: null,
      },
    }),
    scan('c', { motherlode: 'lowtemperaturediamond' }),
  ];
  const all = { mineral: '', recommendation: '', trip: '', order: 'recent' };
  const any = () => true;

  it('lists every reported mineral and motherlode once, sorted', () => {
    expect(scanMinerals(scans)).toEqual(['lowtemperaturediamond', 'painite', 'platinum']);
  });
  it('filters by search, mineral (motherlodes included), recommendation and trip', () => {
    expect(filterScans(scans, all, any)).toEqual(scans);
    expect(filterScans(scans, all, (s) => s.id === 'b')).toEqual([scans[1]]);
    expect(filterScans(scans, { ...all, mineral: 'painite' }, any)).toEqual([scans[0], scans[1]]);
    expect(filterScans(scans, { ...all, mineral: 'lowtemperaturediamond' }, any)).toEqual([
      scans[2],
    ]);
    expect(filterScans(scans, { ...all, recommendation: 'excellent' }, any)).toEqual([scans[1]]);
    expect(filterScans(scans, { ...all, trip: 't1' }, any)).toEqual([scans[0]]);
  });
  it('orders by the chosen mineral, or each leading mineral, highest first', () => {
    const order = 'concentration';
    expect(filterScans(scans, { ...all, order }, any).map((s) => s.id)).toEqual(['b', 'a', 'c']);
    expect(filterScans(scans, { ...all, order, mineral: 'painite' }, any).map((s) => s.id)).toEqual(
      ['b', 'a'],
    );
    expect(scans.map((s) => s.id)).toEqual(['a', 'b', 'c']);
  });
  it('lists the active trip first, with the live summary', () => {
    const active = { id: 'now' } as TripEntry['trip'];
    const summary = { status: 'active' } as TripEntry['summary'];
    const old = { trip: { id: 'old' }, summary: { status: 'completed' } } as TripEntry;
    const data = { trip: summary, details: { activeTrip: active, history: [old] } } as MiningDetail;
    expect(tripEntries(data)).toEqual([{ trip: active, summary }, old]);
    expect(tripEntries({ ...data, trip: null })).toEqual([old]);
    expect(tripEntries(null)).toEqual([]);
  });
  it('exports refined tonnes and sales as CSV rows', () => {
    const entry = {
      trip: {
        sales: [{ at: 0, mineral: 'painite', count: 4, revenue: 1200, attributed: false }],
      },
      summary: { refined: { painite: 4 } },
    } as unknown as TripEntry;
    expect(tripCsvRows(entry)).toEqual([
      ['Type', 'Mineral', 'Quantity t', 'Recorded revenue Cr', 'Attribution', 'Timestamp'],
      ['Refined', 'painite', 4, '', '', ''],
      ['Sale', 'painite', 4, 1200, 'Uncertain', '1970-01-01T00:00:00.000Z'],
    ]);
  });
});
