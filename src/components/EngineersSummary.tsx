import { useTranslation } from 'react-i18next';
import type { Commander, Engineer } from '../lib/types';
import { EngineerPortrait } from './EngineerPortrait';
import { EngineerDistance } from './EngineerDistance';
import { groupEngineers } from '../lib/engineer-distances';
import { EngineerRequirements } from './EngineerRequirements';
import { engineerSpecialtyCodes } from '../lib/engineers';
import { useEngineeringCopy } from '../lib/use-engineering-copy';
import { Empty } from './records';
export function EngineersSummary({
  c,
  compact = false,
}: {
  c?: Commander | undefined;
  compact?: boolean;
}) {
  const { t: l10n } = useTranslation('engineering');
  const engineers = Object.values(c?.engineers ?? {});
  if (!engineers.length) return <Empty text="No engineer progress recorded" />;
  const groups = groupEngineers(c, engineers, (e) => e.Engineer);
  if (compact)
    return (
      <div
        className="engineer-summary engineer-summary-compact"
        role="region"
        aria-label={l10n('engineersSummary.accessible.nearbyEngineers')}
        tabIndex={0}
      >
        {groups.flatMap((group) =>
          group.rows.map(({ item, distance, system }) => (
            <EngineerSummaryEntry
              key={item.EngineerID ?? item.Engineer}
              e={item}
              distance={distance}
              system={system}
              band={l10n(`engineerDistance.band.${group.band}`)}
            />
          )),
        )}
      </div>
    );
  return (
    <div className="engineer-summary">
      {groups.map((group) => (
        <section
          className="engineer-distance-group"
          key={group.label}
          aria-label={l10n(`engineerDistance.band.${group.band}`)}
        >
          <h3 className="engineer-group-heading">{l10n(`engineerDistance.band.${group.band}`)}</h3>
          {group.rows.map(({ item, distance, system }) => (
            <EngineerSummaryEntry
              key={item.EngineerID ?? item.Engineer}
              e={item}
              distance={distance}
              system={system}
            />
          ))}
        </section>
      ))}
    </div>
  );
}

function EngineerSummaryEntry({
  e,
  distance,
  system,
  band,
}: {
  e: Engineer;
  distance: number | null;
  system: string | undefined;
  band?: string;
}) {
  const { t: l10n } = useTranslation(['engineering', 'common']);
  const copy = useEngineeringCopy();
  const rank = e.Rank ?? l10n('common:status.unknown');
  return (
    <article
      className="engineer-summary-entry"
      aria-label={l10n('engineerSummaryEntry.accessible.dashboardEngineer', {
        Engineer: e.Engineer,
      })}
    >
      <div className="engineer-summary-heading">
        <EngineerPortrait name={e.Engineer} />
        <div className="engineer-summary-name">
          <strong>{e.Engineer}</strong>
          <small title={l10n('engineerSummaryEntry.title.accessGrade', { value: rank })}>
            {engineerSpecialtyCodes(e.Engineer)
              .map((code) => l10n(`engineerReference.specialty.${code}`))
              .join(', ') || l10n('engineerSummaryEntry.text.accessGrade', { value: rank })}
          </small>
          <EngineerDistance distance={distance} system={system} />
          {band && <small className="engineer-summary-band">{band}</small>}
          <span className={`evidence ${e.Progress === 'Unlocked' ? 'confirmed' : ''}`}>
            {e.Progress && copy.progress(e.Progress)}
          </span>
        </div>
      </div>
      {e.Progress === 'Invited' && (
        <details className="dashboard-engineer-unlock">
          <summary>{l10n('engineerSummaryEntry.text.unlockRequirements')}</summary>
          <EngineerRequirements name={e.Engineer} compact />
        </details>
      )}
    </article>
  );
}
