const formulaStart = /^[=+@\-\t\r]/;

/**
 * One CSV cell, quoted. Text a spreadsheet would run as a formula (starting with `=`, `+`, `-`, `@`, a tab or a
 * carriage return, also after leading whitespace) gets a leading apostrophe; numbers are written as they are.
 */
export function csvCell(value: string | number): string {
  const text = String(value);
  const formula =
    typeof value === 'string' && (formulaStart.test(text) || formulaStart.test(text.trimStart()));
  return '"' + (formula ? "'" + text : text).replaceAll('"', '""') + '"';
}

/** Rows of cells as a CSV document with CRLF line ends. */
export function csvTable(rows: ReadonlyArray<ReadonlyArray<string | number>>): string {
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
}
