import { useTranslation } from 'react-i18next';
import { useState, type ReactNode } from 'react';
import { Boxes, Wrench, MapPin, Clock, Copy, type LucideIcon } from 'lucide-react';
import { catalog, componentSize, componentType } from '../../lib/catalog';
import { compatible, slotsFor, type Build } from '../../lib/builder';
import {
  moduleInformation,
  storedBase,
  storedEngineering,
  useStudioText,
} from '../../lib/ships-studio';
import { formatNumber, formatTime, formatTransferTime } from '../../lib/utils';
import { openStudioFeature } from '../../lib/studio-navigation';
import type { Commander, StoredModule } from '../../lib/types';
import { Panel } from '../ui/panel';
import { Button } from '../ui/button';
import { englishLocale } from '../../localization/locale-registry';
import { useGameTermLocale } from '../../localization/terminology/presentation';
import { StudioModal } from './StudioModal';

export function StoredModulesView({
  c,
  demo,
  draft,
  onReuse,
  onError,
}: {
  c?: Commander;
  demo: boolean;
  draft: Build;
  onReuse: (record: StoredModule, slot: string) => void;
  onError: (s: string) => void;
}) {
  const { t: l10n } = useTranslation(['commander', 'common']);
  const locale = useGameTermLocale();
  const studio = useStudioText();
  const moduleNames = studio.moduleNames;
  const rows = c?.stored_modules ?? [];
  const [type, setType] = useState(''),
    [size, setSize] = useState(''),
    [location, setLocation] = useState(''),
    [engineering, setEngineering] = useState(''),
    [search, setSearch] = useState(''),
    [sort, setSort] = useState('type');
  const [selected, setSelected] = useState<number | null>(null),
    [target, setTarget] = useState(''),
    [transfer, setTransfer] = useState(false),
    [notice, setNotice] = useState('');
  // Each module type (the filter's value, in English) with the symbol of a stored module of that type, to name it by.
  const typeSymbols = new Map(rows.map((m) => [componentType(m), m.Name ?? '']));
  const typeLabel = (type: string) => studio.moduleType(type, typeSymbols.get(type) ?? '');
  const types = [...typeSymbols.keys()].sort();
  // English keeps this order; another language lists the types by their names there.
  if (locale !== englishLocale)
    types.sort((a, b) => typeLabel(a).localeCompare(typeLabel(b), locale));
  const sizes = [...new Set(rows.map((m) => String(componentSize(m) ?? 'unknown')))].sort();
  const locations = [...new Set(rows.map((m) => m.StarSystem || 'Unknown'))].sort();
  const knownLocationCount = locations.filter((location) => location !== 'Unknown').length;
  const filtered = rows
    .map((m, i) => ({ m, i }))
    .filter(
      ({ m }) =>
        (!type || componentType(m) === type) &&
        (!size || String(componentSize(m) ?? 'unknown') === size) &&
        (!location || (m.StarSystem || 'Unknown') === location) &&
        (!engineering || storedEngineering(m).engineered === (engineering === 'yes')) &&
        `${moduleNames.label(m)} ${m.StarSystem ?? ''} ${m.StationName ?? ''}`
          .toLowerCase()
          .includes(search.toLowerCase()),
    )
    .sort((a, b) =>
      sort === 'cost'
        ? (a.m.TransferCost ?? Infinity) - (b.m.TransferCost ?? Infinity)
        : sort === 'time'
          ? (a.m.TransferTime ?? Infinity) - (b.m.TransferTime ?? Infinity)
          : sort === 'location'
            ? String(a.m.StarSystem ?? '').localeCompare(String(b.m.StarSystem ?? ''))
            : moduleNames.label(a.m).localeCompare(moduleNames.label(b.m)),
    );
  const record = selected != null ? rows[selected] : undefined;
  const base = record ? storedBase(record) : undefined;
  const slots = base ? slotsFor(draft.ship).filter((s) => compatible(s, base)) : [];
  const hulls = base
    ? Object.entries(catalog.ships)
        .filter(([key]) => slotsFor(key).some((s) => compatible(s, base)))
        .map(([, hull]) => hull.properties.name)
    : [];
  async function copy(m: StoredModule) {
    try {
      await navigator.clipboard.writeText(
        // The blueprint as recorded, unless the display language has a name for it.
        moduleInformation(m, moduleNames.label, studio.text, (id) => moduleNames.blueprint(id, id)),
      );
      setNotice(l10n('storedModulesView.message.copied'));
    } catch {
      onError(l10n('storedModulesView.message.clipboardUnavailable'));
    }
  }
  return (
    <>
      <div className="studio-summary-strip">
        {(
          [
            [
              Boxes,
              l10n('storedModulesView.summary.total'),
              rows.length,
              l10n('storedModulesView.summary.knownSystems', { count: knownLocationCount }),
            ],
            [
              Wrench,
              l10n('storedModulesView.summary.engineered'),
              rows.filter((m) => storedEngineering(m).engineered).length,
              l10n('storedModulesView.summary.recordedEngineering'),
            ],
            [
              MapPin,
              l10n('storedModulesView.summary.locations'),
              knownLocationCount,
              l10n('storedModulesView.summary.knownInSnapshot'),
            ],
            [
              Clock,
              l10n('storedModulesView.summary.fastestTransfer'),
              rows.some((m) => typeof m.TransferTime === 'number')
                ? formatTransferTime(
                    Math.min(
                      ...rows.flatMap((m) => (m.TransferTime != null ? [m.TransferTime] : [])),
                    ),
                  )
                : l10n('common:status.unknown'),
              l10n('storedModulesView.summary.recordedEstimate'),
            ],
          ] satisfies [LucideIcon, string, ReactNode, string][]
        ).map(([I, label, value, detail]) => {
          return (
            <div key={String(label)}>
              <I />
              <span>
                <small>{String(label)}</small>
                <strong>{String(value)}</strong>
                <small>{String(detail)}</small>
              </span>
            </div>
          );
        })}
      </div>
      <Panel title={l10n('storedModulesView.title.filterStoredModules')} icon={Boxes}>
        <div className="studio-filter-toolbar">
          <label>
            {l10n('storedModulesView.text.moduleType')}
            <select
              aria-label={l10n('storedModulesView.accessible.storedModuleType')}
              value={type}
              onChange={(e) => setType(e.target.value)}
            >
              <option value="">{l10n('storedModulesView.option.allTypes')}</option>
              {types.map((t) => (
                <option key={t} value={t}>
                  {typeLabel(t)}
                </option>
              ))}
            </select>
          </label>
          <label>
            {l10n('storedModulesView.text.size')}
            <select
              aria-label={l10n('storedModulesView.accessible.storedModuleSize')}
              value={size}
              onChange={(e) => setSize(e.target.value)}
            >
              <option value="">{l10n('storedModulesView.option.allSizes')}</option>
              {sizes.map((s) => (
                <option key={s} value={s}>
                  {s === 'unknown'
                    ? l10n('storedModulesView.option.unknownSize')
                    : l10n('storedModulesView.option.class', { s: String(s) })}
                </option>
              ))}
            </select>
          </label>
          <label>
            {l10n('storedModulesView.text.storageLocation')}
            <select
              aria-label={l10n('storedModulesView.accessible.storageLocation')}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            >
              <option value="">{l10n('storedModulesView.option.allLocations')}</option>
              {locations.map((l) => (
                <option key={l} value={l}>
                  {l === 'Unknown' ? l10n('common:status.unknown') : l}
                </option>
              ))}
            </select>
          </label>
          <label>
            {l10n('storedModulesView.text.engineeringState')}
            <select
              aria-label={l10n('storedModulesView.accessible.storedEngineeringState')}
              value={engineering}
              onChange={(e) => setEngineering(e.target.value)}
            >
              <option value="">{l10n('storedModulesView.option.allStates')}</option>
              <option value="yes">{l10n('storedModulesView.option.engineered')}</option>
              <option value="no">{l10n('storedModulesView.option.noEngineeringRecorded')}</option>
            </select>
          </label>
          <label className="studio-search">
            {l10n('common:actions.search')}
            <input
              aria-label={l10n('storedModulesView.accessible.searchStoredModules')}
              placeholder={l10n('storedModulesView.placeholder.searchModules')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <Button
            variant="outline"
            onClick={() => {
              setType('');
              setSize('');
              setLocation('');
              setEngineering('');
              setSearch('');
            }}
          >
            {l10n('storedModulesView.action.clearFilters')}
          </Button>
        </div>
      </Panel>
      <Panel
        title={l10n('storedModulesView.title.knownStoredModules')}
        icon={Boxes}
        action={
          <select
            aria-label={l10n('storedModulesView.accessible.sortStoredModules')}
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="type">{l10n('storedModulesView.option.moduleTypeName')}</option>
            <option value="location">{l10n('storedModulesView.option.storageLocation')}</option>
            <option value="cost">{l10n('storedModulesView.option.transferCost')}</option>
            <option value="time">{l10n('storedModulesView.option.transferTime')}</option>
          </select>
        }
      >
        <p className="studio-caption" role="status">
          {l10n('storedModulesView.message.storedModulesEstimates', {
            length: filtered.length,
            length2: rows.length,
          })}
        </p>
        <div className="table-scroll studio-inventory-table">
          <table>
            <thead>
              <tr>
                <th>{l10n('storedModulesView.text.module')}</th>
                <th>{l10n('storedModulesView.text.classRating')}</th>
                <th>{l10n('storedModulesView.text.engineering')}</th>
                <th>{l10n('storedModulesView.text.storedAt')}</th>
                <th>{l10n('storedModulesView.text.transferCost')}</th>
                <th>{l10n('storedModulesView.text.transferTime')}</th>
                <th>{l10n('storedModulesView.text.actions')}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(({ m, i }) => {
                const e = storedEngineering(m),
                  base = storedBase(m);
                return (
                  <tr key={i}>
                    <td>
                      <button
                        className="studio-text-button"
                        onClick={() => {
                          setSelected(i);
                          setTarget('');
                          setTransfer(false);
                        }}
                      >
                        {moduleNames.label(m)}
                      </button>
                    </td>
                    <td>
                      {base
                        ? `${base.class}${base.rating}`
                        : (componentSize(m) ?? l10n('common:status.unknown'))}
                    </td>
                    <td>
                      {e.blueprint
                        ? `${studio.blueprint(e.blueprint)}${e.grade ? ` · G${e.grade}` : ''}`
                        : e.engineered
                          ? l10n('storedModulesView.text.recordedDetailsUnknown')
                          : l10n('storedModulesView.text.noneRecorded')}
                    </td>
                    <td>
                      {m.StarSystem || l10n('common:status.unknown')}
                      <small>
                        {m.StationName || l10n('storedModulesView.text.stationUnknown')}
                      </small>
                    </td>
                    <td>
                      {typeof m.TransferCost === 'number'
                        ? l10n('storedModulesView.text.cr', { value: formatNumber(m.TransferCost) })
                        : l10n('common:status.unknown')}
                    </td>
                    <td>{formatTransferTime(m.TransferTime)}</td>
                    <td>
                      <Button
                        size="sm"
                        variant="outline"
                        aria-label={l10n('storedModulesView.accessible.copy', {
                          m: moduleNames.label(m),
                        })}
                        onClick={() => void copy(m)}
                      >
                        <Copy size={13} />
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setSelected(i);
                          setTarget('');
                          setTransfer(true);
                        }}
                      >
                        {l10n('storedModulesView.action.planTransfer')}
                      </Button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!filtered.length && (
          <p>
            {rows.length
              ? l10n('storedModulesView.text.noStoredModules')
              : l10n('storedModulesView.text.noStoredModule')}
          </p>
        )}
        {notice && <p role="status">{notice}</p>}
      </Panel>
      {record && (
        <StudioModal
          title={
            transfer
              ? l10n('storedModulesView.title.planTransferInformation')
              : l10n('storedModulesView.title.storedModuleDetails')
          }
          onClose={() => setSelected(null)}
          actions={
            <>
              <Button variant="outline" onClick={() => void copy(record)}>
                {l10n('storedModulesView.action.copyModuleInformation')}
              </Button>
              <Button
                variant="outline"
                disabled={!base}
                onClick={() =>
                  openStudioFeature('Components', c?.id ?? '', demo, { moduleId: base?.id })
                }
              >
                {l10n('storedModulesView.action.viewComponentSearch')}
              </Button>
              <Button
                disabled={!slots.length}
                onClick={() => {
                  onReuse(record, target || slots[0].id);
                  setSelected(null);
                }}
              >
                {l10n('storedModulesView.action.useBaseFit')}
              </Button>
            </>
          }
        >
          <h3>{moduleNames.label(record)}</h3>
          <dl className="studio-detail-lines">
            {[
              [
                'engineering',
                l10n('storedModulesView.text.engineering'),
                storedEngineering(record).blueprint
                  ? studio.blueprint(storedEngineering(record).blueprint)
                  : l10n('storedModulesView.detail.noneOrUnknown'),
              ],
              [
                'grade',
                l10n('storedModulesView.detail.grade'),
                storedEngineering(record).grade ?? l10n('common:status.unknown'),
              ],
              // WHY: StoredModules does not report experimental effects.
              [
                'experimental',
                l10n('storedModulesView.detail.experimental'),
                l10n('storedModulesView.detail.notRecorded'),
              ],
              [
                'system',
                l10n('storedModulesView.detail.system'),
                record.StarSystem || l10n('common:status.unknown'),
              ],
              [
                'station',
                l10n('storedModulesView.detail.station'),
                record.StationName || l10n('common:status.unknown'),
              ],
              [
                'cost',
                l10n('storedModulesView.text.transferCost'),
                typeof record.TransferCost === 'number'
                  ? l10n('storedModulesView.text.cr', { value: formatNumber(record.TransferCost) })
                  : l10n('common:status.unknown'),
              ],
              [
                'time',
                l10n('storedModulesView.text.transferTime'),
                formatTransferTime(record.TransferTime),
              ],
              [
                'source',
                l10n('storedModulesView.detail.source'),
                record.evidence?.provider || l10n('storedModulesView.detail.journalSnapshot'),
              ],
              [
                'observed',
                l10n('storedModulesView.detail.observed'),
                formatTime(record.evidence?.observed_at),
              ],
            ].map(([id, label, value]) => (
              <div key={id}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <p className="studio-notice">
            {l10n('storedModulesView.text.planTransferInformational')}
          </p>
          <label>
            {l10n('storedModulesView.text.compatibleSlotIn', { build: draft.name })}
            <select
              aria-label={l10n('storedModulesView.accessible.storedModuleTarget')}
              value={target || slots[0]?.id || ''}
              onChange={(e) => setTarget(e.target.value)}
            >
              {slots.map((s) => (
                <option key={s.id} value={s.id}>
                  {l10n('storedModulesView.message.destinationSlot', {
                    name: studio.slot(s),
                    size: s.size,
                  })}
                </option>
              ))}
            </select>
          </label>
          {!slots.length && <p>{l10n('storedModulesView.text.noCompatibleSlot')}</p>}
          <details>
            <summary>
              {l10n('storedModulesView.message.compatibleCatalogHulls', { length: hulls.length })}
            </summary>
            <p>{hulls.join(' · ') || l10n('storedModulesView.text.compatibilityUnavailableFor')}</p>
          </details>
        </StudioModal>
      )}
    </>
  );
}
