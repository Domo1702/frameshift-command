import type { PowerActivity } from './powerplay';
import { hasKey } from './closed-sets';
import { isRawToken, spelledOut } from '../localization/game-text';

/** The detail codes without figures (`powerplay.rs` `ActivityDetail`). */
const detailKeys = {
  reconciled: 'reconciled',
  otherPower: 'otherPower',
  quantityUnknown: 'quantityUnknown',
} as const;

/**
 * What a recorded activity adds to its event: a phrase under `powerplay:powerplayTerms.detail` (with its figures for
 * `quantity`), or a code this build does not know, spelled out.
 */
export type ActivityDetailWords =
  | { readonly key: 'quantity'; readonly amount: bigint; readonly kind: string }
  | { readonly key: (typeof detailKeys)[keyof typeof detailKeys] }
  | { readonly spelled: string };

/** What a recorded activity adds to its event; undefined when the record says nothing more. */
export function activityDetailWords({
  detail: code,
}: Pick<PowerActivity, 'detail'>): ActivityDetailWords | undefined {
  if (!code) return undefined;
  if (code.code === 'quantity')
    return { key: 'quantity', amount: code.amount, kind: quantityKind(code.kind) };
  // WHY: snapshot rows are not checked field by field; a code this build does not know is spelled out, not hidden.
  return hasKey(detailKeys, code.code)
    ? { key: detailKeys[code.code] }
    : { spelled: spelledOut(String(code.code)) };
}

/** What was traded or delivered, as the record names it; a journal token or symbol is spelled out. */
export const quantityKind = (kind: string) =>
  isRawToken(kind) || /[_$;]/.test(kind) ? spelledOut(kind) : kind;
