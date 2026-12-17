import { describe, expect, it } from 'vitest';
import type { PowerplayActivityDetail } from './generated/PowerplayActivityDetail';
import { activityDetailWords, quantityKind } from './powerplay-text';

const words = (detail: PowerplayActivityDetail | null) => activityDetailWords({ detail });

describe('activityDetailWords', () => {
  it('says nothing more for a record without a detail', () => {
    expect(words(null)).toBeUndefined();
  });
  it('names the detail codes without figures by their catalogue phrase', () => {
    expect(words({ code: 'reconciled' })).toEqual({ key: 'reconciled' });
    expect(words({ code: 'otherPower' })).toEqual({ key: 'otherPower' });
    expect(words({ code: 'quantityUnknown' })).toEqual({ key: 'quantityUnknown' });
  });
  it('keeps a quantity with its amount and what was moved', () => {
    expect(words({ code: 'quantity', amount: 12n, kind: 'Powerplay Ballots' })).toEqual({
      key: 'quantity',
      amount: 12n,
      kind: 'Powerplay Ballots',
    });
  });
  it('spells out a code this build does not know instead of hiding it', () => {
    // WHY: snapshot rows are not checked field by field, so an unknown code can reach the screen.
    const unknown = JSON.parse('{"code":"newCode"}') as PowerplayActivityDetail;
    expect(words(unknown)).toEqual({ spelled: 'New code' });
  });
});

describe('quantityKind', () => {
  it.each([
    ['Powerplay Ballots', 'Powerplay Ballots'],
    ['$powerplay_ballots_name;', 'Powerplay ballots'],
    ['powerplay_ballots', 'Powerplay ballots'],
    ['Unrestricted mats', 'Unrestricted mats'],
  ])('reads %j as %j', (kind, shown) => {
    expect(quantityKind(kind)).toBe(shown);
  });
});
