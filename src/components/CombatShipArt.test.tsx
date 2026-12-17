import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import art from '../../data/combat-ship-art.json';
import { shipJournalSymbol } from '../lib/catalog';
import { CombatShipArt } from './CombatShipArt';
afterEach(cleanup);
it('keeps every bundled hull and journal alias tied to its own source geometry', () => {
  const symbols = readFileSync('data/shipyard.csv', 'utf8')
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map((line) => line.split(',')[1]);
  for (const symbol of symbols)
    expect(
      art.some((a) => a.symbol === shipJournalSymbol(symbol)),
      symbol,
    ).toBe(true);
  for (const a of art) {
    const bytes = readFileSync('public' + a.source);
    // Hash vectors with LF line endings and raster references byte for byte.
    const source = a.source.endsWith('.svg') ? bytes.toString().replace(/\r\n/g, '\n') : bytes;
    expect(createHash('sha256').update(source).digest('hex')).toBe(a.source_sha256);
    for (const asset of [a.cutout, a.schematic, a.fallback_cutout, a.fallback_schematic])
      expect(readFileSync('public' + asset).length).toBeGreaterThan(1000);
  }
});
it('uses the Copperhead cutout and schematic for its journal ID and catalogue key', () => {
  const view = render(<CombatShipArt symbol="MediumSmuggler01" />);
  expect(screen.getByRole('img', { name: 'Copperhead hull illustration' })).toHaveAttribute(
    'src',
    '/ships/combat/mediumsmuggler01-cutout.webp',
  );
  view.rerender(<CombatShipArt symbol="mediumsmuggler01" schematic />);
  expect(screen.getByRole('img', { name: 'Copperhead hull schematic' })).toHaveAttribute(
    'src',
    '/ships/combat/mediumsmuggler01-schematic.webp',
  );
});
it('changes hull and view immediately, falls back only to that hull, and never substitutes another ship', () => {
  const view = render(<CombatShipArt symbol="FEDERATION_CORVETTE" />);
  expect(screen.getByRole('img')).toHaveAttribute(
    'src',
    '/ships/combat/federation_corvette-cutout-ai.png',
  );
  fireEvent.error(screen.getByRole('img'));
  expect(screen.getByRole('img')).toHaveAttribute(
    'src',
    '/ships/combat/federation_corvette-cutout.webp',
  );
  fireEvent.error(screen.getByRole('img'));
  expect(screen.queryByRole('img')).toBeNull();
  view.rerender(<CombatShipArt symbol="python" schematic />);
  expect(screen.getByRole('img')).toHaveAttribute('src', '/ships/combat/python-schematic.webp');
  view.rerender(<CombatShipArt symbol="federation_corvette" schematic />);
  expect(screen.getByRole('img')).toHaveAttribute(
    'src',
    '/ships/combat/federation_corvette-schematic-ai.png',
  );
  view.rerender(<CombatShipArt symbol="future-unsupported-hull" />);
  expect(screen.queryByRole('img')).toBeNull();
  expect(screen.getByText('Hull illustration unavailable')).toBeVisible();
});
