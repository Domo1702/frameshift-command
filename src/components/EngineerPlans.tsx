import { useEffect, useState } from 'react';
import { Pin } from 'lucide-react';
import { catalog } from '../lib/catalog';
import { command } from '../lib/bridge';
import {
  engineerReferences,
  engineerKey,
  engineerRankCheck,
  engineerReferenceSource,
  engineerReferenceVersion,
} from '../lib/engineers';
import type { Commander } from '../lib/types';
import { errorText, humanize } from '../lib/utils';
import { Panel } from './ui/panel';
import { SearchInput } from './Inventory';
import { EngineerPortrait } from './EngineerPortrait';
import { EngineerDistance } from './EngineerDistance';
import { groupEngineers } from '../lib/engineer-distances';
export function EngineerPlans({ c, demo }: { c?: Commander; demo: boolean }) {
  const [query, setQuery] = useState(''),
    [pins, setPins] = useState<Record<string, string>>({}),
    [error, setError] = useState('');
  const preference = `engineer_plan:${demo ? 'simulated' : 'local'}:${c?.id ?? 'local'}`;
  useEffect(() => {
    let cancelled = false;
    setPins({});
    void command<Record<string, string> | null>('get_preference', { key: preference })
      .then((v) => {
        if (!cancelled) setPins(v ?? {});
      })
      .catch((e) => {
        if (!cancelled) setError(errorText(e));
      });
    return () => {
      cancelled = true;
    };
  }, [preference]);
  async function pin(name: string, blueprint: string) {
    const next = { ...pins, [engineerKey(name)]: blueprint };
    try {
      await command('set_preference', { key: preference, value: next });
      setPins(next);
      setError('');
    } catch (e) {
      setError(errorText(e));
    }
  }
  return (
    <Panel title="Engineer Locations & Pin Plans" icon={Pin}>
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
        . Referral grades are generally G3–G4; check the actual invitation. Local pin plans do not
        read or change the game's pinned blueprint. Only EngineerProgress establishes actual access.
      </p>
      {error && <p className="error-line">{error}</p>}
      <div className="engineer-distance-groups">
        {groupEngineers(
          c,
          engineerReferences.filter((r) =>
            Object.values(r).join(' ').toLowerCase().includes(query.toLowerCase()),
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
                const blueprints = [
                  ...new Set(
                    Object.values(catalog.engineeringModules).flatMap((m) =>
                      Object.entries(m.blueprints ?? {})
                        .filter(([, b]) =>
                          Object.values(
                            (b as { grades: Record<string, { engineers: string[] }> }).grades,
                          ).some((g) =>
                            g.engineers?.some((name) => engineerKey(name) === engineerKey(r.name)),
                          ),
                        )
                        .map(([key]) => key),
                    ),
                  ),
                ];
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
                    {blueprints.length > 0 && (
                      <label className="field">
                        Local pin plan
                        <select
                          aria-label={`Pin plan for ${r.name}`}
                          value={pins[engineerKey(r.name)] ?? ''}
                          onChange={(e) => void pin(r.name, e.target.value)}
                        >
                          <option value="">No plan</option>
                          {blueprints.map((b) => (
                            <option key={b} value={b}>
                              {humanize(b)}
                            </option>
                          ))}
                        </select>
                      </label>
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
