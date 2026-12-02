export function RecordDisclosure({
  title,
  record,
}: {
  title: string;
  /** Any stored record; shown as JSON. */
  record?: object | null;
}) {
  return (
    <details className="record-disclosure">
      <summary>{title}</summary>
      {record ? (
        <pre>{JSON.stringify(record, null, 2)}</pre>
      ) : (
        <p className="muted">No snapshot recorded.</p>
      )}
    </details>
  );
}
