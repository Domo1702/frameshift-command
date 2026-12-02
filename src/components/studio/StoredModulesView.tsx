import { useState, type ReactNode } from 'react';
import { Boxes, Wrench, MapPin, Clock, Copy, type LucideIcon } from 'lucide-react';
import {
  catalog,
  componentName,
  componentSize,
  componentType,
  engineeringName,
} from '../../lib/catalog';
import { compatible, slotsFor, type Build } from '../../lib/builder';
import { moduleInformation, storedBase, storedEngineering } from '../../lib/ships-studio';
import { formatNumber, formatTime, formatTransferTime } from '../../lib/utils';
import { openStudioFeature } from '../../lib/studio-navigation';
import type { Commander, StoredModule } from '../../lib/types';
import { Panel } from '../ui/panel';
import { Button } from '../ui/button';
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
  const types = [...new Set(rows.map(componentType))].sort();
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
        `${componentName(m)} ${m.StarSystem ?? ''} ${m.StationName ?? ''}`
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
            : componentName(a.m).localeCompare(componentName(b.m)),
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
      await navigator.clipboard.writeText(moduleInformation(m));
      setNotice('Module information copied.');
    } catch (e) {
      onError(String(e));
    }
  }
  return (
    <>
      <div className="studio-summary-strip">
        {(
          [
            [Boxes, 'Total Stored Modules', rows.length, `${knownLocationCount} known systems`],
            [
              Wrench,
              'Engineered Modules',
              rows.filter((m) => storedEngineering(m).engineered).length,
              'Recorded engineering',
            ],
            [MapPin, 'Storage Locations', knownLocationCount, 'Known systems in snapshot'],
            [
              Clock,
              'Fastest Transfer',
              rows.some((m) => typeof m.TransferTime === 'number')
                ? formatTransferTime(
                    Math.min(
                      ...rows.flatMap((m) => (m.TransferTime != null ? [m.TransferTime] : [])),
                    ),
                  )
                : 'Unknown',
              'Recorded estimate',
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
      <Panel title="Filter Stored Modules" icon={Boxes}>
        <div className="studio-filter-toolbar">
          <label>
            Module Type
            <select
              aria-label="Stored module type"
              value={type}
              onChange={(e) => setType(e.target.value)}
            >
              <option value="">All types</option>
              {types.map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label>
            Size
            <select
              aria-label="Stored module size"
              value={size}
              onChange={(e) => setSize(e.target.value)}
            >
              <option value="">All sizes</option>
              {sizes.map((s) => (
                <option key={s} value={s}>
                  {s === 'unknown' ? 'Unknown size' : `Class ${s}`}
                </option>
              ))}
            </select>
          </label>
          <label>
            Storage Location
            <select
              aria-label="Storage location"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
            >
              <option value="">All locations</option>
              {locations.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </label>
          <label>
            Engineering State
            <select
              aria-label="Stored engineering state"
              value={engineering}
              onChange={(e) => setEngineering(e.target.value)}
            >
              <option value="">All states</option>
              <option value="yes">Engineered</option>
              <option value="no">No engineering recorded</option>
            </select>
          </label>
          <label className="studio-search">
            Search
            <input
              aria-label="Search stored modules"
              placeholder="Search modules…"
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
            Clear filters
          </Button>
        </div>
      </Panel>
      <Panel
        title="Known Stored Modules"
        icon={Boxes}
        action={
          <select
            aria-label="Sort stored modules"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="type">Module type / name</option>
            <option value="location">Storage location</option>
            <option value="cost">Transfer cost</option>
            <option value="time">Transfer time</option>
          </select>
        }
      >
        <p className="studio-caption" role="status">
          {filtered.length} of {rows.length} stored modules · estimates from the recorded snapshot
        </p>
        <div className="table-scroll studio-inventory-table">
          <table>
            <thead>
              <tr>
                <th>Module</th>
                <th>Class / Rating</th>
                <th>Engineering</th>
                <th>Stored At</th>
                <th>Transfer Cost</th>
                <th>Transfer Time</th>
                <th>Actions</th>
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
                        {componentName(m)}
                      </button>
                    </td>
                    <td>
                      {base ? `${base.class}${base.rating}` : (componentSize(m) ?? 'Unknown')}
                    </td>
                    <td>
                      {e.blueprint
                        ? `${engineeringName(e.blueprint)}${e.grade ? ` · G${e.grade}` : ''}`
                        : e.engineered
                          ? 'Recorded · details unknown'
                          : 'None recorded'}
                    </td>
                    <td>
                      {m.StarSystem || 'Unknown'}
                      <small>{m.StationName || 'Station unknown'}</small>
                    </td>
                    <td>
                      {typeof m.TransferCost === 'number'
                        ? `${formatNumber(m.TransferCost)} Cr`
                        : 'Unknown'}
                    </td>
                    <td>{formatTransferTime(m.TransferTime)}</td>
                    <td>
                      <Button
                        size="sm"
                        variant="outline"
                        aria-label={`Copy ${componentName(m)}`}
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
                        Plan Transfer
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
              ? 'No stored modules match these filters.'
              : 'No stored module snapshot recorded.'}
          </p>
        )}
        {notice && <p role="status">{notice}</p>}
      </Panel>
      {record && (
        <StudioModal
          title={transfer ? 'Plan Transfer — Information Only' : 'Stored Module Details'}
          onClose={() => setSelected(null)}
          actions={
            <>
              <Button variant="outline" onClick={() => void copy(record)}>
                Copy Module Information
              </Button>
              <Button
                variant="outline"
                disabled={!base}
                onClick={() =>
                  openStudioFeature('Components', c?.id ?? '', demo, { moduleId: base?.id })
                }
              >
                View Component Search
              </Button>
              <Button
                disabled={!slots.length}
                onClick={() => {
                  onReuse(record, target || slots[0].id);
                  setSelected(null);
                }}
              >
                Use Base Fit In Build Draft
              </Button>
            </>
          }
        >
          <h3>{componentName(record)}</h3>
          <dl className="studio-detail-lines">
            {[
              [
                'Engineering',
                storedEngineering(record).blueprint
                  ? engineeringName(storedEngineering(record).blueprint)
                  : 'None / unknown',
              ],
              ['Grade', storedEngineering(record).grade ?? 'Unknown'],
              // WHY: StoredModules does not report experimental effects.
              ['Experimental', 'Not recorded'],
              ['System', record.StarSystem || 'Unknown'],
              ['Station', record.StationName || 'Unknown'],
              [
                'Transfer Cost',
                typeof record.TransferCost === 'number'
                  ? `${formatNumber(record.TransferCost)} Cr`
                  : 'Unknown',
              ],
              ['Transfer Time', formatTransferTime(record.TransferTime)],
              ['Source', record.evidence?.provider || 'Journal snapshot'],
              ['Observed', formatTime(record.evidence?.observed_at)],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <p className="studio-notice">
            Plan Transfer is informational. Arrange any transfer inside Elite Dangerous. Reusing a
            module copies its catalog base fit only; actual inventory, location and recorded
            engineering remain unchanged.
          </p>
          <label>
            Compatible slot in {draft.name}
            <select
              aria-label="Stored module target slot"
              value={target || slots[0]?.id || ''}
              onChange={(e) => setTarget(e.target.value)}
            >
              {slots.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} · class {s.size}
                </option>
              ))}
            </select>
          </label>
          {!slots.length && (
            <p>
              No compatible slot in the current draft. Select an appropriate hull in Build Planner
              first.
            </p>
          )}
          <details>
            <summary>Compatible catalog hulls ({hulls.length})</summary>
            <p>{hulls.join(' · ') || 'Compatibility unavailable for this module.'}</p>
          </details>
        </StudioModal>
      )}
    </>
  );
}
