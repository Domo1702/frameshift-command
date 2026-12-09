import { useTranslation } from 'react-i18next';
import { ArrowRight, ClipboardList, Clock } from 'lucide-react';
import type { Commander } from '../lib/types';
import { formatNumber, formatTime, formatTransferTime } from '../lib/utils';
import { useApp } from '../lib/store';
import { Empty, useNow } from './records';

/** The journal's mission families (`Mission_Massacre_Conflict_name`), by the word after `Mission_`. */
const missionTypes = [
  ['massacre', 'massacre'],
  ['assassinate', 'assassination'],
  ['courier', 'courier'],
  ['delivery', 'delivery'],
  ['collect', 'collect'],
  ['mining', 'mining'],
  ['salvage', 'salvage'],
  ['passenger', 'passenger'],
  ['sightseeing', 'passenger'],
  ['longdistanceexpedition', 'passenger'],
  ['altruism', 'donation'],
  ['rescue', 'rescue'],
  ['scan', 'scan'],
  ['onfoot', 'onFoot'],
] as const;
/** A mission's type, when the journal gives no readable name: never the mission symbol itself. */
function missionType(name: unknown) {
  if (typeof name !== 'string') return undefined;
  const family = /^\$?Mission_([A-Za-z]+)/i.exec(name)?.[1]?.toLowerCase();
  return family ? missionTypes.find(([prefix]) => family.startsWith(prefix))?.[1] : undefined;
}

export function DashboardMissions({ c }: { c?: Commander }) {
  const { t: l10n } = useTranslation('dashboard');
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
            const type = missionType(mission.Name);
            return (
              <article
                className="dashboard-mission-row"
                role="listitem"
                key={mission.MissionID ?? index}
              >
                <ClipboardList size={20} aria-hidden="true" />
                <div className="dashboard-mission-name">
                  <strong>
                    {mission.LocalisedName ||
                      (type
                        ? l10n(`opsTerms.missionType.${type}`)
                        : l10n('dashboardMissions.text.mission'))}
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
