import { RefreshCw } from 'lucide-react';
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
        {rows.map((row) => (
          <div
            className="mining-candidate-row"
            key={row.material}
            title={
              row.spot
                ? `${row.spot.source} hotspot · Observed ${formatTime(row.spot.observed)}${row.spot.reserve ? ` · Reserves ${row.spot.reserve}` : ''}${row.spot.source === 'Reported' && row.result ? ` · ${Date.parse(row.result.expires_at) < Date.now() ? 'Stale cached report' : row.result.classification === 'CACHED' ? 'Cached report' : 'Community report'} · Retrieved ${formatTime(row.result.retrieved_at)}` : ''}`
                : ''
            }
          >
            <div className="mining-candidate-summary">
              <strong>{row.material}</strong>
              {row.spot && (
                <span
                  className={`mining-candidate-state ${row.spot.source === 'Mapped' ? 'pinpointed' : ''}`}
                >
                  {demo ? 'Replay' : row.spot.source}
                </span>
              )}
            </div>
            {row.spot ? (
              <>
                <div className="mining-candidate-location">
                  <div className="mining-candidate-name">
                    <CandidateSystemName key={row.spot.system} name={row.spot.system} compact />
                  </div>
                  <span className="mining-candidate-distance">
                    {formatNumber(row.spot.distance)} LY
                  </span>
                </div>
                <small className="mining-spot-ring">
                  {row.spot.ring} · {formatNumber(row.spot.count)}{' '}
                  {row.spot.count === 1 ? 'hotspot' : 'hotspots'}
                  {pristineReserve(row.spot.reserve) && <span className="green"> · Pristine</span>}
                </small>
              </>
            ) : (
              <small>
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
      {scan?.busy && (
        <p className="intel-note" role="status">
          Updating nearby hotspots…
        </p>
      )}
    </>
  );
}
