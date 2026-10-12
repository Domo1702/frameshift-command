import { RefreshCw } from 'lucide-react';
import type { HgeCandidateScan } from '../lib/hge-candidates';
import { hgeRadius, pinpointedHge } from '../lib/hge-candidates';
import { hgeRules } from '../lib/intelligence';
import { formatNumber, formatTime } from '../lib/utils';
import { CandidateSystemName } from './Nearby';
import { Button } from './ui/button';
import { SearchRadiusSelect } from './SearchRadiusSelect';
import { useNow } from './records';
import type { Commander } from '../lib/types';

export function PredictedHgeCandidates({
  scan,
  demo,
  enabled,
  c,
}: {
  scan?: HgeCandidateScan;
  demo: boolean;
  enabled: boolean;
  c?: Commander;
}) {
  const now = useNow();
  const radius = scan?.radius ?? hgeRadius;
  const rows =
    scan?.rows ??
    hgeRules.map((r) => ({
      material: r.material,
      loading: false,
      queried: false,
      candidate: undefined,
      result: undefined,
      error: undefined,
    }));
  return (
    <>
      <div
        className="hge-candidate-context"
        role="group"
        aria-label="HGE search controls"
        title={`Automatic scan from ${scan?.origin || 'unknown location'} within ${formatNumber(radius)} LY. Nearby matching systems with recent record dates are preferred.`}
      >
        <label className="hge-radius-label">
          <span>Search range</span>
          <SearchRadiusSelect kind="hge" label="Dashboard HGE search radius" />
        </label>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Refresh HGE candidates"
          disabled={!scan?.eligible || scan.busy}
          onClick={() => scan?.refresh()}
        >
          <RefreshCw size={13} />
        </Button>
      </div>
      <div
        className="hge-candidates-list"
        role="region"
        aria-label="Predicted HGE Candidates"
        aria-busy={scan?.busy ?? false}
        tabIndex={0}
      >
        {rows.map((row) => {
          const pinpointed = !!row.candidate && pinpointedHge(row.candidate, c, now, demo);
          const source = row.result
            ? `${Date.parse(row.result.expires_at) < now ? 'Stale cached report' : row.result.classification === 'CACHED' ? 'Cached report' : 'Community report'} · Record ${formatTime(row.candidate?.updated_at)} · Retrieved ${formatTime(row.result.retrieved_at)}`
            : '';
          return (
            <div className="hge-candidate-row" key={row.material} title={source}>
              <div className="hge-candidate-summary">
                <strong>{row.material}</strong>
                {row.candidate && (
                  <span
                    className={`hge-candidate-state ${pinpointed ? 'pinpointed' : ''}`}
                    title={
                      pinpointed
                        ? 'An unexpired HGE was observed in this system during the current visit. Its material is still predicted.'
                        : 'Matching community faction conditions; no active HGE location has been confirmed.'
                    }
                  >
                    {pinpointed ? 'Pinpointed' : 'Predicted'}
                  </span>
                )}
              </div>
              {row.candidate ? (
                <div className="hge-candidate-location">
                  <div className="hge-candidate-name">
                    <CandidateSystemName
                      key={row.candidate.name}
                      name={row.candidate.name}
                      compact
                    />
                  </div>
                  <span className="hge-candidate-distance">
                    {formatNumber(row.candidate.distance)} LY
                  </span>
                </div>
              ) : (
                <small>
                  {demo ? (
                    'Replay · Searches off'
                  ) : !enabled ? (
                    'Enable Spansh searches'
                  ) : !scan?.origin ? (
                    'Awaiting journal location'
                  ) : row.loading ? (
                    'Searching…'
                  ) : row.error ? (
                    <span title={row.error}>Search unavailable</span>
                  ) : row.queried ? (
                    row.result?.data.count === 0 ? (
                      `No indexed match within ${formatNumber(radius)} LY`
                    ) : (
                      'No verified match in returned reports'
                    )
                  ) : (
                    'Waiting to search'
                  )}
                </small>
              )}
            </div>
          );
        })}
      </div>
      {scan?.busy && (
        <p className="intel-note" role="status">
          Updating candidates…
        </p>
      )}
    </>
  );
}
