import { useTranslation } from 'react-i18next';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { commodityKey, findCommodity, searchMarkets } from '../lib/markets';
import {
  commodityName,
  isLimpet,
  manualEstimateSource,
  operationCargo,
  type CockpitPreferences,
  type MiningPriceQuote,
} from '../lib/operations';
import type { Commander } from '../lib/types';
import { localizedErrorText } from '../lib/localized-text';
import { miningGameLabel, useGameTermLocale } from '../localization/terminology/presentation';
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
  const { t: l10n, i18n } = useTranslation('mining');
  const termLocale = useGameTermLocale();
  const nameOf = (symbol: string) => miningGameLabel(termLocale, symbol, commodityName(symbol));
  const quoteSource = (source?: string) =>
    source === manualEstimateSource ? l10n('miningEstimates.text.manualEstimate') : source;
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
    setMessage(l10n('miningEstimates.message.lookingUp'));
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
        else
          errors.push(l10n('miningEstimates.message.noDatedQuote', { commodity: nameOf(symbol) }));
      } catch (e) {
        errors.push(
          l10n('miningEstimates.message.lookupFailed', {
            commodity: nameOf(symbol),
            reason: localizedErrorText(i18n, e),
          }),
        );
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
          [
            l10n('miningEstimates.message.estimatesSaved', { count: Object.keys(quotes).length }),
            errors.join(' · '),
          ]
            .filter(Boolean)
            .join(' '),
        );
    } catch (e) {
      if (run === ticket.current) setMessage(localizedErrorText(i18n, e));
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
        setMessage(l10n('miningEstimates.message.invalidManualPrice'));
        return;
      }
      quotes[symbol] = {
        price,
        source: manualEstimateSource,
        timestamp: new Date().toISOString(),
      };
    }
    try {
      await save({ ...latest.current, estimates: true, price_quotes: quotes });
      setDraft({});
      setMessage(l10n('miningEstimates.message.manualSaved'));
    } catch (e) {
      setMessage(localizedErrorText(i18n, e));
    }
  }
  return (
    <details className="ops-price-settings">
      <summary>{l10n('miningEstimates.text.priceEstimatesSources')}</summary>
      <p className="ops-muted">{l10n('miningEstimates.text.usesRecordedPrices')}</p>
      <div className="ops-price-actions">
        <button
          disabled={busy || demo || !symbols.length || !c.system?.StarSystem}
          onClick={() => void fetchPrices()}
        >
          {l10n('miningEstimates.action.fetchNearbySell')}
        </button>
        {busy && (
          <button
            onClick={() => {
              ticket.current++;
              setBusy(false);
              setMessage(l10n('miningEstimates.message.stopped'));
            }}
          >
            {l10n('miningEstimates.action.stopLookup')}
          </button>
        )}
        <span>{l10n('miningEstimates.text.requiresExistingMarket')}</span>
      </div>
      <div className="ops-price-grid">
        {symbols.map((symbol) => (
          <label key={symbol}>
            {nameOf(symbol)}
            {l10n('miningEstimates.text.crT')}
            <input
              type="number"
              min="1"
              max="1000000000"
              value={draft[symbol] ?? String(prefs.price_quotes?.[symbol]?.price ?? '')}
              onChange={(e) => setDraft({ ...draft, [symbol]: e.target.value })}
            />
            <small>
              {quoteSource(prefs.price_quotes?.[symbol]?.source) ??
                l10n('miningEstimates.text.recordedMarketAvailable')}
            </small>
          </label>
        ))}
      </div>
      {!symbols.length && <p>{l10n('miningEstimates.text.collectRefineCommodity')}</p>}
      <button disabled={!Object.keys(draft).length} onClick={() => void saveManual()}>
        {l10n('miningEstimates.action.saveManualPrices')}
      </button>
      {message && <p role="status">{message}</p>}
    </details>
  );
}
