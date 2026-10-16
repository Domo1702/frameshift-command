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
import { consoleLabel, systemCounts } from '../lib/console-details';
import { systemBackground } from '../lib/console-artwork';
import { formatNumber, formatTime } from '../lib/utils';
import { useApp } from '../lib/store';
import { openSystemSearch } from '../lib/system-workspace';
import { LocationArtwork } from './LocationArtwork';
import { CandidateSystemName } from './Nearby';

export function ConsoleSystemCounts({ c }: { c?: Commander }) {
  const counts = systemCounts(c);
  return (
    <span
      className="reference-system-counts"
      title="Total bodies from a journal discovery scan. Ringed bodies and stations count recorded observations, not a complete system census."
    >
      <span>{counts.bodies}</span>
      <span>{counts.ringed ? `${counts.ringed} RINGED OBSERVED` : 'RINGED UNKNOWN'}</span>
      <span>{counts.stations ? `${counts.stations} STATIONS OBSERVED` : 'STATIONS UNKNOWN'}</span>
    </span>
  );
}
export function ConsoleSystem({ c, demo }: { c?: Commander; demo: boolean }) {
  const system = c?.system;
  const favorites = useApp((s) => s.favoriteSystems);
  const toggle = useApp((s) => s.toggleFavoriteSystem);
  const name = system?.StarSystem;
  const position =
    Array.isArray(system?.StarPos) &&
    system.StarPos.length === 3 &&
    system.StarPos.every((n: unknown) => typeof n === 'number' && Number.isFinite(n))
      ? system.StarPos.join(' / ')
      : 'Unknown';
  const facts = [
    { name: 'Allegiance', value: consoleLabel(system?.SystemAllegiance), icon: Flag },
    {
      name: 'Government',
      value: consoleLabel(system?.SystemGovernment_Localised ?? system?.SystemGovernment),
      icon: Landmark,
    },
    {
      name: 'Security',
      value: consoleLabel(system?.SystemSecurity_Localised ?? system?.SystemSecurity),
      icon: Shield,
    },
    {
      name: 'Economy',
      value:
        [
          system?.SystemEconomy_Localised ?? system?.SystemEconomy,
          system?.SystemSecondEconomy_Localised ?? system?.SystemSecondEconomy,
        ]
          .filter(Boolean)
          .map(consoleLabel)
          .join(' / ') || 'Unknown',
      icon: Building2,
    },
    { name: 'Population', value: formatNumber(system?.Population), icon: Users },
    {
      name: 'Controlling Faction',
      value: system?.SystemFaction?.Name || 'Unknown',
      icon: CircleDot,
    },
  ];
  return (
    <div
      className="reference-system"
      title={`${demo ? 'Simulated replay' : 'Journal observation'} · ${formatTime(system?.evidence?.observed_at)} · Coordinates ${position}`}
    >
      <LocationArtwork src={systemBackground(c)} className="reference-system-art" />
      <div className="reference-system-radar" aria-label="Decorative system schematic">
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
        <strong>{name || 'SYSTEM UNKNOWN'}</strong>
        <small>Schematic</small>
      </div>
      <section className="reference-system-information" aria-label="System details">
        <div className="reference-system-title">
          <h3>{name || 'Awaiting system telemetry'}</h3>
          {name && (
            <button
              className="system-favorite"
              aria-label={`${favorites.includes(name) ? 'Unstar' : 'Star'} system ${name}`}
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
        aria-label="Open Live Galaxy"
        onClick={() => openSystemSearch({ system: system?.StarSystem })}
      >
        View System Details <ArrowRight size={19} aria-hidden="true" />
      </button>
      <span className="reference-system-source">
        {demo ? 'Simulated journal' : 'Journal'} · {formatTime(system?.evidence?.observed_at)}
      </span>
      <span className="reference-system-coordinates" title="Recorded galactic coordinates">
        <Crosshair size={12} aria-hidden="true" /> {position}
      </span>
    </div>
  );
}
