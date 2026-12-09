import { describe, expect, it } from 'vitest';
import { adviceSentences } from './mining';

// The reasons as mining_intel.rs `recommend` writes them.
describe('recommendation reasons read back for translation', () => {
  it('reads each sentence the backend writes, with its mineral and figures', () => {
    expect(adviceSentences('The reported cargo hold is full.')).toEqual([
      { key: 'miningIntelligence.reason.cargoFull', figures: {} },
    ]);
    expect(adviceSentences('Remaining content below 20% for Low Temperature Diamonds.')).toEqual([
      {
        key: 'miningIntelligence.reason.remainingBelow',
        mineral: 'Low Temperature Diamonds',
        figures: { percent: '20' },
      },
    ]);
    expect(
      adviceSentences('Platinum 46.5% · minimum 25% · preferred 35% · excellent 45%.'),
    ).toEqual([
      {
        key: 'miningIntelligence.reason.concentration',
        mineral: 'Platinum',
        figures: { percent: '46.5', minimum: '25', preferred: '35', excellent: '45' },
      },
    ]);
    expect(adviceSentences('Preferred motherlode reported: Void Opal.')).toEqual([
      {
        key: 'miningIntelligence.reason.preferredMotherlode',
        mineral: 'Void Opal',
        figures: {},
      },
    ]);
    expect(adviceSentences("Motherlode reported outside this profile's preferences.")).toEqual([
      { key: 'miningIntelligence.reason.motherlodeOutside', figures: {} },
    ]);
  });
  it('reads what the cargo hold and limpets add to a reason', () => {
    expect(
      adviceSentences('Remaining content missing for the Osmium rule. Cargo space is unverified.'),
    ).toEqual([
      {
        key: 'miningIntelligence.reason.remainingMissing',
        mineral: 'Osmium',
        figures: {},
      },
      { key: 'miningIntelligence.reason.cargoUnverified', figures: {} },
    ]);
    expect(adviceSentences('The reported motherlode is ignored. No limpets reported.')).toEqual([
      { key: 'miningIntelligence.reason.motherlodeIgnored', figures: {} },
      { key: 'miningIntelligence.reason.noLimpets', figures: {} },
    ]);
  });
  it('leaves a reason it does not know to be shown as written', () => {
    expect(adviceSentences('Something new from a later backend.')).toBeNull();
    expect(adviceSentences(' No limpets reported.')).toBeNull();
  });
});
