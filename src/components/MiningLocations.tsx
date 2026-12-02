import { useState } from 'react';
import { Globe2, Mountain, Orbit } from 'lucide-react';
import type { Commander, ProviderResult } from '../lib/types';
import type { NearbySearch } from '../lib/generated/NearbySearch';
import { spanshResults } from '../lib/spansh';
import { miningCatalogue } from '../lib/intelligence';
import { miningBodyRows, type MiningLocationKind } from '../lib/mining';
import { useApp } from '../lib/store';
import { command } from '../lib/bridge';
import { errorText, formatNumber, formatTime } from '../lib/utils';
import { Button } from './ui/button';
import { Panel } from './ui/panel';
import { SearchRadiusSelect } from './SearchRadiusSelect';
import { CandidateSystemName } from './Nearby';
import { Source } from './Galaxy';
import { Empty } from './records';

export function MiningLocations({
  kind,
  c,
  demo,
  enabled,
}: {
  kind: MiningLocationKind;
  c?: Commander;
  demo: boolean;
  enabled: boolean;
}) {
  const [system, setSystem] = useState(''),
    [target, setTarget] = useState(kind === 'raw' ? 'Selenium' : 'Osmium'),
    [result, setResult] = useState<ProviderResult | null>(null),
    [lastSearch, setLastSearch] = useState<NearbySearch | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const radius = useApp((s) => s.searchRadii.mining);
  const title = {
    rings: 'Nearby Mining Ring Candidates',
    raw: 'Nearby Planetary Raw Materials',
    planetary: 'Nearby Rhino Mining Locations',
  }[kind];
  const raw = miningCatalogue.raw.find((m) => m.name === target);
  const disabled = busy || !enabled || demo || (kind === 'raw' && !raw?.indexed);
  async function search(page = 0, refresh = false, repeat = false) {
    const query: NearbySearch =
      repeat && lastSearch
        ? { ...lastSearch, page }
        : {
            kind,
            system: system.trim() || c?.system?.StarSystem || '',
            radius,
            mineral: kind === 'planetary' ? '' : target,
            page,
          };
    setBusy(true);
    setError('');
    try {
      setResult(await command<ProviderResult>('query_spansh', { search: query, refresh }));
      setLastSearch(query);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  const data = spanshResults(result);
  const rows = miningBodyRows(kind, data?.results ?? [], lastSearch?.mineral ?? target);
  const page = data?.page ?? 0;
  return (
    <Panel title={title} icon={kind === 'rings' ? Orbit : kind === 'raw' ? Mountain : Globe2}>
      <p className="subtle">
        {kind === 'rings'
          ? 'Ring types suitable for the selected commodity. Prospect asteroids to verify the resource; these are candidates, without a confirmed hotspot or yield.'
          : kind === 'raw'
            ? 'Landable bodies with a reported surface-material percentage. This is body composition, not a drop probability or an exact deposit location.'
            : 'Landable bodies with reported Planetary Mining Locations for Rhino exploration. Site-specific commodities and deposit coordinates are not supplied by these reports.'}
      </p>
      {!enabled && (
        <div className="info-banner">
          Enable “Spansh nearby searches” in Settings to search community records.
        </div>
      )}
      {demo && <p className="muted">External searches are disabled during simulated replay.</p>}
      <form
        className="nearby-controls"
        onSubmit={(e) => {
          e.preventDefault();
          if (!disabled) void search();
        }}
      >
        <label className="field">
          Reference system
          <input
            aria-label={`${title} reference system`}
            value={system}
            onChange={(e) => setSystem(e.target.value)}
            maxLength={200}
            placeholder={c?.system?.StarSystem || 'System name'}
          />
        </label>
        <label className="field">
          Radius (LY)
          <SearchRadiusSelect kind="mining" label={`${title} radius`} />
        </label>
        {kind !== 'planetary' && (
          <label className="field">
            {kind === 'raw' ? 'Raw material' : 'Commodity'}
            <select
              aria-label={`${title} target`}
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            >
              {kind === 'raw'
                ? miningCatalogue.raw.map((m) => (
                    <option key={m.name} value={m.name}>
                      {m.name} · G{m.grade}
                      {m.indexed ? '' : ' · No planetary index'}
                    </option>
                  ))
                : miningCatalogue.commodities
                    .filter((m) => m.rings.length)
                    .map((m) => <option key={m.name}>{m.name}</option>)}
            </select>
          </label>
        )}
        <div className="button-row">
          <Button type="submit" disabled={disabled}>
            {busy ? 'Searching…' : 'Search nearby'}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={busy || !enabled || demo || !lastSearch}
            onClick={() => void search(page, true, true)}
          >
            Refresh results
          </Button>
        </div>
      </form>
      {kind === 'raw' && raw && (
        <p className="subtle">
          {raw.name} · Grade {raw.grade} · Recorded stock:{' '}
          {c?.materials[raw.symbol]?.count ?? 'Unknown'}
          {!raw.indexed &&
            ' · This source has no planetary composition index for this material. Its availability remains unknown here.'}
        </p>
      )}
      {kind === 'planetary' && (
        <p className="subtle">
          Rhino commodities:{' '}
          {miningCatalogue.commodities
            .filter((m) => m.planetary)
            .map((m) => m.name)
            .join(', ')}
          . Search their selling markets below.{' '}
          <a
            href="https://www.elitedangerous.com/news/updates/4-4-1-0"
            target="_blank"
            rel="noreferrer"
          >
            Frontier surface-mining reference
          </a>
          .
        </p>
      )}
      {error && (
        <p role="alert" className="error-line">
          {error}
        </p>
      )}
      {result && (
        <>
          <p className="muted">
            Reference: {lastSearch?.system} · {formatNumber(lastSearch?.radius)} LY
            {lastSearch?.mineral ? ` · ${lastSearch.mineral}` : ''} · {formatNumber(data?.count)}{' '}
            indexed matches · Page {page + 1}
          </p>
          <p className="subtle">
            Nearby records with recent source dates are preferred within this page.
          </p>
          {rows.length ? (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>System / body</th>
                    <th>Distance / arrival</th>
                    <th>
                      {kind === 'raw'
                        ? 'Material share / surface'
                        : kind === 'rings'
                          ? 'Ring / composition'
                          : 'Mining locations / surface'}
                    </th>
                    <th>{kind === 'planetary' ? 'Signal observation' : 'Body record updated'}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={`${r.id || r.system_name + ':' + r.name}:${r.ring || ''}`}>
                      <td>
                        <CandidateSystemName name={r.system_name || 'Unknown'} />
                        <small>{r.name}</small>
                      </td>
                      <td>
                        {formatNumber(r.distance)} LY
                        <small>{formatNumber(r.distance_to_arrival)} ls</small>
                      </td>
                      <td>
                        {kind === 'raw'
                          ? `${formatNumber(r.share)}% ${lastSearch?.mineral}`
                          : kind === 'rings'
                            ? r.ring
                            : `${r.sites} reported locations`}
                        <small>
                          {kind === 'rings'
                            ? `${r.composition} · Prospect to confirm`
                            : `${r.subtype || 'Body type unknown'} · ${typeof r.gravity !== 'number' || !Number.isFinite(r.gravity) ? 'Gravity unknown' : r.gravity.toLocaleString(undefined, { maximumSignificantDigits: 3 }) + ' G'}`}
                        </small>
                        {kind === 'raw' && <small>{r.volcanism_type || 'Volcanism unknown'}</small>}
                        {kind === 'planetary' && <small>Site commodities unknown</small>}
                      </td>
                      <td>{formatTime(r.observed)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Empty
              text="No matching reported bodies on this page"
              detail="Community coverage is incomplete. Try another reference system, range or page."
            />
          )}
          <div className="button-row">
            <Button
              variant="outline"
              disabled={busy || !enabled || demo || page === 0}
              onClick={() => void search(page - 1, false, true)}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              disabled={
                busy || !enabled || demo || page >= 19 || (page + 1) * 50 >= result.data.count
              }
              onClick={() => void search(page + 1, false, true)}
            >
              Next
            </Button>
          </div>
          <Source result={result} />
        </>
      )}
    </Panel>
  );
}
