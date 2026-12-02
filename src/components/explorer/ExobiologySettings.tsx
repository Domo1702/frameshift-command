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

const entriesOf = <T extends object>(labels: T) =>
  keysOf(labels).map((key) => [key, labels[key]] as const);

export function ExobiologySettings({
  commander,
  replay,
}: {
  commander?: Commander;
  replay?: boolean;
}) {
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
    void loadExplorerWorkspace(scope).catch((e) => setError(String(e)));
  }, [scope]);
  function update(patch: Partial<IntelligencePreferences>) {
    useExplorerWorkspace
      .getState()
      .update(scope, { intelligence: intelligencePreferences({ ...prefs, ...patch }) });
    void saveExplorerWorkspace(scope).catch((e) => setError(String(e)));
  }
  async function provider(enabled: boolean) {
    setBusy(true);
    setError('');
    try {
      await consent.set(enabled);
    } catch (e) {
      setError(String(e));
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
      setNotice('Canonn cache cleared. Local journal observations are retained.');
    } catch (e) {
      setError(String(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="ex-intelligence-settings">
      <h3>Exobiology Intelligence</h3>
      <Note>
        Preferences apply to this Commander and mode. Journal scans always remain available.
      </Note>
      {entriesOf({
        enabled: 'Enable exobiology intelligence',
        community: 'Include community reports',
        predictions: 'Environmental predictions',
        autoRefresh: 'Automatically refresh community data on arrival',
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
        Minimum exobiology notification base value (Cr)
        <input
          aria-label="Minimum exobiology notification value"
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
        Allow Canonn read-only system lookups
      </label>
      <Note>
        Off by default. Sends the current system name or address to Canonn. No Commander name,
        journal upload or credentials. Sightings are community reports; physical properties come
        from Spansh via Canonn. Six-hour cache, bounded requests and offline fallback.
      </Note>
      <div className="ex-community-controls">
        <p className="ex-community-status" role="status">
          {community.loading
            ? 'Loading Canonn reports…'
            : community.data
              ? `Canonn ${community.data.classification === 'CACHED' ? 'cached reports' : 'reports loaded'} · ${communityBodies(community.data).length} bodies · ${community.data.warning || 'Community sightings; not personal discoveries.'}`
              : community.message || 'No community reports loaded.'}
        </p>
        {community.error && <p role="alert">{community.error}</p>}
        <button
          disabled={!community.allowed || community.loading}
          onClick={() => void community.refresh()}
        >
          Refresh community data
        </button>
      </div>
      <button disabled={busy || !desktop} onClick={() => void clear()}>
        Clear exobiology community cache
      </button>
      {notice && <p role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
