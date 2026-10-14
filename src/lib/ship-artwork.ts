import artwork from '../../data/ship-artwork-index.json';
import { hullKey } from './ship-models';

const artworks = new Map(
  artwork.flatMap((item) => item.symbols.map((symbol) => [hullKey(symbol), item] as const)),
);

/** Bundled, offline cinematic artwork for the active journal hull; never another ship. */
export const shipArtwork = (symbol: string) => artworks.get(hullKey(symbol));
