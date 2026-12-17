import type { Origin } from './system-intelligence';

/** The game-term categories System Search puts provider values into words with. */
export type TermCategory =
  | 'starClass'
  | 'allegiance'
  | 'economy'
  | 'government'
  | 'security'
  | 'stationType'
  | 'planetClass'
  | 'ring'
  | 'atmosphere';

// Provider values name these in English; the security names repeat across ids, so pick the id.
const termIds: Partial<Record<TermCategory, Record<string, string>>> = {
  security: {
    high: 'SYSTEM_SECURITY_high',
    medium: 'SYSTEM_SECURITY_medium',
    low: 'SYSTEM_SECURITY_low',
    anarchy: 'GALAXY_MAP_INFO_state_anarchy',
    lawless: 'GALAXY_MAP_INFO_state_lawless',
  },
  government: { prison: 'PrisonColony' },
};

/**
 * The game-term identifier for a value a provider reported (`High Security` is `SYSTEM_SECURITY_high`); any other
 * value is its own identifier. Undefined when there is no value.
 */
export function systemTermId(category: TermCategory, value: string): string | undefined {
  if (!value.trim()) return undefined;
  const plain = value
    .trim()
    .toLowerCase()
    .replace(/ security$/, '');
  return termIds[category]?.[plain] ?? value;
}

/** Who reported a System Search record, whether it is a cached copy, and whether that copy expired before `now`. */
export type OriginReport = {
  readonly reporter: 'journal' | 'simulated' | 'provider';
  readonly cached: boolean;
  readonly stale: boolean;
};

/** Who reported a System Search record and how fresh the copy is, for its source note. */
export function originReport(origin: Origin, now: number): OriginReport {
  return {
    reporter:
      origin.provider === 'Journal'
        ? 'journal'
        : origin.provider === 'Simulated'
          ? 'simulated'
          : 'provider',
    cached: !!origin.cached,
    stale: !!origin.expires && Date.parse(origin.expires) < now,
  };
}
