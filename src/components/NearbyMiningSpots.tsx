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
import { SearchRadiusSelect } from './SearchRadiusSelect';
import { Button } from './ui/button';
import { useNow } from './records';

const reserveLabels: Record<string, string> = {
  PristineResources: 'Pristine',
  MajorResources: 'Major',
  CommonResources: 'Common',
  LowResources: 'Low',
  DepletedResources: 'Depleted',
};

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
        aria-label="Mining search controls"
        title={`Nearby mining from ${origin || 'unknown location'} within ${formatNumber(radius)} LY. Mapped current-system hotspots and recent nearby reports are preferred.`}
      >
        <label className="mining-radius-label">
          <span>Search range</span>
          <SearchRadiusSelect kind="mining" label="Dashboard mining search radius" />
        </label>
        <label className="mining-commodity-label">
          <span>Commodity</span>
          <select
            aria-label="Dashboard mining commodity"
            value={commodity}
            onChange={(event) => setCommodity(event.target.value)}
          >
            <option value="All">All commodities</option>
            {miningTargets.map((material) => (
              <option key={material} value={material}>
                {material}
              </option>
            ))}
          </select>
        </label>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Refresh mining hotspots"
          disabled={!scan?.eligible || scan.busy}
          onClick={() => scan?.refresh()}
        >
          <RefreshCw size={13} />
        </Button>
      </div>
      <div
        className="mining-candidates-list"
        role="region"
        aria-label="Nearby Mining Hotspots"
        aria-busy={scan?.busy ?? false}
        tabIndex={0}
      >
        <div
          role="table"
          aria-label="Mining opportunities"
          className="opportunity-table mining-table"
        >
          <div role="row" className="opportunity-columns">
            <span role="columnheader">Commodity</span>
            <span role="columnheader">Ring / system</span>
            <span role="columnheader">Reserves</span>
            <span role="columnheader">Source</span>
            <span role="columnheader">Distance</span>
            <span role="columnheader">Action</span>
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
                      ? `${row.spot.source} hotspot · Observed ${formatTime(row.spot.observed)}${row.spot.reserve ? ` · Reserves ${row.spot.reserve}` : ''}${row.spot.source === 'Reported' && row.result ? ` · ${Date.parse(row.result.expires_at) < now ? 'Stale cached report' : row.result.classification === 'CACHED' ? 'Cached report' : 'Community report'} · Retrieved ${formatTime(row.result.retrieved_at)}` : ''}`
                      : ''
                  }
                >
                  <div role="cell" className="mining-candidate-summary opportunity-material">
                    <span className={`opportunity-icon tint-${index % 5}`}>
                      <Gem size={18} aria-hidden="true" />
                    </span>
                    <strong>{row.material}</strong>
                  </div>
                  {row.spot ? (
                    <>
                      <div role="cell" className="mining-candidate-location">
                        <span className="mining-spot-ring">{row.spot.ring}</span>
                        <small className="mining-candidate-name">
                          <span>{row.spot.system}</span> · {formatNumber(row.spot.count)}{' '}
                          {row.spot.count === 1 ? 'hotspot' : 'hotspots'}
                        </small>
                      </div>
                      <span
                        role="cell"
                        className={`mining-reserve ${pristineReserve(row.spot.reserve) ? 'green' : ''}`}
                      >
                        {(row.spot.reserve &&
                          (reserveLabels[row.spot.reserve] ?? row.spot.reserve)) ||
                          'Unknown'}
                      </span>
                      <div role="cell">
                        <span
                          className={`mining-candidate-state ${row.spot.source === 'Mapped' ? 'pinpointed' : ''}`}
                        >
                          {demo ? 'Replay' : row.spot.source}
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
                        'Replay · Searches off'
                      ) : !enabled ? (
                        'Enable Spansh searches'
                      ) : !origin ? (
                        'Awaiting journal location'
                      ) : row.loading ? (
                        'Searching…'
                      ) : row.error ? (
                        <span title={row.error}>Search unavailable</span>
                      ) : row.queried ? (
                        row.result?.data.count === 0 ? (
                          `No indexed hotspot within ${formatNumber(radius)} LY`
                        ) : (
                          'No mapped hotspot in returned reports'
                        )
                      ) : (
                        'Waiting to search'
                      )}
                    </small>
                  )}
                </div>
              ))}
          </div>
        </div>
      </div>
      <p className="opportunity-explanation">
        Mapped: journal observation · Reported: community data · Reserves stay unknown until
        recorded.
      </p>
      {scan?.busy && (
        <p className="intel-note" role="status">
          Updating nearby hotspots…
        </p>
      )}
    </>
  );
}
