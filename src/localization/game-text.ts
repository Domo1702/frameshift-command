import { keysOf } from '../lib/closed-sets';

/** A localisation key the journal sends when it has no `_Localised` text (`$economy_HighTech;`). */
export const isRawToken = (value: string) => /^\$.*;$/.test(value.trim());

/**
 * The journal's localisation families whose prefix names the kind of value, not the value: `$economy_HighTech;`,
 * `$government_Democracy;`, `$SYSTEM_SECURITY_high;`, `$USS_Type_Salvage;`.
 *
 * WHY: `identity()` in `terminology/identity.ts` strips the economy and government prefixes too, but only for a known
 * category and after lowercasing the symbol, which loses the word boundaries this needs. So the families are listed
 * here for values that arrive without a category.
 */
const familyPrefix = /^(?:economy|government|SYSTEM_SECURITY|USS_Type|USS)_/i;

/**
 * A game or provider identifier no catalogue names (`CivilUnrest`, `$economy_HighTech;`, `SRV_Scarab`,
 * `Mission_Courier_Elections_name`) as words in sentence case: "Civil unrest", "High tech", "SRV scarab",
 * "Mission courier elections". English only, as a last resort; never the raw symbol.
 *
 * - Localisation syntax (`$`, `;`, `_name`) and the family prefixes above are dropped.
 * - snake_case and camelCase are split into words; hyphens stay.
 * - A word with no lower-case letter is an acronym or code (`SRV`, `DA`, `V2`) and stays as it is, unless the whole
 *   identifier is upper-case snake case (`LIVE_CONFIRMED` reads "Live confirmed").
 * - The first letter is always a capital (`panthermkii` reads "Panthermkii").
 */
export function spelledOut(value: string): string {
  const token = value
    .trim()
    .replace(/^\$/, '')
    .replace(/;$/, '')
    .replace(/_name$/i, '');
  const shouting = !/[a-z]/.test(token) && /[\s_]/.test(token);
  const words = token
    .replace(familyPrefix, '')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .split(/[\s_:#=]+/)
    .filter(Boolean)
    .map((word) => (shouting || /[a-z]/.test(word) ? word.toLowerCase() : word));
  const text = words.join(' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The key in `names` a value names, ignoring case, spaces and punctuation (`Civil War`, `CivilWar`). */
export function namedKey<T extends object>(names: T, value: string) {
  const plain = value.replace(/[^a-z0-9]/gi, '').toLowerCase();
  return keysOf(names).find((key) => key.toLowerCase() === plain);
}
