import { useState } from 'react';
import { Banknote, Crosshair, Gauge, MapPin, Shield, Ship } from 'lucide-react';
import { shipName } from '../lib/catalog';
import { hullKey } from '../lib/ship-models';
import { shipPhoto } from '../lib/ship-photos';
import { shipArtwork } from '../lib/ship-artwork';
import type { Commander } from '../lib/types';
import { shipReadings } from '../lib/ship-readings';
import { formatNumber } from '../lib/utils';
import { systemBackground } from '../lib/console-artwork';
import { LocationArtwork } from './LocationArtwork';

const illustrations = new Set(
  Object.keys(import.meta.glob('/public/ships/*.svg')).map((path) =>
    path.split('/').pop()!.replace('.svg', ''),
  ),
);

export function CurrentShipBanner({ c }: { c?: Commander }) {
  const ship = c?.current_ship != null ? c.ships?.[c.current_ship] : undefined;
  const symbol = typeof ship?.Ship === 'string' ? ship.Ship : '';
  return (
    <CommanderBanner
      key={`${c?.id ?? 'unknown'}:${c?.current_ship ?? 'unknown'}:${hullKey(symbol)}`}
      symbol={symbol}
      customName={typeof ship?.ShipName === 'string' ? ship.ShipName : undefined}
      c={c}
    />
  );
}

function CommanderBanner({
  symbol,
  customName,
  c,
}: {
  symbol: string;
  customName?: string;
  c?: Commander;
}) {
  const [photoFailed, setPhotoFailed] = useState(false);
  const [cinematicFailed, setCinematicFailed] = useState(false);
  const [hullFailed, setHullFailed] = useState(false);
  const hull = hullKey(symbol);
  const name = shipName(symbol);
  const photo = shipPhoto(symbol);
  const cinematic = shipArtwork(symbol);
  const cinematicVisible = !!cinematic && !cinematicFailed;
  const artwork = cinematicVisible
    ? cinematic.local
    : photo && !photoFailed
      ? photo.local
      : illustrations.has(hull) && !hullFailed
        ? `/ships/${hull}.svg`
        : undefined;
  const photograph = !cinematicVisible && !!photo && !photoFailed;
  const readings = shipReadings(c);
  const credits = typeof c?.credits === 'number' && Number.isFinite(c.credits) ? c.credits : null;
  return (
    <figure
      className={`current-ship-banner commander-banner${cinematicVisible ? ' cinematic-banner' : ''}`}
      aria-label="Current ship"
      data-hull={hull}
    >
      <LocationArtwork src={systemBackground(c)} className="commander-system-background" />
      {artwork && (
        <img
          className={`commander-artwork ${cinematicVisible ? 'cinematic' : photograph ? 'photograph' : 'illustration'}`}
          src={artwork}
          alt={`${name} ${cinematicVisible ? 'cinematic artwork' : photograph ? 'ship artwork' : 'hull illustration'}`}
          onError={() => {
            if (cinematicVisible) setCinematicFailed(true);
            else if (photograph) setPhotoFailed(true);
            else setHullFailed(true);
          }}
        />
      )}
      <div className="commander-text-shade" aria-hidden="true" />
      <div className="commander-banner-identity">
        <svg
          className="commander-emblem"
          viewBox="0 0 40 44"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M20 4 25 9 20 14 15 9Zm-16 0L18 17v23L5 28V13l10 10v-5L4 9Zm32 0L22 17v23l13-12V13L25 23v-5L36 9Z" />
        </svg>
        <div className="commander-banner-information">
          <div className="banner-commander">
            <strong>
              {c?.name ? `CMDR ${c.name.replace(/^CMDR\s+/i, '')}` : 'Commander unknown'}
            </strong>
          </div>
          <div
            className="commander-credit"
            title="Balance reconciles at LoadGame and updates with recorded credit transactions"
            aria-label="Commander credits"
          >
            <Banknote size={17} aria-hidden="true" />
            <span>{credits == null ? 'Credits unknown' : `${formatNumber(credits)} Cr`}</span>
          </div>
          <figcaption>
            <Ship size={17} aria-hidden="true" />
            <strong>
              {symbol
                ? `${name}${customName && customName !== name ? ` · ${customName}` : ''}`
                : 'No current ship recorded'}
            </strong>
          </figcaption>
          <div className="commander-location">
            <MapPin size={17} aria-hidden="true" />
            <span>{c?.system?.StarSystem || 'Location unknown'}</span>
          </div>
        </div>
      </div>
      {!artwork && (
        <p className="commander-artwork-missing">
          {symbol ? 'Ship artwork unavailable' : 'Awaiting ship telemetry'}
        </p>
      )}
      {cinematicVisible && (
        <small
          className="commander-art-credit"
          title="AI artwork based on the real ship reference; Elite Dangerous ship design by Frontier Developments"
        >
          AI artwork · Frontier ship design
        </small>
      )}
      {photograph && (
        <small className="commander-art-credit" title={photo!.profile}>
          Artwork · {'provider' in photo! ? String(photo!.provider) : 'Frontier'}
        </small>
      )}
      <dl className="banner-ship-stats">
        <div title={readings.rangeBasis}>
          <dt>
            <Gauge size={25} aria-hidden="true" />
            <span>Jump Range</span>
          </dt>
          <dd>
            {readings.range == null ? 'Unavailable' : `${formatNumber(readings.range)} LY`}
            {readings.rangeBasis.startsWith('Last') && readings.range != null && (
              <small> max</small>
            )}
          </dd>
        </div>
        <div title="Fitted weapon burst DPS from actual engineering modifiers or base catalog stats, before target resistance, range falloff, reloads and capacitor limits">
          <dt>
            <Crosshair size={25} aria-hidden="true" />
            <span>DPS (Burst)</span>
          </dt>
          <dd>{readings.dps == null ? 'Unavailable' : formatNumber(readings.dps)}</dd>
        </div>
        <div title="Calculated maximum shield capacity from recorded fitted modules and engineering values, not remaining shield health">
          <dt>
            <Shield size={25} aria-hidden="true" />
            <span>Shield Capacity</span>
          </dt>
          <dd>{readings.shield == null ? 'Unavailable' : `${formatNumber(readings.shield)} MJ`}</dd>
        </div>
      </dl>
    </figure>
  );
}
