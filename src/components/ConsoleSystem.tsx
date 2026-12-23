import { useTranslation } from 'react-i18next';
import {
  ArrowRight,
  Building2,
  CircleDot,
  Crosshair,
  Flag,
  Landmark,
  Shield,
  Star,
  Users,
} from 'lucide-react';
import type { Commander } from '../lib/types';
import { systemCounts } from '../lib/console-details';
import { gameLabel, useGameTermLocale } from '../localization/terminology/presentation';
import type { GameTermCategory } from '../localization/terminology/identity';
import { spelledOut } from '../localization/game-text';
import { text } from '../lib/source-row';
import { systemBackground } from '../lib/console-artwork';
import { formatNumber, formatTime } from '../lib/utils';
import { useApp } from '../lib/store';
import { openSystemSearch } from '../lib/system-workspace';
import { LocationArtwork } from './LocationArtwork';
import { CandidateSystemName } from './CandidateSystemName';

export function ConsoleSystemCounts({ c }: { c?: Commander }) {
  const { t: l10n } = useTranslation('dashboard');
  const counts = systemCounts(c);
  return (
    <span
      className="reference-system-counts"
      title={l10n('consoleSystemCounts.title.totalBodiesJournal')}
    >
      <span>
        {counts.bodies == null
          ? l10n('consoleSystemCounts.text.bodiesUnknown')
          : l10n('consoleSystemCounts.text.bodiesObserved', {
              bodies: formatNumber(counts.bodies),
            })}
      </span>
      <span>
        {counts.ringed
          ? l10n('consoleSystemCounts.text.ringedObserved', { ringed: counts.ringed })
          : l10n('consoleSystemCounts.text.ringedUnknown')}
      </span>
      <span>
        {counts.stations
          ? l10n('consoleSystemCounts.text.stationsObserved', { stations: counts.stations })
          : l10n('consoleSystemCounts.text.stationsUnknown')}
      </span>
    </span>
  );
}
export function ConsoleSystem({ c, demo }: { c?: Commander | undefined; demo: boolean }) {
  const { t: l10n } = useTranslation(['dashboard', 'common']);
  const locale = useGameTermLocale();
  const system = c?.system;
  const unknown = l10n('common:status.unknown');
  /** A journal value (`$economy_HighTech;`) by its game term, else its localised text, else spelled out. */
  const term = (category: GameTermCategory, value: unknown, localised?: unknown) => {
    const id = text(value)?.trim();
    return id ? gameLabel(locale, category, id, text(localised) ?? spelledOut(id)) : unknown;
  };
  const favorites = useApp((s) => s.favoriteSystems);
  const toggle = useApp((s) => s.toggleFavoriteSystem);
  const name = system?.StarSystem;
  const position =
    Array.isArray(system?.StarPos) &&
    system.StarPos.length === 3 &&
    system.StarPos.every((n: unknown) => typeof n === 'number' && Number.isFinite(n))
      ? system.StarPos.join(' / ')
      : unknown;
  const facts = [
    {
      name: l10n('consoleSystem.label.allegiance'),
      value: term('allegiance', system?.SystemAllegiance),
      icon: Flag,
    },
    {
      name: l10n('consoleSystem.label.government'),
      value: term('government', system?.SystemGovernment, system?.SystemGovernment_Localised),
      icon: Landmark,
    },
    {
      name: l10n('consoleSystem.label.security'),
      value: term('security', system?.SystemSecurity, system?.SystemSecurity_Localised),
      icon: Shield,
    },
    {
      name: l10n('consoleSystem.label.economy'),
      value:
        [
          [system?.SystemEconomy, system?.SystemEconomy_Localised],
          [system?.SystemSecondEconomy, system?.SystemSecondEconomy_Localised],
        ]
          .filter(([id]) => text(id)?.trim())
          .map(([id, localised]) => term('economy', id, localised))
          .join(' / ') || unknown,
      icon: Building2,
    },
    {
      name: l10n('consoleSystem.label.population'),
      value: formatNumber(system?.Population),
      icon: Users,
    },
    {
      name: l10n('consoleSystem.label.controllingFaction'),
      value: system?.SystemFaction?.Name || unknown,
      icon: CircleDot,
    },
  ];
  return (
    <div
      className="reference-system"
      title={l10n('consoleSystem.title.coordinates', {
        value: l10n(demo ? 'consoleSystem.text.simulatedJournal' : 'consoleSystem.text.journal'),
        value2: formatTime(system?.evidence?.observed_at),
        position,
      })}
    >
      <LocationArtwork src={systemBackground(c)} className="reference-system-art" />
      <div
        className="reference-system-radar"
        aria-label={l10n('consoleSystem.accessible.decorativeSystemSchematic')}
      >
        <svg viewBox="0 0 180 180" aria-hidden="true">
          <defs>
            <radialGradient id="console-star">
              <stop stopColor="#fff6a6" />
              <stop offset=".3" stopColor="#ffb23a" />
              <stop offset="1" stopColor="#ff6100" stopOpacity="0" />
            </radialGradient>
          </defs>
          {[25, 45, 65, 82].map((r) => (
            <circle key={r} cx="90" cy="90" r={r} fill="none" stroke="#22576b" strokeWidth=".8" />
          ))}
          {[0, 45, 90, 135].map((angle) => (
            <path
              key={angle}
              d="M8 90H172"
              stroke="#193e50"
              strokeWidth=".6"
              transform={`rotate(${angle} 90 90)`}
            />
          ))}
          <circle cx="90" cy="90" r="20" fill="url(#console-star)" />
          {[
            [90, 25],
            [133, 105],
            [47, 90],
            [145, 32],
            [37, 153],
            [170, 90],
            [90, 155],
            [114, 81],
          ].map(([x, y], i) => (
            <circle
              key={i}
              cx={x}
              cy={y}
              r={i % 3 === 0 ? 2.7 : 1.8}
              fill={i % 3 === 0 ? '#f39731' : '#8dbdd0'}
            />
          ))}
        </svg>
        <strong>{name || l10n('consoleSystem.text.systemUnknown')}</strong>
        <small>{l10n('consoleSystem.text.schematic')}</small>
      </div>
      <section
        className="reference-system-information"
        aria-label={l10n('consoleSystem.accessible.systemDetails')}
      >
        <div className="reference-system-title">
          <h3>{name || l10n('consoleSystem.heading.awaitingSystemTelemetry')}</h3>
          {name && (
            <button
              className="system-favorite"
              aria-label={l10n(
                favorites.includes(name)
                  ? 'consoleSystem.accessible.unstarSystem'
                  : 'consoleSystem.accessible.starSystem',
                { name },
              )}
              aria-pressed={favorites.includes(name)}
              onClick={() => toggle(name)}
            >
              <Star size={21} fill={favorites.includes(name) ? 'currentColor' : 'none'} />
            </button>
          )}
          {name && <CandidateSystemName name={name} compact />}
        </div>
        <dl className="system-facts reference-system-facts">
          {facts.map(({ name, value, icon: Icon }, i) => (
            <div key={name}>
              <dt>
                <Icon size={16} aria-hidden="true" className={`fact-icon-${i}`} />
                {name}
              </dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </section>
      <button
        className="reference-system-details"
        aria-label={l10n('consoleSystem.accessible.openLiveGalaxy')}
        onClick={() => openSystemSearch({ system: system?.StarSystem })}
      >
        {l10n('consoleSystem.action.viewSystemDetails')}
        <ArrowRight size={19} aria-hidden="true" />
      </button>
      <span className="reference-system-source">
        {demo ? l10n('consoleSystem.text.simulatedJournal') : l10n('consoleSystem.text.journal')} ·{' '}
        {formatTime(system?.evidence?.observed_at)}
      </span>
      <span
        className="reference-system-coordinates"
        title={l10n('consoleSystem.title.recordedGalacticCoordinates')}
      >
        <Crosshair size={12} aria-hidden="true" /> {position}
      </span>
    </div>
  );
}
