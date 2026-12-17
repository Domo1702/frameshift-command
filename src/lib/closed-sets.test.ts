import { describe, expect, it } from 'vitest';
import { fromKeys, hasKey, isOneOf, keysOf } from './closed-sets';

describe('isOneOf', () => {
  it('accepts only the listed values, compared exactly', () => {
    const sizes = ['S', 'M', 'L'] as const;
    expect(isOneOf(sizes, 'M')).toBe(true);
    expect(isOneOf(sizes, 'm')).toBe(false);
    expect(isOneOf(sizes, undefined)).toBe(false);
    expect(isOneOf([7, 30, 90], 30)).toBe(true);
    expect(isOneOf([7, 30, 90], '30')).toBe(false);
  });
});

describe('fromKeys', () => {
  it('gives every key its value', () => {
    expect(fromKeys(['a', 'b'] as const, (k) => k.toUpperCase())).toEqual({ a: 'A', b: 'B' });
  });
});

describe('keysOf', () => {
  it("lists an object literal's keys", () => {
    expect(keysOf({ a: 1, b: 2 })).toEqual(['a', 'b']);
  });
});

describe('hasKey', () => {
  it("accepts only the table's own keys", () => {
    const table = { raw: 1, encoded: 2 };
    expect(hasKey(table, 'raw')).toBe(true);
    expect(hasKey(table, 'Raw')).toBe(false);
    expect(hasKey(table, 'toString')).toBe(false);
  });
});
