import { useEffect, useState } from 'react';
import { command, desktop } from '../../lib/bridge';
import { powers } from '../../lib/powerplay';
import {
  loadPowerIntelligencePrefs,
  savePowerIntelligencePrefs,
  usePowerIntelligencePrefs,
} from '../../lib/use-powerplay-intelligence';
export function PowerplaySettings() {
  const { prefs, loaded, error } = usePowerIntelligencePrefs();
  const [key, setKey] = useState(''),
    [configured, setConfigured] = useState(false),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    void loadPowerIntelligencePrefs();
    if (desktop)
      void command<boolean>('powerplay_key_configured')
        .then(setConfigured)
        .catch(() => {});
  }, []);
  const save = (patch: Parameters<typeof savePowerIntelligencePrefs>[0]) => {
    void savePowerIntelligencePrefs(patch).catch(() => {});
  };
  async function credentials(remove = false) {
    setBusy(true);
    setMessage('');
    try {
      await command('set_powerplay_key', { key: remove ? '' : key });
      setKey('');
      setConfigured(!remove);
      setMessage(
        remove
          ? 'EliteHub key removed; anonymous access available.'
          : 'EliteHub key stored in Windows Credential Manager.',
      );
    } catch (e) {
      setMessage(String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="pp-intelligence-settings" aria-label="Powerplay Intelligence settings">
      <h3>Powerplay Intelligence</h3>
      <p>
        Read-only EliteHub Vault GraphQL. Anonymous access works without a key. Only search system
        names, selected Power/state and pagination are sent; journals and Commander names are never
        uploaded.
      </p>
      {error && <p role="alert">{error}</p>}
      <div className="pp-settings-toggles">
        {(
          [
            ['enabled', 'Enable Powerplay Intelligence'],
            ['community', 'Enable EliteHub community data'],
            ['automatic', 'Automatic Powerplay refresh'],
            ['notifications', 'Powerplay change notifications'],
            ['significant', 'Significant journal change notifications'],
          ] as const
        ).map(([name, label]) => (
          <label key={name}>
            <input
              type="checkbox"
              disabled={!loaded}
              checked={prefs[name]}
              onChange={(e) => save({ [name]: e.target.checked })}
            />
            {label}
          </label>
        ))}
      </div>
      <label>
        Preferred Power
        <select
          aria-label="Preferred Power"
          value={prefs.preferredPower}
          onChange={(e) => save({ preferredPower: e.target.value })}
        >
          <option value="">All Powers</option>
          {powers.map((p) => (
            <option key={p.name}>{p.name}</option>
          ))}
        </select>
      </label>
      <label>
        Powerplay search radius
        <select
          aria-label="Powerplay search radius"
          value={prefs.radius}
          onChange={(e) => save({ radius: Number(e.target.value) })}
        >
          {[100, 250, 500, 1000, 5000].map((n) => (
            <option key={n} value={n}>
              {n.toLocaleString()} LY
            </option>
          ))}
        </select>
      </label>
      <p>
        Automatic requests use a ten-minute cache. Manual refresh respects pacing, timeouts and
        provider backoff. Replay and Legacy profiles do not initiate community queries.
      </p>
      <label>
        Optional EliteHub API key
        <input
          type="password"
          autoComplete="off"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          maxLength={512}
          placeholder={configured ? 'Key securely stored' : 'Not required for anonymous access'}
          disabled={!desktop}
        />
      </label>
      <div className="pp-actions">
        <button disabled={!desktop || busy || !key.trim()} onClick={() => void credentials()}>
          Store EliteHub key securely
        </button>
        <button disabled={!desktop || busy || !configured} onClick={() => void credentials(true)}>
          Remove EliteHub key
        </button>
        <button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const n = await command<number>('clear_powerplay_cache');
              window.dispatchEvent(new Event('frameshift-powerplay-cache-cleared'));
              setMessage(
                `${n ?? 0} cached searches cleared. Local journal records, targets and provider backoff retained.`,
              );
            } catch (e) {
              setMessage(String(e));
            } finally {
              setBusy(false);
            }
          }}
        >
          Clear Powerplay community cache
        </button>
      </div>
      {message && <p role="status">{message}</p>}
      <p>
        Vulnerability and historical change feeds are unavailable in the verified schema. SSE is
        deferred; no background uploads or automatic Galaxy Map entry are implemented.
      </p>
    </section>
  );
}
