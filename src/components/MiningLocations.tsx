import { useTranslation } from 'react-i18next';
import {
  gameLabel,
  miningGameLabel,
  useGameTermLocale,
} from '../localization/terminology/presentation';
import { useState } from 'react';
import { Globe2, Mountain, Orbit } from 'lucide-react';
import type { Commander, ProviderResult } from '../lib/types';
import type { NearbySearch } from '../lib/generated/NearbySearch';
import { spanshResults, querySpansh } from '../lib/spansh';
import { miningCatalogue } from '../lib/intelligence';
import { miningBodyRows, type MiningLocationKind } from '../lib/mining';
import { useApp } from '../lib/store';
import { displayLocale, errorText, formatNumber, formatTime } from '../lib/utils';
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
  const termLocale = useGameTermLocale();
  const { t: l10n } = useTranslation(['mining', 'common']);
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
  /** A searched material or commodity, by its English name, in the display language. */
  const targetName = (name: string) => {
    const material = miningCatalogue.raw.find((m) => m.name === name);
    return material
      ? gameLabel(termLocale, 'material', material.symbol, material.name)
      : miningGameLabel(termLocale, name, name);
  };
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
      setResult(await querySpansh(query, refresh));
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
          ? l10n('miningLocations.text.ringTypesSuitable')
          : kind === 'raw'
            ? l10n('miningLocations.text.landableBodiesReported')
            : l10n('miningLocations.text.landableBodiesReportedPlanetaryMining')}
      </p>
      {!enabled && (
        <div className="info-banner">{l10n('miningLocations.text.enableSpanshNearby')}</div>
      )}
      {demo && <p className="muted">{l10n('miningLocations.text.externalSearchesDisabled')}</p>}
      <form
        className="nearby-controls"
        onSubmit={(e) => {
          e.preventDefault();
          if (!disabled) void search();
        }}
      >
        <label className="field">
          {l10n('miningLocations.text.referenceSystem')}
          <input
            aria-label={l10n('miningLocations.accessible.referenceSystem', { title })}
            value={system}
            onChange={(e) => setSystem(e.target.value)}
            maxLength={200}
            placeholder={c?.system?.StarSystem || l10n('miningLocations.placeholder.systemName')}
          />
        </label>
        <label className="field">
          {l10n('miningLocations.text.radiusLy')}
          <SearchRadiusSelect
            kind="mining"
            label={l10n('miningLocations.label.radius', { title: String(title) })}
          />
        </label>
        {kind !== 'planetary' && (
          <label className="field">
            {kind === 'raw'
              ? l10n('miningLocations.text.rawMaterial')
              : l10n('miningLocations.text.commodity')}
            <select
              aria-label={l10n('miningLocations.accessible.target', { title })}
              value={target}
              onChange={(e) => setTarget(e.target.value)}
            >
              {kind === 'raw'
                ? miningCatalogue.raw.map((m) => (
                    <option key={m.name} value={m.name}>
                      {gameLabel(termLocale, 'material', m.symbol, m.name)} · G{m.grade}
                      {m.indexed ? '' : l10n('miningLocations.option.noPlanetaryIndex')}
                    </option>
                  ))
                : miningCatalogue.commodities
                    .filter((m) => m.rings.length)
                    .map((m) => (
                      <option key={m.name} value={m.name}>
                        {miningGameLabel(termLocale, m.name)}
                      </option>
                    ))}
            </select>
          </label>
        )}
        <div className="button-row">
          <Button type="submit" disabled={disabled}>
            {busy
              ? l10n('miningLocations.action.searching')
              : l10n('miningLocations.action.searchNearby')}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={busy || !enabled || demo || !lastSearch}
            onClick={() => void search(page, true, true)}
          >
            {l10n('miningLocations.action.refreshResults')}
          </Button>
        </div>
      </form>
      {kind === 'raw' && raw && (
        <p className="subtle">
          {gameLabel(termLocale, 'material', raw.symbol, raw.name)}
          {l10n('miningLocations.text.grade')}
          {raw.grade}
          {l10n('miningLocations.text.recordedStock')}{' '}
          {c?.materials[raw.symbol]?.count ?? l10n('common:status.unknown')}
          {!raw.indexed &&
            ' · This source has no planetary composition index for this material. Its availability remains unknown here.'}
        </p>
      )}
      {kind === 'planetary' && (
        <p className="subtle">
          {l10n('miningLocations.text.rhinoCommodities')}{' '}
          {miningCatalogue.commodities
            .filter((m) => m.planetary)
            .map((m) => miningGameLabel(termLocale, m.name, m.name))
            .join(', ')}
          {l10n('miningLocations.text.searchTheirSelling')}{' '}
          <a
            href="https://www.elitedangerous.com/news/updates/4-4-1-0"
            target="_blank"
            rel="noreferrer"
          >
            {l10n('miningLocations.text.frontierSurfaceMining')}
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
            {l10n('miningLocations.message.reference', {
              system: lastSearch?.system,
              value2: formatNumber(lastSearch?.radius),
              value3: lastSearch?.mineral ? ` · ${targetName(lastSearch.mineral)}` : '',
              value4: formatNumber(data?.count),
              value5: ' ',
              value6: page + 1,
            })}
          </p>
          <p className="subtle">{l10n('miningLocations.text.nearbyRecordsRecent')}</p>
          {rows.length ? (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>{l10n('miningLocations.text.systemBody')}</th>
                    <th>{l10n('miningLocations.text.distanceArrival')}</th>
                    <th>
                      {kind === 'raw'
                        ? l10n('miningLocations.text.materialShareSurface')
                        : kind === 'rings'
                          ? l10n('miningLocations.text.ringComposition')
                          : l10n('miningLocations.text.miningLocationsSurface')}
                    </th>
                    <th>
                      {kind === 'planetary'
                        ? l10n('miningLocations.text.signalObservation')
                        : l10n('miningLocations.text.bodyRecordUpdated')}
                    </th>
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
                        <small>
                          {l10n('miningLocations.message.ls', {
                            value: formatNumber(r.distance_to_arrival),
                          })}
                        </small>
                      </td>
                      <td>
                        {kind === 'raw'
                          ? `${formatNumber(r.share)}% ${targetName(lastSearch?.mineral ?? target)}`
                          : kind === 'rings'
                            ? r.ring
                            : l10n('miningLocations.text.reportedLocations', { sites: r.sites })}
                        <small>
                          {kind === 'rings'
                            ? l10n('miningLocations.text.prospectConfirm', {
                                composition: gameLabel(termLocale, 'ring', r.composition),
                              })
                            : `${(r.subtype && gameLabel(termLocale, 'planetClass', r.subtype, r.subtype)) || 'Body type unknown'} · ${typeof r.gravity !== 'number' || !Number.isFinite(r.gravity) ? 'Gravity unknown' : r.gravity.toLocaleString(displayLocale(), { maximumSignificantDigits: 3 }) + ' G'}`}
                        </small>
                        {kind === 'raw' && (
                          <small>
                            {r.volcanism_type || l10n('miningLocations.text.volcanismUnknown')}
                          </small>
                        )}
                        {kind === 'planetary' && (
                          <small>{l10n('miningLocations.text.siteCommoditiesUnknown')}</small>
                        )}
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
              {l10n('miningLocations.action.previous')}
            </Button>
            <Button
              variant="outline"
              disabled={
                busy || !enabled || demo || page >= 19 || (page + 1) * 50 >= result.data.count
              }
              onClick={() => void search(page + 1, false, true)}
            >
              {l10n('common:actions.next')}
            </Button>
          </div>
          <Source result={result} />
        </>
      )}
    </Panel>
  );
}
