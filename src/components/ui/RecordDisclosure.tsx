import { useTranslation } from 'react-i18next';
export function RecordDisclosure({
  title,
  record,
}: {
  title: string;
  /** Any stored record; shown as JSON. */
  record?: object | null;
}) {
  const { t: l10n } = useTranslation('common');
  return (
    <details className="record-disclosure">
      <summary>{title}</summary>
      {record ? (
        <pre>{JSON.stringify(record, null, 2)}</pre>
      ) : (
        <p className="muted">{l10n('recordDisclosure.text.noSnapshotRecorded')}</p>
      )}
    </details>
  );
}
