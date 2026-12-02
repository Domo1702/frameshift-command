/**
 * A record as an outside source writes it, such as an EDSM or Inara report row, or a journal record read alongside
 * them. Code that reads several sources by each one's own field names keeps the rows untyped and checks each value
 * with the helpers below.
 */
export type SourceRow = Readonly<Record<string, unknown>>;

/** True for a plain record (an object that is not an array). */
export const isRecord = (v: unknown): v is SourceRow =>
  v != null && typeof v === 'object' && !Array.isArray(v);

/** The value as a record, when it is one. */
export const record = (v: unknown): SourceRow | undefined => (isRecord(v) ? v : undefined);

/** The records in a list; anything else in it is skipped. */
export const rows = (v: unknown): SourceRow[] =>
  Array.isArray(v)
    ? v.flatMap((item: unknown) => {
        const row = record(item);
        return row ? [row] : [];
      })
    : [];

/** The value when it is text. */
export const text = (v: unknown) => (typeof v === 'string' ? v : undefined);

/** An identifier as text: sources write ids and addresses as numbers or strings. */
export const scalar = (v: unknown) =>
  typeof v === 'string'
    ? v
    : typeof v === 'number' || typeof v === 'bigint'
      ? String(v)
      : undefined;
