import { expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { translator } from '../localization/i18n';
import { gameLabel } from '../localization/terminology/presentation';
import type { SpeciesEvidence } from './exobiology-predictions';
import type { Prediction } from './explorer';
import { useExplorerText } from './use-explorer-text';

const rules: readonly SpeciesEvidence[] = [
  { landable: { planetClass: 'Rocky body', atmosphere: 'thin carbon dioxide atmosphere' } },
  { key: 'exobiology:speciesEvidence.dssGenusMatches' },
  { key: 'exobiology:speciesEvidence.regionMatches', values: { region: 'Inner Orion Spur' } },
  { key: 'exobiology:speciesEvidence.missing.temperatureAdvisory' },
  { key: 'exobiology:speciesEvidence.source', values: { source: 'Canonn' } },
  { key: 'exobiology:speciesEvidence.noProbability' },
];
const possible: Prediction = {
  id: 'environment:osseus_05',
  genus: 'Osseus',
  classification: 'POSSIBLE',
  evidence: rules,
  model: 'test',
};

it('words species evidence in the display language, and English as the rules gave it', async () => {
  const english = renderHook(() => useExplorerText()).result.current;
  expect(english.evidence(possible)).toBe(
    'Landable Rocky body; thin carbon dioxide atmosphere. DSS genus matches; species still unconfirmed. ' +
      'Regional conditions match Inner Orion Spur (approximate raster). ' +
      'Outside published temperature band; tentative OD-style possibility. Source: Canonn. ' +
      'No variant or occurrence probability inferred.',
  );
  expect(english.speciesEvidence({ key: 'exobiology:speciesEvidence.genusOnly' })).toBe(
    'DSS identifies a genus, not its species or payout.',
  );
  await act(() => translator.change('de-DE'));
  try {
    const german = renderHook(() => useExplorerText()).result.current;
    const rocky = gameLabel('de-DE', 'planetClass', 'Rocky body', 'Rocky body');
    expect(rocky).not.toBe('Rocky body');
    expect(german.speciesEvidence(rules[0])).toBe(
      `Landbar: ${rocky}; thin carbon dioxide atmosphere`,
    );
    expect(german.speciesEvidence(rules[1])).toBe('DSS-Gattung passt; Art weiterhin unbestätigt');
    expect(german.evidence(possible)).toContain('Quelle: Canonn.');
  } finally {
    await act(() => translator.change('en-GB'));
  }
});
