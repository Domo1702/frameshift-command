import type { JournalRecord } from '../../lib/types';
export function RecordDisclosure({
  title,
  record,
}: {
  title: string;
  record?: JournalRecord | null;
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
