import { describe, expect, it } from 'vitest';
import { csvCell, csvTable } from './csv';

describe('CSV export cells', () => {
  it('quotes every cell and doubles embedded quotes', () => {
    expect(csvCell('Platinum')).toBe('"Platinum"');
    expect(csvCell('Say "hello", then go')).toBe('"Say ""hello"", then go"');
    expect(csvCell(42)).toBe('"42"');
  });
  it('neutralises text a spreadsheet would run as a formula', () => {
    for (const start of ['=', '+', '-', '@', '\t', '\r'])
      expect(csvCell(start + 'SUM(A1)')).toBe('"\'' + start + 'SUM(A1)"');
    expect(csvCell('  =HYPERLINK("x")')).toBe('"\'  =HYPERLINK(""x"")"');
    expect(csvCell('Painite - 30%')).toBe('"Painite - 30%"');
  });
  it('writes numbers, negative ones included, without a prefix', () => {
    expect(csvCell(-1500)).toBe('"-1500"');
  });
  it('joins rows with commas and CRLF line ends', () => {
    expect(
      csvTable([
        ['Measure', 'Value'],
        ['Refined', 12],
      ]),
    ).toBe('"Measure","Value"\r\n"Refined","12"');
  });
});
