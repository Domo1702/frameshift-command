import { describe, expect, it } from 'vitest';
import { miningCatalogue, miningName, reportedHotspots } from './intelligence';
import { miningBodyRows } from './mining';

describe('Expanded mining evidence', () => {
  it('covers raw grades, new Rhino resources and reported ring signals without implying every resource has a hotspot', () => {
    expect(miningCatalogue.raw).toHaveLength(28);
    expect(miningCatalogue.commodities.filter((r) => r.planetary)).toHaveLength(13);
    expect(miningCatalogue.commodities.find((r) => r.name === 'Osmium')?.hotspot).toBe(false);
    expect(miningCatalogue.commodities.find((r) => r.name === 'Iridium')?.planetary).toBe(true);
    expect(miningCatalogue.raw.find((r) => r.name === 'Lead')?.indexed).toBe(false);
  });
  it('normalizes journal plural/token names for all recorded hotspot filters', () => {
    expect(miningName('LowTemperatureDiamond')).toBe(miningName('Low Temperature Diamonds'));
    expect(miningName('Void Opals')).toBe(miningName('Void Opal'));
    expect(
      reportedHotspots(
        [{ name: 'A 1', distance: 0, rings: [{ signals: [{ name: 'Void Opal', count: 1 }] }] }],
        'Void Opals',
      ),
    ).toHaveLength(1);
  });
  it('requires a positive reported share on a landable body and keeps its body date independent of signal dates', () => {
    const body = {
      name: 'A',
      is_landable: true,
      distance: 0,
      updated_at: '2026-10-01',
      signals_updated_at: '2026-10-12',
      materials: [{ name: 'Selenium', share: 2.4 }],
    };
    expect(
      miningBodyRows(
        'raw',
        [
          body,
          { ...body, is_landable: false },
          { ...body, materials: [{ name: 'Selenium', share: 0 }] },
        ],
        'Selenium',
      ),
    ).toEqual([expect.objectContaining({ share: 2.4, observed: '2026-10-01' })]);
  });
  it('requires the actual mining signal and never infers Rhino ore contents from raw composition', () => {
    const body = {
      name: 'A',
      is_landable: true,
      distance: 0,
      updated_at: '2026-10-01',
      materials: [{ name: 'Iron', share: 20 }],
    };
    expect(miningBodyRows('planetary', [body], '')).toEqual([]);
    const result = miningBodyRows(
      'planetary',
      [{ ...body, signals: [{ name: 'Planetary Mining Location', count: 3 }] }],
      '',
    );
    expect(result[0]).toMatchObject({ sites: 3 });
    expect(result[0].observed).toBeUndefined();
    expect(result[0]).not.toHaveProperty('commodity');
  });
  it('returns only matching composition candidates without inventing hotspots', () => {
    const body = {
      name: 'A',
      distance: 0,
      rings: [
        { name: 'A Ring', type: 'Icy' },
        { name: 'B Ring', type: 'Metallic' },
      ],
    };
    expect(miningBodyRows('rings', [body], 'Gold')).toEqual([
      expect.objectContaining({ ring: 'B Ring', composition: 'Metallic' }),
    ]);
    expect(reportedHotspots([body], 'Gold')).toEqual([]);
  });
});
