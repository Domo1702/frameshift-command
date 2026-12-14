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
  // Hulls with no artwork yet show the neutral placeholder, never another ship's picture.
  const awaitingArtwork = ['MediumSmuggler01'];
  for (const symbol of symbols)
    expect(
      art.some((a) => a.symbol === shipJournalSymbol(symbol)),
      symbol,
    ).toBe(!awaitingArtwork.includes(symbol));
  for (const a of art) {
    expect(
      createHash('sha256')
        // Hash LF content so Windows (autocrlf) and Linux checkouts agree.
        .update(readFileSync('public' + a.source, 'utf8').replace(/\r\n/g, '\n'))
        .digest('hex'),
    ).toBe(a.source_sha256);
    for (const asset of [a.cutout, a.schematic, a.fallback_cutout, a.fallback_schematic])
      expect(readFileSync('public' + asset).length).toBeGreaterThan(1000);
  }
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
