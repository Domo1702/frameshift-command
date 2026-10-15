import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import manifest from '../../data/dashboard-backgrounds.json';
import { systemBackgrounds, orbitalBackgrounds, surfaceBackgrounds } from './console-artwork';

it('ships exactly thirty real optimized original backgrounds matching the documented manifest', () => {
  expect(manifest.assets).toHaveLength(30);
  expect(new Set(manifest.assets.map((a) => a.sha256)).size).toBe(30);
  for (const [category, paths] of [
    ['system', systemBackgrounds],
    ['orbital', orbitalBackgrounds],
    ['surface', surfaceBackgrounds],
  ] as const) {
    const images = manifest.assets.filter((a) => a.category === category);
    expect(images).toHaveLength(10);
    expect(images.map((a) => a.filename).sort()).toEqual([...paths].sort());
    for (const image of images) {
      const bytes = readFileSync('public' + image.filename);
      expect(bytes.length).toBe(image.bytes);
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(image.sha256);
      expect(image.width).toBe(1600);
      expect(image.height).toBe(600);
      expect(image.prompt).toBeTruthy();
    }
  }
});
