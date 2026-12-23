import { useTranslation } from 'react-i18next';
import { Radar, RefreshCw } from 'lucide-react';
import type { HgeCandidateScan } from '../lib/hge-candidates';
import { hgeRadius, pinpointedHge } from '../lib/hge-candidates';
import { hgeRules } from '../lib/intelligence';
import { formatNumber, formatTime } from '../lib/utils';
import { CandidateSystemName } from './CandidateSystemName';
import { Button } from './ui/button';
import { SearchRadiusSelect } from './SearchRadiusSelect';
import { useNow } from '../lib/use-now';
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
  c?: Commander | undefined;
}) {
  const { t: l10n } = useTranslation('exploration');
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
        aria-label={l10n('predictedHgeCandidates.accessible.hgeSearchControls')}
        title={l10n('predictedHgeCandidates.title.automaticScanWithin', {
          value: scan?.origin || 'unknown location',
          radius: formatNumber(radius),
        })}
      >
        <label className="hge-radius-label">
          <span>{l10n('predictedHgeCandidates.text.searchRange')}</span>
          <SearchRadiusSelect
            kind="hge"
            label={l10n('predictedHgeCandidates.label.dashboardHgeSearch')}
          />
        </label>
        <Button
          variant="ghost"
          size="icon"
          aria-label={l10n('predictedHgeCandidates.accessible.refreshHgeCandidates')}
          disabled={!scan?.eligible || scan.busy}
          onClick={() => scan?.refresh()}
        >
          <RefreshCw size={13} />
        </Button>
      </div>
      <div
        className="hge-candidates-list"
        role="region"
        aria-label={l10n('predictedHgeCandidates.accessible.predictedHgeCandidates')}
        aria-busy={scan?.busy ?? false}
        tabIndex={0}
      >
        <div
          role="table"
          aria-label={l10n('predictedHgeCandidates.accessible.hgeCandidateSystems')}
          className="opportunity-table hge-table"
        >
          <div role="row" className="opportunity-columns">
            <span role="columnheader">{l10n('predictedHgeCandidates.text.material')}</span>
            <span role="columnheader">{l10n('predictedHgeCandidates.text.system')}</span>
            <span role="columnheader">{l10n('predictedHgeCandidates.text.distance')}</span>
            <span role="columnheader">{l10n('predictedHgeCandidates.text.evidence')}</span>
            <span role="columnheader">{l10n('predictedHgeCandidates.text.action')}</span>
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
                      <small>{l10n('predictedHgeCandidates.text.engineeringMaterial')}</small>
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
                              ? l10n('predictedHgeCandidates.title.unexpiredHgeWas')
                              : l10n('predictedHgeCandidates.title.matchingCommunityFaction')
                          }
                        >
                          {pinpointed
                            ? l10n('predictedHgeCandidates.text.pinpointed')
                            : l10n('predictedHgeCandidates.text.predicted')}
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
                        l10n('predictedHgeCandidates.text.replaySearchesOff')
                      ) : !enabled ? (
                        l10n('predictedHgeCandidates.text.enableSpanshSearches')
                      ) : !scan?.origin ? (
                        l10n('predictedHgeCandidates.text.awaitingJournalLocation')
                      ) : row.loading ? (
                        l10n('predictedHgeCandidates.text.searching')
                      ) : row.error ? (
                        <span title={row.error}>
                          {l10n('predictedHgeCandidates.text.searchUnavailable')}
                        </span>
                      ) : row.queried ? (
                        row.result?.data.count === 0 ? (
                          l10n('predictedHgeCandidates.text.noIndexedMatch', {
                            radius: formatNumber(radius),
                          })
                        ) : (
                          l10n('predictedHgeCandidates.text.noVerifiedMatch')
                        )
                      ) : (
                        l10n('predictedHgeCandidates.text.waitingSearch')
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
        {l10n('predictedHgeCandidates.text.factionMatchesPredict')}
      </p>
      {scan?.busy && (
        <p className="intel-note" role="status">
          {l10n('predictedHgeCandidates.text.updatingCandidates')}
        </p>
      )}
    </>
  );
}
