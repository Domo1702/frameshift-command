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
import type { EngineerPins } from '../lib/use-engineer-pins';
import { engineerServices } from '../lib/engineer-services';
export function EngineerPlans({ c, records }: { c?: Commander; records: EngineerPins }) {
  const [query, setQuery] = useState('');
  return (
    <Panel title="Engineer Locations & Blueprints" icon={Pin}>
      <SearchInput
        value={query}
        onChange={setQuery}
        placeholder="Search engineer, system or requirement…"
      />
      <p className="subtle">
        Reference {engineerReferenceVersion} ·{' '}
        <a href={engineerReferenceSource} target="_blank" rel="noreferrer">
          Inara engineer requirements
        </a>
        . Referral grades are generally G3–G4; check the actual invitation. Only EngineerProgress
        establishes actual access.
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
            aria-label={`Locations ${group.label}`}
          >
            <h3 className="engineer-group-heading">{group.label}</h3>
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
                    aria-label={`Reference for ${r.name}`}
                  >
                    <div className="engineer-card-top">
                      <EngineerPortrait name={r.name} />
                      <div>
                        <h3>{r.name}</h3>
                        <EngineerDistance distance={distance} system={system} />
                        <span className={observed?.Progress === 'Unlocked' ? 'cyan' : 'orange'}>
                          {observed?.Progress ?? 'Access unknown'}
                          {observed?.Rank != null ? ` · G${observed.Rank}` : ''}
                        </span>
                      </div>
                    </div>
                    <EngineerServices name={r.name} />
                    <EngineerPinnedBlueprint name={r.name} records={records} reference />
                    <p>
                      <strong>{r.base}</strong> · {r.system}
                    </p>
                    <div className="eyebrow">MEETING / DISCOVERY</div>
                    <p className="muted">{r.meeting}</p>
                    <div className="eyebrow">UNLOCK REQUIREMENT</div>
                    <p className="muted">{r.unlock}</p>
                    {r.referral && (
                      <>
                        <div className="eyebrow">REFERRAL TO ANOTHER ENGINEER</div>
                        <p className="muted">{r.referral}</p>
                      </>
                    )}
                    {r.rank && (
                      <p className={rank === true ? 'cyan' : 'muted'}>
                        Rank requirement:{' '}
                        {rank == null
                          ? 'Not recorded'
                          : rank
                            ? 'Recorded rank meets this condition'
                            : 'Recorded rank below requirement'}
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
