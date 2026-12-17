import { describe, expect, it } from 'vitest';
import type { Prediction } from './explorer';
import type { Organic } from './generated/Organic';
import { journalName, organismEvidence } from './explorer-text';

describe('journalName', () => {
  it('keeps a name the journal gave and drops a bare localisation key', () => {
    expect(journalName('Bacterium Aurasus')).toBe('Bacterium Aurasus');
    expect(journalName('$Codex_Ent_Bacterial_Genus_Name;')).toBe('');
    expect(journalName(null)).toBe('');
    expect(journalName(undefined)).toBe('');
  });
});

describe('organismEvidence', () => {
  const rules = [{ key: 'exobiology:speciesEvidence.insufficient' }] as const;
  const row = (extra: Partial<Prediction>): Prediction => ({
    id: 'one',
    genus: 'Bacterium',
    classification: 'CONFIRMED',
    evidence: rules,
    model: 'test',
    ...extra,
  });
  // WHY: only `last_recorded` is read; the rest of an organic record does not matter here.
  const record = (last_recorded?: string) => ({ last_recorded }) as Organic;

  it('dates a confirmed organism by when the journal last recorded it', () => {
    expect(organismEvidence(row({ record: record('3310-05-01T12:00:00Z') }))).toEqual({
      key: 'observed',
      recorded: '3310-05-01T12:00:00Z',
    });
    expect(organismEvidence(row({ record: record() }))).toEqual({ key: 'observedUndated' });
  });
  it('names a confirmed genus without a species record', () => {
    expect(organismEvidence(row({}))).toEqual({ key: 'genusOnly' });
  });
  it('gives a prediction the rules evidence as it is', () => {
    for (const classification of ['POSSIBLE', 'UNKNOWN'] as const)
      expect(
        organismEvidence(row({ classification, record: record('3310-05-01T12:00:00Z') })),
      ).toEqual({ rules });
  });
});
