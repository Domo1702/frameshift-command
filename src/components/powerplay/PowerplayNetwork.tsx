import { isOneOf, keysOf } from '../../lib/closed-sets';
import { useMemo, useState } from 'react';
import { coordinates, distance } from '../../lib/routes';
import {
  freshness,
  powerMeta,
  powerKey,
  scenario,
  supportNetwork,
  supportRadius,
  type PowerSystem,
} from '../../lib/powerplay';
import { formatNumber, formatTime } from '../../lib/utils';
import { PPBadge, PPFacts, PPPanel } from './PowerplayPanels';

type Scenario = 'remove' | 'Fortified' | 'Exploited';
const scenarioLabels: Record<Scenario, string> = {
  remove: 'Remove selected anchor',
  Fortified: 'Change selected anchor to Fortified',
  Exploited: 'Change selected anchor to Exploited',
};
export function PowerplayNetwork({
  rows,
  now,
  selected,
  onSelect,
  change,
  onChange,
}: {
  rows: PowerSystem[];
  now: number;
  selected?: PowerSystem;
  onSelect: (id: string) => void;
  change: Scenario;
  onChange: (c: Scenario) => void;
}) {
  const [zoom, setZoom] = useState(1);
  const model = useMemo(
    () => scenario(rows, selected?.id ?? '', change, now),
    [rows, selected?.id, change, now],
  );
  const links = useMemo(() => supportNetwork(rows, now), [rows, now]);
  const nodes = useMemo(
    () =>
      rows
        .filter(
          (r) =>
            coordinates(r.coords) &&
            freshness(r, now) === 'This cycle' &&
            (!selected?.power || powerKey(r.power) === powerKey(selected.power)),
        )
        .sort((a, b) => {
          const from = coordinates(a.coords),
            to = coordinates(b.coords);
          return selected?.coords && from && to
            ? distance(from, selected.coords) - distance(to, selected.coords)
            : a.name.localeCompare(b.name);
        })
        .slice(0, 14),
    [rows, selected, now],
  );
  const positions = useMemo(() => {
    const centreId = selected?.id ?? nodes[0]?.id;
    const rest = nodes.filter((r) => r.id !== centreId);
    return new Map(
      nodes.map((r) => {
        const i = rest.findIndex((n) => n.id === r.id),
          angle = (2 * Math.PI * i) / Math.max(rest.length, 1) - Math.PI / 2;
        return [
          r.id,
          {
            x: i < 0 ? 360 : 360 + Math.cos(angle) * Math.min(270, 180 * zoom),
            y: i < 0 ? 205 : 205 + Math.sin(angle) * Math.min(145, 100 * zoom),
          },
        ];
      }),
    );
  }, [nodes, selected?.id, zoom]);
  const dependencies = selected
    ? links.filter((l) => l.from === selected.id || l.to === selected.id)
    : [];
  const hq =
    selected &&
    (selected.state === 'Headquarters' ||
      powerMeta(selected.power)?.hq.toLowerCase() === selected.name.toLowerCase());
  return (
    <div className="pp-strategy-grid">
      <PPPanel
        title="Strategic network · observed coverage"
        action={
          <div className="pp-actions">
            <button
              aria-label="Zoom network out"
              onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
            >
              −
            </button>
            <button
              aria-label="Zoom network in"
              onClick={() => setZoom((z) => Math.min(3, z + 0.25))}
            >
              +
            </button>
            <button onClick={() => setZoom(1)}>Reset view</button>
          </div>
        }
      >
        <div className="pp-network-legend">
          <PPBadge>Stronghold · 30 LY</PPBadge>
          <PPBadge tone="green">Fortified · 20 LY</PPBadge>
          <PPBadge tone="amber">Exploited</PPBadge>
        </div>
        <svg
          className="pp-network"
          viewBox="0 0 720 410"
          role="img"
          aria-label="Powerplay support network, schematic layout"
        >
          <title>
            Observed same-power support relationships, calculated using three-dimensional
            coordinates
          </title>
          {links
            .flatMap((l) => {
              const a = positions.get(l.from),
                b = positions.get(l.to);
              return a && b ? [{ l, a, b }] : [];
            })
            .slice(0, 180)
            .map(({ l, a, b }) => {
              return (
                <line
                  key={`${l.from}:${l.to}`}
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  className={model.affected.some((r) => r.id === l.to) ? 'pp-link-affected' : ''}
                >
                  <title>
                    {formatNumber(l.distance)} LY · {l.radius} LY support range
                  </title>
                </line>
              );
            })}
          {nodes.map((r) => {
            const p = positions.get(r.id);
            if (!p) return null; // Every node has a position.
            return (
              <g
                key={r.id}
                transform={`translate(${p.x},${p.y})`}
                role="button"
                tabIndex={0}
                aria-label={`Select network system ${r.name}`}
                aria-pressed={selected?.id === r.id}
                onClick={() => onSelect(r.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelect(r.id);
                  }
                }}
                className={`pp-node ${supportRadius(r) ? 'anchor' : 'dependent'} ${r.id === selected?.id ? 'selected' : ''}`}
              >
                <circle r={r.id === selected?.id ? 14 : supportRadius(r) ? 9 : 6} />
                <text y={-18} textAnchor="middle">
                  {r.name.length > 19 ? `${r.name.slice(0, 17)}…` : r.name}
                </text>
                <title>
                  {r.name} · {r.state} · {formatTime(r.observed_at)}
                </title>
              </g>
            );
          })}
        </svg>
        {!nodes.length && (
          <p className="pp-empty">
            No current-cycle systems with valid coordinates in the available coverage.
          </p>
        )}
        <p className="pp-note">
          Schematic positions; links use actual 3D distance. Up to 14 nearby nodes and 180 visible
          links. Older-cycle observations are excluded. Geography is incomplete; an absent support
          link is not proof that no support exists.
        </p>
        <h3>Support dependencies</h3>
        <div className="pp-table-scroll">
          <table>
            <thead>
              <tr>
                <th>Anchor → dependent</th>
                <th>Distance</th>
                <th>Range</th>
              </tr>
            </thead>
            <tbody>
              {dependencies.map((l) => (
                <tr key={`${l.from}:${l.to}`}>
                  <td>
                    <button onClick={() => onSelect(l.from)}>
                      {rows.find((r) => r.id === l.from)?.name}
                    </button>{' '}
                    →{' '}
                    <button onClick={() => onSelect(l.to)}>
                      {rows.find((r) => r.id === l.to)?.name}
                    </button>
                  </td>
                  <td>{formatNumber(l.distance)} LY</td>
                  <td>{l.radius} LY</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!dependencies.length && <p>No support dependencies established for this selection.</p>}
        </div>
      </PPPanel>
      <PPPanel title="Strategic assessment">
        {selected ? (
          <>
            <h3>{selected.name}</h3>
            <PPBadge>{selected.state ?? 'Unknown'}</PPBadge>
            <PPFacts
              rows={[
                ['Recorded power', selected.power],
                [
                  'Support range',
                  supportRadius(selected)
                    ? `${supportRadius(selected)} LY`
                    : 'Not an observed support anchor',
                ],
                ['Observed', formatTime(selected.observed_at)],
                ['Freshness', freshness(selected, now)],
                ['Known relationships', dependencies.length],
              ]}
            />
            <label>
              Modelled scenario
              <select
                aria-label="Modelled support scenario"
                value={change}
                disabled={!supportRadius(selected) || !!hq}
                onChange={(e) => {
                  if (isOneOf(keysOf(scenarioLabels), e.target.value)) onChange(e.target.value);
                }}
              >
                {keysOf(scenarioLabels).map((key) => (
                  <option key={key} value={key}>
                    {scenarioLabels[key]}
                  </option>
                ))}
              </select>
            </label>
            <div className="pp-scenario">
              <PPBadge tone="amber">Hypothetical · {new Date().toLocaleDateString()}</PPBadge>
              <h3>Potential impact</h3>
              {model.blocked ? (
                <p>
                  {hq
                    ? 'Headquarters cannot be modelled as a removable support anchor.'
                    : 'Choose a current support anchor to inspect a loss or downgrade scenario.'}
                </p>
              ) : (
                <>
                  <strong>
                    {model.affected.length} recorded dependents lose all observed support in this
                    scenario
                  </strong>
                  <ul>
                    {model.affected.map((r) => (
                      <li key={r.id}>
                        <button onClick={() => onSelect(r.id)}>{r.name}</button>
                      </li>
                    ))}
                  </ul>
                  {!model.affected.length && (
                    <p>
                      No loss of all known support was established. Alternative observed anchors may
                      remain.
                    </p>
                  )}
                </>
              )}
            </div>
          </>
        ) : (
          <p>Select a system to inspect its recorded network.</p>
        )}
        <p className="pp-note">
          Insufficient geographic coverage for a complete cascade forecast. This model does not
          predict a system will fall, future influence, control scores or success probabilities.
          Unobserved anchors and later cycle changes may alter the result.
        </p>
        <a href="https://edpowerplay.com/guide" target="_blank" rel="noreferrer">
          Public mechanics reference
        </a>
      </PPPanel>
    </div>
  );
}
