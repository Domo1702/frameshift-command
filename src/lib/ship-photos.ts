import media from '../../data/ship-media.json';
import { hullKey } from './ship-models';
const photos = new Map(
  media.photos.flatMap((p) => p.symbols.map((symbol) => [hullKey(symbol), p] as const)),
);
export const shipPhoto = (symbol: string) => photos.get(hullKey(symbol));
