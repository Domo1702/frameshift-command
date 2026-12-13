import { useTranslation } from 'react-i18next';
import { explorerHistory, explorerHistoryPage } from '../../lib/explorer-workspace';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import type { Commander, Organic, Sale } from '../../lib/types';
import type { ExplorerHistoryRow } from '../../lib/generated/ExplorerHistoryRow';
import { csv, known, organicName, type ExplorerIndex } from '../../lib/explorer';
import { exportCsv } from '../../lib/explorer-workspace';
import { useApp } from '../../lib/store';
import { StudioModal } from '../studio/StudioModal';
import { CopyText, Note, Status } from './ExplorerShared';
import { useExplorerText } from '../../lib/use-explorer-text';
import { formatTime } from '../../lib/utils';

const historyTabs = ['history', 'checklist', 'sales'] as const;
/** One table row: an observation, a checklist organism or a sale, as the table, filters and export show it. */
type HistoryRow = {
  id: string;
  /** The event, empty for an organism (which shows only under "All categories"). */
  event: string;
  timestamp: string;
  system: string;
  body: string;
  /** What the third column shows first: the organism's name, otherwise the event. */
  title: string;
  /** The species or Codex entry for the export. */
  entry: string;
  species: string;
  name: string;
  region: string;
  progress: number | null;
  total: number | null;
  /** The texts the search box matches. */
  search: string[];
};
const unidentified = 'Unidentified organism';
const observationRow = (o: ExplorerHistoryRow): HistoryRow => ({
  id: o.id,
  event: o.event,
  timestamp: o.timestamp,
  system: o.system,
  body: o.body,
  title: o.event,
  entry: o.species || o.name || unidentified,
  species: o.species,
  name: o.name,
  region: o.region,
  progress: null,
  total: null,
  search: [o.system, o.body, o.species, o.name],
});
const organicRow = (o: Organic): HistoryRow => ({
  id: o.id,
  event: '',
  timestamp: o.first_recorded ?? '',
  system: o.system,
  body: o.body,
  title: organicName(o),
  entry: organicName(o),
  species: '',
  name: '',
  region: '',
  progress: o.progress,
  total: null,
  search: [o.system, o.body, o.Species_Localised ?? '', o.Variant_Localised ?? ''],
});
const saleRow = (s: Sale): HistoryRow => ({
  id: s.id,
  event: s.event,
  timestamp: s.timestamp,
  system: '',
  body: '',
  title: s.event,
  entry: unidentified,
  species: '',
  name: '',
  region: '',
  progress: null,
  total: s.total,
  search: [],
});
export function ExplorerHistory({
  commander,
  index,
  onClose,
}: {
  commander?: Commander;
  index: ExplorerIndex;
  onClose: () => void;
}) {
  const { t: l10n } = useTranslation(['exploration', 'common']);
  const text = useExplorerText();
  const [tab, setTab] = useState<(typeof historyTabs)[number]>('history'),
    [search, setSearch] = useState(''),
    [category, setCategory] = useState(''),
    [date, setDate] = useState(''),
    [page, setPage] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string>();
  const archiveJob = useApp((state) => {
    const archive = state.snapshot?.connection.archive;
    return archive?.projected ? archive.job : undefined;
  });
  const filter = { page, search, category, date };
  const history = useQuery({
    queryKey: [
      'explorer_history_page',
      commander?.id,
      commander?.explorer?.latest_id,
      archiveJob,
      filter,
    ],
    queryFn: () => explorerHistoryPage(commander?.id, filter),
    enabled: !!commander && tab === 'history',
  });
  const checklist = useMemo(() => [...index.organics.values()].flat().map(organicRow), [index]);
  const sales = useMemo(() => index.sales.map(saleRow), [index]);
  const needle = search.toLowerCase();
  const matches = (row: HistoryRow) =>
    (!category || row.event === category) &&
    row.timestamp.startsWith(date) &&
    (!needle || row.search.some((field) => field.toLowerCase().includes(needle)));
  const localRows = (tab === 'checklist' ? checklist : sales).filter(matches);
  const isHistory = tab === 'history';
  const total = isHistory ? (history.data?.total ?? 0) : localRows.length;
  const p = isHistory
    ? (history.data?.page ?? page)
    : Math.min(page, Math.max(0, Math.ceil(total / 30) - 1));
  const visible = isHistory
    ? (history.data?.rows ?? []).map(observationRow)
    : localRows.slice(p * 30, p * 30 + 30);
  const loadingHistory = isHistory && !!commander && history.isPending;
  async function exportRows() {
    setExporting(true);
    setExportError(undefined);
    try {
      const historyRows = isHistory && commander ? await explorerHistory(commander.id) : [];
      const rows = isHistory ? historyRows.map(observationRow).filter(matches) : localRows;
      exportCsv(
        'frameshift-explorer-history.csv',
        csv([
          [
            'Category',
            'Timestamp',
            'System',
            'Body',
            'Species / entry',
            'Recorded progress',
            'Confirmed sale Cr',
          ],
          ...rows.map((r) => [
            r.event || 'ScanOrganic',
            r.timestamp,
            r.system,
            r.body,
            r.entry,
            r.progress,
            r.total,
          ]),
        ]),
      );
    } catch (error) {
      setExportError(String(error));
    } finally {
      setExporting(false);
    }
  }
  return (
    <StudioModal
      title={l10n('explorerHistory.title.explorationHistoryDiscoveries')}
      wide
      onClose={onClose}
      actions={
        <>
          <button disabled={exporting || loadingHistory} onClick={() => void exportRows()}>
            <Download size={15} />
            {l10n('explorerHistory.action.exportFilteredCsv')}
          </button>
          <button onClick={onClose}>{l10n('common:actions.close')}</button>
        </>
      }
    >
      <div className="explorer-operations">
        <nav className="ex-tabs" aria-label={l10n('explorerHistory.accessible.historyViews')}>
          {historyTabs.map((t) => (
            <button
              key={t}
              aria-pressed={tab === t}
              onClick={() => {
                setTab(t);
                setCategory('');
                setPage(0);
              }}
            >
              {l10n(`explorationTerms.historyTab.${t}`)}
            </button>
          ))}
        </nav>
        <div className="ex-toolbar">
          <label>
            {l10n('explorerHistory.text.searchSystemBody')}
            <input
              aria-label={l10n('explorerHistory.accessible.searchExplorationHistory')}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
            />
          </label>
          <label>
            {l10n('explorerHistory.text.recordedDate')}
            <input
              type="date"
              aria-label={l10n('explorerHistory.accessible.historyDate')}
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          {tab === 'history' && (
            <label>
              {l10n('explorerHistory.text.category')}
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                <option value="">{l10n('explorerHistory.option.allCategories')}</option>
                {(history.data?.categories ?? (category ? [category] : [])).map((e) => (
                  <option key={e} value={e}>
                    {text.event(e)}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        {((isHistory && history.isError) || exportError) && (
          <Note>
            {l10n('explorerHistory.message.historyCouldNot', {
              value: exportError ?? String(history.error),
            })}
          </Note>
        )}
        <Note>{l10n('explorerHistory.text.personalJournalObservations')}</Note>
        <div className="ex-table-wrap">
          <table>
            <thead>
              <tr>
                {['Recorded', 'System / body', 'Discovery / activity', 'Evidence', 'Actions'].map(
                  (t) => (
                    <th key={t}>{t}</th>
                  ),
                )}
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.id}>
                  <td>{formatTime(r.timestamp)}</td>
                  <td>
                    {r.system || l10n('explorerHistory.text.notSupplied')}
                    <small>{r.body || ''}</small>
                  </td>
                  <td>
                    {r.event ? text.event(r.event) : r.title}
                    {text.named(r.species) && <small>{text.named(r.species)}</small>}
                    {text.named(r.name) && <small>{text.named(r.name)}</small>}
                    {text.named(r.region) && (
                      <small>
                        {l10n('explorerHistory.message.recordedCodexRegion', {
                          region: text.named(r.region),
                        })}
                      </small>
                    )}
                    {tab === 'sales' && <strong>{known(r.total, ' Cr')}</strong>}
                  </td>
                  <td>
                    <Status kind="good">{l10n('explorerHistory.text.journalConfirmed')}</Status>
                    {r.progress != null && <small>{r.progress} / 3</small>}
                  </td>
                  <td>
                    <CopyText
                      value={r.system || ''}
                      label={l10n('explorerHistory.label.copySystem')}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {loadingHistory && <p role="status">{l10n('common:status.loading')}</p>}
        {!loadingHistory && !(isHistory && history.isError) && !visible.length && (
          <Note>{l10n('explorerHistory.text.noMatchingRecorded')}</Note>
        )}
        <div className="ex-pagination">
          <span>{l10n('explorerHistory.message.observations', { length: total })}</span>
          <button disabled={!p || loadingHistory} onClick={() => setPage(p - 1)}>
            {l10n('explorerHistory.action.previous')}
          </button>
          <span>{loadingHistory ? '—' : `${p + 1} / ${Math.max(1, Math.ceil(total / 30))}`}</span>
          <button disabled={loadingHistory || (p + 1) * 30 >= total} onClick={() => setPage(p + 1)}>
            {l10n('common:actions.next')}
          </button>
        </div>
      </div>
    </StudioModal>
  );
}
