import { useTranslation } from 'react-i18next';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Commander } from '../lib/types';
import { alertMatches, filterMarkets, searchMarkets, type MarketAlert } from '../lib/markets';
import { useMarkets, useMarketWorkspace, openCommodities } from '../lib/market-workspace';
import { useApp } from '../lib/store';
import { useDisplayFormat } from '../localization/use-display-format';
import { alertDestination } from '../lib/alert-destination';
import { activeCommander, refused } from '../lib/voice-commander';
import { eliteIntel } from './EliteIntelIntegration';
import { localizedErrorText, localizedText } from '../lib/localized-text';
import { translator } from '../localization/i18n';

const running = new Set<string>();
export async function checkMarketAlert(
  scope: string,
  alert: MarketAlert,
  demo: boolean,
  notify: boolean,
) {
  if (running.has(scope)) return;
  running.add(scope);
  try {
    const report = await searchMarkets(alert.query, demo);
    const rows = filterMarkets(report.data.results, alert.query, 'price', alert.volume);
    const matches = alertMatches(alert, rows);
    const signature = matches
      .map((r) => `${r.id}:${r.observedAt}:${r[alert.query.side]}`)
      .sort()
      .join('|');
    const entry = useMarkets.getState().entries[scope];
    const current = entry?.value.alerts.find((a) => a.id === alert.id);
    if (!current) return;
    const changed = signature && signature !== current.lastSignature;
    const next = {
      ...current,
      lastChecked: new Date().toISOString(),
      lastMatches: matches.length,
      lastMatch: undefined,
      lastSignature: signature,
      error: undefined,
    };
    useMarkets
      .getState()
      .save(scope, { alerts: entry.value.alerts.map((a) => (a.id === alert.id ? next : a)) });
    if (
      notify &&
      changed &&
      current.enabled &&
      useMarkets.getState().activeScope === scope &&
      useApp.getState().arrivalAlerts
    ) {
      useMarkets.setState({
        notice: {
          key: 'trade:marketAlertMonitor.message.marketReport',
          values: {
            alert: alert.name,
            station: matches[0].station,
            system: matches[0].system,
            price: matches[0][alert.query.side] ?? '—',
          },
        },
      });
      // Elite Intel can then plot to the alert's system on "take me there".
      const commander = activeCommander();
      const destination = refused(commander) ? null : alertDestination(commander, matches[0]);
      if (destination) eliteIntel.alertDestination(destination);
    }
  } catch (e) {
    const entry = useMarkets.getState().entries[scope];
    if (entry)
      useMarkets.getState().save(scope, {
        alerts: entry.value.alerts.map((a) =>
          a.id === alert.id
            ? {
                ...a,
                lastChecked: new Date().toISOString(),
                error: localizedErrorText(translator.engine, e),
              }
            : a,
        ),
      });
  } finally {
    running.delete(scope);
  }
}
export function MarketAlertMonitor({ c, demo }: { c?: Commander | undefined; demo: boolean }) {
  const { t: l10n, i18n } = useTranslation('trade');
  const { scope, ready } = useMarketWorkspace(c, demo),
    enabled = useApp((s) => s.arrivalAlerts),
    notice = useMarkets((s) => s.notice);
  const current = useRef(scope);
  useLayoutEffect(() => {
    current.current = scope;
  }, [scope]);
  useEffect(() => {
    useMarkets.setState({ notice: undefined, activeScope: scope });
    if (!ready || demo) return;
    const timer = setInterval(() => {
      const alerts = useMarkets.getState().entries[scope]?.value.alerts ?? [];
      const due = alerts.find(
        (a) =>
          a.enabled &&
          Date.now() - Date.parse(a.lastChecked ?? '1970-01-01') >= Math.max(5, a.interval) * 60000,
      );
      if (due && current.current === scope) void checkMarketAlert(scope, due, false, enabled);
    }, 30000);
    return () => clearInterval(timer);
  }, [scope, ready, demo, enabled]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => useMarkets.setState({ notice: undefined }), 3000);
    return () => clearTimeout(timer);
  }, [notice]);
  return notice && enabled ? (
    <div className="market-alert-popup" role="status">
      <strong>{l10n('marketAlertMonitor.text.newMarketReport')}</strong>
      <p>{localizedText(i18n, notice)}</p>
      <button
        onClick={() => {
          useApp.getState().setPage('Market Alerts');
          useMarkets.setState({ notice: undefined });
        }}
      >
        {l10n('marketAlertMonitor.action.viewSavedAlerts')}
      </button>
      <button
        aria-label={l10n('marketAlertMonitor.accessible.dismissMarketNotice')}
        onClick={() => useMarkets.setState({ notice: undefined })}
      >
        ×
      </button>
    </div>
  ) : null;
}
export function MarketAlerts({ c, demo }: { c?: Commander | undefined; demo: boolean }) {
  const { t: l10n } = useTranslation(['trade', 'common']);
  const format = useDisplayFormat();
  const lastMatch = (a: MarketAlert) =>
    a.lastMatches === undefined
      ? (a.lastMatch ?? l10n('marketAlerts.text.noCheckYet'))
      : a.lastMatches
        ? l10n('marketAlerts.message.matchingMarkets', { count: a.lastMatches })
        : l10n('marketAlerts.text.noMatchingReports');
  const workspace = useMarketWorkspace(c, demo);
  const [checking, setChecking] = useState('');
  function update(id: string, changes: Partial<MarketAlert>) {
    workspace.save({
      alerts: workspace.value.alerts.map((a) => (a.id === id ? { ...a, ...changes } : a)),
    });
  }
  return (
    <div className="commodities-page">
      <section className="market-panel">
        <header>
          <h1>{l10n('marketAlerts.heading.marketAlerts')}</h1>
          <button onClick={() => openCommodities()}>
            {l10n('marketAlerts.action.createCommoditiesSearch')}
          </button>
        </header>
        <p className="market-message">{l10n('marketAlerts.text.checksRunLocally')}</p>
        {workspace.value.alerts.map((a) => (
          <article className="market-alert-editor" key={a.id}>
            <label>
              {l10n('marketAlerts.text.name')}
              <input
                value={a.name}
                onChange={(e) => update(a.id, { name: e.target.value.slice(0, 100) })}
              />
            </label>
            <strong>
              {a.query.commodity} ·{' '}
              {a.query.side === 'sell'
                ? l10n('marketAlerts.text.sellAtAbove')
                : l10n('marketAlerts.text.buyAtBelow')}{' '}
              · {a.query.system} · {a.query.radius} LY
            </strong>
            <label>
              {l10n('marketAlerts.text.priceCrT')}
              <input
                type="number"
                min={0}
                value={a.price}
                onChange={(e) => update(a.id, { price: Math.max(0, Number(e.target.value)) })}
              />
            </label>
            <label>
              {l10n('marketAlerts.text.minimum')}
              {a.query.side === 'sell'
                ? l10n('marketAlerts.text.demand')
                : l10n('marketAlerts.text.supply')}{' '}
              t
              <input
                type="number"
                min={1}
                value={a.volume}
                onChange={(e) => update(a.id, { volume: Math.max(1, Number(e.target.value)) })}
              />
            </label>
            <label>
              {l10n('marketAlerts.text.checkInterval')}
              <select
                value={a.interval}
                onChange={(e) => update(a.id, { interval: Number(e.target.value) })}
              >
                {[5, 15, 30, 60].map((n) => (
                  <option key={n} value={n}>
                    {l10n('marketAlerts.message.minutes', { n })}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <input
                type="checkbox"
                checked={a.enabled}
                onChange={(e) => update(a.id, { enabled: e.target.checked })}
              />
              {l10n('marketAlerts.text.scheduledChecks')}
            </label>
            <small>
              {l10n('marketAlerts.message.lastChecked', {
                time: a.lastChecked
                  ? format.timestamp(a.lastChecked)
                  : l10n('marketAlerts.text.never'),
                result: lastMatch(a),
              })}
            </small>
            {a.error && (
              <small role="status" className="red">
                {a.error}
              </small>
            )}
            <div className="market-actions">
              <button
                disabled={!!checking || !workspace.ready}
                onClick={() => {
                  setChecking(a.id);
                  void checkMarketAlert(workspace.scope, a, demo, false).finally(() =>
                    setChecking(''),
                  );
                }}
              >
                {checking === a.id
                  ? l10n('marketAlerts.action.checking')
                  : l10n('marketAlerts.action.checkNow')}
              </button>
              <button
                onClick={() =>
                  openCommodities(
                    a.query.side === 'buy' ? 'Buy' : 'Sell',
                    a.query.commodity,
                    a.query.system,
                  )
                }
              >
                {l10n('marketAlerts.action.openSearch')}
              </button>
              <button
                onClick={() =>
                  workspace.save({ alerts: workspace.value.alerts.filter((v) => v.id !== a.id) })
                }
              >
                {l10n('common:actions.remove')}
              </button>
            </div>
          </article>
        ))}
        {!workspace.value.alerts.length && (
          <p className="market-empty">{l10n('marketAlerts.text.noSavedAlerts')}</p>
        )}
      </section>
    </div>
  );
}
