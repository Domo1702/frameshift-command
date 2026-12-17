import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { command, desktop } from '../lib/bridge';
import { isOneOf } from '../lib/closed-sets';
import type { ArchiveProfile } from '../lib/generated/ArchiveProfile';
import type { ArchiveScope } from '../lib/generated/ArchiveScope';
import type { JournalSettings } from '../lib/generated/JournalSettings';
import type { JournalSettingsChange } from '../lib/generated/JournalSettingsChange';
import { localizedErrorText } from '../lib/localized-text';
import type { Snapshot } from '../lib/types';
import { Button } from './ui/button';

const profiles = ['Eco', 'Balanced', 'Performance'] as const satisfies readonly ArchiveProfile[];
const scopes = [
  'All',
  'Last12Months',
  'Last30Days',
  'CurrentSession',
] as const satisfies readonly ArchiveScope[];
const queryKey = ['journal-settings'] as const;

export function JournalPerformanceSettings({
  connection,
}: {
  connection?: Snapshot['connection'];
}) {
  const { t, i18n } = useTranslation(['settings', 'navigation']);
  const id = useId();
  const client = useQueryClient();
  const query = useQuery({
    queryKey,
    queryFn: () => command<JournalSettings>('get_journal_settings'),
    enabled: desktop,
    staleTime: Infinity,
  });
  const update = useMutation({
    mutationFn: (change: JournalSettingsChange) =>
      command<JournalSettings>('update_journal_settings', { change }),
    onSuccess: (saved) => client.setQueryData(queryKey, saved),
  });
  if (!desktop) return <p>{t('journalPerformance.desktopOnly')}</p>;
  if (query.isError) {
    return (
      <>
        <p role="alert">
          {t('journalPerformance.loadFailed')} {localizedErrorText(i18n, query.error)}
        </p>
        <Button variant="outline" onClick={() => void query.refetch()}>
          {t('journalPerformance.retryLoad')}
        </Button>
      </>
    );
  }
  const settings = query.data;
  if (!settings) return <p role="status">{t('journalPerformance.loading')}</p>;
  const archive = connection?.archive;
  const active = archive !== undefined && connection?.status !== 'Simulated';
  const paused = archive?.phase === 'Paused' || settings.paused;
  const canRetry = archive?.phase === 'Degraded' || archive?.phase === 'Failed';
  const pendingAction = update.variables?.action;
  const waitingForWorker =
    update.isSuccess &&
    ((pendingAction === 'Pause' && archive?.phase !== 'Paused') ||
      (pendingAction === 'Resume' && archive?.phase === 'Paused'));
  const configure = (values: Partial<JournalSettings>) =>
    update.mutate({
      action: 'Configure',
      profile: values.profile ?? settings.profile,
      scope: values.scope ?? settings.scope,
      auto_resume: values.auto_resume ?? settings.auto_resume,
    });

  return (
    <>
      <label className="settings-control-row">
        {t('journalPerformance.profile')}
        <select
          aria-describedby={`${id}-profile`}
          value={settings.profile}
          disabled={update.isPending}
          onChange={(event) => {
            if (isOneOf(profiles, event.target.value)) configure({ profile: event.target.value });
          }}
        >
          {profiles.map((profile) => (
            <option key={profile} value={profile}>
              {t(`journalPerformance.profiles.${profile}`)}
            </option>
          ))}
        </select>
      </label>
      <p className="subtle" id={`${id}-profile`}>
        {t(`journalPerformance.profileHints.${settings.profile}`)}
      </p>
      <label className="settings-control-row">
        {t('journalPerformance.scope')}
        <select
          aria-describedby={`${id}-scope`}
          value={settings.scope}
          disabled={update.isPending}
          onChange={(event) => {
            if (isOneOf(scopes, event.target.value)) configure({ scope: event.target.value });
          }}
        >
          {scopes.map((scope) => (
            <option key={scope} value={scope}>
              {t(`navigation:journalSync.scopes.${scope}`)}
            </option>
          ))}
        </select>
      </label>
      <p className="subtle" id={`${id}-scope`}>
        {t(`journalPerformance.scopeHints.${settings.scope}`)}
      </p>
      {(settings.scope === 'Last12Months' || settings.scope === 'Last30Days') && (
        <p className="subtle">{t('journalPerformance.dateContext')}</p>
      )}
      <p className="subtle">{t('journalPerformance.retainHistory')}</p>
      <label className="settings-control-row">
        {t('journalPerformance.autoResume')}
        <input
          type="checkbox"
          aria-describedby={`${id}-resume`}
          checked={settings.auto_resume}
          disabled={update.isPending}
          onChange={(event) => configure({ auto_resume: event.target.checked })}
        />
      </label>
      <p className="subtle" id={`${id}-resume`}>
        {t('journalPerformance.autoResumeHint')}
      </p>
      <div className="button-row">
        <Button
          variant="outline"
          disabled={!active || update.isPending || waitingForWorker}
          onClick={() => update.mutate({ action: paused ? 'Resume' : 'Pause' })}
        >
          {t(paused ? 'journalPerformance.resume' : 'journalPerformance.pause')}
        </Button>
        {canRetry && !paused && (
          <Button
            variant="outline"
            disabled={!active || update.isPending}
            onClick={() => update.mutate({ action: 'Retry' })}
          >
            {t('journalPerformance.retry')}
          </Button>
        )}
      </div>
      {archive && (
        <p role="status">
          {waitingForWorker
            ? t('journalPerformance.applying')
            : t(`navigation:journalSync.archive.${archive.phase}`)}
        </p>
      )}
      {!active && <p className="subtle">{t('journalPerformance.connectFirst')}</p>}
      <p className="subtle">{t('journalPerformance.livePriority')}</p>
      {archive?.error && <p className="error-line">{archive.error}</p>}
      {update.isError && (
        <p role="alert">
          {t('journalPerformance.saveFailed')} {localizedErrorText(i18n, update.error)}
        </p>
      )}
    </>
  );
}
