import { useState } from 'react';
import { Banknote, Crosshair, Gauge, MapPin, Shield, Ship, Award } from 'lucide-react';
import { shipName } from '../lib/catalog';
import { hullKey } from '../lib/ship-models';
import { shipPhoto } from '../lib/ship-photos';
import { shipArtwork } from '../lib/ship-artwork';
import type { Commander } from '../lib/types';
import { shipReadings } from '../lib/ship-readings';
import { formatNumber } from '../lib/utils';
import { systemBackground } from '../lib/console-artwork';
import { LocationArtwork } from './LocationArtwork';
import { commanderDetails } from '../lib/console-details';
import { useApp } from '../lib/store';

const illustrations = new Set(
  Object.keys(import.meta.glob('/public/ships/*.svg')).map((path) =>
    path.slice(path.lastIndexOf('/') + 1).replace('.svg', ''),
  ),
);

export function CurrentShipBanner({
  c,
  reference = false,
}: {
  c?: Commander;
  reference?: boolean;
}) {
  const ship = c?.current_ship != null ? c.ships?.[c.current_ship] : undefined;
  const symbol = typeof ship?.Ship === 'string' ? ship.Ship : '';
  return (
    <CommanderBanner
      key={`${c?.id ?? 'unknown'}:${c?.current_ship ?? 'unknown'}:${hullKey(symbol)}`}
      symbol={symbol}
      customName={typeof ship?.ShipName === 'string' ? ship.ShipName : undefined}
      c={c}
      reference={reference}
    />
  );
}

function CommanderBanner({
  symbol,
  customName,
  c,
  reference,
}: {
  symbol: string;
  customName?: string;
  c?: Commander;
  reference: boolean;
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
  const details = commanderDetails(c);
  return (
    <figure
      className={`current-ship-banner commander-banner${cinematicVisible ? ' cinematic-banner' : ''}${reference ? ' reference-commander' : ''}`}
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
      {reference ? (
        <>
          <div className="reference-commander-left commander-banner-identity">
            <div
              className="reference-pilot"
              title="Generic helmet illustration, not your in-game character portrait"
            >
              <LocationArtwork src="/art/console/commander-helmet.webp" fallback={null} />
            </div>
            <div className="reference-commander-record">
              <h3>{c?.name ? `CMDR ${c.name.replace(/^CMDR\s+/i, '')}` : 'Commander unknown'}</h3>
              <div className="reference-rank">
                <Award size={23} aria-hidden="true" />
                {details.rank}
              </div>
              <dl className="reference-profile-facts">
                <div title="Superpower associated with your pledged Power; separate from system or squadron allegiance">
                  <dt>Power Allegiance</dt>
                  <dd>{details.powerAllegiance}</dd>
                </div>
                <div>
                  <dt>Power</dt>
                  <dd>{details.power}</dd>
                </div>
                <div>
                  <dt>Squadron</dt>
                  <dd>{details.squadron}</dd>
                </div>
                <div>
                  <dt>Balance</dt>
                  <dd aria-label="Commander credits">
                    {credits == null ? 'Credits unknown' : `${formatNumber(credits)} Cr`}
                  </dd>
                </div>
                <div title="Recorded reputation with the current controlling faction">
                  <dt>Local Rep</dt>
                  <dd>{details.localRep}</dd>
                </div>
              </dl>
            </div>
          </div>
          <div className="reference-ship-heading">
            <Ship size={28} aria-hidden="true" />
            <div>
              <figcaption>
                {symbol
                  ? `${name}${customName && customName !== name ? ` · ${customName}` : ''}`
                  : 'No current ship recorded'}
              </figcaption>
              <span>{c?.system?.StarSystem || 'Location unknown'}</span>
            </div>
          </div>
          <div className="reference-telemetry">
            <dl className="banner-ship-stats reference-ship-stats">
              <div title={readings.rangeBasis}>
                <dt>Jump Range</dt>
                <dd>
                  {readings.range == null ? 'Unavailable' : `${formatNumber(readings.range)} LY`}
                  {readings.rangeBasis.startsWith('Last') && readings.range != null && (
                    <small> max</small>
                  )}
                </dd>
              </div>
              <div>
                <dt>Cargo Capacity</dt>
                <dd>{details.cargo}</dd>
              </div>
              <div title="Recorded main fuel tank capacity">
                <dt>Fuel Capacity</dt>
                <dd>{details.fuel}</dd>
              </div>
              <div title="Last recorded hull health percentage, not armour hit points">
                <dt>Hull Integrity</dt>
                <dd>{details.hull}</dd>
              </div>
              <div title="Calculated fitted maximum shield capacity; remaining shield MJ is not exposed by journal telemetry">
                <dt>Shield Strength</dt>
                <dd>
                  {readings.shield == null ? 'Unavailable' : `${formatNumber(readings.shield)} MJ`}
                </dd>
              </div>
              <div>
                <dt>Rebuy Cost</dt>
                <dd>{details.rebuy}</dd>
              </div>
            </dl>
            <button
              className="reference-loadout-link"
              aria-label="Open Ships & Builds"
              onClick={() => useApp.getState().setPage('Ships & Builds')}
            >
              Current Loadout
            </button>
            <div className="reference-loadout">
              <strong>{customName || 'Recorded fitted modules'}</strong>
              <p>{details.tags.slice(0, 4).join(' | ') || 'Loadout details unavailable'}</p>
            </div>
            <small className="reference-dps">
              DPS (Burst) · {readings.dps == null ? 'Unavailable' : formatNumber(readings.dps)}
            </small>
          </div>
        </>
      ) : (
        <>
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
        </>
      )}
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
        <small className="commander-art-credit" title={photo.profile}>
          Artwork · {'provider' in photo ? String(photo.provider) : 'Frontier'}
        </small>
      )}
      {!reference && (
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
            <dd>
              {readings.shield == null ? 'Unavailable' : `${formatNumber(readings.shield)} MJ`}
            </dd>
          </div>
        </dl>
      )}
    </figure>
  );
}
