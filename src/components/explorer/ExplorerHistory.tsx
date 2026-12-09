import { useTranslation } from 'react-i18next';
import { explorerHistory } from '../../lib/explorer-workspace';
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import type { Commander, Observation, Organic, Sale } from '../../lib/types';
import { csv, known, organicName, type ExplorerIndex } from '../../lib/explorer';
import { exportCsv } from '../../lib/explorer-workspace';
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
const observationRow = (o: Observation): HistoryRow => ({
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
  // The full history stays in the database; it is read when this view opens, and again when a new observation arrives.
  const history = useQuery({
    queryKey: ['explorer_history', commander?.id, commander?.explorer?.latest_id],
    queryFn: () => explorerHistory(commander?.id),
    enabled: !!commander,
    placeholderData: (previous) => previous,
  });
  const historyRows = useMemo(() => (history.data ?? []).map(observationRow), [history.data]);
  const [tab, setTab] = useState<(typeof historyTabs)[number]>('history'),
    [search, setSearch] = useState(''),
    [category, setCategory] = useState('All categories'),
    [date, setDate] = useState(''),
    [page, setPage] = useState(0);
  const checklist = useMemo(() => [...index.organics.values()].flat().map(organicRow), [index]);
  const sales = useMemo(() => index.sales.map(saleRow), [index]);
  const rows = (tab === 'checklist' ? checklist : tab === 'sales' ? sales : historyRows).filter(
    (r) =>
      (category === 'All categories' || r.event === category) &&
      (!date || r.timestamp.startsWith(date)) &&
      (!search || r.search.some((s) => s.toLowerCase().includes(search.toLowerCase()))),
  );
  const p = Math.min(page, Math.max(0, Math.ceil(rows.length / 30) - 1));
  const exportRows = () =>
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
  return (
    <StudioModal
      title={l10n('explorerHistory.title.explorationHistoryDiscoveries')}
      wide
      onClose={onClose}
      actions={
        <>
          <button onClick={exportRows}>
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
                setCategory('All categories');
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
                <option value={'All categories'}>
                  {l10n('explorerHistory.option.allCategories')}
                </option>
                {[...new Set(historyRows.map((r) => r.event))].sort().map((e) => (
                  <option key={e} value={e}>
                    {text.event(e)}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        {tab === 'history' && history.isError && (
          <Note>
            {l10n('explorerHistory.message.historyCouldNot', { value: String(history.error) })}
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
              {rows.slice(p * 30, p * 30 + 30).map((r) => (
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
        {!rows.length && <Note>{l10n('explorerHistory.text.noMatchingRecorded')}</Note>}
        <div className="ex-pagination">
          <span>{l10n('explorerHistory.message.observations', { length: rows.length })}</span>
          <button disabled={!p} onClick={() => setPage(p - 1)}>
            {l10n('explorerHistory.action.previous')}
          </button>
          <span>
            {p + 1} / {Math.max(1, Math.ceil(rows.length / 30))}
          </span>
          <button disabled={(p + 1) * 30 >= rows.length} onClick={() => setPage(p + 1)}>
            {l10n('common:actions.next')}
          </button>
        </div>
      </div>
    </StudioModal>
  );
}
