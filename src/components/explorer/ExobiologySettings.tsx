import { useTranslation } from 'react-i18next';
import { keysOf } from '../../lib/closed-sets';
import { clearExobiologyCache } from '../../lib/use-exobiology-community';
import { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { desktop } from '../../lib/bridge';
import { useApp } from '../../lib/store';
import { systemScope } from '../../lib/system-workspace';
import {
  loadExplorerWorkspace,
  saveExplorerWorkspace,
  useExplorerWorkspace,
} from '../../lib/explorer-workspace';
import { intelligencePreferences, type IntelligencePreferences } from '../../lib/exobiology-prefs';
import type { Commander } from '../../lib/types';
import { Note } from './ExplorerShared';
import { useExobiologyCommunity } from '../../lib/use-exobiology-community';
import { communityBodies } from '../../lib/exobiology-intelligence';
import { useConsent } from '../../lib/consent';
import { localizedErrorText } from '../../lib/localized-text';

const entriesOf = <T extends object>(labels: T) =>
  keysOf(labels).map((key) => [key, labels[key]] as const);

export function ExobiologySettings({
  commander,
  replay,
}: {
  commander?: Commander;
  replay?: boolean;
}) {
  const { t: l10n, i18n } = useTranslation('settings');
  const snapshot = useApp((s) => s.snapshot),
    selected = useApp((s) => s.selected);
  const c = commander ?? snapshot?.state.commanders[selected || snapshot.state.active || ''];
  const scope = systemScope(c, replay ?? snapshot?.demo ?? false);
  const raw = useExplorerWorkspace((s) => s.entries[scope]?.intelligence),
    prefs = intelligencePreferences(raw);
  const community = useExobiologyCommunity(c, replay ?? snapshot?.demo ?? false, prefs);
  const client = useQueryClient(),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState('');
  const consent = useConsent('exobiology_canonn_opt_in');
  useEffect(() => {
    void loadExplorerWorkspace(scope).catch((e) => setError(localizedErrorText(i18n, e)));
  }, [scope, i18n]);
  function update(patch: Partial<IntelligencePreferences>) {
    useExplorerWorkspace
      .getState()
      .update(scope, { intelligence: intelligencePreferences({ ...prefs, ...patch }) });
    void saveExplorerWorkspace(scope).catch((e) => setError(localizedErrorText(i18n, e)));
  }
  async function provider(enabled: boolean) {
    setBusy(true);
    setError('');
    try {
      await consent.set(enabled);
    } catch (e) {
      setError(localizedErrorText(i18n, e));
    } finally {
      setBusy(false);
    }
  }
  async function clear() {
    setBusy(true);
    setError('');
    try {
      await clearExobiologyCache();
      client.setQueriesData({ queryKey: ['exobiology-community'] }, () => null);
      setNotice(l10n('exobiologySettings.message.cacheCleared'));
    } catch (e) {
      setError(localizedErrorText(i18n, e));
    } finally {
      setBusy(false);
    }
  }
  const reportStatus = (data: NonNullable<typeof community.data>) => {
    const values = {
      count: communityBodies(data).length,
      // WHY: the provider's own caveat is English text from the desktop backend.
      warning: data.warning || l10n('exobiologySettings.text.communityWarning'),
    };
    return data.classification === 'CACHED'
      ? l10n('exobiologySettings.text.canonnCached', values)
      : l10n('exobiologySettings.text.canonnLoaded', values);
  };
  return (
    <div className="ex-intelligence-settings">
      <h3>{l10n('exobiologySettings.heading.exobiologyIntelligence')}</h3>
      <Note>{l10n('exobiologySettings.text.preferencesApplyCommander')}</Note>
      {entriesOf({
        enabled: l10n('exobiologySettings.label.enabled'),
        community: l10n('exobiologySettings.label.community'),
        predictions: l10n('exobiologySettings.label.predictions'),
        autoRefresh: l10n('exobiologySettings.label.autoRefresh'),
      }).map(([key, label]) => (
        <label className="ex-checkbox" key={key}>
          <input
            type="checkbox"
            checked={prefs[key]}
            onChange={(e) => update({ [key]: e.target.checked })}
          />
          {label}
        </label>
      ))}
      <label>
        {l10n('exobiologySettings.text.minimumExobiologyNotification')}
        <input
          aria-label={l10n('exobiologySettings.accessible.minimumExobiologyNotification')}
          type="number"
          min="0"
          max="1000000000"
          step="1000000"
          value={prefs.minimumValue}
          onChange={(e) =>
            e.target.value !== '' && update({ minimumValue: Number(e.target.value) })
          }
        />
      </label>
      <label className="ex-checkbox">
        <input
          type="checkbox"
          disabled={busy || consent.loading || !desktop}
          checked={consent.enabled}
          onChange={(e) => void provider(e.target.checked)}
        />
        {l10n('exobiologySettings.text.allowCanonnRead')}
      </label>
      <Note>{l10n('exobiologySettings.text.offByDefault')}</Note>
      <div className="ex-community-controls">
        <p className="ex-community-status" role="status">
          {community.loading
            ? l10n('exobiologySettings.text.loadingCanonnReports')
            : community.data
              ? reportStatus(community.data)
              : community.message
                ? l10n(community.message)
                : l10n('exobiologySettings.text.noCommunityReports')}
        </p>
        {community.error && <p role="alert">{community.error}</p>}
        <button
          disabled={!community.allowed || community.loading}
          onClick={() => void community.refresh()}
        >
          {l10n('exobiologySettings.action.refreshCommunityData')}
        </button>
      </div>
      <button disabled={busy || !desktop} onClick={() => void clear()}>
        {l10n('exobiologySettings.action.clearExobiologyCommunity')}
      </button>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
