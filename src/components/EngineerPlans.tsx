import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { Pin } from 'lucide-react';
import {
  engineerReferences,
  engineerKey,
  engineerRankCheck,
  engineerReferenceSource,
  engineerReferenceVersion,
} from '../lib/engineers';
import type { Commander } from '../lib/types';
import { Panel } from './ui/panel';
import { SearchInput } from './Inventory';
import { EngineerPortrait } from './EngineerPortrait';
import { EngineerDistance } from './EngineerDistance';
import { groupEngineers } from '../lib/engineer-distances';
import { EngineerServices, EngineerPinnedBlueprint } from './EngineerServices';
import { useEngineeringCopy } from '../lib/use-engineering-copy';
import { conditionCopy, referenceCopy } from '../lib/engineer-planner';
import type { EngineerPins } from '../lib/use-engineer-pins';
import { engineerServices } from '../lib/engineer-services';
export function EngineerPlans({
  c,
  records,
}: {
  c?: Commander | undefined;
  records: EngineerPins;
}) {
  const { t: l10n } = useTranslation('engineering');
  const copy = useEngineeringCopy();
  const [query, setQuery] = useState('');
  return (
    <Panel title={l10n('engineerPlans.title.engineerLocationsBlueprints')} icon={Pin}>
      <SearchInput
        value={query}
        onChange={setQuery}
        placeholder={l10n('engineerPlans.placeholder.searchEngineerSystem')}
      />
      <p className="subtle">
        {l10n('engineerPlans.text.reference')}
        {engineerReferenceVersion} ·{' '}
        <a href={engineerReferenceSource} target="_blank" rel="noreferrer">
          {l10n('engineerPlans.text.inaraEngineerRequirements')}
        </a>
        {l10n('engineerPlans.text.referralGradesGenerally')}
      </p>
      <div className="engineer-distance-groups">
        {groupEngineers(
          c,
          engineerReferences.filter((r) =>
            [...Object.values(r), ...engineerServices(r.name).map((s) => s.name)]
              .join(' ')
              .toLowerCase()
              .includes(query.toLowerCase()),
          ),
          (r) => r.name,
        ).map((group) => (
          <section
            className="engineer-distance-group"
            key={group.label}
            aria-label={l10n('engineerPlans.accessible.locations', {
              label: l10n(`engineerDistance.band.${group.band}`),
            })}
          >
            <h3 className="engineer-group-heading">
              {l10n(`engineerDistance.band.${group.band}`)}
            </h3>
            <div className="engineer-grid">
              {group.rows.map(({ item: r, distance, system }) => {
                const observed = Object.values(c?.engineers ?? {}).find(
                  (e) => engineerKey(e.Engineer) === engineerKey(r.name),
                );
                const rank = engineerRankCheck(c, r);
                return (
                  <article
                    className="engineer-card"
                    key={r.name}
                    aria-label={l10n('engineerPlans.accessible.referenceFor', {
                      name: String(r.name),
                    })}
                  >
                    <div className="engineer-card-top">
                      <EngineerPortrait name={r.name} />
                      <div>
                        <h3>{r.name}</h3>
                        <EngineerDistance distance={distance} system={system} />
                        <span className={observed?.Progress === 'Unlocked' ? 'cyan' : 'orange'}>
                          {observed?.Progress
                            ? copy.progress(observed.Progress)
                            : l10n('engineerPlans.text.accessUnknown')}
                          {observed?.Rank != null ? ` · G${observed.Rank}` : ''}
                        </span>
                      </div>
                    </div>
                    <EngineerServices name={r.name} />
                    <EngineerPinnedBlueprint name={r.name} records={records} reference />
                    <p>
                      <strong>{r.base}</strong> · {r.system}
                    </p>
                    <div className="eyebrow">{l10n('engineerPlans.text.meetingDiscovery')}</div>
                    <p className="muted">{copy.text(referenceCopy(r.meeting))}</p>
                    <div className="eyebrow">{l10n('engineerPlans.text.unlockRequirement')}</div>
                    <p className="muted">{copy.text(conditionCopy(r.unlock))}</p>
                    {r.referral && (
                      <>
                        <div className="eyebrow">
                          {l10n('engineerPlans.text.referralAnotherEngineer')}
                        </div>
                        <p className="muted">{copy.text(conditionCopy(r.referral))}</p>
                      </>
                    )}
                    {r.rank && (
                      <p className={rank === true ? 'cyan' : 'muted'}>
                        {l10n('engineerPlans.text.rankRequirement')}{' '}
                        {rank == null
                          ? l10n('engineerPlans.text.notRecorded')
                          : rank
                            ? l10n('engineerPlans.text.recordedRankMeets')
                            : l10n('engineerPlans.text.recordedRankBelow')}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </Panel>
  );
}
