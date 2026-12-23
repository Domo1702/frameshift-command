import { useTranslation } from 'react-i18next';
import { gameLabel, useGameTermLocale } from '../localization/terminology/presentation';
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
  c?: Commander | undefined;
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
  c?: Commander | undefined;
  reference: boolean;
}) {
  const { t: l10n } = useTranslation(['commander', 'common']);
  const termLocale = useGameTermLocale();
  const [photoFailed, setPhotoFailed] = useState(false);
  const [cinematicFailed, setCinematicFailed] = useState(false);
  const [hullFailed, setHullFailed] = useState(false);
  const hull = hullKey(symbol);
  const name = gameLabel(termLocale, 'ship', symbol, shipName(symbol));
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
  const details = commanderDetails(c, {
    unknown: l10n('common:status.unknown'),
    unavailable: l10n('commanderBanner.text.unavailable'),
    rankUnknown: l10n('commanderBanner.text.rankUnknown'),
  });
  return (
    <figure
      className={`current-ship-banner commander-banner${cinematicVisible ? ' cinematic-banner' : ''}${reference ? ' reference-commander' : ''}`}
      aria-label={l10n('commanderBanner.accessible.currentShip')}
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
              title={l10n('commanderBanner.title.genericHelmetIllustration')}
            >
              <LocationArtwork src="/art/console/commander-helmet.webp" fallback={null} />
            </div>
            <div className="reference-commander-record">
              <h3>
                {c?.name
                  ? l10n('commanderBanner.heading.cmdr', { value: c.name.replace(/^CMDR\s+/i, '') })
                  : l10n('commanderBanner.heading.commanderUnknown')}
              </h3>
              <div className="reference-rank">
                <Award size={23} aria-hidden="true" />
                {gameLabel(termLocale, 'combatRank', details.rank, details.rank)}
              </div>
              <dl className="reference-profile-facts">
                <div title={l10n('commanderBanner.title.superpowerAssociatedPledged')}>
                  <dt>{l10n('commanderBanner.text.powerAllegiance')}</dt>
                  <dd>{details.powerAllegiance}</dd>
                </div>
                <div>
                  <dt>{l10n('commanderBanner.text.power')}</dt>
                  <dd>{details.power}</dd>
                </div>
                <div>
                  <dt>{l10n('commanderBanner.text.squadron')}</dt>
                  <dd>{details.squadron}</dd>
                </div>
                <div>
                  <dt>{l10n('commanderBanner.text.balance')}</dt>
                  <dd aria-label={l10n('commanderBanner.accessible.commanderCredits')}>
                    {credits == null
                      ? l10n('commanderBanner.text.creditsUnknown')
                      : l10n('commanderBanner.text.cr', { credits: formatNumber(credits) })}
                  </dd>
                </div>
                <div title={l10n('commanderBanner.title.recordedReputationCurrent')}>
                  <dt>{l10n('commanderBanner.text.localRep')}</dt>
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
                  : l10n('commanderBanner.text.noCurrentShip')}
              </figcaption>
              <span>{c?.system?.StarSystem || l10n('commanderBanner.text.locationUnknown')}</span>
            </div>
          </div>
          <div className="reference-telemetry">
            <dl className="banner-ship-stats reference-ship-stats">
              <div title={readings.rangeBasis}>
                <dt>{l10n('commanderBanner.text.jumpRange')}</dt>
                <dd>
                  {readings.range == null
                    ? l10n('commanderBanner.text.unavailable')
                    : l10n('commanderBanner.text.ly', { value: formatNumber(readings.range) })}
                  {readings.rangeBasis.startsWith('Last') && readings.range != null && (
                    <small>{l10n('commanderBanner.text.max')}</small>
                  )}
                </dd>
              </div>
              <div>
                <dt>{l10n('commanderBanner.text.cargoCapacity')}</dt>
                <dd>{details.cargo}</dd>
              </div>
              <div title={l10n('commanderBanner.title.recordedMainFuel')}>
                <dt>{l10n('commanderBanner.text.fuelCapacity')}</dt>
                <dd>{details.fuel}</dd>
              </div>
              <div title={l10n('commanderBanner.title.lastRecordedHull')}>
                <dt>{l10n('commanderBanner.text.hullIntegrity')}</dt>
                <dd>{details.hull}</dd>
              </div>
              <div title={l10n('commanderBanner.title.calculatedFittedMaximum')}>
                <dt>{l10n('commanderBanner.text.shieldStrength')}</dt>
                <dd>
                  {readings.shield == null
                    ? l10n('commanderBanner.text.unavailable')
                    : l10n('commanderBanner.text.mj', { value: formatNumber(readings.shield) })}
                </dd>
              </div>
              <div>
                <dt>{l10n('commanderBanner.text.rebuyCost')}</dt>
                <dd>{details.rebuy}</dd>
              </div>
            </dl>
            <button
              className="reference-loadout-link"
              aria-label={l10n('commanderBanner.accessible.openShipsBuilds')}
              onClick={() => useApp.getState().setPage('Ships & Builds')}
            >
              {l10n('commanderBanner.action.currentLoadout')}
            </button>
            <div className="reference-loadout">
              <strong>{customName || l10n('commanderBanner.text.recordedFittedModules')}</strong>
              <p>
                {details.tags.slice(0, 4).join(' | ') ||
                  l10n('commanderBanner.text.loadoutDetailsUnavailable')}
              </p>
            </div>
            <small className="reference-dps">
              {l10n('commanderBanner.text.dpsBurst')}
              {readings.dps == null
                ? l10n('commanderBanner.text.unavailable')
                : formatNumber(readings.dps)}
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
                  {c?.name
                    ? l10n('commanderBanner.text.cmdr', { value: c.name.replace(/^CMDR\s+/i, '') })
                    : l10n('commanderBanner.text.commanderUnknown')}
                </strong>
              </div>
              <div
                className="commander-credit"
                title={l10n('commanderBanner.title.balanceReconcilesAt')}
                aria-label={l10n('commanderBanner.accessible.commanderCredits')}
              >
                <Banknote size={17} aria-hidden="true" />
                <span>
                  {credits == null
                    ? l10n('commanderBanner.text.creditsUnknown')
                    : l10n('commanderBanner.text.cr', { credits: formatNumber(credits) })}
                </span>
              </div>
              <figcaption>
                <Ship size={17} aria-hidden="true" />
                <strong>
                  {symbol
                    ? `${name}${customName && customName !== name ? ` · ${customName}` : ''}`
                    : l10n('commanderBanner.text.noCurrentShip')}
                </strong>
              </figcaption>
              <div className="commander-location">
                <MapPin size={17} aria-hidden="true" />
                <span>{c?.system?.StarSystem || l10n('commanderBanner.text.locationUnknown')}</span>
              </div>
            </div>
          </div>
        </>
      )}
      {!artwork && (
        <p className="commander-artwork-missing">
          {symbol
            ? l10n('commanderBanner.text.shipArtworkUnavailable')
            : l10n('commanderBanner.text.awaitingShipTelemetry')}
        </p>
      )}
      {cinematicVisible && (
        <small
          className="commander-art-credit"
          title={l10n('commanderBanner.title.aiArtworkBased')}
        >
          {l10n('commanderBanner.text.aiArtworkFrontier')}
        </small>
      )}
      {photograph && (
        <small className="commander-art-credit" title={photo.profile}>
          {l10n('commanderBanner.text.artwork')}
          {'provider' in photo ? String(photo.provider) : l10n('commanderBanner.text.frontier')}
        </small>
      )}
      {!reference && (
        <dl className="banner-ship-stats">
          <div title={readings.rangeBasis}>
            <dt>
              <Gauge size={25} aria-hidden="true" />
              <span>{l10n('commanderBanner.text.jumpRange')}</span>
            </dt>
            <dd>
              {readings.range == null
                ? l10n('commanderBanner.text.unavailable')
                : l10n('commanderBanner.text.ly', { value: formatNumber(readings.range) })}
              {readings.rangeBasis.startsWith('Last') && readings.range != null && (
                <small>{l10n('commanderBanner.text.max')}</small>
              )}
            </dd>
          </div>
          <div title={l10n('commanderBanner.title.fittedWeaponBurst')}>
            <dt>
              <Crosshair size={25} aria-hidden="true" />
              <span>{l10n('commanderBanner.text.burstDps')}</span>
            </dt>
            <dd>
              {readings.dps == null
                ? l10n('commanderBanner.text.unavailable')
                : formatNumber(readings.dps)}
            </dd>
          </div>
          <div title={l10n('commanderBanner.title.calculatedMaximumShield')}>
            <dt>
              <Shield size={25} aria-hidden="true" />
              <span>{l10n('commanderBanner.text.shieldCapacity')}</span>
            </dt>
            <dd>
              {readings.shield == null
                ? l10n('commanderBanner.text.unavailable')
                : l10n('commanderBanner.text.mj', { value: formatNumber(readings.shield) })}
            </dd>
          </div>
        </dl>
      )}
    </figure>
  );
}
