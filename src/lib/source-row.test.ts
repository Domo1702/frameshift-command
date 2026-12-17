import { describe, expect, it } from 'vitest';
import { record, rows, scalar, text } from './source-row';

describe('reading outside records', () => {
  it('accepts only plain objects as records', () => {
    expect(record({ a: 1 })).toEqual({ a: 1 });
    for (const v of [null, undefined, [], 'text', 3, true]) expect(record(v)).toBeUndefined();
  });
  it('keeps the records in a list and skips everything else', () => {
    expect(rows([{ a: 1 }, null, 'x', [1], { b: 2 }])).toEqual([{ a: 1 }, { b: 2 }]);
    expect(rows({ a: 1 })).toEqual([]);
    expect(rows(undefined)).toEqual([]);
  });
  it('reads text only from strings, without trimming', () => {
    expect(text(' Sol ')).toBe(' Sol ');
    expect(text('')).toBe('');
    expect(text(42)).toBeUndefined();
  });
  it('reads identifiers written as numbers or strings', () => {
    expect(scalar('10477373803')).toBe('10477373803');
    expect(scalar(10477373803)).toBe('10477373803');
    expect(scalar(10477373803n)).toBe('10477373803');
    for (const v of [null, undefined, {}, [], true]) expect(scalar(v)).toBeUndefined();
  });
});
