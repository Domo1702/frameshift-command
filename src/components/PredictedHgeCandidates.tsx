import { Radar, RefreshCw } from 'lucide-react';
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
        <div
          role="table"
          aria-label="HGE candidate systems"
          className="opportunity-table hge-table"
        >
          <div role="row" className="opportunity-columns">
            <span role="columnheader">Material</span>
            <span role="columnheader">System</span>
            <span role="columnheader">Distance</span>
            <span role="columnheader">Evidence</span>
            <span role="columnheader">Action</span>
          </div>
          <div role="rowgroup">
            {rows.map((row, index) => {
              const pinpointed = !!row.candidate && pinpointedHge(row.candidate, c, now, demo);
              const source = row.result
                ? `${Date.parse(row.result.expires_at) < now ? 'Stale cached report' : row.result.classification === 'CACHED' ? 'Cached report' : 'Community report'} · Record ${formatTime(row.candidate?.updated_at)} · Retrieved ${formatTime(row.result.retrieved_at)}`
                : '';
              return (
                <div
                  role="row"
                  className="hge-candidate-row opportunity-row"
                  key={row.material}
                  title={source}
                >
                  <div role="cell" className="hge-candidate-summary opportunity-material">
                    <span className={`opportunity-icon tint-${index % 5}`}>
                      <Radar size={19} aria-hidden="true" />
                    </span>
                    <div>
                      <strong>{row.material}</strong>
                      <small>Engineering material</small>
                    </div>
                  </div>
                  {row.candidate ? (
                    <>
                      <div role="cell" className="hge-candidate-location">
                        <span className="hge-candidate-name">{row.candidate.name}</span>
                      </div>
                      <span role="cell" className="hge-candidate-distance">
                        {formatNumber(row.candidate.distance)} LY
                      </span>
                      <div role="cell">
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
                      </div>
                      <div role="cell" className="opportunity-copy">
                        <CandidateSystemName
                          key={row.candidate.name}
                          name={row.candidate.name}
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
        </div>
      </div>
      <p className="opportunity-explanation">
        Faction matches predict materials. Pinpointed identifies an active journal HGE; its contents
        remain predicted.
      </p>
      {scan?.busy && (
        <p className="intel-note" role="status">
          Updating candidates…
        </p>
      )}
    </>
  );
}
