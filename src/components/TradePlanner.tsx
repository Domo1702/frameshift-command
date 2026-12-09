import { useTranslation } from 'react-i18next';
import { gameLabel, useGameTermLocale } from '../localization/terminology/presentation';
import { compareGameLabels } from '../localization/terminology/resolve';
import { useState } from 'react';
import { ArrowRightLeft } from 'lucide-react';
import { tradableMaterials, planTrade } from '../lib/intelligence';
import type { Commander } from '../lib/types';
import { formatNumber } from '../lib/utils';
import { Panel } from './ui/panel';
export function TradePlanner({ c }: { c?: Commander }) {
  const { t: l10n } = useTranslation(['trade', 'common']);
  const termLocale = useGameTermLocale();
  const [category, setCategory] = useState('Raw'),
    [fromId, setFrom] = useState('polonium'),
    [toId, setTo] = useState('iron'),
    [wanted, setWanted] = useState(27);
  const materials = tradableMaterials.filter((m) => m.category === category);
  const options = materials
    .map((m) => ({
      ...m,
      label: gameLabel(termLocale, 'material', m.symbol, m.name),
    }))
    .sort((a, b) => compareGameLabels(a.label, b.label, a.symbol, b.symbol, termLocale));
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
    <Panel title={l10n('tradePlanner.title.materialTradePlanner')} icon={ArrowRightLeft}>
      <div className="nearby-controls">
        <label className="field">
          {l10n('tradePlanner.text.category')}
          <select
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              const rows = tradableMaterials.filter((m) => m.category === e.target.value);
              setFrom(rows[0].symbol);
              setTo(rows[1].symbol);
            }}
          >
            {(['Raw', 'Manufactured', 'Encoded'] as const).map((v) => (
              <option key={v} value={v}>
                {l10n(
                  v === 'Raw'
                    ? 'tradePlanner.option.raw'
                    : v === 'Manufactured'
                      ? 'tradePlanner.option.manufactured'
                      : 'tradePlanner.option.encoded',
                )}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          {l10n('tradePlanner.text.give')}
          <select value={fromId} onChange={(e) => setFrom(e.target.value)}>
            {options.map((m) => (
              <option key={m.symbol} value={m.symbol}>
                {m.label} · G{m.grade}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          {l10n('tradePlanner.text.receive')}
          <select value={toId} onChange={(e) => setTo(e.target.value)}>
            {options.map((m) => (
              <option key={m.symbol} value={m.symbol}>
                {m.label} · G{m.grade}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          {l10n('tradePlanner.text.quantityWanted')}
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
              <span>{l10n('tradePlanner.text.bundleRate')}</span>
              <strong>
                {l10n('tradePlanner.message.given', { pay: plan.pay, receive: plan.receive })}
              </strong>
            </div>
            <div>
              <span>{l10n('tradePlanner.message.tradeForAt', { wanted })}</span>
              <strong>
                {l10n('tradePlanner.message.exchangeAmounts', {
                  given: formatNumber(plan.cost),
                  received: formatNumber(plan.gained),
                })}
              </strong>
            </div>
            <div>
              <span>{l10n('tradePlanner.text.projectedStockAfter')}</span>
              <strong>
                {plan.afterFrom ?? l10n('common:status.unknown')}
                {l10n('tradePlanner.text.givenMaterial')}
                {plan.afterTo ?? l10n('common:status.unknown')}
                {l10n('tradePlanner.text.target')}
              </strong>
            </div>
          </div>
          <p className={plan.affordable === false || plan.fits === false ? 'error-line' : 'muted'}>
            {plan.affordable == null
              ? l10n('tradePlanner.text.sourceStockUnknown')
              : plan.affordable
                ? l10n('tradePlanner.text.sourceStockSufficient')
                : l10n('tradePlanner.text.insufficientSourceStock')}{' '}
            {plan.fits == null
              ? l10n('tradePlanner.text.targetCapacityCannot')
              : plan.fits
                ? l10n('tradePlanner.text.targetFitsIts')
                : l10n('tradePlanner.text.targetWouldExceed')}
          </p>
        </>
      )}
      <p className="subtle">
        {l10n('tradePlanner.text.planningOnlyRecorded')}{' '}
        <a
          href="https://github.com/EDDiscovery/EDDiscovery/wiki/4.-Material-Trader-Panel"
          target="_blank"
          rel="noreferrer"
        >
          {l10n('tradePlanner.text.tradeReference')}
        </a>
      </p>
    </Panel>
  );
}
