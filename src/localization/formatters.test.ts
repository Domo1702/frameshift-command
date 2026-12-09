import { describe, expect, it } from 'vitest';
import { displayFormat, formatters } from './formatters';

describe('displayFormat', () => {
  it('formats English in Irish formats, whatever the system locale', () => {
    const english = displayFormat('en-GB');
    const at = new Date(2026, 11, 8, 7, 5, 9);
    expect(english.timestamp(at)).toBe(at.toLocaleString('en-IE'));
    expect(english.timeOfDay(at)).toBe(at.toLocaleTimeString('en-IE'));
    expect(english.numericDate(at)).toBe('8/12/2026');
    expect(english.integer(1234567)).toBe('1,234,567');
    expect(english.fixed(1234.5, 2)).toBe('1234.50');
  });
  it('formats other languages in their own formats', () => {
    expect(displayFormat('de-DE').integer(1234567)).toBe(formatters('de-DE').integer(1234567));
    expect(displayFormat('de-DE').fixed(1.5, 2)).toBe('1,50');
  });
});

describe('percentages', () => {
  it('show up to one decimal, or exactly the decimals asked for', () => {
    const f = displayFormat('en-GB');
    expect(f.percentage(45)).toBe('45%');
    expect(f.percentage(45.55, 0)).toBe('46%');
    expect(f.ratio(0.455, 1)).toBe('45.5%');
    expect(f.ratio(0.45, 2)).toBe('45.00%');
    expect(f.ratio(null, 1)).toBe('—');
  });
});
