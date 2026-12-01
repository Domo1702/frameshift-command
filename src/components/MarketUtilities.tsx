import type { Commander } from '../lib/types';
import { formatNumber as n } from '../lib/utils';
import { CopyButton } from './MarketResults';
import { openCommodities } from '../lib/market-workspace';
export function MarketUtilities({ c }: { page: 'Galaxy Map'; c?: Commander }) {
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
            <strong>{s.name}</strong>
            <span>{s.coords.map(n).join(' / ')}</span>
            <CopyButton text={s.name} />
            <button onClick={() => openCommodities('Buy', undefined, s.name)}>
              Search markets here
            </button>
          </article>
        ))}
        {!systems.length && <p>No visited systems recorded.</p>}
      </div>
    </section>
  );
}
