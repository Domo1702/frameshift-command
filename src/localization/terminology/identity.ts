import { journalSymbol } from '../../lib/catalog';
import { symbol as codexSymbol } from '../../lib/explorer';

export const gameTermCategories = [
  'ship',
  'manufacturer',
  'module',
  'commodity',
  'miningResource',
  'miningMethod',
  'material',
  'engineer',
  'blueprint',
  'experimental',
  'planetClass',
  'starClass',
  'atmosphere',
  'terraformState',
  'volcanism',
  'ring',
  'signal',
  'species',
  'genus',
  'variant',
  'combatRank',
  'damage',
  'stationType',
  'government',
  'economy',
  'security',
  'allegiance',
  'mission',
  'permit',
  'power',
] as const;
export type GameTermCategory = (typeof gameTermCategories)[number];

export function isGameTermCategory(value: unknown): value is GameTermCategory {
  return gameTermCategories.some((category) => category === value);
}

export function identity(category: GameTermCategory, value: string | number): string {
  const raw = String(value).trim();
  switch (category) {
    case 'species':
    case 'genus':
    case 'variant':
      return codexSymbol(raw);
    case 'government':
    case 'economy':
    case 'allegiance':
    case 'ring':
      return journalSymbol(raw).replace(
        {
          government: /^government_/,
          economy: /^economy_/,
          allegiance: /^faction_/,
          ring: /^eringclass_/,
        }[category],
        '',
      );
    case 'starClass':
      // Journal stellar classes such as O and o are case-sensitive codes.
      return raw;
    case 'volcanism':
      return journalSymbol(raw)
        .replace(/[\s-]+/g, '_')
        .replace(/_volcanism$/, '');
    default:
      return journalSymbol(raw);
  }
}

export function termSearchText(value: string) {
  return value
    .normalize('NFD')
    .replace(/(\p{Script=Latin})\p{M}+/gu, '$1')
    .normalize('NFC')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

export function safeTerm(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= 200 &&
    value.trim().length > 0 &&
    !/[\p{Cc}\p{Cs}\u202a-\u202e\u2066-\u2069]/u.test(value)
  );
}
