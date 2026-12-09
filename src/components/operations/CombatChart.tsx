import { useTranslation } from 'react-i18next';
import { combatActivityBuckets, type OperationRecord } from '../../lib/operations';

/** Bounties, bonds and PvP kills over the last twenty minutes, in two-minute bars. */
export function CombatChart({ rows, now }: { rows: OperationRecord[]; now: number }) {
  const { t: l10n } = useTranslation('combat');
  const buckets = combatActivityBuckets(rows, now);
  const max = Math.max(1, ...buckets.flatMap((b) => Object.values(b)));
  return (
    <div className="ops-chart">
      <svg
        viewBox="0 0 400 95"
        role="img"
        aria-label={l10n('combatChart.accessible.retainedCombatActivity')}
      >
        {buckets.flatMap((b, i) =>
          Object.entries(b).map(([k, v], j) => (
            <rect
              key={`${i}:${k}`}
              className={k}
              x={i * 40 + j * 10 + 4}
              y={80 - (v / max) * 70}
              width="8"
              height={(v / max) * 70}
            />
          )),
        )}
        <text x="0" y="94">
          {l10n('combatChart.text.min')}
        </text>
        <text x="365" y="94">
          {l10n('combatChart.text.now')}
        </text>
      </svg>
      <small>{l10n('combatChart.text.bountyAwardsBond')}</small>
    </div>
  );
}
