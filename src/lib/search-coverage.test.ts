import { expect, it } from 'vitest';
import { coverageText, readCoverage, spanshCoverage } from './search-coverage';

it('reads coverage saved as parts, with its results page', () => {
  const saved = coverageText(['spanshStations', 'anyServices'], 2);
  expect(readCoverage(saved)).toEqual({ parts: ['spanshStations', 'anyServices'], page: 2 });
  expect(spanshCoverage(saved)).toBe(true);
  expect(spanshCoverage(coverageText(['edsmSphere']))).toBe(false);
});

it('leaves an older English description as it is and still pages its Spansh results', () => {
  const older =
    'Spansh page 2: up to 50 system reports; filters and sorting apply within this page';
  expect(readCoverage(older)).toBeUndefined();
  expect(spanshCoverage(older)).toBe(true);
  expect(spanshCoverage('EDSM sphere records · filters apply only to returned records')).toBe(
    false,
  );
});

it('refuses coverage with parts or a page FrameShift does not write', () => {
  expect(readCoverage(JSON.stringify({ coverage: ['somewhere'], page: 0 }))).toBeUndefined();
  expect(readCoverage(JSON.stringify({ coverage: ['local'] }))).toBeUndefined();
  expect(readCoverage('null')).toBeUndefined();
});
