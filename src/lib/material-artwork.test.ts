import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { catalog } from './catalog';
import { materialArtwork } from './material-artwork';
import manifest from '../../data/material-artwork.json';
import index from '../../data/material-artwork-index.json';

describe('bundled material artwork', () => {
  it('covers every catalog material exactly once using stable symbols', () => {
    const symbols = index.flatMap((item) => item.symbols);
    expect(new Set(symbols).size).toBe(symbols.length);
    expect([...symbols].sort()).toEqual(catalog.materials.map((m) => m.symbol).sort());
    for (const m of catalog.materials) {
      expect(materialArtwork(m.symbol)).toMatch(/^\/materials\/artwork\/[a-z-]+\.webp$/);
      expect(materialArtwork(m.symbol.toUpperCase())).toBe(materialArtwork(m.symbol));
    }
  });
  it('ships the documented asset bytes locally without generation or provider dependencies', () => {
    expect(index).toEqual(
      manifest.artworks.map(({ id, local, symbols }) => ({ id, local, symbols })),
    );
    let total = 0;
    for (const entry of manifest.artworks) {
      const bytes = readFileSync(`public${entry.local}`);
      total += bytes.length;
      expect(bytes.toString('ascii', 0, 4)).toBe('RIFF');
      expect(bytes.toString('ascii', 8, 12)).toBe('WEBP');
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(entry.sha256);
      expect(bytes.length).toBe(entry.bytes);
      expect(entry.width).toBe(256);
      expect(entry.height).toBe(256);
      expect(entry.prompt).toContain('transparent background');
    }
    expect(total).toBeLessThan(2_000_000);
  });
  it('does not assign another material to an unsupported symbol', () => {
    expect(materialArtwork('future_material')).toBeUndefined();
    expect(materialArtwork('')).toBeUndefined();
  });
  it('gives each standard manufactured material its own artwork while retaining catalog categories', () => {
    const materials = catalog.materials.filter(
      (m) => m.category === 'Manufactured' && m.family !== 'None',
    );
    expect(materials).toHaveLength(50);
    const paths = materials.map((m) => materialArtwork(m.symbol));
    expect(new Set(paths).size).toBe(materials.length);
    for (const m of materials) {
      expect(materialArtwork(m.symbol)).toBe(`/materials/artwork/manufactured-${m.symbol}.webp`);
    }
    expect(materialArtwork('pharmaceuticalisolators')).not.toBe(
      materialArtwork('chemicalstorageunits'),
    );
    expect(materialArtwork('focuscrystals')).not.toBe(materialArtwork('polonium'));
    expect(materialArtwork('dataminedwake')).toBe('/materials/artwork/wake.webp');
  });
});
