import map from '../../data/galactic-region-map.json';

/** MIT region raster by Ben Peddell. Coordinates are journal LY, not screen pixels. */
export function galacticRegion(coords: unknown): { id: number; name: string } | undefined {
  if (!Array.isArray(coords) || coords.length !== 3 || !coords.every(Number.isFinite)) return;
  const x = Math.floor(((coords[0] + 49985) * 83) / 4096);
  const z = Math.floor(((coords[2] + 24105) * 83) / 4096);
  if (x < 0 || z < 0 || z >= map.regionmap.length) return;
  let end = 0;
  for (const [length, id] of map.regionmap[z]) {
    end += length;
    if (x < end) {
      const name = map.regions[id];
      return id && name ? { id, name } : undefined;
    }
  }
}
