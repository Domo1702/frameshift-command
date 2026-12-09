import { useTranslation } from 'react-i18next';
import {
  clearPowerplayCache,
  powerplayKeyConfigured,
  setPowerplayKey,
} from '../../lib/use-powerplay-intelligence';
import { useEffect, useState } from 'react';
import { desktop } from '../../lib/bridge';
import { powers } from '../../lib/powerplay';
import { formatters } from '../../localization/formatters';
import { useGameTermLocale } from '../../localization/terminology/presentation';
import {
  loadPowerIntelligencePrefs,
  savePowerIntelligencePrefs,
  usePowerIntelligencePrefs,
} from '../../lib/use-powerplay-intelligence';
import { localizedErrorText } from '../../lib/localized-text';
/** A status line: a catalogue message, or an error the bridge reported as it is. */
type Message =
  | { kind: 'keyRemoved' | 'keyStored' }
  | { kind: 'cacheCleared'; count: number }
  | { kind: 'error'; text: string };
export function PowerplaySettings() {
  const { t: l10n, i18n } = useTranslation('settings');
  const locale = useGameTermLocale();
  const { prefs, loaded, error } = usePowerIntelligencePrefs();
  const [key, setKey] = useState(''),
    [configured, setConfigured] = useState(false),
    [message, setMessage] = useState<Message>(),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    void loadPowerIntelligencePrefs();
    if (desktop)
      void powerplayKeyConfigured()
        .then(setConfigured)
        .catch(() => {});
  }, []);
  const save = (patch: Parameters<typeof savePowerIntelligencePrefs>[0]) => {
    void savePowerIntelligencePrefs(patch).catch(() => {});
  };
  async function credentials(remove = false) {
    setBusy(true);
    setMessage(undefined);
    try {
      await setPowerplayKey(remove ? '' : key);
      setKey('');
      setConfigured(!remove);
      setMessage({ kind: remove ? 'keyRemoved' : 'keyStored' });
    } catch (e) {
      setMessage({ kind: 'error', text: localizedErrorText(i18n, e) });
    } finally {
      setBusy(false);
    }
  }
  async function clearCache() {
    setBusy(true);
    try {
      const n = await clearPowerplayCache();
      window.dispatchEvent(new Event('frameshift-powerplay-cache-cleared'));
      setMessage({ kind: 'cacheCleared', count: n ?? 0 });
    } catch (e) {
      setMessage({ kind: 'error', text: localizedErrorText(i18n, e) });
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      className="pp-intelligence-settings"
      aria-label={l10n('powerplaySettings.accessible.powerplayIntelligenceSettings')}
    >
      <h3>{l10n('powerplaySettings.heading.powerplayIntelligence')}</h3>
      <p>{l10n('powerplaySettings.text.readOnlyElitehub')}</p>
      {error && <p role="alert">{error}</p>}
      <div className="pp-settings-toggles">
        {(
          [
            ['enabled', l10n('powerplaySettings.label.enableIntelligence')],
            ['community', l10n('powerplaySettings.label.enableCommunity')],
            ['automatic', l10n('powerplaySettings.label.automaticRefresh')],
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
        {l10n('powerplaySettings.text.preferredPower')}
        <select
          aria-label={l10n('powerplaySettings.accessible.preferredPower')}
          value={prefs.preferredPower}
          onChange={(e) => save({ preferredPower: e.target.value })}
        >
          <option value="">{l10n('powerplaySettings.option.allPowers')}</option>
          {powers.map((p) => (
            <option key={p.name}>{p.name}</option>
          ))}
        </select>
      </label>
      <label>
        {l10n('powerplaySettings.text.powerplaySearchRadius')}
        <select
          aria-label={l10n('powerplaySettings.accessible.powerplaySearchRadius')}
          value={prefs.radius}
          onChange={(e) => save({ radius: Number(e.target.value) })}
        >
          {[100, 250, 500, 1000, 5000].map((n) => (
            <option key={n} value={n}>
              {l10n('powerplaySettings.option.radius', { value: formatters(locale).integer(n) })}
            </option>
          ))}
        </select>
      </label>
      <p>{l10n('powerplaySettings.text.automaticRequestsUse')}</p>
      <label>
        {l10n('powerplaySettings.text.optionalElitehubApi')}
        <input
          type="password"
          autoComplete="off"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          maxLength={512}
          placeholder={
            configured
              ? l10n('powerplaySettings.placeholder.keySecurelyStored')
              : l10n('powerplaySettings.placeholder.notRequiredFor')
          }
          disabled={!desktop}
        />
      </label>
      <div className="pp-actions">
        <button disabled={!desktop || busy || !key.trim()} onClick={() => void credentials()}>
          {l10n('powerplaySettings.action.storeElitehubKey')}
        </button>
        <button disabled={!desktop || busy || !configured} onClick={() => void credentials(true)}>
          {l10n('powerplaySettings.action.removeElitehubKey')}
        </button>
        <button disabled={busy} onClick={() => void clearCache()}>
          {l10n('powerplaySettings.action.clearPowerplayCommunity')}
        </button>
      </div>
      {message && (
        <p role="status">
          {message.kind === 'error'
            ? message.text
            : message.kind === 'cacheCleared'
              ? l10n('powerplaySettings.message.cacheCleared', { count: message.count })
              : l10n(`powerplaySettings.message.${message.kind}`)}
        </p>
      )}
      <p>{l10n('powerplaySettings.text.vulnerabilityHistoricalChange')}</p>
    </section>
  );
}
