import { useSyncExternalStore } from 'react';
import { Download, RefreshCw, X } from 'lucide-react';
import { appUpdates } from '../lib/updates';
import { previewBuild } from '../lib/build-info';
import { Button } from './ui/button';
import { Panel } from './ui/panel';

function useUpdates() {
  return useSyncExternalStore(appUpdates.subscribe, appUpdates.getSnapshot);
}
function Progress() {
  const state = useUpdates();
  if (state.phase !== 'downloading' && state.phase !== 'installing') return null;
  const percent = state.total
    ? Math.min(100, Math.round((state.downloaded / state.total) * 100))
    : undefined;
  return (
    <div className="update-progress" role="status">
      <span>
        {state.phase === 'installing'
          ? 'Installing update… The app will close and reopen.'
          : `Downloading update… ${percent == null ? `${(state.downloaded / 1_000_000).toFixed(1)} MB` : `${percent}%`}`}
      </span>
      <progress aria-label="Update download progress" max={100} value={percent} />
    </div>
  );
}
export function UpdateBanner() {
  const state = useUpdates();
  if (!state.available || state.dismissed) return null;
  const busy = ['checking', 'downloading', 'installing'].includes(state.phase);
  return (
    <section className="app-update-banner" aria-label="App update" aria-live="polite">
      <Download size={22} aria-hidden="true" />
      <div className="update-copy">
        <strong>Update available — v{state.available.version}</strong>
        <span>Your settings and journal data are kept.</span>
        {state.available.notes && (
          <details>
            <summary>What’s new</summary>
            <p className="release-notes">{state.available.notes}</p>
          </details>
        )}
        {state.error && <p role="alert">Update could not complete: {state.error}</p>}
        <Progress />
      </div>
      <div className="update-actions">
        <Button disabled={busy} onClick={() => void appUpdates.install()}>
          <Download size={16} />
          {state.phase === 'error' ? 'Retry update' : 'Update now'}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Remind me later"
          disabled={busy}
          onClick={() => appUpdates.dismiss()}
        >
          <X size={18} />
        </Button>
      </div>
    </section>
  );
}
export function UpdateSettings() {
  const state = useUpdates();
  const busy = ['checking', 'downloading', 'installing'].includes(state.phase);
  return (
    <Panel title="Application Updates" icon={Download}>
      <p className="subtle">
        {previewBuild
          ? 'This private test build uses separate app storage. Install later previews separately.'
          : 'Checks on startup and every six hours. Installation starts when you choose Update now.'}
      </p>
      <label className="check">
        <input
          type="checkbox"
          disabled={!appUpdates.supported}
          checked={appUpdates.supported && state.automatic}
          onChange={(event) => appUpdates.setAutomatic(event.target.checked)}
        />
        Automatically check for updates
      </label>
      <div className="button-row">
        <Button
          variant="outline"
          disabled={!appUpdates.supported || busy}
          onClick={() => void appUpdates.check(true)}
        >
          <RefreshCw size={16} />
          {state.phase === 'checking' ? 'Checking…' : 'Check for updates'}
        </Button>
        {state.available && (
          <Button disabled={busy} onClick={() => void appUpdates.install()}>
            Update now — v{state.available.version}
          </Button>
        )}
      </div>
      <p role="status" className="subtle">
        {!appUpdates.supported
          ? previewBuild
            ? 'Private preview: automatic updates and update installation are disabled.'
            : 'Updates are available in the installed Windows app.'
          : state.phase === 'current'
            ? 'You’re up to date.'
            : state.available
              ? `Version ${state.available.version} is available.`
              : 'No update check completed yet.'}
      </p>
      {state.checkedAt && (
        <p className="subtle">Last checked: {new Date(state.checkedAt).toLocaleString()}</p>
      )}
      {state.error && (
        <p className="error-line" role="alert">
          Could not check or install the update. {state.error} You can retry when connected.
        </p>
      )}
      <Progress />
    </Panel>
  );
}
