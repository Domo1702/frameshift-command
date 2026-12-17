// The browser preview's stand-in for the desktop backend: the demo state the Rust import produces
// (`src/lib/generated/demo-state.json`, written by `db::tests::export_demo_state`) and canned answers for the
// commands the preview supports. Nothing here reimplements the journal projection.
import demoState from './generated/demo-state.json';
import demoHistory from './generated/demo-explorer-history.json';
import type { Snapshot } from './types';
import type { CommandName } from './generated/commands';
import type { ExplorerHistoryFilter } from './generated/ExplorerHistoryFilter';
import { previewLanguage, savePreviewLanguage } from '../localization/preview';
import { isPreferences } from '../localization/contract';

/** A saved build as the preview keeps it in browser storage; only the fields the preview checks are typed. */
type BuildRecord = { id: string; commanderId?: string };
const isBuild = (value: unknown): value is BuildRecord =>
  typeof value === 'object' && value !== null && 'id' in value && typeof value.id === 'string';
/** The builds saved in this browser (written only by `save_build` below). */
function savedBuilds(): BuildRecord[] {
  const saved: unknown = JSON.parse(localStorage.getItem('preview:builds') ?? '[]');
  return Array.isArray(saved) ? saved.filter(isBuild) : [];
}
const listeners = new Set<(s: Snapshot) => void>();
const empty = (): Snapshot => ({
  demo: true,
  state: { commanders: {}, active: null, events_processed: 0 },
  connection: { status: 'Browser preview' },
});
let preview: Snapshot = empty();

/** The demo as the desktop app's simulated mode shows it after replaying `fixtures/demo.jsonl`. */
function replay(): Snapshot {
  // WHY: the JSON module's inferred type widens enums to string; the file is the Rust `GalaxyState`, written by
  // `export_demo_state` and checked for staleness in CI, so it has the snapshot state's shape.
  const state = structuredClone(demoState) as unknown as Snapshot['state'];
  const active = state.active ? state.commanders[state.active] : undefined;
  return {
    demo: true,
    state,
    connection: { status: 'Simulated', last_sync: active?.last_event ?? undefined },
  };
}
function notify() {
  listeners.forEach((fn) => fn(structuredClone(preview)));
}
export function subscribePreview(fn: (s: Snapshot) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
/** Answers a backend command in the browser preview, in the shape the desktop backend answers it. */
export function previewCommand(name: CommandName, args: Record<string, unknown> = {}): unknown {
  switch (name) {
    case 'get_localization':
      return previewLanguage();
    case 'set_localization':
      if (!isPreferences(args.preferences)) throw new Error('Choose a supported language');
      return savePreviewLanguage(args.preferences);
    case 'get_snapshot':
      return structuredClone(preview);
    case 'start_demo':
      preview = replay();
      notify();
      return undefined;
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
      return undefined;
    }
    case 'explorer_history':
      return preview.state.commanders[String(args.commander)] ? structuredClone(demoHistory) : [];
    case 'explorer_history_page': {
      const { page, category, date, search } = args.filter as ExplorerHistoryFilter;
      const rows = preview.state.commanders[String(args.commander)] ? demoHistory : [];
      const needle = search.toLowerCase();
      const matching = rows.filter(
        (row) =>
          (!category || row.event === category) &&
          row.timestamp.startsWith(date) &&
          (!needle ||
            [row.system, row.body, row.species, row.name].some((field) =>
              field.toLowerCase().includes(needle),
            )),
      );
      const current = Math.min(page, Math.max(0, Math.ceil(matching.length / 30) - 1));
      return {
        rows: matching.slice(current * 30, (current + 1) * 30),
        categories: [...new Set(rows.map((row) => row.event))].sort(),
        total: matching.length,
        page: current,
      };
    }
    case 'detect_directory':
      return null;
    case 'get_preference':
      return JSON.parse(localStorage.getItem(`preview:${String(args.key)}`) ?? 'null');
    case 'query_powerplay_intelligence':
      throw new Error(
        'EliteHub queries require the Windows desktop app; journal views remain available.',
      );
    case 'clear_powerplay_cache':
      return 0;
    case 'powerplay_key_configured':
      return false;
    case 'set_powerplay_key':
      throw new Error(
        'EliteHub credentials require the desktop app and a system credential store.',
      );
    case 'query_exobiology':
      throw new Error(
        'Canonn lookups require the desktop Preview; local journal evidence is available.',
      );
    case 'clear_exobiology_cache':
      return undefined;
    case 'set_preference':
      localStorage.setItem(`preview:${String(args.key)}`, JSON.stringify(args.value));
      return undefined;
    case 'save_build': {
      const build: unknown = args.build;
      if (!isBuild(build)) throw Error('Build has no id');
      const saved = savedBuilds();
      const existing = saved.find((b) => b.id === build.id);
      if (existing && (existing.commanderId ?? 'local') !== (build.commanderId ?? 'local'))
        throw Error('Build belongs to a different owner; duplicate it before saving');
      localStorage.setItem(
        'preview:builds',
        JSON.stringify([build, ...saved.filter((x) => x.id !== build.id)]),
      );
      return undefined;
    }
    case 'delete_build': {
      const saved = savedBuilds();
      const owned = saved.find(
        (b) =>
          b.id === args.id &&
          (!b.commanderId || b.commanderId === 'local' || b.commanderId === args.commanderId),
      );
      if (!owned) throw Error('Build not found for this Commander');
      localStorage.setItem('preview:builds', JSON.stringify(saved.filter((b) => b.id !== args.id)));
      return undefined;
    }
    case 'list_builds':
      return savedBuilds().filter(
        (b) => !args.commanderId || !b.commanderId || b.commanderId === args.commanderId,
      );
    case 'api_key_configured':
      return false;
    case 'diagnostics':
      return {
        mode: 'Browser preview; simulated data',
        events_processed: preview.state.events_processed,
        errors: [],
        database_path: 'Native desktop only',
      };
    case 'disconnect_journal':
      preview = {
        demo: true,
        state: { commanders: {}, active: null, events_processed: 0 },
        connection: { status: 'Browser preview' },
      };
      notify();
      return undefined;
    default:
      throw new Error(
        'This feature requires the installed Windows desktop app. Browser preview is simulated.',
      );
  }
}
