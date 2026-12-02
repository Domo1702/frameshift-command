import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { command } from '../../lib/bridge';
import type { Commander, Observation, Organic, Sale } from '../../lib/types';
import { csv, known, organicName, type ExplorerIndex } from '../../lib/explorer';
import { exportCsv } from '../../lib/explorer-workspace';
import { StudioModal } from '../studio/StudioModal';
import { CopyText, Note, Status } from './ExplorerShared';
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
  // The full history stays in the database; it is read when this view opens, and again when a new observation arrives.
  const history = useQuery({
    queryKey: ['explorer_history', commander?.id, commander?.explorer?.latest_id],
    queryFn: () => command<Observation[]>('explorer_history', { commander: commander?.id }),
    enabled: !!commander,
    placeholderData: (previous) => previous,
  });
  const historyRows = useMemo(() => (history.data ?? []).map(observationRow), [history.data]);
  const [tab, setTab] = useState('History'),
    [search, setSearch] = useState(''),
    [category, setCategory] = useState('All categories'),
    [date, setDate] = useState(''),
    [page, setPage] = useState(0);
  const checklist = useMemo(() => [...index.organics.values()].flat().map(organicRow), [index]);
  const sales = useMemo(() => index.sales.map(saleRow), [index]);
  const rows = (tab === 'Checklist' ? checklist : tab === 'Sales' ? sales : historyRows).filter(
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
      title="Exploration History & Discoveries"
      wide
      onClose={onClose}
      actions={
        <>
          <button onClick={exportRows}>
            <Download size={15} />
            Export filtered CSV
          </button>
          <button onClick={onClose}>Close</button>
        </>
      }
    >
      <div className="explorer-operations">
        <nav className="ex-tabs" aria-label="History views">
          {['History', 'Checklist', 'Sales'].map((t) => (
            <button
              key={t}
              aria-pressed={tab === t}
              onClick={() => {
                setTab(t);
                setCategory('All categories');
                setPage(0);
              }}
            >
              {t}
            </button>
          ))}
        </nav>
        <div className="ex-toolbar">
          <label>
            Search system, body, species
            <input
              aria-label="Search exploration history"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(0);
              }}
            />
          </label>
          <label>
            Recorded date
            <input
              type="date"
              aria-label="History date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>
          {tab === 'History' && (
            <label>
              Category
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                <option>All categories</option>
                {[...new Set(historyRows.map((r) => r.event))].sort().map((e) => (
                  <option key={e}>{e}</option>
                ))}
              </select>
            </label>
          )}
        </div>
        {tab === 'History' && history.isError && (
          <Note>History could not be read: {String(history.error)}</Note>
        )}
        <Note>
          Personal journal observations only. New to this Commander does not mean a new global
          discovery. Region completeness is unavailable; regions are displayed only where a Codex
          journal event supplied one.
        </Note>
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
                  <td>{r.timestamp}</td>
                  <td>
                    {r.system || 'Not supplied'}
                    <small>{r.body || ''}</small>
                  </td>
                  <td>
                    {r.title}
                    {r.species && <small>{r.species}</small>}
                    {r.name && <small>{r.name}</small>}
                    {r.region && <small>Recorded Codex region: {r.region}</small>}
                    {tab === 'Sales' && <strong>{known(r.total, ' Cr')}</strong>}
                  </td>
                  <td>
                    <Status kind="good">Journal confirmed</Status>
                    {r.progress != null && <small>{r.progress} / 3</small>}
                  </td>
                  <td>
                    <CopyText value={r.system || ''} label="Copy system" />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!rows.length && <Note>No matching recorded history.</Note>}
        <div className="ex-pagination">
          <span>{rows.length} observations</span>
          <button disabled={!p} onClick={() => setPage(p - 1)}>
            Previous
          </button>
          <span>
            {p + 1} / {Math.max(1, Math.ceil(rows.length / 30))}
          </span>
          <button disabled={(p + 1) * 30 >= rows.length} onClick={() => setPage(p + 1)}>
            Next
          </button>
        </div>
      </div>
    </StudioModal>
  );
}
