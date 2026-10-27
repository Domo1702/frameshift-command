import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import media from '../../data/powerplay-media.json';
import { powers } from './powerplay';
import { powerPortrait } from './powerplay-portraits';

it('bundles a distinct intact portrait and source record for every supported pledge', () => {
  for (const power of powers) expect(powerPortrait(power.name)?.legacy).toBe(false);
  expect(new Set(media.portraits.map((p) => p.local)).size).toBe(media.portraits.length);
  for (const portrait of media.portraits) {
    expect(powerPortrait(portrait.name.toUpperCase())?.name).toBe(portrait.name);
    expect(portrait.local).toMatch(/^\/powers\/[a-z-]+\.jpg$/);
    const bytes = readFileSync(`public${portrait.local}`);
    expect(bytes.subarray(0, 2)).toEqual(Buffer.from([0xff, 0xd8]));
    expect(bytes.length).toBe(portrait.bytes);
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(portrait.sha256);
    expect(portrait.source).toBe(
      `https://inara.cz/sites/elite/images/powers/${portrait.inaraId}.jpg`,
    );
  }
});

it('keeps historical Hudson separate from Archer and leaves unknown pledges unmapped', () => {
  expect(powerPortrait('Zachary Hudson')?.legacy).toBe(true);
  expect(powerPortrait('Zachary Hudson')?.local).not.toBe(powerPortrait('Jerome Archer')?.local);
  expect(powerPortrait('ARISSA LAVIGNY DUVAL')?.name).toBe('Arissa Lavigny-Duval');
  for (const name of [null, undefined, '', 'None', 'Unknown future power'])
    expect(powerPortrait(name)).toBeUndefined();
});
