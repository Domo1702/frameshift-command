import { describe, expect, it } from 'vitest';
import {
  exobiologyDiagnostics,
  expeditionMeasures,
  matchesReference,
  surfaceDistance,
  type DetailedExpedition,
  type ExobiologyDetail,
} from './exobiology';

describe('surface distances on the HUD', () => {
  it('shows metres below a kilometre, kilometres from there or when chosen', () => {
    expect(surfaceDistance(149.6, 'metric')).toBe('150 m');
    expect(surfaceDistance(999.4, 'metric')).toBe('999 m');
    expect(surfaceDistance(1000, 'metric')).toBe('1.00 km');
    expect(surfaceDistance(150, 'kilometres')).toBe('0.15 km');
  });
  it('says so when the distance is not known', () => {
    for (const v of [null, undefined, NaN, Infinity])
      expect(surfaceDistance(v, 'metric')).toBe('Unavailable');
  });
});

describe('biological reference search', () => {
  const names = ['Stratum Tectonicas', 'Stratum', 'Stratum Tectonicas (local)'];
  it('finds the search text among the names, regardless of case and surrounding spaces', () => {
    expect(matchesReference(names, 'Stratum', '  tectonicas ', '')).toBe(true);
    expect(matchesReference(names, 'Stratum', 'LOCAL', '')).toBe(true);
    expect(matchesReference(names, 'Stratum', 'bacterium', '')).toBe(false);
  });
  it('keeps to the chosen genus', () => {
    expect(matchesReference(names, 'Stratum', '', 'Stratum')).toBe(true);
    expect(matchesReference(names, 'Stratum', '', 'Bacterium')).toBe(false);
  });
});

describe('expedition and diagnostics exports', () => {
  it('lists each measure with its value and evidence', () => {
    const expedition = {
      name: 'Colonia run',
      analyses: 4,
      systemCount: 3,
      bodyCount: 2,
      biologicalSignals: 9,
      inventory: { baseEstimate: 1000, uncertain: 1 },
      baseSales: 500,
      bonuses: 0,
    } as DetailedExpedition;
    const measures = expeditionMeasures(expedition, (value) => `${value} Cr`);
    expect(measures).toHaveLength(9);
    expect(measures[0]).toEqual([
      'exobiologyIntelligence.export.name',
      'Colonia run',
      'exobiologyIntelligence.export.commanderSetting',
    ]);
    expect(measures[1]).toEqual([
      'exobiologyIntelligence.reading.completedAnalyses',
      '4',
      { journal: 'ScanOrganic Analyse' },
    ]);
    expect(measures[5]?.[1]).toBe('1000 Cr');
    expect(measures[8]).toEqual([
      'exobiologyIntelligence.export.attributedRecordedBonuses',
      '0 Cr',
      { journal: 'SellOrganicData Bonus' },
    ]);
  });
  it('exports diagnostic counts and states only', () => {
    const data = {
      details: { ignored: 2, missingCoordinates: 1, ledgerCount: 5 },
      position: null,
      chain: { status: 'sampling' },
      guidance: null,
      incompleteSales: 3,
    } as unknown as ExobiologyDetail;
    expect(exobiologyDiagnostics(data)).toEqual({
      version: 1,
      ignoredEvents: 2,
      missingCoordinates: 1,
      ledgerCount: 5,
      hasFreshPosition: false,
      chainStatus: 'sampling',
      guidanceStatus: null,
      unresolvedSaleLines: 3,
    });
  });
});
