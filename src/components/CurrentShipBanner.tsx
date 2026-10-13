import { useState } from 'react';
import { shipName } from '../lib/catalog';
import type { Commander } from '../lib/types';

const illustrations = new Set(
  Object.keys(import.meta.glob('/public/ships/*.svg')).map((path) =>
    path.split('/').pop()!.replace('.svg', ''),
  ),
);

export function CurrentShipBanner({ c }: { c?: Commander }) {
  const ship = c?.current_ship != null ? c.ships[c.current_ship] : undefined;
  const symbol = typeof ship?.Ship === 'string' ? ship.Ship : '';
  return <HullPicture key={symbol.toLowerCase()} symbol={symbol} customName={ship?.ShipName} />;
}

function HullPicture({ symbol, customName }: { symbol: string; customName?: string }) {
  const [failed, setFailed] = useState(false);
  const hull = symbol.toLowerCase().replace(/[^a-z0-9_]/g, '');
  const name = shipName(symbol);
  return (
    <figure className="current-ship-banner" aria-label="Current ship">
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
        <span>Current Ship</span>
        {symbol && (
          <strong>
            {name}
            {customName && customName !== name ? ` · ${customName}` : ''}
          </strong>
        )}
      </figcaption>
    </figure>
  );
}
