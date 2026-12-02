import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { commodityKey, findCommodity, searchMarkets } from '../lib/markets';
import {
  commodityName,
  isLimpet,
  operationCargo,
  type CockpitPreferences,
  type MiningPriceQuote,
} from '../lib/operations';
import type { Commander } from '../lib/types';
export function MiningEstimates({
  c,
  demo,
  prefs,
  save,
}: {
  c: Commander;
  demo: boolean;
  prefs: CockpitPreferences;
  save: (p: CockpitPreferences) => Promise<void>;
}) {
  const symbols = [
    ...new Set(
      [
        ...Object.keys(c.operations?.mining.refined ?? {}),
        ...(operationCargo(c) ?? []).map((r) => r.symbol),
      ]
        .filter((s) => !isLimpet(s))
        .map(commodityKey),
    ),
  ]
    .sort()
    .slice(0, 32);
  const [draft, setDraft] = useState<Record<string, string>>({}),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState('');
  const latest = useRef(prefs),
    ticket = useRef(0);
  useLayoutEffect(() => {
    latest.current = prefs;
  }, [prefs]);
  useEffect(
    () => () => {
      ticket.current++;
    },
    [c.id, demo, c.system?.StarSystem],
  );
  async function fetchPrices() {
    const run = ++ticket.current;
    setBusy(true);
    setMessage('Looking up nearby dated sell prices…');
    const quotes: Record<string, MiningPriceQuote> = {};
    const errors: string[] = [];
    for (const symbol of symbols.slice(0, 20)) {
      if (run !== ticket.current) break;
      try {
        const result = await searchMarkets(
          {
            system: c.system?.StarSystem ?? '',
            commodity: findCommodity(symbol)?.name ?? commodityName(symbol),
            side: 'sell',
            radius: 100,
            large_pad: false,
            planetary: true,
            max_age: 24,
            min_volume: 1,
            page: 0,
            provider: 'auto',
          },
          demo,
        );
        if (run !== ticket.current) break;
        const row = result.data.results
          .flatMap((r) => {
            const { sell, observedAt } = r;
            return commodityKey(findCommodity(r.commodity)?.symbol ?? r.commodity) === symbol &&
              typeof sell === 'number' &&
              sell > 0 &&
              r.demand != null &&
              r.demand > 0 &&
              observedAt &&
              Number.isFinite(Date.parse(observedAt)) &&
              Date.now() - Date.parse(observedAt) <= 86400000 &&
              Date.parse(observedAt) <= Date.now() + 5000
              ? [{ ...r, sell, observedAt }]
              : [];
          })
          .sort((a, b) => b.sell - a.sell)[0];
        if (row)
          quotes[symbol] = {
            price: row.sell,
            source: `${row.source} · ${row.station}`.slice(0, 160),
            timestamp: row.observedAt,
          };
        else errors.push(`${commodityName(symbol)}: no dated buyer quote`);
      } catch (e) {
        errors.push(`${commodityName(symbol)}: ${String(e)}`);
      }
      if (run === ticket.current) await new Promise((resolve) => setTimeout(resolve, 1600));
    }
    if (run !== ticket.current) return;
    try {
      if (Object.keys(quotes).length)
        await save({
          ...latest.current,
          estimates: true,
          price_quotes: { ...latest.current.price_quotes, ...quotes },
        });
      if (run === ticket.current)
        setMessage(
          `${Object.keys(quotes).length} price estimates saved.${errors.length ? ' ' + errors.join(' · ') : ''}`,
        );
    } catch (e) {
      if (run === ticket.current) setMessage(String(e));
    } finally {
      if (run === ticket.current) setBusy(false);
    }
  }
  async function saveManual() {
    const quotes = { ...prefs.price_quotes };
    for (const [symbol, value] of Object.entries(draft)) {
      if (value.trim() === '') {
        delete quotes[symbol];
        continue;
      }
      const price = Number(value);
      if (!Number.isFinite(price) || price <= 0 || price > 1e9) {
        setMessage(
          'Enter a positive credit value per tonne, or leave blank to remove an override.',
        );
        return;
      }
      quotes[symbol] = { price, source: 'Manual estimate', timestamp: new Date().toISOString() };
    }
    try {
      await save({ ...latest.current, estimates: true, price_quotes: quotes });
      setDraft({});
      setMessage('Manual price estimates saved.');
    } catch (e) {
      setMessage(String(e));
    }
  }
  return (
    <details className="ops-price-settings">
      <summary>Price estimates · sources and manual prices</summary>
      <p className="ops-muted">
        Uses recorded prices or explicit estimates. Historical quotes and galactic averages are
        labelled; these are not guaranteed sale proceeds. Limpets are excluded. Missing commodities
        produce a partial estimate.
      </p>
      <div className="ops-price-actions">
        <button
          disabled={busy || demo || !symbols.length || !c.system?.StarSystem}
          onClick={() => void fetchPrices()}
        >
          Fetch nearby sell prices
        </button>
        {busy && (
          <button
            onClick={() => {
              ticket.current++;
              setBusy(false);
              setMessage('Stopped. The current provider request may finish in its cache.');
            }}
          >
            Stop lookup
          </button>
        )}
        <span>
          Requires existing market-provider consent · within 100 LY · up to 20 commodities
        </span>
      </div>
      <div className="ops-price-grid">
        {symbols.map((symbol) => (
          <label key={symbol}>
            {commodityName(symbol)} · Cr/t
            <input
              type="number"
              min="1"
              max="1000000000"
              value={draft[symbol] ?? String(prefs.price_quotes?.[symbol]?.price ?? '')}
              onChange={(e) => setDraft({ ...draft, [symbol]: e.target.value })}
            />
            <small>
              {prefs.price_quotes?.[symbol]?.source ?? 'Recorded market when available'}
            </small>
          </label>
        ))}
      </div>
      {!symbols.length && <p>Collect or refine a commodity to configure its estimate.</p>}
      <button disabled={!Object.keys(draft).length} onClick={() => void saveManual()}>
        Save manual prices
      </button>
      {message && <p role="status">{message}</p>}
    </details>
  );
}
