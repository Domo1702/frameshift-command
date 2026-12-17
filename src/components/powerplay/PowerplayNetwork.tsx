import { useTranslation } from 'react-i18next';
import { isOneOf, keysOf } from '../../lib/closed-sets';
import { useMemo, useState } from 'react';
import { coordinates, distance } from '../../lib/routes';
import {
  freshness,
  freshnessKeys,
  powerMeta,
  powerKey,
  scenario,
  supportNetwork,
  supportRadius,
  type PowerSystem,
} from '../../lib/powerplay';
import { formatNumber, formatTime } from '../../lib/utils';
import { useDisplayFormat } from '../../localization/use-display-format';
import { PPBadge, PPFacts, PPPanel } from './PowerplayPanels';
import { usePowerplayText } from '../../lib/use-powerplay-text';

type Scenario = 'remove' | 'Fortified' | 'Exploited';
const scenarioKeys = {
  remove: 'powerplayNetwork.option.removeAnchor',
  Fortified: 'powerplayNetwork.option.fortifyAnchor',
  Exploited: 'powerplayNetwork.option.exploitAnchor',
} as const satisfies Record<Scenario, string>;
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
  const { t: l10n } = useTranslation(['powerplay', 'common']);
  const format = useDisplayFormat();
  const { state } = usePowerplayText();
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
        title={l10n('powerplayNetwork.title.strategicNetworkObserved')}
        action={
          <div className="pp-actions">
            <button
              aria-label={l10n('powerplayNetwork.accessible.zoomNetworkOut')}
              onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
            >
              −
            </button>
            <button
              aria-label={l10n('powerplayNetwork.accessible.zoomNetwork')}
              onClick={() => setZoom((z) => Math.min(3, z + 0.25))}
            >
              +
            </button>
            <button onClick={() => setZoom(1)}>{l10n('powerplayNetwork.action.resetView')}</button>
          </div>
        }
      >
        <div className="pp-network-legend">
          <PPBadge>{l10n('powerplayNetwork.text.strongholdLy')}</PPBadge>
          <PPBadge tone="green">{l10n('powerplayNetwork.text.fortifiedLy')}</PPBadge>
          <PPBadge tone="amber">{l10n('powerplayNetwork.text.exploited')}</PPBadge>
        </div>
        <svg
          className="pp-network"
          viewBox="0 0 720 410"
          role="img"
          aria-label={l10n('powerplayNetwork.accessible.powerplaySupportNetwork')}
        >
          <title>{l10n('powerplayNetwork.text.observedSamePower')}</title>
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
                    {l10n('powerplayNetwork.message.lySupportRange', {
                      value: formatNumber(l.distance),
                      radius: l.radius,
                    })}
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
                aria-label={l10n('powerplayNetwork.accessible.selectNetworkSystem', {
                  name: r.name,
                })}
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
                  {r.name} · {state(r.state) ?? l10n('common:status.unknown')} ·{' '}
                  {formatTime(r.observed_at)}
                </title>
              </g>
            );
          })}
        </svg>
        {!nodes.length && (
          <p className="pp-empty">{l10n('powerplayNetwork.text.noCurrentCycle')}</p>
        )}
        <p className="pp-note">{l10n('powerplayNetwork.text.schematicPositionsLinks')}</p>
        <h3>{l10n('powerplayNetwork.heading.supportDependencies')}</h3>
        <div className="pp-table-scroll">
          <table>
            <thead>
              <tr>
                <th>{l10n('powerplayNetwork.text.anchorDependent')}</th>
                <th>{l10n('powerplayNetwork.text.distance')}</th>
                <th>{l10n('powerplayNetwork.text.range')}</th>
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
                  <td>
                    {l10n('powerplayOperations.text.ly', { value: formatNumber(l.distance) })}
                  </td>
                  <td>{l10n('powerplayOperations.text.ly', { value: l.radius })}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!dependencies.length && <p>{l10n('powerplayNetwork.text.noSupportDependencies')}</p>}
        </div>
      </PPPanel>
      <PPPanel title={l10n('powerplayNetwork.title.strategicAssessment')}>
        {selected ? (
          <>
            <h3>{selected.name}</h3>
            <PPBadge>{state(selected.state) ?? l10n('common:status.unknown')}</PPBadge>
            <PPFacts
              rows={[
                [l10n('powerplayNetwork.fact.recordedPower'), selected.power],
                [
                  l10n('powerplayNetwork.fact.supportRange'),
                  supportRadius(selected)
                    ? l10n('powerplayOperations.text.ly', { value: supportRadius(selected) })
                    : l10n('powerplayNetwork.text.notSupportAnchor'),
                ],
                [l10n('powerplayNetwork.fact.observed'), formatTime(selected.observed_at)],
                [
                  l10n('powerplayNetwork.fact.freshness'),
                  l10n(freshnessKeys[freshness(selected, now)]),
                ],
                [l10n('powerplayNetwork.fact.knownRelationships'), dependencies.length],
              ]}
            />
            <label>
              {l10n('powerplayNetwork.text.modelledScenario')}
              <select
                aria-label={l10n('powerplayNetwork.accessible.modelledSupportScenario')}
                value={change}
                disabled={!supportRadius(selected) || !!hq}
                onChange={(e) => {
                  if (isOneOf(keysOf(scenarioKeys), e.target.value)) onChange(e.target.value);
                }}
              >
                {keysOf(scenarioKeys).map((key) => (
                  <option key={key} value={key}>
                    {l10n(scenarioKeys[key])}
                  </option>
                ))}
              </select>
            </label>
            <div className="pp-scenario">
              <PPBadge tone="amber">
                {l10n('powerplayNetwork.message.hypothetical', {
                  value: format.numericDate(new Date()),
                })}
              </PPBadge>
              <h3>{l10n('powerplayNetwork.heading.potentialImpact')}</h3>
              {model.blocked ? (
                <p>
                  {hq
                    ? l10n('powerplayNetwork.text.headquartersCannotModelled')
                    : l10n('powerplayNetwork.text.chooseCurrentSupport')}
                </p>
              ) : (
                <>
                  <strong>
                    {l10n('powerplayNetwork.message.recordedDependentsLose', {
                      length: model.affected.length,
                    })}
                  </strong>
                  <ul>
                    {model.affected.map((r) => (
                      <li key={r.id}>
                        <button onClick={() => onSelect(r.id)}>{r.name}</button>
                      </li>
                    ))}
                  </ul>
                  {!model.affected.length && <p>{l10n('powerplayNetwork.text.noLossAll')}</p>}
                </>
              )}
            </div>
          </>
        ) : (
          <p>{l10n('powerplayNetwork.text.selectSystemInspect')}</p>
        )}
        <p className="pp-note">{l10n('powerplayNetwork.text.insufficientGeographicCoverage')}</p>
        <a href="https://edpowerplay.com/guide" target="_blank" rel="noreferrer">
          {l10n('powerplayNetwork.text.publicMechanicsReference')}
        </a>
      </PPPanel>
    </div>
  );
}
