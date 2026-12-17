import { isOneOf } from './closed-sets';

/**
 * How the last System Search was covered (`SystemWorkspace.lastSearch.coverage`): which sources answered, saved as
 * parts the screen words in its language, with the Spansh results page. Searches saved by an older version hold an
 * English description instead.
 */
export const coverageParts = [
  'local',
  'edsmExact',
  'spanshSystems',
  'spanshStations',
  'anyServices',
  'edsmFallback',
  'edsmSphere',
  'edsmStations',
  'replay',
  'providersOff',
  'referenceUnknown',
  'distanceUnverified',
  'providerUnavailable',
] as const;
export type CoveragePart = (typeof coverageParts)[number];
/** Coverage as it is saved. */
export const coverageText = (parts: CoveragePart[], page = 0) =>
  JSON.stringify({ coverage: parts, page });
const isCoverage = (value: unknown): value is CoveragePart[] =>
  Array.isArray(value) && value.every((part) => isOneOf(coverageParts, part));
/** Saved coverage's parts and page; undefined for an older version's English description. */
export function readCoverage(value: string) {
  let data: unknown;
  try {
    data = JSON.parse(value);
  } catch {
    // WHY: searches saved by an older version keep their English description, which is not JSON.
    return undefined;
  }
  if (
    data &&
    typeof data === 'object' &&
    'coverage' in data &&
    isCoverage(data.coverage) &&
    'page' in data &&
    typeof data.page === 'number'
  )
    return { parts: data.coverage, page: data.page };
  return undefined;
}
/** Whether saved coverage came from Spansh, so its results page on; an older description starts "Spansh". */
export const spanshCoverage = (value: string) => {
  const parts = readCoverage(value)?.parts;
  return parts
    ? parts.includes('spanshSystems') || parts.includes('spanshStations')
    : value.startsWith('Spansh');
};
