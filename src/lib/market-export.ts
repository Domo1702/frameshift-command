import type { MarketRow } from './markets';
export type RecordValue = string | number | boolean | null | undefined;
export type ExportRow = Record<string, RecordValue>;
export function fields(r: MarketRow): ExportRow {
  const {
    station,
    system,
    marketId,
    commodity,
    commodityId,
    source,
    observedAt,
    retrievedAt,
    buy,
    sell,
    supply,
    demand,
    pad,
    planetary,
    stationType,
  } = r;
  return {
    station,
    system,
    marketId,
    commodity,
    commodityId,
    source,
    observedAt,
    retrievedAt,
    buy,
    sell,
    supply,
    demand,
    pad,
    planetary,
    stationType,
  };
}
export function csvCell(value: RecordValue) {
  let text = String(value ?? '');
  if (typeof value === 'string' && /^[\s\u0000-\u001f]*[=+@\-＝＋＠－]|^[\t\r\n]/u.test(text))
    text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}
export function encodeReport(rows: ExportRow[], format: string) {
  const clean = rows.map((row) =>
    Object.fromEntries(
      Object.entries(row).filter(
        ([, v]) =>
          typeof v !== 'string' ||
          !/(?:[a-z]:[\\/]|\\\\|https?:|\/users\/|\/home\/|bearer\s|(?:token|secret|api[_ -]?key|password)\s*[:=])/i.test(
            v,
          ),
      ),
    ),
  );
  if (format === 'json') return JSON.stringify(clean, null, 2);
  if (format === 'txt')
    return clean
      .map((row) =>
        Object.entries(row)
          .filter(([, v]) => v != null)
          .map(([k, v]) => k + ' = ' + String(v))
          .join('\n'),
      )
      .join('\n\n');
  const keys = [...new Set(clean.flatMap((row) => Object.keys(row)))];
  return [
    keys.map(csvCell).join(','),
    ...clean.map((row) => keys.map((k) => csvCell(row[k])).join(',')),
  ].join('\r\n');
}
export function downloadReport(rows: ExportRow[], format: string) {
  const url = URL.createObjectURL(
    new Blob([encodeReport(rows, format)], {
      type: format === 'json' ? 'application/json' : format === 'csv' ? 'text/csv' : 'text/plain',
    }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = 'market-intelligence.' + format;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
