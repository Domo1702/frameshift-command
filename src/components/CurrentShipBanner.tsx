import { useState } from 'react';
import { shipName } from '../lib/catalog';
import type { Commander } from '../lib/types';
import { shipReadings } from '../lib/ship-readings';
import { formatNumber } from '../lib/utils';

const illustrations = new Set(
  Object.keys(import.meta.glob('/public/ships/*.svg')).map((path) =>
    path.split('/').pop()!.replace('.svg', ''),
  ),
);

export function CurrentShipBanner({ c }: { c?: Commander }) {
  const ship = c?.current_ship != null ? c.ships[c.current_ship] : undefined;
  const symbol = typeof ship?.Ship === 'string' ? ship.Ship : '';
  return (
    <HullPicture key={symbol.toLowerCase()} symbol={symbol} customName={ship?.ShipName} c={c} />
  );
}

function HullPicture({
  symbol,
  customName,
  c,
}: {
  symbol: string;
  customName?: string;
  c?: Commander;
}) {
  const [failed, setFailed] = useState(false);
  const hull = symbol.toLowerCase().replace(/[^a-z0-9_]/g, '');
  const name = shipName(symbol);
  const readings = shipReadings(c);
  return (
    <figure className="current-ship-banner" aria-label="Current ship">
      <div className="banner-commander">
        <strong>{c?.name ? `CMDR ${c.name.replace(/^CMDR\s+/i, '')}` : 'Commander unknown'}</strong>
        <span
          title="Balance reconciles at LoadGame and updates with recorded credit transactions"
          aria-label="Commander credits"
        >
          {formatNumber(c?.credits)}
          {c?.credits != null ? ' Cr' : ''}
        </span>
      </div>
      {illustrations.has(hull) && !failed ? (
        <img
          src={`/ships/${hull}.svg`}
          alt={`${name} hull illustration`}
          onError={() => setFailed(true)}
        />
      ) : (
        <p className="subtle">
          {symbol ? 'Hull illustration unavailable' : 'No current ship recorded'}
        </p>
      )}
      <figcaption>
        {symbol && (
          <strong>
            {name}
            {customName && customName !== name ? ` · ${customName}` : ''}
          </strong>
        )}
      </figcaption>
      <dl className="banner-ship-stats">
        <div title={readings.rangeBasis}>
          <dt>Jump range</dt>
          <dd>
            {readings.range == null ? 'Unavailable' : `${formatNumber(readings.range)} LY`}
            {readings.rangeBasis.startsWith('Last') && readings.range != null && (
              <small> max</small>
            )}
          </dd>
        </div>
        <div title="Fitted weapon burst DPS from actual engineering modifiers or base catalog stats, before target resistance, range falloff, reloads and capacitor limits">
          <dt>DPS</dt>
          <dd>{readings.dps == null ? 'Unavailable' : formatNumber(readings.dps)}</dd>
        </div>
        <div title="Calculated maximum shield capacity from recorded fitted modules and engineering values, not remaining shield health">
          <dt>Shield</dt>
          <dd>{readings.shield == null ? 'Unavailable' : `${formatNumber(readings.shield)} MJ`}</dd>
        </div>
      </dl>
    </figure>
  );
}
