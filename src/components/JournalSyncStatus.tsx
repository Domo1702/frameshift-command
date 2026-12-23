import { ChevronDown } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatters } from '../localization/formatters';
import { englishLocale, isLocale } from '../localization/locale-registry';
import type { Snapshot } from '../lib/types';
import './journal-sync.css';

const currentModules = ['dashboard', 'navigation', 'combatOperations'] as const;
const historyModules = [
  'shipsBuilds',
  'materials',
  'engineering',
  'missions',
  'explorer',
  'powerplay',
  'fleetCarrier',
] as const;

export function JournalSyncStatus({
  connection,
  starting,
  failed,
  hasCommander,
  followingLive,
}: {
  connection?: Snapshot['connection'] | undefined;
  starting: boolean;
  failed: boolean;
  hasCommander: boolean;
  followingLive: boolean;
}) {
  const { t, i18n } = useTranslation('navigation');
  const language = i18n.resolvedLanguage;
  const format = formatters(isLocale(language) ? language : englishLocale);
  const archive = connection?.archive;
  const watching = connection?.status === 'Watching';
  const live = failed
    ? 'unavailable'
    : starting || connection?.status === 'Importing'
      ? 'initializing'
      : watching
        ? connection.live_idle
          ? 'idle'
          : 'connected'
        : connection?.status === 'Simulated'
          ? 'simulated'
          : 'unavailable';
  const liveLabel =
    !failed && connection?.status === 'Browser preview'
      ? t('app.text.browserConnectionPreview')
      : t(`journalSync.live.${live}`);
  const current = !hasCommander ? 'unavailable' : watching && followingLive ? 'current' : 'cached';
  let history: 'unavailable' | 'cached' | 'partial' | 'complete' = hasCommander
    ? 'cached'
    : 'unavailable';
  if (hasCommander && followingLive && archive?.projected) {
    if (archive.failed_files > 0) history = 'partial';
    else if (!archive.targeted && archive.examined > 0) history = 'complete';
  }
  const from = archive?.from_utc;
  const scopeStart =
    from &&
    (archive.scope === 'CurrentSession'
      ? `${format.date(from, 'UTC')} ${format.time(from, 'UTC')}`
      : format.date(from, 'UTC'));
  return (
    <details className="journal-sync">
      <summary>
        <span className="journal-sync-phases" role="status" aria-atomic="true">
          <span className={`connection-state${watching ? ' live' : ''}`}>
            <i aria-hidden="true" />
            {liveLabel}
          </span>
          {archive && <span>{t(`journalSync.archive.${archive.phase}`)}</span>}
        </span>
        <span className="journal-sync-label">
          {t('journalSync.details')}
          <ChevronDown size={14} aria-hidden="true" />
        </span>
      </summary>
      <div className="journal-sync-details">
        <dl>
          <dt>{t('journalSync.lastLive')}</dt>
          <dd>
            {connection?.last_sync
              ? format.timestamp(connection.last_sync)
              : t('journalSync.noSync')}
          </dd>
          {connection?.directory && (
            <>
              <dt>{t('journalSync.source')}</dt>
              <dd>{connection.directory}</dd>
            </>
          )}
          {archive && (
            <>
              <dt>{t('journalSync.scope')}</dt>
              <dd>
                {t(`journalSync.scopes.${archive.scope}`)}
                {scopeStart && ` · ${t('journalSync.fromUtc', { date: scopeStart })}`}
              </dd>
              <dt>{t('journalSync.lastArchive')}</dt>
              <dd>
                {archive.last_success
                  ? format.timestamp(archive.last_success)
                  : t('journalSync.noSync')}
              </dd>
              <dt>{t(archive.targeted ? 'journalSync.retryFiles' : 'journalSync.discovered')}</dt>
              <dd>{format.integer(archive.discovered)}</dd>
              <dt>{t('journalSync.examined')}</dt>
              <dd>{format.integer(archive.examined)}</dd>
              <dt>{t('journalSync.committed')}</dt>
              <dd>{format.integer(archive.committed_bytes)}</dd>
              {archive.bytes_per_second > 0 && (
                <>
                  <dt>{t('journalSync.rate')}</dt>
                  <dd>{format.integer(archive.bytes_per_second)}</dd>
                </>
              )}
              {archive.failed_files > 0 && (
                <>
                  <dt>{t('journalSync.failedFiles')}</dt>
                  <dd>{format.integer(archive.failed_files)}</dd>
                </>
              )}
            </>
          )}
        </dl>
        {archive?.error && <p className="error-line">{archive.error}</p>}
        <section>
          <h2>{t('journalSync.readiness')}</h2>
          <dl>
            {currentModules.map((module) => (
              <div key={module}>
                <dt>{t(`pages.${module}`)}</dt>
                <dd>{t(`journalSync.readinessStates.${current}`)}</dd>
              </div>
            ))}
            {historyModules.map((module) => (
              <div key={module}>
                <dt>{t(`pages.${module}`)}</dt>
                <dd>{t(`journalSync.readinessStates.${history}`)}</dd>
              </div>
            ))}
          </dl>
          <p>{t('journalSync.coverage')}</p>
        </section>
      </div>
    </details>
  );
}
