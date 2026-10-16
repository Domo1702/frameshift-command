import { useEffect, useState } from 'react';
import type { Commander, JournalRecord } from '../lib/types';
import { command } from '../lib/bridge';
import { formatNumber as n } from '../lib/utils';
import { CopyButton } from './MarketResults';
import { useApp } from '../lib/store';
import { openCommodities } from '../lib/market-workspace';
export function MarketUtilities({
  page,
  c,
}: {
  page: 'Galaxy Map' | 'Data' | 'Fleet Carrier';
  c?: Commander;
}) {
  const [diagnostics, setDiagnostics] = useState<JournalRecord>(),
    [error, setError] = useState('');
  useEffect(() => {
    setDiagnostics(undefined);
    setError('');
  }, [page, c?.id]);
  if (page === 'Data')
    return (
      <section className="market-panel">
        <header>
          <h1>Local Data</h1>
        </header>
        <p>
          Read-only diagnostics for the active journal database. Backups and connection settings
          remain in Settings.
        </p>
        <button
          onClick={() =>
            void command<JournalRecord>('diagnostics').then(setDiagnostics, (e) =>
              setError(String(e)),
            )
          }
        >
          Read diagnostics
        </button>
        <button onClick={() => useApp.getState().setPage('Settings')}>
          Open backup and connection settings
        </button>
        <pre>{diagnostics ? JSON.stringify(diagnostics, null, 2) : error}</pre>
      </section>
    );
  if (page === 'Fleet Carrier') {
    const records = Object.values(c?.companion ?? {}).filter((r) =>
      String(r.event).startsWith('Carrier'),
    );
    return (
      <section className="market-panel">
        <header>
          <h1>Fleet Carrier · Recorded Data</h1>
        </header>
        <p>
          Journal observations only. Carrier management, order placement and guaranteed docking
          access are not implemented.
        </p>
        {records.length ? (
          records.map((r, i) => (
            <details key={i}>
              <summary>
                {r.event} · {r.timestamp}
              </summary>
              <pre>{JSON.stringify(r, null, 2)}</pre>
            </details>
          ))
        ) : (
          <p>No carrier observations in this Commander history.</p>
        )}
        <button onClick={() => openCommodities()}>Open commodity markets</button>
      </section>
    );
  }
  const systems = Object.values(c?.known_systems ?? {});
  return (
    <section className="market-panel">
      <header>
        <h1>Galaxy Map · Recorded Systems</h1>
      </header>
      <p>
        Recorded-system directory with journal coordinates. This is not a full galaxy map or game
        route plotter.
      </p>
      <div className="market-known-systems">
        {systems.map((s, i) => (
          <article key={i}>
            <strong>{s.StarSystem ?? s.name ?? 'Unknown'}</strong>
            <span>
              {Array.isArray(s.StarPos) ? s.StarPos.map(n).join(' / ') : 'Coordinates unknown'}
            </span>
            <CopyButton text={s.StarSystem ?? s.name ?? ''} />
            <button onClick={() => openCommodities('Buy', undefined, s.StarSystem ?? s.name)}>
              Search markets here
            </button>
          </article>
        ))}
        {!systems.length && <p>No visited systems recorded.</p>}
      </div>
    </section>
  );
}
