import { useTranslation } from 'react-i18next';
import { ArrowRight, ClipboardList, Clock } from 'lucide-react';
import type { Commander } from '../lib/types';
import { formatNumber, formatTime, formatTransferTime } from '../lib/utils';
import { useApp } from '../lib/store';
import { missionNameText } from '../lib/mission-names';
import { Empty } from './records';
import { useNow } from '../lib/use-now';

export function DashboardMissions({ c }: { c?: Commander }) {
  const { t: l10n, i18n } = useTranslation('dashboard');
  const now = useNow();
  const navigate = useApp((s) => s.setPage);
  const missions = Object.values(c?.missions ?? {}).filter((m) => m.status === 'Active');
  return (
    <>
      {missions.length ? (
        <div
          className="dashboard-mission-list"
          role="list"
          aria-label={l10n('dashboardMissions.accessible.activeMissions')}
        >
          {missions.map((mission, index) => {
            const expiry = typeof mission.Expiry === 'string' ? Date.parse(mission.Expiry) : NaN;
            const expired = Number.isFinite(expiry) && expiry <= now;
            const time = !Number.isFinite(expiry)
              ? l10n('opsTerms.mission.deadlineUnknown')
              : expired
                ? l10n('opsTerms.mission.deadlineElapsed')
                : l10n('opsTerms.mission.remaining', {
                    time: formatTransferTime((expiry - now) / 1000),
                  });
            return (
              <article
                className="dashboard-mission-row"
                role="listitem"
                key={mission.MissionID ?? index}
              >
                <ClipboardList size={20} aria-hidden="true" />
                <div className="dashboard-mission-name">
                  <strong>
                    {missionNameText(i18n, mission) || l10n('dashboardMissions.text.mission')}
                  </strong>
                  <span>
                    {[mission.DestinationSystem, mission.DestinationStation]
                      .filter(Boolean)
                      .join(' · ') || l10n('dashboardMissions.text.destinationUnknown')}
                  </span>
                </div>
                <div className="dashboard-mission-reward">
                  <strong>
                    {typeof mission.Reward === 'number' && Number.isFinite(mission.Reward)
                      ? l10n('dashboardMissions.text.cr', { value: formatNumber(mission.Reward) })
                      : l10n('dashboardMissions.text.rewardUnknown')}
                  </strong>
                  <span
                    className={expired ? 'mission-deadline-elapsed' : ''}
                    title={Number.isFinite(expiry) ? formatTime(mission.Expiry) : undefined}
                  >
                    <Clock size={13} aria-hidden="true" />
                    {time}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <Empty
          text={l10n('opsTerms.mission.noMissions')}
          detail={l10n('opsTerms.mission.noMissionsDetail')}
        />
      )}
      <button className="command-widget-link" onClick={() => navigate('Missions')}>
        {l10n('dashboardMissions.action.openMissions')}
        <ArrowRight size={14} />
      </button>
    </>
  );
}
