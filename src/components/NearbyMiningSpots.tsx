import { useTranslation } from 'react-i18next';
import { reserveLevelKey } from '../lib/mining-console';
import { useState } from 'react';
import { Gem, RefreshCw } from 'lucide-react';
import {
  miningTargets,
  nearestMiningSpot,
  pristineReserve,
  type MiningSpotScan,
} from '../lib/mining-spots';
import type { Commander } from '../lib/types';
import { normalizeSearchRadius } from '../lib/search-preferences';
import { useApp } from '../lib/store';
import { formatNumber, formatTime } from '../lib/utils';
import { CandidateSystemName } from './Nearby';
import { miningGameLabel, useGameTermLocale } from '../localization/terminology/presentation';
import { SearchRadiusSelect } from './SearchRadiusSelect';
import { Button } from './ui/button';
import { useNow } from './records';

export function NearbyMiningSpots({
  scan,
  c,
  demo,
  enabled,
}: {
  scan?: MiningSpotScan;
  c?: Commander;
  demo: boolean;
  enabled: boolean;
}) {
  const { t: l10n } = useTranslation(['mining', 'common']);
  const reserveName = (value: string) => {
    const key = reserveLevelKey(value);
    return key ? l10n(key) : value;
  };
  const termLocale = useGameTermLocale();
  const spotSource = (source: 'Mapped' | 'Reported') =>
    source === 'Mapped'
      ? l10n('miningTerms.spotSource.mapped')
      : l10n('miningTerms.spotSource.reported');
  const now = useNow();
  const [commodity, setCommodity] = useState('All');
  const savedRadius = useApp((s) => normalizeSearchRadius(s.searchRadii.mining));
  const radius = scan?.radius ?? savedRadius;
  const rows =
    scan?.rows ??
    miningTargets.map((material) => ({
      material,
      spot: nearestMiningSpot(undefined, material, c, radius, demo, false),
      queried: false,
      loading: false,
      result: undefined,
      error: undefined,
    }));
  const origin = scan?.origin ?? c?.system?.StarSystem;
  return (
    <>
      <div
        className="mining-candidate-context"
        role="group"
        aria-label={l10n('nearbyMiningSpots.accessible.miningSearchControls')}
        title={l10n('nearbyMiningSpots.title.nearbyMiningWithin', {
          value: origin || 'unknown location',
          radius: formatNumber(radius),
        })}
      >
        <label className="mining-radius-label">
          <span>{l10n('nearbyMiningSpots.text.searchRange')}</span>
          <SearchRadiusSelect
            kind="mining"
            label={l10n('nearbyMiningSpots.label.dashboardMiningSearch')}
          />
        </label>
        <label className="mining-commodity-label">
          <span>{l10n('nearbyMiningSpots.text.commodity')}</span>
          <select
            aria-label={l10n('nearbyMiningSpots.accessible.dashboardMiningCommodity')}
            value={commodity}
            onChange={(event) => setCommodity(event.target.value)}
          >
            <option value="All">{l10n('nearbyMiningSpots.option.allCommodities')}</option>
            {miningTargets.map((material) => (
              <option key={material} value={material}>
                {miningGameLabel(termLocale, material, material)}
              </option>
            ))}
          </select>
        </label>
        <Button
          variant="ghost"
          size="icon"
          aria-label={l10n('nearbyMiningSpots.accessible.refreshMiningHotspots')}
          disabled={!scan?.eligible || scan.busy}
          onClick={() => scan?.refresh()}
        >
          <RefreshCw size={13} />
        </Button>
      </div>
      <div
        className="mining-candidates-list"
        role="region"
        aria-label={l10n('nearbyMiningSpots.accessible.nearbyMiningHotspots')}
        aria-busy={scan?.busy ?? false}
        tabIndex={0}
      >
        <div
          role="table"
          aria-label={l10n('nearbyMiningSpots.accessible.miningOpportunities')}
          className="opportunity-table mining-table"
        >
          <div role="row" className="opportunity-columns">
            <span role="columnheader">{l10n('nearbyMiningSpots.text.commodity')}</span>
            <span role="columnheader">{l10n('nearbyMiningSpots.text.ringSystem')}</span>
            <span role="columnheader">{l10n('nearbyMiningSpots.text.reserves')}</span>
            <span role="columnheader">{l10n('nearbyMiningSpots.text.source')}</span>
            <span role="columnheader">{l10n('nearbyMiningSpots.text.distance')}</span>
            <span role="columnheader">{l10n('nearbyMiningSpots.text.action')}</span>
          </div>
          <div role="rowgroup">
            {rows
              .filter((row) => commodity === 'All' || row.material === commodity)
              .map((row, index) => (
                <div
                  role="row"
                  className="mining-candidate-row opportunity-row"
                  key={row.material}
                  title={
                    row.spot
                      ? l10n('nearbyMiningSpots.title.hotspotObserved', {
                          source: spotSource(row.spot.source),
                          value: formatTime(row.spot.observed),
                          value3: row.spot.reserve
                            ? ` · ${l10n('miningTerms.spotTitle.reserves', { reserve: reserveName(row.spot.reserve) })}`
                            : '',
                          value4:
                            row.spot.source === 'Reported' && row.result
                              ? ` · ${
                                  Date.parse(row.result.expires_at) < now
                                    ? l10n('miningTerms.spotTitle.staleCachedReport')
                                    : row.result.classification === 'CACHED'
                                      ? l10n('miningTerms.spotTitle.cachedReport')
                                      : l10n('miningTerms.spotTitle.communityReport')
                                } · ${l10n('miningTerms.spotTitle.retrieved', { time: formatTime(row.result.retrieved_at) })}`
                              : '',
                        })
                      : ''
                  }
                >
                  <div role="cell" className="mining-candidate-summary opportunity-material">
                    <span className={`opportunity-icon tint-${index % 5}`}>
                      <Gem size={18} aria-hidden="true" />
                    </span>
                    <strong>{miningGameLabel(termLocale, row.material, row.material)}</strong>
                  </div>
                  {row.spot ? (
                    <>
                      <div role="cell" className="mining-candidate-location">
                        <span className="mining-spot-ring">{row.spot.ring}</span>
                        <small className="mining-candidate-name">
                          <span>{row.spot.system}</span> · {formatNumber(row.spot.count)}{' '}
                          {row.spot.count === 1
                            ? l10n('nearbyMiningSpots.text.hotspot')
                            : l10n('nearbyMiningSpots.text.hotspots')}
                        </small>
                      </div>
                      <span
                        role="cell"
                        className={`mining-reserve ${pristineReserve(row.spot.reserve) ? 'green' : ''}`}
                      >
                        {row.spot.reserve
                          ? reserveName(row.spot.reserve)
                          : l10n('common:status.unknown')}
                      </span>
                      <div role="cell">
                        <span
                          className={`mining-candidate-state ${row.spot.source === 'Mapped' ? 'pinpointed' : ''}`}
                        >
                          {demo
                            ? l10n('nearbyMiningSpots.text.replay')
                            : spotSource(row.spot.source)}
                        </span>
                      </div>
                      <span role="cell" className="mining-candidate-distance">
                        {formatNumber(row.spot.distance)} LY
                      </span>
                      <div role="cell" className="opportunity-copy">
                        <CandidateSystemName
                          key={row.spot.system}
                          name={row.spot.system}
                          compact
                          showName={false}
                        />
                      </div>
                    </>
                  ) : (
                    <small role="cell" className="opportunity-empty">
                      {demo ? (
                        l10n('nearbyMiningSpots.text.replaySearchesOff')
                      ) : !enabled ? (
                        l10n('nearbyMiningSpots.text.enableSpanshSearches')
                      ) : !origin ? (
                        l10n('nearbyMiningSpots.text.awaitingJournalLocation')
                      ) : row.loading ? (
                        l10n('nearbyMiningSpots.text.searching')
                      ) : row.error ? (
                        <span title={row.error}>
                          {l10n('nearbyMiningSpots.text.searchUnavailable')}
                        </span>
                      ) : row.queried ? (
                        row.result?.data.count === 0 ? (
                          l10n('nearbyMiningSpots.text.noIndexedHotspot', {
                            radius: formatNumber(radius),
                          })
                        ) : (
                          l10n('nearbyMiningSpots.text.noMappedHotspot')
                        )
                      ) : (
                        l10n('nearbyMiningSpots.text.waitingSearch')
                      )}
                    </small>
                  )}
                </div>
              ))}
          </div>
        </div>
      </div>
      <p className="opportunity-explanation">
        {l10n('nearbyMiningSpots.text.mappedJournalObservation')}
      </p>
      {scan?.busy && (
        <p className="intel-note" role="status">
          {l10n('nearbyMiningSpots.text.updatingNearbyHotspots')}
        </p>
      )}
    </>
  );
}
