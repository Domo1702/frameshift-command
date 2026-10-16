import { useRef, useState } from 'react';
import { Ship, Boxes, FilePlus2, Layers3, Eye } from 'lucide-react';
import {
  componentName,
  componentSize,
  engineeringName,
  journalSlotName,
  shipCatalogKey,
  shipName,
} from '../../lib/catalog';
import { newBuild, type Build } from '../../lib/builder';
import { recordedDraft, storedBase } from '../../lib/ships-studio';
import { shipReadings } from '../../lib/ship-readings';
import { commanderDetails } from '../../lib/console-details';
import { shipJournalSymbol } from '../../lib/catalog';
import { formatNumber, formatTime } from '../../lib/utils';
import type { Commander, JournalRecord } from '../../lib/types';
import { ShipVisual } from '../ShipVisual';
import { StudioModal } from './StudioModal';
import { ShipArtwork } from './ShipArtwork';
import { Panel } from '../ui/panel';
import { Button } from '../ui/button';

export function FleetView({
  c,
  selected,
  onSelect,
  onDraft,
  onStored,
  onError,
}: {
  c?: Commander;
  selected?: string;
  onSelect: (id: string) => void;
  onDraft: (b: Build) => void;
  onStored: () => void;
  onError: (message: string) => void;
}) {
  const [sort, setSort] = useState('type');
  const [viewer, setViewer] = useState(false);
  const loadout = useRef<HTMLDivElement>(null);
  const entries = Object.entries(c?.ships ?? {}).sort(([a, x], [b, y]) =>
    sort === 'recent'
      ? String(y.timestamp ?? y.evidence?.observed_at ?? '').localeCompare(
          String(x.timestamp ?? x.evidence?.observed_at ?? ''),
        )
      : (sort === 'name'
          ? String(x.ShipName || shipName(x.Ship)).localeCompare(
              String(y.ShipName || shipName(y.Ship)),
            )
          : shipName(x.Ship).localeCompare(shipName(y.Ship))) || a.localeCompare(b),
  );
  const id = selected && c?.ships[selected] ? selected : (c?.current_ship ?? entries[0]?.[0]);
  const ship = id ? c?.ships[id] : undefined;
  if (!ship || !c)
    return (
      <Panel title="My Fleet" icon={Ship}>
        <p>No ships recorded. LoadGame, Loadout and StoredShips events populate your fleet.</p>
      </Panel>
    );
  const symbol = shipJournalSymbol(ship.Ship ?? '');
  const observed = { ...c, current_ship: id };
  const readings = shipReadings(observed),
    details = commanderDetails(observed);
  const current = id === c.current_ship;
  const modules: JournalRecord[] | undefined = Array.isArray(ship.Modules)
    ? ship.Modules
    : undefined;
  const groups = [
    ['Core Internals', (s: string) => !/^(slot|military|.*hardpoint)/i.test(s)],
    ['Optional Internals', (s: string) => /^(slot|military)/i.test(s)],
    ['Hardpoints', (s: string) => /^(small|medium|large|huge)hardpoint/i.test(s)],
    ['Utility Mounts', (s: string) => /^tinyhardpoint/i.test(s)],
  ] as const;
  const draft = (fromRecorded: boolean) => {
    try {
      const hull = shipCatalogKey(ship.Ship);
      if (!hull) throw Error('This hull is not supported by the bundled catalog.');
      onDraft(fromRecorded ? recordedDraft(ship) : newBuild(hull));
    } catch (error) {
      onError(String(error));
    }
  };
  return (
    <>
      <div className="studio-fleet-grid">
        <section className="studio-fleet-hero studio-frame">
          <ShipArtwork symbol={symbol} className="studio-fleet-cinematic" />
          <div className="studio-fleet-shade" />
          <div className="studio-fleet-facts">
            <h2>
              <Ship size={23} />
              {shipName(symbol)}
            </h2>
            <p className="cyan">{ship.ShipName || 'No custom ship name recorded'}</p>
            <dl>
              {[
                ['Ship Name', ship.ShipName || 'Unknown'],
                ['Hull', shipName(symbol)],
                ['Ship ID', id],
                [
                  current ? 'Current System' : 'Last System',
                  current
                    ? c.system?.StarSystem || ship.StarSystem || 'Unknown'
                    : ship.StarSystem || 'Unknown',
                ],
                ['Station (recorded)', ship.StationName || 'Unknown'],
                ['Last Observed', formatTime(ship.timestamp || ship.evidence?.observed_at)],
                ['Rebuy Value', details.rebuy],
                ['Cargo Capacity', details.cargo],
                [
                  'Jump Range',
                  readings.range == null
                    ? 'Unavailable'
                    : `${formatNumber(readings.range)} LY · ${readings.rangeBasis.startsWith('Last') ? 'recorded max' : 'live fuel/cargo'}`,
                ],
                [
                  'Engineering',
                  modules
                    ? `${modules.filter((m) => m.Engineering).length} / ${modules.length} recorded modules`
                    : 'Unknown',
                ],
                ['Provenance', current ? 'Current ship · journal' : 'Stored / last recorded'],
                ['Source', ship.evidence?.provider || 'Journal snapshot'],
              ].map(([name, value]) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <small className="studio-source">
              {ship.loadout_status || 'Loadout status unknown'}
            </small>
          </div>
          <div className="studio-hero-actions">
            <Button onClick={() => setViewer(true)}>
              <Eye size={15} />
              View Ship Model
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                loadout.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
              }
            >
              View Loadout
            </Button>
            <Button variant="outline" onClick={() => draft(false)}>
              <FilePlus2 size={14} />
              Create Empty Draft
            </Button>
            <Button variant="outline" disabled={!modules} onClick={() => draft(true)}>
              Create From Recorded Loadout
            </Button>
            <Button variant="outline" onClick={onStored}>
              <Boxes size={14} />
              Stored Modules
            </Button>
          </div>
        </section>
        <Panel
          title={`My Fleet · ${entries.length} ships recorded`}
          icon={Ship}
          className="studio-fleet-list"
          action={
            <select aria-label="Fleet sort" value={sort} onChange={(e) => setSort(e.target.value)}>
              <option value="type">Ship type (A–Z)</option>
              <option value="name">Name (A–Z)</option>
              <option value="recent">Last observation</option>
            </select>
          }
        >
          {entries.map(([key, s]) => (
            <button
              key={key}
              className={`studio-fleet-row ${key === id ? 'selected' : ''}`}
              aria-pressed={key === id}
              onClick={() => onSelect(key)}
            >
              <ShipArtwork symbol={s.Ship ?? ''} />
              <span>
                <strong>{shipName(s.Ship)}</strong>
                <span className="cyan">{s.ShipName || 'Unnamed ship'}</span>
                <small>{key === c.current_ship ? 'Current ship' : 'Recorded ship'}</small>
              </span>
              <span>
                <span>
                  {key === c.current_ship
                    ? c.system?.StarSystem || s.StarSystem || 'Unknown'
                    : s.StarSystem || 'Unknown'}
                </span>
                <small>{s.StationName || 'Station unknown'}</small>
                <small>
                  {Array.isArray(s.Modules)
                    ? `${s.Modules.length} modules recorded`
                    : 'Loadout unknown'}
                </small>
              </span>
            </button>
          ))}
        </Panel>
      </div>
      <div ref={loadout}>
        <Panel title={`${ship.ShipName || shipName(symbol)} — Loadout Summary`} icon={Layers3}>
          <p className="studio-caption">
            Recorded fitted modules · {ship.loadout_status || 'Freshness unknown'}
          </p>
          {modules ? (
            <div className="studio-recorded-loadout">
              {groups.map(([name, matches]) => {
                const rows = modules.filter((m) => matches(m.Slot ?? ''));
                return rows.length ? (
                  <details key={name} open>
                    <summary>
                      {name} ({rows.length})
                    </summary>
                    <div className="table-scroll">
                      <table>
                        <thead>
                          <tr>
                            <th>Slot</th>
                            <th>Class / Rating</th>
                            <th>Module</th>
                            <th>Engineering</th>
                            <th>State</th>
                            <th>Value (Cr)</th>
                          </tr>
                        </thead>
                        <tbody>
                          {rows.map((m, i) => (
                            <tr key={`${m.Slot}:${i}`}>
                              <td>{journalSlotName(m.Slot)}</td>
                              <td>
                                {storedBase(m)
                                  ? `${storedBase(m)!.class}${storedBase(m)!.rating}`
                                  : (componentSize(m) ?? 'Unknown')}
                              </td>
                              <td>{componentName(m)}</td>
                              <td>
                                {m.Engineering
                                  ? `${engineeringName(m.Engineering.BlueprintName)} · G${m.Engineering.Level ?? '?'}`
                                  : 'Not recorded'}
                              </td>
                              <td>
                                {m.On === false
                                  ? 'Disabled'
                                  : m.On === true
                                    ? 'Enabled'
                                    : 'Unknown'}
                              </td>
                              <td>{m.Value == null ? 'Unknown' : formatNumber(m.Value)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </details>
                ) : null;
              })}
            </div>
          ) : (
            <p>No recorded loadout. This is not evidence of an empty ship.</p>
          )}
        </Panel>
      </div>
      {viewer && (
        <StudioModal
          title={`${shipName(symbol)} — Ship Model`}
          wide
          onClose={() => setViewer(false)}
        >
          <ShipVisual symbol={symbol} />
        </StudioModal>
      )}
    </>
  );
}
