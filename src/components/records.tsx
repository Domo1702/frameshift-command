import { useTranslation } from 'react-i18next';
import type { ParseKeys } from 'i18next';
import { useEffect, useState } from 'react';
import { ArrowRight, Orbit, Radar } from 'lucide-react';
import type { Commander, Evidence, Page } from '../lib/types';
import { formatNumber, formatTime } from '../lib/utils';
import { catalog, shipName, spelledOut } from '../lib/catalog';
import type { CatalogueKey } from '../lib/localized-text';
import { gameLabel, useGameTermLocale } from '../localization/terminology/presentation';
import type { GameTermCategory } from '../localization/terminology/identity';
import type { LocaleId } from '../localization/locale-registry';
import { useApp } from '../lib/store';
import { Button } from './ui/button';
import { ShipVisual } from './ShipVisual';
import { materialCategories, replenishmentRows } from '../lib/replenishment';
import { currentSignals, isHighGradeSignal } from '../lib/signals';
import { MaterialArtwork } from './MaterialArtwork';
/** The pages' names, for a button that opens one; a page's id is a setting and stays English. */
const pageNames: Record<Page, CatalogueKey | `navigation:${ParseKeys<'navigation'>}`> = {
  Navigation: 'navigation:pages.navigation',
  Powerplay: 'navigation:pages.powerplay',
  'Combat Operations': 'navigation:pages.combatOperations',
  Commodities: 'navigation:pages.commodities',
  'Market Alerts': 'navigation:pages.marketAlerts',
  'Galaxy Map': 'navigation:pages.galaxyMap',
  Data: 'commander:shipTerms.records.page.data',
  'Fleet Carrier': 'navigation:pages.fleetCarrier',
  Dashboard: 'navigation:pages.dashboard',
  Materials: 'navigation:pages.materials',
  'Ships & Builds': 'navigation:pages.shipsBuilds',
  Components: 'commander:shipTerms.records.page.components',
  Traders: 'common:stationServices.label.traders',
  Engineers: 'navigation:aria.engineers',
  'Live Galaxy': 'navigation:aria.liveGalaxy',
  'HGE Finder': 'navigation:pages.hgeFinder',
  Mining: 'navigation:pages.mining',
  Explorer: 'navigation:pages.explorer',
  Missions: 'navigation:pages.missions',
  'AI Search': 'navigation:pages.aiSearch',
  Settings: 'navigation:settings',
};
/** A journal value (`$economy_HighTech;`, `PilotsFederation`) by the game's name for it; empty when there is none. */
function systemTerm(locale: LocaleId, category: GameTermCategory, value: unknown) {
  return typeof value === 'string' && value.trim()
    ? gameLabel(
        locale,
        category,
        value.replace(/^\$(?:SYSTEM_SECURITY|government|economy)_/i, '').replace(/;$/, ''),
      )
    : '';
}
export function Empty({ text, detail, page }: { text: string; detail?: string; page?: Page }) {
  const { t: l10n } = useTranslation('common');
  const { i18n } = useTranslation();
  const navigate = useApp((s) => s.setPage);
  return (
    <div className="empty-state">
      <Radar size={26} />
      <strong>{text}</strong>
      {detail && <p>{detail}</p>}
      {page && (
        <Button variant="outline" size="sm" onClick={() => navigate(page)}>
          {l10n('empty.action.open')}
          {i18n.t(pageNames[page])}
          <ArrowRight size={13} />
        </Button>
      )}
    </div>
  );
}
export function Provenance({
  evidence,
  demo = false,
}: {
  evidence?: Evidence | null;
  demo?: boolean;
}) {
  const { t: l10n } = useTranslation('common');
  const classification = l10n(
    demo
      ? 'provenance.classification.simulated'
      : evidence?.classification === 'LIVE_CONFIRMED'
        ? 'provenance.classification.confirmed'
        : evidence?.classification === 'CACHED'
          ? 'provenance.classification.cached'
          : evidence?.classification === 'COMMUNITY_REPORTED'
            ? 'provenance.classification.community'
            : 'provenance.classification.unknown',
  );
  return (
    <span
      className={`evidence ${demo ? 'simulated' : evidence?.classification === 'LIVE_CONFIRMED' ? 'confirmed' : ''}`}
      title={
        evidence
          ? l10n('provenance.title.observedRetrieved', {
              provider: evidence.provider,
              value: formatTime(evidence.observed_at),
              value4: formatTime(evidence.retrieved_at),
            })
          : l10n('provenance.title.noObservationAvailable')
      }
    >
      {classification}
    </span>
  );
}
export function CurrentSystem({ c, demo }: { c?: Commander; demo: boolean }) {
  const { t: l10n } = useTranslation('common');
  const termLocale = useGameTermLocale();
  const system = c?.system;
  if (!system?.StarSystem)
    return (
      <Empty
        text="Awaiting system telemetry"
        detail="Import your journals or start simulated replay to establish your location."
        page="Settings"
      />
    );
  return (
    <>
      <div className="system-overview">
        <div className="orbit-graphic">
          <Orbit size={45} strokeWidth={1} />
        </div>
        <div>
          <div className="eyebrow">{l10n('currentSystem.text.currentStarSystem')}</div>
          <h3 className="system-name">{system.StarSystem}</h3>
          <div className="muted">
            {systemTerm(termLocale, 'allegiance', system.SystemAllegiance) ||
              l10n('status.unknown')}{' '}
            <span className="dot-separator">·</span>{' '}
            {system.SystemSecurity_Localised ||
              systemTerm(termLocale, 'security', system.SystemSecurity) ||
              l10n('status.unknown')}
          </div>
        </div>
        <div className="system-station">
          <span className="eyebrow">{l10n('currentSystem.text.lastKnownStation')}</span>
          <strong>{system.StationName || l10n('currentSystem.text.flightUnknown')}</strong>
          <span className="muted">
            {systemTerm(termLocale, 'stationType', system.StationType) || l10n('status.unknown')}
          </span>
        </div>
        <div className="system-source">
          <Provenance evidence={system.evidence} demo={demo} />
          <small>{formatTime(system.evidence?.observed_at)}</small>
        </div>
      </div>
      <details className="system-details">
        <summary>{l10n('currentSystem.text.factionInfluenceSystem')}</summary>
        <div className="system-detail-grid">
          <div>
            <div className="eyebrow">{l10n('currentSystem.text.factionInfluence')}</div>
            {(system.Factions ?? []).length ? (
              (system.Factions ?? []).slice(0, 4).map((f) => (
                <div className="faction" key={f.Name}>
                  <div>
                    <span>{f.Name}</span>
                    <span>{formatNumber((f.Influence ?? 0) * 100)}%</span>
                  </div>
                  <div className="track">
                    <i style={{ width: `${(f.Influence ?? 0) * 100}%` }} />
                  </div>
                </div>
              ))
            ) : (
              <p className="muted">{l10n('currentSystem.text.noFactionSnapshot')}</p>
            )}
          </div>
          <div className="data-lines">
            <div>
              <span>{l10n('currentSystem.text.economy')}</span>
              <strong>
                {system.SystemEconomy_Localised ||
                  systemTerm(termLocale, 'economy', system.SystemEconomy) ||
                  l10n('status.unknown')}
              </strong>
            </div>
            <div>
              <span>{l10n('currentSystem.text.population')}</span>
              <strong>{formatNumber(system.Population)}</strong>
            </div>
            <div>
              <span>{l10n('currentSystem.text.coordinates')}</span>
              <strong>
                {system.StarPos?.map((n: number) => n.toFixed(2)).join(' / ') ||
                  l10n('status.unknown')}
              </strong>
            </div>
            <div>
              <span>{l10n('currentSystem.text.controllingFaction')}</span>
              <strong>{system.SystemFaction?.Name || l10n('status.unknown')}</strong>
            </div>
          </div>
        </div>
      </details>
    </>
  );
}
export function CurrentShip({ c }: { c?: Commander }) {
  const { t: l10n } = useTranslation('common');
  const ship = c?.current_ship ? c.ships[c.current_ship] : null;
  if (!ship) return <Empty text="No current ship recorded" />;
  return (
    <>
      <div className="ship-title">
        <h3>{ship.ShipName || shipName(ship.Ship)}</h3>
        <span className="cyan">{shipName(ship.Ship)}</span>
      </div>
      <ShipVisual key={ship.Ship} symbol={ship.Ship ?? ''} />
      <div className="ship-reading">
        <span>{l10n('currentShip.text.journalJumpRange')}</span>
        <strong>
          {ship.MaxJumpRange != null ? (
            <>
              {formatNumber(ship.MaxJumpRange)} <small>LY</small>
            </>
          ) : (
            l10n('status.unknown')
          )}
        </strong>
      </div>
      <div className="data-lines">
        <div>
          <span>{l10n('currentShip.text.shipId')}</span>
          <strong>{ship.ShipID}</strong>
        </div>
        <div>
          <span>{l10n('currentShip.text.recordedModules')}</span>
          <strong>{ship.Modules?.length ?? l10n('status.unknown')}</strong>
        </div>
      </div>
      <p className="subtle">{ship.loadout_status || l10n('currentShip.text.loadoutNotRecorded')}</p>
    </>
  );
}
export function MaterialsSummary({ c }: { c?: Commander }) {
  const { t: l10n } = useTranslation('common');
  const { category, percent, lowOnly } = useApp((s) => s.materialsWidget);
  const update = useApp((s) => s.setMaterialsWidget);
  const inventory = replenishmentRows(c, category, percent);
  const lowCount = inventory.filter((m) => m.low === true).length;
  const unknownCount = inventory.filter((m) => m.low == null).length;
  const rows = lowOnly ? inventory.filter((m) => m.low === true) : inventory;
  return (
    <div
      className="dashboard-materials"
      title={l10n('materialsSummary.title.replenishCapacityOnly', { percent })}
    >
      <div
        className="dashboard-material-types"
        role="group"
        aria-label={l10n('materialsSummary.accessible.dashboardMaterialType')}
      >
        {materialCategories.map((type) => (
          <button
            key={type}
            aria-label={type}
            aria-pressed={category === type}
            className={category === type ? 'active' : ''}
            onClick={() => update({ category: type })}
          >
            {type}
            <span className="material-type-count">
              {
                Object.values(c?.materials ?? {}).filter(
                  (m) => String(m.category).toLowerCase() === type.toLowerCase(),
                ).length
              }
              /
              {
                catalog.materials.filter((m) => m.category.toLowerCase() === type.toLowerCase())
                  .length
              }
            </span>
          </button>
        ))}
      </div>
      <div className="dashboard-material-options">
        <label className="dashboard-stock-target">
          {l10n('materialsSummary.text.replenishBelow')}
          <span>
            <input
              aria-label={l10n('materialsSummary.accessible.replenishmentThresholdPercent')}
              type="number"
              min={1}
              max={100}
              value={percent}
              onChange={(e) => update({ percent: Number(e.target.value) || 25 })}
            />{' '}
            {l10n('materialsSummary.text.capacity')}
          </span>
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={lowOnly}
            onChange={(e) => update({ lowOnly: e.target.checked })}
          />{' '}
          {l10n('materialsSummary.text.lowStockOnly')}
        </label>
      </div>
      <p className="dashboard-stock-count" role="status">
        {l10n('materialsSummary.message.materialsBelowTarget', {
          lowCount,
          value2: category.toLowerCase(),
        })}
      </p>
      {rows.length ? (
        <div className="dashboard-material-list table-scroll">
          <table>
            <thead>
              <tr>
                <th>{l10n('materialsSummary.text.material')}</th>
                <th>{l10n('materialsSummary.text.owned')}</th>
                <th>{l10n('materialsSummary.text.topUp')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((m) => (
                <tr key={m.symbol} className={m.low ? 'stock-low' : ''}>
                  <td>
                    <MaterialArtwork
                      symbol={m.symbol}
                      category={category}
                      className="material-summary-art"
                    />
                    {m.name}
                    <span
                      className="grade-dots"
                      aria-label={
                        m.grade
                          ? l10n('materialsSummary.accessible.grade', { grade: m.grade })
                          : l10n('materialsSummary.accessible.gradeUnknown')
                      }
                    >
                      {Array.from({ length: 5 }, (_, index) => (
                        <i
                          key={index}
                          className={m.grade != null && index < m.grade ? 'lit' : ''}
                        />
                      ))}
                    </span>
                    <small>
                      {m.grade && m.grade > 0 ? `G${m.grade} · ` : ''}
                      {m.target == null
                        ? l10n('materialsSummary.text.targetUnknown')
                        : l10n('materialsSummary.text.target', { target: m.target })}
                    </small>
                  </td>
                  <td
                    className="tabular"
                    title={l10n('materialsSummary.title.capacityTarget', {
                      value: m.capacity ?? 'unknown',
                      value2: m.target ?? 'unknown',
                    })}
                  >
                    {formatNumber(m.count)}
                    {m.capacity != null && <small>/ {m.capacity}</small>}
                    {m.count != null && m.capacity != null && (
                      <span className="stock-track" aria-hidden="true">
                        <i style={{ width: `${Math.min(100, (100 * m.count) / m.capacity)}%` }} />
                      </span>
                    )}
                  </td>
                  <td className={m.low ? 'orange' : 'cyan'}>
                    {m.needed == null
                      ? l10n('status.unknown')
                      : m.needed > 0
                        ? l10n('materialsSummary.text.get', { value: formatNumber(m.needed) })
                        : l10n('materialsSummary.text.stocked')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <Empty
          text={
            !Object.keys(c?.materials ?? {}).length
              ? 'No materials snapshot recorded'
              : !inventory.length
                ? `No recorded ${category.toLowerCase()} materials`
                : 'No assessed materials below target'
          }
          detail="Only recorded quantities are assessed. Missing inventory is not treated as zero."
        />
      )}
      {unknownCount > 0 && (
        <p className="subtle">
          {unknownCount}{' '}
          {unknownCount === 1
            ? l10n('materialsSummary.text.recordHas')
            : l10n('materialsSummary.text.recordsHave')}
          {l10n('materialsSummary.text.unknownQuantitiesCapacities')}
        </p>
      )}
    </div>
  );
}
/** The current time, updated every `interval` milliseconds (every second by default). */
export function useNow(interval = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), interval);
    return () => clearInterval(timer);
  }, [interval]);
  return now;
}
/** A signal the journal named without its localised name: its symbol spelled out, never shown as it is. */
const signalName = (value?: string | null) =>
  value ? spelledOut(value.replace(/^\$?(?:USS_(?:Type_)?)?/i, '')) : '';
export function confirmedSignals(c: Commander | undefined, now: number, expired = false) {
  return currentSignals(c, now, expired).filter(isHighGradeSignal);
}
export function SignalRows({
  c,
  demo,
  includeExpired = false,
}: {
  c?: Commander;
  demo: boolean;
  includeExpired?: boolean;
}) {
  const { t: l10n } = useTranslation('common');
  const now = useNow();
  const signals = confirmedSignals(c, now, includeExpired);
  if (!signals.length)
    return (
      <Empty
        text="No confirmed HGE detected"
        detail="Discover signals with the FSS scanner. Candidate systems use community faction conditions; they do not confirm a signal."
      />
    );
  return (
    <div className="signal-list">
      {signals.map((s, i) => {
        const remaining = s.evidence?.expires_at
          ? Math.max(0, Math.floor((Date.parse(s.evidence.expires_at) - now) / 1000))
          : null;
        return (
          <div className="signal-item" key={`${s.timestamp}:${i}`}>
            <Radar size={18} />
            <div>
              <strong>{s.SignalName_Localised || signalName(s.SignalName)}</strong>
              <small>
                {s.SpawningFaction_Localised ||
                  (s.SpawningFaction && !/^\$/.test(s.SpawningFaction)
                    ? s.SpawningFaction
                    : l10n('signalRows.text.factionUnknown'))}
                {l10n('signalRows.text.threat')} {s.ThreatLevel ?? l10n('signalRows.text.unknown')}
              </small>
              <Provenance evidence={s.evidence} demo={demo} />
            </div>
            <span className="countdown">
              {remaining == null
                ? l10n('signalRows.text.expiryUnknown')
                : remaining === 0
                  ? l10n('signalRows.text.expired')
                  : `${Math.floor(remaining / 60)}:${String(remaining % 60).padStart(2, '0')}`}
            </span>
          </div>
        );
      })}
    </div>
  );
}
