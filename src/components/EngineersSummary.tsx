import type { Commander, JournalRecord } from '../lib/types';
import { EngineerPortrait } from './EngineerPortrait';
import { EngineerDistance } from './EngineerDistance';
import { groupEngineers } from '../lib/engineer-distances';
import { EngineerRequirements } from './EngineerRequirements';
import { engineerSpecialties } from '../lib/engineers';
import { Empty } from './records';
export function EngineersSummary({ c, compact = false }: { c?: Commander; compact?: boolean }) {
  const engineers = Object.values(c?.engineers ?? {});
  if (!engineers.length) return <Empty text="No engineer progress recorded" />;
  const groups = groupEngineers(c, engineers, (e) => e.Engineer);
  if (compact)
    return (
      <div
        className="engineer-summary engineer-summary-compact"
        role="region"
        aria-label="Nearby engineers"
        tabIndex={0}
      >
        {groups.flatMap((group) =>
          group.rows.map(({ item, distance, system }) => (
            <EngineerSummaryEntry
              key={item.EngineerID ?? item.Engineer}
              e={item}
              distance={distance}
              system={system}
              band={group.label}
            />
          )),
        )}
      </div>
    );
  return (
    <div className="engineer-summary">
      {groups.map((group) => (
        <section className="engineer-distance-group" key={group.label} aria-label={group.label}>
          <h3 className="engineer-group-heading">{group.label}</h3>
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
  e: JournalRecord;
  distance: number | null;
  system: string | undefined;
  band?: string;
}) {
  return (
    <article className="engineer-summary-entry" aria-label={`Dashboard engineer ${e.Engineer}`}>
      <div className="engineer-summary-heading">
        <EngineerPortrait name={e.Engineer} />
        <div className="engineer-summary-name">
          <strong>{e.Engineer}</strong>
          <small title={`Access grade ${e.Rank ?? 'unknown'}`}>
            {engineerSpecialties(e.Engineer) || `Access grade ${e.Rank ?? 'unknown'}`}
          </small>
          <EngineerDistance distance={distance} system={system} />
          {band && <small className="engineer-summary-band">{band}</small>}
          <span className={`evidence ${e.Progress === 'Unlocked' ? 'confirmed' : ''}`}>
            {e.Progress}
          </span>
        </div>
      </div>
      {e.Progress === 'Invited' && (
        <details className="dashboard-engineer-unlock">
          <summary>Unlock requirements</summary>
          <EngineerRequirements name={e.Engineer} compact />
        </details>
      )}
    </article>
  );
}
