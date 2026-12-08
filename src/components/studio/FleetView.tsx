import { useTranslation } from 'react-i18next';
import { useRef, useState } from 'react';
import { Ship, Boxes, FilePlus2, Layers3, Eye } from 'lucide-react';
import { catalog, componentSize, shipCatalogKey, shipName } from '../../lib/catalog';
import { newBuild, type Build } from '../../lib/builder';
import { LocalizedError, localizedErrorText } from '../../lib/localized-text';
import { recordedDraft, storedBase, useStudioText } from '../../lib/ships-studio';
import { shipReadings } from '../../lib/ship-readings';
import { commanderDetails } from '../../lib/console-details';
import { shipJournalSymbol } from '../../lib/catalog';
import { formatNumber, formatTime } from '../../lib/utils';
import type { Commander } from '../../lib/types';
import { ShipVisual } from '../ShipVisual';
import { StudioModal } from './StudioModal';
import { ShipArtwork } from './ShipArtwork';
import { Panel } from '../ui/panel';
import { Button } from '../ui/button';

/** A stored module's size and class, from the catalogue when known. */
function storedSize(m: Parameters<typeof storedBase>[0]) {
  const base = storedBase(m);
  return base ? `${base.class}${base.rating}` : componentSize(m);
}
/** What the backend records about a loadout's freshness (`Ship.loadout_status`), with its words in the catalogue. */
const loadoutStatuses = {
  'Cached journal loadout': 'fleetView.loadoutStatus.cachedJournal',
  'Verified at event time': 'fleetView.loadoutStatus.verified',
  'Stored ship; cached or unknown loadout': 'fleetView.loadoutStatus.storedShip',
  'Changed since last Loadout; cached': 'fleetView.loadoutStatus.changed',
} as const;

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
  const { t: l10n, i18n } = useTranslation(['commander', 'common']);
  const studio = useStudioText();
  const moduleNames = studio.moduleNames;
  const unknown = l10n('common:status.unknown');
  const loadoutStatus = (status: string | null | undefined) =>
    status && Object.hasOwn(loadoutStatuses, status)
      ? l10n(loadoutStatuses[status as keyof typeof loadoutStatuses])
      : status;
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
      <Panel title={l10n('fleetView.title.myFleet')} icon={Ship}>
        <p>{l10n('fleetView.text.noShipsRecorded')}</p>
      </Panel>
    );
  const symbol = shipJournalSymbol(ship.Ship ?? '');
  const observed = { ...c, current_ship: id };
  const readings = shipReadings(observed),
    details = commanderDetails(observed, {
      unknown,
      unavailable: l10n('common:status.unavailable'),
      rankUnknown: l10n('commanderBanner.text.rankUnknown'),
    });
  const current = id === c.current_ship;
  const modules = ship.Modules;
  const groups = [
    ['slotGroup.core', (s: string) => !/^(slot|military|.*hardpoint)/i.test(s)],
    ['slotGroup.optional', (s: string) => /^(slot|military)/i.test(s)],
    ['slotGroup.hardpoints', (s: string) => /^(small|medium|large|huge)hardpoint/i.test(s)],
    ['slotGroup.utility', (s: string) => /^tinyhardpoint/i.test(s)],
  ] as const;
  const draft = (fromRecorded: boolean) => {
    try {
      const hull = shipCatalogKey(ship.Ship);
      if (!hull) throw new LocalizedError('commander:fleetView.error.unsupportedHull');
      // The build's name is the commander's to edit, so it is worded in the display language.
      const build = fromRecorded ? recordedDraft(ship) : newBuild(hull);
      const hullName = catalog.ships[build.ship].properties.name;
      build.name = fromRecorded
        ? l10n('fleetView.text.recordedDraftName', { name: ship.ShipName || hullName })
        : l10n('buildPlannerView.text.draftName', { name: hullName });
      onDraft(build);
    } catch (error) {
      onError(localizedErrorText(i18n, error));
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
            <p className="cyan">{ship.ShipName || l10n('fleetView.text.noCustomShip')}</p>
            <dl>
              {[
                [l10n('fleetView.detail.shipName'), ship.ShipName || unknown],
                [l10n('buildPlannerView.text.hull'), shipName(symbol)],
                [l10n('fleetView.detail.shipId'), id],
                [
                  current
                    ? l10n('fleetView.detail.currentSystem')
                    : l10n('fleetView.detail.lastSystem'),
                  current
                    ? c.system?.StarSystem || ship.StarSystem || unknown
                    : ship.StarSystem || unknown,
                ],
                [l10n('fleetView.detail.station'), ship.StationName || unknown],
                [
                  l10n('fleetView.detail.lastObserved'),
                  formatTime(ship.timestamp || ship.evidence?.observed_at),
                ],
                [l10n('fleetView.detail.rebuyValue'), details.rebuy],
                [l10n('commanderBanner.text.cargoCapacity'), details.cargo],
                [
                  l10n('commanderBanner.text.jumpRange'),
                  readings.range == null
                    ? l10n('common:status.unavailable')
                    : readings.rangeBasis.startsWith('Last')
                      ? l10n('fleetView.value.jumpRangeRecorded', {
                          range: formatNumber(readings.range),
                        })
                      : l10n('fleetView.value.jumpRangeLive', {
                          range: formatNumber(readings.range),
                        }),
                ],
                [
                  l10n('fleetView.text.engineering'),
                  modules
                    ? l10n('fleetView.value.engineeredModules', {
                        engineered: modules.filter((m) => m.Engineering).length,
                        total: modules.length,
                      })
                    : unknown,
                ],
                [
                  l10n('fleetView.detail.provenance'),
                  current
                    ? l10n('fleetView.value.currentJournal')
                    : l10n('fleetView.value.storedRecorded'),
                ],
                [
                  l10n('storedModulesView.detail.source'),
                  ship.evidence?.provider || l10n('storedModulesView.detail.journalSnapshot'),
                ],
              ].map(([name, value]) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <small className="studio-source">
              {loadoutStatus(ship.loadout_status) || l10n('fleetView.text.loadoutStatusUnknown')}
            </small>
          </div>
          <div className="studio-hero-actions">
            <Button onClick={() => setViewer(true)}>
              <Eye size={15} />
              {l10n('fleetView.action.viewShipModel')}
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                loadout.current?.scrollIntoView({ block: 'start', behavior: 'smooth' })
              }
            >
              {l10n('fleetView.action.viewLoadout')}
            </Button>
            <Button variant="outline" onClick={() => draft(false)}>
              <FilePlus2 size={14} />
              {l10n('fleetView.action.createEmptyDraft')}
            </Button>
            <Button variant="outline" disabled={!modules} onClick={() => draft(true)}>
              {l10n('fleetView.action.createRecordedLoadout')}
            </Button>
            <Button variant="outline" onClick={onStored}>
              <Boxes size={14} />
              {l10n('fleetView.action.storedModules')}
            </Button>
          </div>
        </section>
        <Panel
          title={l10n('fleetView.title.myFleetShips', { length: entries.length })}
          icon={Ship}
          className="studio-fleet-list"
          action={
            <select
              aria-label={l10n('fleetView.accessible.fleetSort')}
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              <option value="type">{l10n('fleetView.option.shipTypeZ')}</option>
              <option value="name">{l10n('fleetView.option.nameZ')}</option>
              <option value="recent">{l10n('fleetView.option.lastObservation')}</option>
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
                <span className="cyan">{s.ShipName || l10n('fleetView.text.unnamedShip')}</span>
                <small>
                  {key === c.current_ship
                    ? l10n('fleetView.text.currentShip')
                    : l10n('fleetView.text.recordedShip')}
                </small>
              </span>
              <span>
                <span>
                  {key === c.current_ship
                    ? c.system?.StarSystem || s.StarSystem || l10n('common:status.unknown')
                    : s.StarSystem || l10n('common:status.unknown')}
                </span>
                <small>{s.StationName || l10n('fleetView.text.stationUnknown')}</small>
                <small>
                  {Array.isArray(s.Modules)
                    ? l10n('fleetView.text.modulesRecorded', { length: s.Modules.length })
                    : l10n('fleetView.text.loadoutUnknown')}
                </small>
              </span>
            </button>
          ))}
        </Panel>
      </div>
      <div ref={loadout}>
        <Panel
          title={l10n('fleetView.title.loadoutSummary', {
            value: String(ship.ShipName || shipName(symbol)),
          })}
          icon={Layers3}
        >
          <p className="studio-caption">
            {l10n('fleetView.text.recordedFittedModules')}
            {loadoutStatus(ship.loadout_status) || l10n('fleetView.text.freshnessUnknown')}
          </p>
          {modules ? (
            <div className="studio-recorded-loadout">
              {groups.map(([name, matches]) => {
                const rows = modules.filter((m) => matches(m.Slot ?? ''));
                return rows.length ? (
                  <details key={name} open>
                    <summary>
                      {l10n(name)} ({rows.length})
                    </summary>
                    <div className="table-scroll">
                      <table>
                        <thead>
                          <tr>
                            <th>{l10n('fleetView.text.slot')}</th>
                            <th>{l10n('fleetView.text.classRating')}</th>
                            <th>{l10n('fleetView.text.module')}</th>
                            <th>{l10n('fleetView.text.engineering')}</th>
                            <th>{l10n('fleetView.text.state')}</th>
                            <th>{l10n('fleetView.text.valueCr')}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {rows.map((m, i) => (
                            <tr key={`${m.Slot}:${i}`}>
                              <td>{studio.journalSlot(m.Slot)}</td>
                              <td>{storedSize(m) ?? unknown}</td>
                              <td>{moduleNames.label(m)}</td>
                              <td>
                                {m.Engineering
                                  ? `${studio.blueprint(m.Engineering.BlueprintName)} · G${m.Engineering.Level ?? '?'}`
                                  : l10n('fleetView.text.notRecorded')}
                              </td>
                              <td>
                                {m.On === false
                                  ? l10n('fleetView.text.disabled')
                                  : m.On === true
                                    ? l10n('fleetView.text.enabled')
                                    : l10n('common:status.unknown')}
                              </td>
                              <td>
                                {m.Value == null
                                  ? l10n('common:status.unknown')
                                  : formatNumber(m.Value)}
                              </td>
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
            <p>{l10n('fleetView.text.noRecordedLoadout')}</p>
          )}
        </Panel>
      </div>
      {viewer && (
        <StudioModal
          title={l10n('fleetView.title.shipModel', { symbol: String(shipName(symbol)) })}
          wide
          onClose={() => setViewer(false)}
        >
          <ShipVisual symbol={symbol} />
        </StudioModal>
      )}
    </>
  );
}
