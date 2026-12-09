import { useTranslation } from 'react-i18next';
import { useDisplayFormat } from '../localization/use-display-format';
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
  const { t: l10n } = useTranslation('settings');
  const state = useUpdates();
  if (state.phase !== 'downloading' && state.phase !== 'installing') return null;
  const percent = state.total
    ? Math.min(100, Math.round((state.downloaded / state.total) * 100))
    : undefined;
  return (
    <div className="update-progress" role="status">
      <span>
        {state.phase === 'installing'
          ? l10n('progress.text.installingUpdateApp')
          : l10n('progress.text.downloadingUpdate', {
              value:
                percent == null ? `${(state.downloaded / 1_000_000).toFixed(1)} MB` : `${percent}%`,
            })}
      </span>
      <progress
        aria-label={l10n('progress.accessible.updateDownloadProgress')}
        max={100}
        value={percent}
      />
    </div>
  );
}
export function UpdateBanner() {
  const { t: l10n } = useTranslation('settings');
  const state = useUpdates();
  if (!state.available || state.dismissed) return null;
  const busy = ['checking', 'downloading', 'installing'].includes(state.phase);
  return (
    <section
      className="app-update-banner"
      aria-label={l10n('updateBanner.accessible.appUpdate')}
      aria-live="polite"
    >
      <Download size={22} aria-hidden="true" />
      <div className="update-copy">
        <strong>
          {l10n('updateBanner.message.updateAvailableV', { version: state.available.version })}
        </strong>
        <span>{l10n('updateBanner.text.settingsJournalData')}</span>
        {state.available.notes && (
          <details>
            <summary>{l10n('updateBanner.text.whatSNew')}</summary>
            <p className="release-notes">{state.available.notes}</p>
          </details>
        )}
        {state.error && (
          <p role="alert">{l10n('updateBanner.message.updateCouldNot', { error: state.error })}</p>
        )}
        <Progress />
      </div>
      <div className="update-actions">
        <Button disabled={busy} onClick={() => void appUpdates.install()}>
          <Download size={16} />
          {state.phase === 'error'
            ? l10n('updateBanner.action.retryUpdate')
            : l10n('updateBanner.action.updateNow')}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label={l10n('updateBanner.accessible.remindMeLater')}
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
  const { t: l10n } = useTranslation('settings');
  const format = useDisplayFormat();
  const state = useUpdates();
  const busy = ['checking', 'downloading', 'installing'].includes(state.phase);
  return (
    <Panel title={l10n('updateSettings.title.applicationUpdates')} icon={Download}>
      <p className="subtle">
        {previewBuild
          ? l10n('updateSettings.text.privateTestBuild')
          : l10n('updateSettings.text.checksStartupEvery')}
      </p>
      <label className="check">
        <input
          type="checkbox"
          disabled={!appUpdates.supported}
          checked={appUpdates.supported && state.automatic}
          onChange={(event) => appUpdates.setAutomatic(event.target.checked)}
        />
        {l10n('updateSettings.text.automaticallyCheckFor')}
      </label>
      <div className="button-row">
        <Button
          variant="outline"
          disabled={!appUpdates.supported || busy}
          onClick={() => void appUpdates.check(true)}
        >
          <RefreshCw size={16} />
          {state.phase === 'checking'
            ? l10n('updateSettings.action.checking')
            : l10n('updateSettings.action.checkForUpdates')}
        </Button>
        {state.available && (
          <Button disabled={busy} onClick={() => void appUpdates.install()}>
            {l10n('updateSettings.message.updateNowV', { version: state.available.version })}
          </Button>
        )}
      </div>
      <p role="status" className="subtle">
        {!appUpdates.supported
          ? previewBuild
            ? l10n('updateSettings.text.privatePreviewAutomatic')
            : l10n('updateSettings.text.updatesAvailableInstalled')
          : state.phase === 'current'
            ? l10n('updateSettings.text.reUpDate')
            : state.available
              ? l10n('updateSettings.text.versionAvailable', { version: state.available.version })
              : l10n('updateSettings.text.noUpdateCheck')}
      </p>
      {state.checkedAt && (
        <p className="subtle">
          {l10n('updateSettings.message.lastChecked', {
            value: format.timestamp(state.checkedAt),
          })}
        </p>
      )}
      {state.error && (
        <p className="error-line" role="alert">
          {l10n('updateSettings.message.couldNotCheck', { error: state.error })}
        </p>
      )}
      <Progress />
    </Panel>
  );
}
