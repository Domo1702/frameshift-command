import { describe, expect, it } from 'vitest';
import { terminologyCoverage, validateTerminology } from './coverage';
import { identity, termSearchText } from './identity';
import { miningGameLabel, organicGameLabel } from './presentation';
import {
  findGameTerm,
  resolveGameTerm,
  resolveSpeechGameTerm,
  searchGameTerms,
  type JournalGameTerm,
} from './resolve';
import type { Organic } from '../../lib/generated/Organic';

describe('canonical terminology', () => {
  it('validates the pinned catalogue and counts English only for English', () => {
    expect(validateTerminology()).toEqual([]);
    const coverage = terminologyCoverage();
    const commodity = coverage.find((row) => row.category === 'commodity');
    expect(commodity?.canonical).toBeGreaterThan(400);
    expect(commodity?.locales.find((row) => row.locale === 'fr-FR')?.verified).toBeGreaterThan(280);
    for (const row of coverage) {
      for (const locale of row.locales) {
        expect(locale.verified + locale.unverified + locale.missing).toBe(row.canonical);
      }
    }
    expect(coverage.find((row) => row.category === 'ship')?.locales[1]?.missing).toBe(49);
  });

  it('resolves old symbol wrappers and IDs within their category', () => {
    expect(resolveGameTerm('commodity', '$Platinum_Name;', 'fr-FR')).toMatchObject({
      canonicalId: '128049152',
      rawId: '$Platinum_Name;',
      label: 'Platine',
      status: 'resource',
    });
    expect(findGameTerm('commodity', 128049152)?.english).toBe('Platinum');
    expect(findGameTerm('material', 128049152)).toBeUndefined();
    expect(findGameTerm('ship', 'type_7_transport')?.id).toBe('128049297');
    expect(findGameTerm('stationType', 'Bernal')?.id).toBe('Ocellus');
    expect(findGameTerm('ring', '$eRingClass_MetalRich;')?.id).toBe('MetalRich');
    expect(findGameTerm('government', '$government_Democracy;')?.id).toBe('Democracy');
    expect(identity('starClass', 'O')).not.toBe(identity('starClass', 'o'));
  });

  it('keeps unknown identifiers and approved English fallback separate from unverified values', () => {
    expect(resolveGameTerm('commodity', '$Next_Resource_Name;', 'pt-BR')).toMatchObject({
      canonicalId: null,
      rawId: '$Next_Resource_Name;',
      label: 'Next resource',
      status: 'unknown',
    });
    expect(resolveGameTerm('commodity', 'Gold', 'de-DE').status).toBe('english');
    expect(resolveGameTerm('ship', 'sidewinder', 'ru-RU').label).toBe('Sidewinder');
    expect(resolveGameTerm('commodity', 'invalid\u202e', 'en-GB').label).toBe('');
  });

  it('searches English and the active locale without merging unrelated scripts or same-name modules', () => {
    expect(searchGameTerms('combatRank', 'elite', 'fr-FR')[0]).toMatchObject({
      id: 'Elite',
      label: 'Élite',
    });
    expect(searchGameTerms('material', 'железо', 'ru-RU')[0]?.id).toBe('128672318');
    expect(searchGameTerms('material', 'Железо', 'fr-FR')).toEqual([]);
    expect(termSearchText('Maître Й')).toBe('maitre й');
    const matches = searchGameTerms('module', 'pulse laser', 'es-ES');
    expect(matches.length).toBeGreaterThan(3);
    expect(new Set(matches.map((row) => row.id)).size).toBe(matches.length);
    expect(findGameTerm('module', 'Pulse Laser')).toBeNull();
  });

  it('checks journal locale, source, category and ID before preferring observed text', () => {
    const sourceId = 'synthetic-event:42';
    const base = {
      sourceId,
      category: 'commodity',
      id: 'platinum',
      locale: 'de-DE',
      label: 'Beispielplatin',
    } as const;
    const terms: JournalGameTerm[] = [
      { ...base, locale: 'fr-FR', sourceId: 'different-source' },
      { ...base, locale: 'fr-FR', category: 'material' },
      { ...base, locale: 'fr-FR', id: 'gold' },
      { ...base, locale: 'fr-FR', label: '$Invalid;' },
      base,
    ];
    const context = { journal: { sourceId, terms } };
    expect(resolveGameTerm('commodity', 128049152, 'de-DE', context).label).toBe('Beispielplatin');
    expect(resolveGameTerm('commodity', 'Platinum', 'fr-FR', context).label).toBe('Platine');
    expect(resolveSpeechGameTerm('commodity', 'Platinum', 'en-GB', context).label).toBe('Platinum');
  });

  it('uses the recorded variant only when its journal language is known', () => {
    const organic: Organic = {
      id: 'body-1',
      system: 'A synthetic system',
      system_key: '1',
      system_address: 1,
      body: 'Synthetic 1 b',
      Species: '$Codex_Ent_Bacterial_01_Name;',
      Variant: '$Codex_Ent_Bacterial_01_A_Name;',
      Variant_Localised: 'Unattributed captured variant',
      progress: 1,
      complete: false,
      samples: [],
      evidence: {
        provider: 'Journal',
        source_id: 'synthetic:25',
        observed_at: '2026-03-01T10:00:00Z',
        retrieved_at: '2026-03-01T10:00:01Z',
        classification: 'LIVE_CONFIRMED',
      },
    };
    const terms: JournalGameTerm[] = [
      {
        category: 'variant',
        id: organic.Variant ?? '',
        locale: 'fr-FR',
        label: 'Échantillon test',
        sourceId: 'synthetic:25',
      },
    ];
    expect(organicGameLabel('fr-FR', organic, terms)).toBe('Échantillon test');
    expect(organicGameLabel('en-GB', organic, terms)).toBe('Bacterium Aurasus');
    expect(organic.Variant_Localised).toBe('Unattributed captured variant');
  });
});

it("names FrameShift's Void Opal mining id as the game's Opal commodity, leaving English as given", () => {
  expect(miningGameLabel('de-DE', 'voidopal', 'x')).toBe('Leerenopal');
  expect(miningGameLabel('en-GB', 'voidopal', 'Void Opals')).toBe('Void Opals');
});

it('names compound journal star types and translates them, keeping the spectral letters', () => {
  expect(resolveGameTerm('starClass', 'K_OrangeGiant', 'en-GB').label).toBe('Orange giant (K)');
  expect(resolveGameTerm('starClass', 'DAB', 'de-DE').label).toBe('Weißer Zwerg (DAB)');
  expect(resolveGameTerm('starClass', 'SupermassiveBlackHole', 'fr-FR').label).toBe(
    'Trou noir supermassif',
  );
  expect(resolveGameTerm('starClass', 'Neutron Star', 'ru-RU').label).toBe('Нейтронная звезда');
  expect(resolveGameTerm('starClass', 'K', 'de-DE').label).toBe('K');
  for (const id of ['TTS', 'AeBe', 'W', 'WNC', 'CHd', 'MS', 'S', 'DX', 'M_RedSuperGiant'])
    for (const locale of ['de-DE', 'fr-FR', 'es-ES', 'ru-RU', 'pt-BR'] as const)
      expect(resolveGameTerm('starClass', id, locale).status, id + locale).toBe('resource');
});
