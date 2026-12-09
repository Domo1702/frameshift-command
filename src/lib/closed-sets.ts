// Helpers for closed sets of values: string unions and the lists that define them.

/** True when `value` is one of `values`, and narrows it to their type: reads a stored or chosen value safely. */
export function isOneOf<const T>(values: readonly T[], value: unknown): value is T {
  const list: readonly unknown[] = values;
  return list.includes(value);
}

/**
 * True when `key` is one of the table's own keys (not an inherited one such as `toString`), and narrows it so the
 * table can be indexed with it: for looking up outside text in a table written in this code.
 */
export function hasKey<T extends object>(table: T, key: PropertyKey): key is keyof T {
  return Object.hasOwn(table, key);
}

/** A record with one entry for every key, its value given by `value`. */
export function fromKeys<K extends PropertyKey, V>(
  keys: readonly K[],
  value: (key: K) => V,
): Record<K, V> {
  // WHY: `Object.fromEntries` is typed with string keys; this builds an entry for every key in `keys`.
  return Object.fromEntries(keys.map((key) => [key, value(key)])) as Record<K, V>;
}

/** The keys of an object literal written in this code; not for outside data, which may carry other keys. */
export function keysOf<T extends object>(value: T): Extract<keyof T, string>[] {
  // WHY: `Object.keys` is typed `string[]`; an object literal defined in code has exactly its declared keys.
  return Object.keys(value) as Extract<keyof T, string>[];
}
