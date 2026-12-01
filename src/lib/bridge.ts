import { invoke, isTauri } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import demoText from '../../fixtures/demo.jsonl?raw';
import type { Commander, Snapshot, JournalRecord } from './types';
import { leaveStation, observeStation, rotateConsoleArtwork } from './station-location';
import { SnapshotReceiver, type SnapshotFrame } from './snapshot-stream';
import { commandError } from './command-error';
import type { CommandName } from './generated/commands';
type BuildRecord = { commanderId?: string };
export const desktop = isTauri();
const listeners = new Set<(s: Snapshot) => void>();
const snapshotReceiver = new SnapshotReceiver(
  () => invoke<Snapshot>('get_snapshot'),
  (s) => listeners.forEach((fn) => fn(s)),
);
let preview: Snapshot = {
  demo: true,
  state: { commanders: {}, active: null, events_processed: 0 },
  connection: { status: 'Browser preview' },
};
function replay(): Snapshot {
  const c: Commander = {
    id: 'DEMO:Live',
    name: '',
    mode: 'Live Odyssey', // as the desktop app's replay of the same fixture reports
    materials: {},
    ships: {},
    stored_modules: [],
    engineers: {},
    missions: {},
    signals: {},
    hotspots: {},
    surface_bodies: {},
    system: null,
    cargo: null,
    backpack: null,
    ranks: null,
    reputation: null,
    companion: {},
    known_systems: {},
    warnings: [],
  };
  const events: JournalRecord[] = demoText
    .trim()
    .split('\n')
    .map((s) => JSON.parse(s));
  let pendingSignals: Record<string, JournalRecord> = {};
  const matchesLocation = (signal: JournalRecord, location: JournalRecord | null) =>
    signal.SystemAddress != null && location?.SystemAddress != null
      ? signal.SystemAddress === location.SystemAddress
      : !!signal.system && signal.system === location?.StarSystem;
  for (const e of events) {
    const evidence = {
      provider: 'Simulated',
      source_id: 'Simulated replay fixture',
      retrieved_at: e.timestamp,
      observed_at: e.timestamp,
      classification: 'CACHED' as const,
    };
    c.last_event = e.timestamp;
    c.evidence = evidence;
    switch (e.event) {
      case 'LoadGame':
        leaveStation(c);
        c.signals = {};
        pendingSignals = {};
        c.signal_scan = null;
        c.signal_flight = null;
        c.name = e.Commander;
        c.credits = e.Credits;
        c.current_ship = String(e.ShipID);
        break;
      case 'Location':
      case 'FSDJump':
      case 'CarrierJump':
        c.signals = Object.fromEntries(
          Object.entries({ ...(e.event === 'Location' ? c.signals : {}), ...pendingSignals })
            .filter(([, row]) => matchesLocation(row, e))
            .map(([key, row]) => [key, { ...row, system: e.StarSystem }]),
        );
        pendingSignals = {};
        c.signal_scan = null;
        c.signal_flight = null;
        c.system = { ...e, evidence };
        rotateConsoleArtwork(c, 'system', String(e.StarSystem).toLowerCase());
        if ((e.Docked === true || e.OnFoot === true) && e.StationName)
          observeStation(c, e, evidence, e.Docked === true);
        else delete c.companion.StationLocation;
        if (typeof e.StationName === 'string') {
          c.system.station_services_name = e.StationName;
          c.system.station_evidence = evidence;
        }
        c.known_systems![e.StarSystem] = { name: e.StarSystem, coords: e.StarPos, evidence };
        break;
      case 'Docked':
        observeStation(c, e, evidence, true);
        break;
      case 'Undocked':
        leaveStation(c);
        break;
      case 'NavBeaconScan':
        c.signal_scan = { ...e, system: c.system?.StarSystem, evidence };
        break;
      case 'SupercruiseEntry':
      case 'SupercruiseExit':
        if (matchesLocation({ ...e, system: e.StarSystem }, c.system)) {
          c.signal_flight = {
            ...e,
            system: c.system?.StarSystem,
            in_supercruise: e.event === 'SupercruiseEntry',
            evidence,
          };
        }
        break;
      case 'FSSSignalDiscovered': {
        const expires =
          typeof e.TimeRemaining === 'number' &&
          Number.isFinite(e.TimeRemaining) &&
          e.TimeRemaining >= 0 &&
          e.TimeRemaining <= 31_536_000
            ? new Date(Date.parse(e.timestamp) + e.TimeRemaining * 1000).toISOString()
            : null;
        const key =
          (e.IsStation || ['FleetCarrier', 'Station'].includes(e.SignalType)) && e.SignalName
            ? `object:${e.SystemAddress ?? ''}:${e.SignalType ?? ''}:${e.SignalName}`
            : `${e.timestamp}:${Object.keys(c.signals).length + Object.keys(pendingSignals).length}`;
        const row = {
          ...e,
          system: c.system?.StarSystem,
          evidence: { ...evidence, expires_at: expires },
        };
        if (matchesLocation(row, c.system)) c.signals[key] = row;
        else pendingSignals[key] = { ...row, system: null };
        break;
      }
      case 'Materials':
        c.companion.MaterialsSnapshot = {
          timestamp: e.timestamp,
          categories: ['Raw', 'Manufactured', 'Encoded'].filter((k) => Array.isArray(e[k])),
        };
        for (const category of ['Raw', 'Manufactured', 'Encoded'])
          for (const m of e[category] ?? [])
            c.materials[m.Name] = {
              name: m.Name,
              display_name: m.Name_Localised,
              category,
              count: m.Count,
              evidence,
            };
        break;
      case 'Loadout':
        c.ships[String(e.ShipID)] = {
          ...e,
          evidence,
          loadout_status: 'Simulated loadout',
          StarSystem: c.system?.StarSystem,
        };
        break;
      case 'StoredShips':
        for (const s of e.ShipsRemote ?? [])
          c.ships[String(s.ShipID)] = {
            ...s,
            Ship: s.ShipType,
            evidence,
            loadout_status: 'Stored; loadout unknown',
          };
        break;
      case 'StoredModules':
        c.stored_modules = e.Items;
        break;
      case 'EngineerProgress':
        for (const r of e.Engineers ?? [e])
          c.engineers[String(r.EngineerID)] = {
            ...c.engineers[String(r.EngineerID)],
            ...r,
            evidence,
          };
        break;
      case 'EngineerContribution':
        if (Number.isInteger(e.TotalQuantity) && e.TotalQuantity >= 0)
          c.companion[
            `EngineerContribution:${e.EngineerID}:${e.Type}:${String(e.Commodity ?? '').toLowerCase()}:${String(e.Material ?? '').toLowerCase()}:${String(e.Faction ?? '').toLowerCase()}`
          ] = { ...e, evidence };
        break;
      case 'Statistics':
        c.companion.Statistics = { ...e, evidence };
        break;
      case 'MissionAccepted':
        c.missions[String(e.MissionID)] = { ...e, status: 'Active', evidence };
        break;
      case 'Scan': {
        if (e.Materials || e.Landable != null || e.Rings || e.ReserveLevel) {
          const key = `${e.SystemAddress ?? c.system?.SystemAddress}:${e.BodyName}`;
          c.surface_bodies![key] = {
            ...c.surface_bodies![key],
            system: c.system?.StarSystem,
            body: e.BodyName,
            ...(e.Materials ? { materials: e.Materials, composition_evidence: evidence } : {}),
            ...(e.Landable != null ? { landable: e.Landable } : {}),
            system_address: e.SystemAddress ?? c.system?.SystemAddress,
            ...(e.Rings ? { rings: e.Rings } : {}),
            ...(e.ReserveLevel ? { reserve_level: e.ReserveLevel } : {}),
            ...(e.Rings || e.ReserveLevel ? { ring_evidence: evidence } : {}),
          };
        }
        break;
      }
      case 'SAASignalsFound':
        if (!e.BodyName.toLowerCase().endsWith('ring')) {
          const key = `${e.SystemAddress ?? c.system?.SystemAddress}:${e.BodyName}`;
          c.surface_bodies![key] = {
            ...c.surface_bodies![key],
            system: c.system?.StarSystem,
            body: e.BodyName,
            signals: e.Signals,
            signal_evidence: evidence,
          };
          break;
        }
        for (const s of e.Signals)
          c.hotspots[`${e.BodyName}:${s.Type}`] = {
            system: c.system?.StarSystem,
            body: e.BodyName,
            type: s.Type,
            count: s.Count,
            evidence,
          };
        break;
      case 'Rank':
        c.ranks = { Rank: e };
        break;
      case 'Powerplay':
      case 'PowerplayJoin':
      case 'PowerplayDefect':
      case 'PowerplayLeave':
        c.companion.Powerplay = {
          ...e,
          Power:
            e.event === 'PowerplayLeave'
              ? null
              : e.event === 'PowerplayDefect'
                ? e.ToPower
                : e.Power,
          evidence,
        };
        break;
      case 'SquadronStartup':
      case 'SquadronCreated':
      case 'JoinedSquadron':
      case 'LeftSquadron':
      case 'KickedFromSquadron':
      case 'DisbandedSquadron':
        c.companion.Squadron = {
          ...e,
          SquadronName: ['LeftSquadron', 'KickedFromSquadron', 'DisbandedSquadron'].includes(
            e.event,
          )
            ? null
            : e.SquadronName,
          evidence,
        };
        break;
      case 'FSSDiscoveryScan':
        (c.companion.SystemSurvey ??= {})[String(e.SystemAddress ?? c.system?.SystemAddress)] = {
          ...e,
          evidence,
        };
        break;
    }
  }
  return {
    demo: true,
    state: { commanders: { [c.id]: c }, active: c.id, events_processed: events.length },
    connection: { status: 'Simulated', last_sync: c.last_event },
  };
}
function notify() {
  listeners.forEach((fn) => fn(structuredClone(preview)));
}
/** Calls a backend command. Only commands the backend registers compile (`generated/commands.ts`). */
export async function command<T>(name: CommandName, args: JournalRecord = {}): Promise<T> {
  if (desktop)
    return (
      name === 'get_snapshot' ? (snapshotReceiver.refresh() as Promise<T>) : invoke<T>(name, args)
    ).catch((e: unknown) => {
      throw commandError(e);
    });
  switch (name) {
    case 'get_snapshot':
      return structuredClone(preview) as T;
    case 'start_demo':
      preview = replay();
      notify();
      return undefined as T;
    case 'advance_demo': {
      const c = preview.state.commanders['DEMO:Live'];
      if (!c) throw new Error('Start simulated replay first');
      c.materials.iron.count += 3;
      const system = c.system?.StarSystem === 'Sol' ? 'Shinrarta Dezhra' : 'Sol';
      const observed = new Date().toISOString();
      const evidence = {
        provider: 'Simulated',
        source_id: 'Simulated replay step',
        retrieved_at: observed,
        observed_at: observed,
        classification: 'LIVE_CONFIRMED' as const,
        expires_at: new Date(Date.now() + 900_000).toISOString(),
      };
      c.system = { StarSystem: system, SystemAllegiance: 'Independent', evidence };
      c.signals = {};
      c.signal_scan = null;
      c.signal_flight = null;
      c.signals[observed] = {
        SignalName: 'High Grade Emissions',
        system,
        ThreatLevel: 0,
        evidence,
      };
      c.last_event = observed;
      preview.state.events_processed += 3;
      preview.connection.last_sync = observed;
      notify();
      return undefined as T;
    }
    case 'detect_directory':
      return null as T;
    case 'get_preference':
      return JSON.parse(localStorage.getItem(`preview:${args.key}`) ?? 'null') as T;
    case 'query_powerplay_intelligence':
      throw new Error(
        'EliteHub queries require the Windows desktop app; journal views remain available.',
      );
    case 'clear_powerplay_cache':
      return 0 as T;
    case 'powerplay_key_configured':
      return false as T;
    case 'set_powerplay_key':
      throw new Error(
        'EliteHub credentials require the desktop app and a system credential store.',
      );
    case 'query_exobiology':
      throw new Error(
        'Canonn lookups require the desktop Preview; local journal evidence is available.',
      );
    case 'clear_exobiology_cache':
      return undefined as T;
    case 'set_preference':
      localStorage.setItem(`preview:${args.key}`, JSON.stringify(args.value));
      return undefined as T;
    case 'save_build': {
      const saved = JSON.parse(localStorage.getItem('preview:builds') ?? '[]') as JournalRecord[];
      const existing = saved.find((b) => b.id === args.build.id);
      if (existing && (existing.commanderId ?? 'local') !== (args.build.commanderId ?? 'local'))
        throw Error('Build belongs to a different owner; duplicate it before saving');
      localStorage.setItem(
        'preview:builds',
        JSON.stringify([args.build, ...saved.filter((x) => x.id !== args.build.id)]),
      );
      return undefined as T;
    }
    case 'delete_build': {
      const saved = JSON.parse(localStorage.getItem('preview:builds') ?? '[]') as JournalRecord[];
      const owned = saved.find(
        (b) =>
          b.id === args.id &&
          (!b.commanderId || b.commanderId === 'local' || b.commanderId === args.commanderId),
      );
      if (!owned) throw Error('Build not found for this Commander');
      localStorage.setItem('preview:builds', JSON.stringify(saved.filter((b) => b.id !== args.id)));
      return undefined as T;
    }
    case 'list_builds':
      return (JSON.parse(localStorage.getItem('preview:builds') ?? '[]') as BuildRecord[]).filter(
        (b) => !args.commanderId || !b.commanderId || b.commanderId === args.commanderId,
      ) as T;
    case 'api_key_configured':
      return false as T;
    case 'diagnostics':
      return {
        mode: 'Browser preview; simulated data',
        events_processed: preview.state.events_processed,
        errors: [],
        database_path: 'Native desktop only',
      } as T;
    case 'disconnect_journal':
      preview = {
        demo: true,
        state: { commanders: {}, active: null, events_processed: 0 },
        connection: { status: 'Browser preview' },
      };
      notify();
      return undefined as T;
    default:
      throw new Error(
        'This feature requires the installed Windows desktop app. Browser preview is simulated.',
      );
  }
}
export async function subscribe(fn: (s: Snapshot) => void): Promise<() => void> {
  if (desktop) {
    listeners.add(fn);
    try {
      const off = await listen<SnapshotFrame | Snapshot>('commander-state', (e) => {
        void snapshotReceiver.receive(e.payload).catch((error) => {
          console.error('Live snapshot recovery failed', error);
        });
      });
      return () => {
        listeners.delete(fn);
        off();
      };
    } catch (error) {
      listeners.delete(fn);
      throw error;
    }
  }
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
