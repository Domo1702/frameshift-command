import { useState } from 'react';
import { ArrowRightLeft } from 'lucide-react';
import { tradableMaterials, planTrade } from '../lib/intelligence';
import type { Commander } from '../lib/types';
import { formatNumber } from '../lib/utils';
import { Panel } from './ui/panel';
export function TradePlanner({ c }: { c?: Commander }) {
  const [category, setCategory] = useState('Raw'),
    [fromId, setFrom] = useState('polonium'),
    [toId, setTo] = useState('iron'),
    [wanted, setWanted] = useState(27);
  const materials = tradableMaterials.filter((m) => m.category === category);
  const from = materials.find((m) => m.symbol === fromId),
    to = materials.find((m) => m.symbol === toId);
  let plan: ReturnType<typeof planTrade> | null = null,
    error = '';
  try {
    if (from && to)
      plan = planTrade(
        from,
        to,
        wanted,
        c?.materials[from.symbol]?.count,
        c?.materials[to.symbol]?.count,
      );
  } catch (e) {
    error = e instanceof Error ? e.message : String(e);
  }
  return (
    <Panel title="Material Trade Planner" icon={ArrowRightLeft}>
      <div className="nearby-controls">
        <label className="field">
          Category
          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              const rows = tradableMaterials.filter((m) => m.category === e.target.value);
              setFrom(rows[0].symbol);
              setTo(rows[1].symbol);
            }}
          >
            {['Raw', 'Manufactured', 'Encoded'].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label className="field">
          Give
          <select value={fromId} onChange={(e) => setFrom(e.target.value)}>
            {materials.map((m) => (
              <option key={m.symbol} value={m.symbol}>
                {m.name} · G{m.grade}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Receive
          <select value={toId} onChange={(e) => setTo(e.target.value)}>
            {materials.map((m) => (
              <option key={m.symbol} value={m.symbol}>
                {m.name} · G{m.grade}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Quantity wanted
          <input
            type="number"
            min={1}
            max={1000}
            value={wanted}
            onChange={(e) => setWanted(Number(e.target.value))}
          />
        </label>
      </div>
      {error && <p className="error-line">{error}</p>}
      {plan && (
        <>
          <div className="data-lines">
            <div>
              <span>Bundle rate</span>
              <strong>
                {plan.pay} given → {plan.receive} received
              </strong>
            </div>
            <div>
              <span>Trade for at least {wanted}</span>
              <strong>
                Give {formatNumber(plan.cost)} · Receive {formatNumber(plan.gained)}
              </strong>
            </div>
            <div>
              <span>Projected stock after trade</span>
              <strong>
                {plan.afterFrom ?? 'Unknown'} given material · {plan.afterTo ?? 'Unknown'} target
              </strong>
            </div>
          </div>
          <p className={plan.affordable === false || plan.fits === false ? 'error-line' : 'muted'}>
            {plan.affordable == null
              ? 'Source stock unknown.'
              : plan.affordable
                ? 'Source stock is sufficient.'
                : 'Insufficient source stock.'}{' '}
            {plan.fits == null
              ? 'Target capacity cannot be checked without its stock.'
              : plan.fits
                ? 'Target fits its material capacity.'
                : 'Target would exceed its material capacity.'}
          </p>
        </>
      )}
      <p className="subtle">
        Planning only; recorded inventory changes when the game reports the trade. Same family: 6:1
        per grade up, 1:3 per grade down. Cross-family trades add a 6:1 penalty. Odyssey and
        Guardian materials are excluded.{' '}
        <a
          href="https://github.com/EDDiscovery/EDDiscovery/wiki/4.-Material-Trader-Panel"
          target="_blank"
          rel="noreferrer"
        >
          Trade reference
        </a>
      </p>
    </Panel>
  );
}
