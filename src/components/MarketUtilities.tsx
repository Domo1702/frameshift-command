import { useTranslation } from 'react-i18next';
import type { Commander } from '../lib/types';
import { formatNumber as n } from '../lib/utils';
import { CopyButton } from './MarketResults';
import { openCommodities } from '../lib/market-workspace';
export function MarketUtilities({ c }: { page: 'Galaxy Map'; c?: Commander | undefined }) {
  const { t: l10n } = useTranslation('trade');
  const systems = Object.values(c?.known_systems ?? {});
  return (
    <section className="market-panel">
      <header>
        <h1>{l10n('marketUtilities.heading.galaxyMapRecorded')}</h1>
      </header>
      <p>{l10n('marketUtilities.text.recordedSystemDirectory')}</p>
      <div className="market-known-systems">
        {systems.map((s, i) => (
          <article key={i}>
            <strong>{s.name}</strong>
            <span>{s.coords.map(n).join(' / ')}</span>
            <CopyButton text={s.name} />
            <button onClick={() => openCommodities('Buy', undefined, s.name)}>
              {l10n('marketUtilities.action.searchMarketsHere')}
            </button>
          </article>
        ))}
        {!systems.length && <p>{l10n('marketUtilities.text.noVisitedSystems')}</p>}
      </div>
    </section>
  );
}
