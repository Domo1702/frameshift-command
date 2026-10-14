import artwork from '../../data/material-artwork-index.json';

const bySymbol = new Map(
  artwork.flatMap((item) => item.symbols.map((symbol) => [symbol, item.local] as const)),
);

/** Stable catalog symbols, bundled assets, no provider calls or name guessing. */
export const materialArtwork = (symbol: string) => bySymbol.get(symbol.toLowerCase());
