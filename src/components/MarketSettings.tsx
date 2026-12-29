import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useMarkets } from '../lib/market-workspace';
import { desktop } from '../lib/bridge';
import { historyRequest, historyError, readHistory } from '../lib/market-history';
import { preferences, defaults, type Preferences } from '../lib/market-intelligence';

export function MarketSettings() {
  const scope = useMarkets((s) => s.activeScope);
  return scope ? <SettingsBody scope={scope} key={scope} /> : null;
}
const options = [
  'balanced',
  'price',
  'full',
  'safest',
  'closest',
  'freshest',
  'historical',
] as const;
function SettingsBody({ scope }: { scope: string }) {
  const { t } = useTranslation('trade', { keyPrefix: 'intel' });
  const entry = useMarkets((s) => s.entries[scope]);
  const failed = useMarkets((s) => s.historyErrors?.[scope]);
  const revision = useMarkets((s) => s.revision);
  const [confirm, setConfirm] = useState(false);
  const [bytes, setBytes] = useState<number>();
  const p = preferences(entry?.value.intelligence);
  const live = desktop && scope.startsWith('market-workspace:live:') && !scope.endsWith(':none');
  useEffect(() => {
    if (!live || !entry?.ready) return;
    let active = true;
    void readHistory(scope, '', 0, 0)
      .then((r) => {
        if (active) setBytes(r.bytes);
      })
      .catch(() => historyError(scope));
    return () => {
      active = false;
    };
  }, [scope, revision, live, entry?.ready, p.days]);
  function save(key: keyof Preferences, value: number | string | boolean) {
    const intelligence = preferences({ ...p, [key]: value });
    useMarkets.getState().save(scope, { intelligence });
  }
  function clear() {
    setConfirm(false);
    void historyRequest(scope, { action: 'clear' })
      .then(() =>
        useMarkets.setState((s) => ({
          revision: (s.revision ?? 0) + 1,
          historyErrors: { ...s.historyErrors, [scope]: false },
        })),
      )
      .catch(() => historyError(scope));
  }
  return (
    <fieldset className="market-intel-fields" disabled={!entry?.ready || entry.loadFailed}>
      {(Object.keys(defaults) as (keyof Preferences)[]).map((key) => {
        const value = p[key];
        return (
          <div key={key}>
            <label>
              {t(key)} {['low', 'moderate', 'high'].includes(key) ? '≤ %' : ''}
              {typeof value === 'boolean' ? (
                <input
                  disabled={!live && ['history', 'notify', 'verify'].includes(key)}
                  type="checkbox"
                  checked={value}
                  onChange={(e) => save(key, e.target.checked)}
                />
              ) : key === 'days' ? (
                <select value={p.days} onChange={(e) => save(key, Number(e.target.value))}>
                  {[7, 30, 90, 180].map((d) => (
                    <option key={d}>{d}</option>
                  ))}
                </select>
              ) : key === 'preferred' ? (
                <select value={p.preferred} onChange={(e) => save(key, e.target.value)}>
                  {options.map((v) => (
                    <option key={v} value={v}>
                      {t(v)}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="number"
                  min={0.01}
                  max={10080}
                  step="any"
                  key={String(value)}
                  defaultValue={value}
                  onBlur={(e) => {
                    const n = Number(e.target.value);
                    save(key, n);
                    e.target.value = String(preferences({ ...p, [key]: n })[key]);
                  }}
                />
              )}
            </label>
            <button
              type="button"
              aria-label={t('reset') + ' · ' + t(key)}
              onClick={() => save(key, defaults[key])}
            >
              ↺
            </button>
          </div>
        );
      })}
      {live && (
        <div>
          {t('storage')} {bytes == null ? '—' : Math.ceil(bytes / 1024)}
          <button type="button" onClick={() => (confirm ? clear() : setConfirm(true))}>
            {t(confirm ? 'confirm' : 'clear')}
          </button>
          {confirm && (
            <button type="button" aria-label={t('reset')} onClick={() => setConfirm(false)}>
              ×
            </button>
          )}
        </div>
      )}
      {failed && <p role="status">{t('error')}</p>}
    </fieldset>
  );
}
