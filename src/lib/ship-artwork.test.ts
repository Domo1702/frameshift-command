import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import originals from '../../data/ship-media.json';
import provenance from '../../data/ship-artwork.json';
import index from '../../data/ship-artwork-index.json';
import { shipArtwork } from './ship-artwork';
import { shipCatalogKey, shipJournalSymbol, shipName, shipTerminologyRows } from './catalog';
import { shipPhoto } from './ship-photos';

it('covers every bundled ship and alias with its own intact local artwork and source record', () => {
  expect(index).toHaveLength(originals.photos.length);
  expect(new Set(index.map((entry) => entry.local)).size).toBe(index.length);
  const journalSymbols = readFileSync('data/shipyard.csv', 'utf8')
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((row) => row.split(',')[1]);
  for (const symbol of journalSymbols) expect(shipArtwork(symbol), symbol).toBeDefined();
  for (const original of originals.photos) {
    const item = shipArtwork(original.symbols[0]);
    expect(item?.name).toBe(original.name);
    for (const symbol of original.symbols) {
      expect(shipArtwork(symbol.toUpperCase())?.local).toBe(item?.local);
    }
    expect(item?.local).toMatch(/^\/ships\/artwork\/[a-z0-9]+\.webp$/);
    const record = provenance.artworks.find((entry) => entry.local === item!.local)!;
    expect(record.reference_sha256).toBe(original.sha256);
    const bytes = readFileSync(`public${item!.local}`);
    expect(bytes.toString('ascii', 0, 4)).toBe('RIFF');
    expect(bytes.toString('ascii', 8, 12)).toBe('WEBP');
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(record.sha256);
    expect(record.bytes).toBe(bytes.length);
    expect(item!.width / item!.height).toBeGreaterThan(2.8);
  }
});

it('resolves persisted Copperhead journal records and the build planner selection to the same artwork', () => {
  expect(shipCatalogKey('MediumSmuggler01')).toBe('mediumsmuggler01');
  expect(shipJournalSymbol('MediumSmuggler01')).toBe('mediumsmuggler01');
  expect(shipName('MEDIUMSMUGGLER01')).toBe('Copperhead');
  expect(shipTerminologyRows).toContainEqual({
    id: '129051870',
    symbol: 'MediumSmuggler01',
    name: 'Copperhead',
  });
  expect(shipArtwork('MediumSmuggler01')?.local).toBe('/ships/artwork/mediumsmuggler01.webp');
  expect(shipArtwork('mediumsmuggler01')).toBe(shipArtwork('MediumSmuggler01'));
  expect(shipPhoto('MediumSmuggler01')?.local).toBe('/ships/photos/mediumsmuggler01.webp');
  expect(shipPhoto('mediumsmuggler01')).toBe(shipPhoto('MediumSmuggler01'));
});

it('keeps related variants distinct and leaves unknown hulls without invented matches', () => {
  expect(shipArtwork('typex')?.local).not.toBe(shipArtwork('typex_2')?.local);
  expect(shipArtwork('krait_mkii')?.local).not.toBe(shipArtwork('krait_light')?.local);
  expect(shipArtwork('python')?.local).not.toBe(shipArtwork('python_nx')?.local);
  expect(shipArtwork('AnacondaMkII')?.local).toBe('/ships/artwork/anacondamkii.webp');
  expect(shipArtwork('AnacondaMkII')?.local).not.toBe(shipArtwork('anaconda')?.local);
  expect(shipArtwork('cobra_mk_iii')?.local).not.toBe(shipArtwork('cobra_mk_iv')?.local);
  expect(shipArtwork('unknown_future_hull')).toBeUndefined();
  expect(shipArtwork('')).toBeUndefined();
});
